# Copyright (c) 2026 Joshua Almeida
"""Append-only, SHA-256 hash-chained action log (docs/IDEA.md sections 5.4 and 6).

hash = SHA-256(prev_hash || "|" || at || "|" || actor || "|" || action
               || "|" || details) with a genesis prev_hash of 64 zeros.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

GENESIS = "0" * 64
MAX_FIELD = 8000


def _clip(value: Any) -> Any:
    text = json.dumps(value, default=str) if not isinstance(value, str) else value
    if len(text) <= MAX_FIELD:
        return value
    if isinstance(value, str):
        return value[:MAX_FIELD] + "...[truncated]"
    return {"truncated": True, "preview": text[:MAX_FIELD]}


def hash_entry(prev: str, at: int, actor: str, action: str, details: str) -> str:
    payload = f"{prev}|{at}|{actor}|{action}|{details}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class LogRecord:
    seq: int
    at: int
    actor: str
    action: str
    details: str
    prev_hash: str
    hash: str


class ActionLog:
    """In-memory chain; a product would persist this with append-only triggers."""

    def __init__(self) -> None:
        self._rows: list[LogRecord] = []

    def __len__(self) -> int:
        return len(self._rows)

    def append(self, actor: str, action: str, details: Any = None, at: int | None = None) -> LogRecord:
        details_s = json.dumps(_clip(details if details is not None else {}), default=str, separators=(",", ":"))
        when = int(at if at is not None else datetime.now(timezone.utc).timestamp() * 1000)
        prev = self._rows[-1].hash if self._rows else GENESIS
        digest = hash_entry(prev, when, actor, action, details_s)
        rec = LogRecord(len(self._rows) + 1, when, actor, action, details_s, prev, digest)
        self._rows.append(rec)
        return rec

    def verify(self) -> dict[str, Any]:
        prev = GENESIS
        for rec in self._rows:
            expect = hash_entry(prev, rec.at, rec.actor, rec.action, rec.details)
            if rec.prev_hash != prev or rec.hash != expect:
                return {"ok": False, "entries": rec.seq - 1, "broken_at": rec.seq}
            prev = rec.hash
        return {"ok": True, "entries": len(self._rows), "head": prev}

    def records(self) -> list[LogRecord]:
        return list(self._rows)
