# Copyright (c) 2026 Joshua Almeida
"""Outbound-only inbound path (docs/IDEA.md section 8).

Collectors are clients: they pull mentions, replies, DMs, mail, or
provider events. They never bind a port, and they never call approve().
Every stored message is marked untrusted.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Iterable

from .log import ActionLog

FetchPage = Callable[[str | None], tuple[list[dict[str, Any]], str | None]]


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


@dataclass
class InboundMessage:
    source: str
    external_id: str
    author_id: str
    text: str
    received_at: int
    untrusted: bool = True
    extra: dict[str, Any] = field(default_factory=dict)


class InboundStore:
    def __init__(self) -> None:
        self._items: list[InboundMessage] = []
        self._seen: set[tuple[str, str]] = set()
        self.cursors: dict[str, str] = {}

    def __len__(self) -> int:
        return len(self._items)

    def add(self, message: InboundMessage) -> bool:
        key = (message.source, message.external_id)
        if key in self._seen:
            return False
        message.untrusted = True
        self._seen.add(key)
        self._items.append(message)
        return True

    def messages(self) -> list[InboundMessage]:
        return list(self._items)


class PollCollector:
    """Pull one source since a cursor. `fetch(cursor) -> (records, next_cursor)`."""

    def __init__(self, source: str, fetch: FetchPage, store: InboundStore, log: ActionLog):
        self.source = source
        self.fetch = fetch
        self.store = store
        self.log = log

    def collect(self, actor: str = "collector") -> int:
        cursor = self.store.cursors.get(self.source)
        records, next_cursor = self.fetch(cursor)
        added = 0
        for rec in records:
            msg = InboundMessage(
                source=self.source,
                external_id=str(rec["external_id"]),
                author_id=str(rec.get("author_id", "unknown")),
                text=str(rec.get("text", "")),
                received_at=int(rec.get("received_at", _now_ms())),
                extra={k: v for k, v in rec.items() if k not in {"external_id", "author_id", "text", "received_at"}},
            )
            if self.store.add(msg):
                added += 1
        if next_cursor is not None:
            self.store.cursors[self.source] = next_cursor
        self.log.append(actor, "collect", {"source": self.source, "added": added, "seen": len(records)})
        return added


def messages_from_records(records: Iterable[dict[str, Any]], source: str) -> list[InboundMessage]:
    out = []
    for rec in records:
        out.append(
            InboundMessage(
                source=source,
                external_id=str(rec["external_id"]),
                author_id=str(rec.get("author_id", "unknown")),
                text=str(rec.get("text", "")),
                received_at=int(rec.get("received_at", _now_ms())),
            )
        )
    return out
