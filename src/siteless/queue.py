# Copyright (c) 2026 Joshua Almeida
"""Approval queue (docs/IDEA.md section 7).

Nothing public or irreversible runs until approve() is called on that
exact pending item. Dry-run is the default. collect() never calls
approve(), and there is no approve-all or timer flush.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable

from .log import ActionLog
from .policy import KillSwitch, Policy

STATUSES = frozenset({"pending", "approved", "rejected", "published", "dry_run", "failed"})
PublisherFn = Callable[[Any], dict[str, Any]]


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


@dataclass
class QueueItem:
    id: int
    kind: str
    body: str
    platform: str
    created_at: int
    created_by: str
    status: str = "pending"
    approved_by: str | None = None
    approved_at: int | None = None
    result: dict[str, Any] | None = None
    related_id: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


class ApprovalError(ValueError):
    pass


class ApprovalQueue:
    def __init__(
        self,
        log: ActionLog,
        policy: Policy,
        kill_switch: KillSwitch,
        live: bool = False,
        publisher: PublisherFn | None = None,
    ) -> None:
        self.log = log
        self.policy = policy
        self.kill_switch = kill_switch
        self.live = bool(live)
        self.publisher = publisher
        self._items: dict[int, QueueItem] = {}
        self._next_id = 1

    def enqueue(
        self,
        kind: str,
        body: str,
        created_by: str,
        platform: str = "x",
        related_id: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> QueueItem:
        item = QueueItem(
            id=self._next_id,
            kind=kind,
            body=body,
            platform=platform,
            created_at=_now_ms(),
            created_by=created_by,
            related_id=related_id,
            extra=dict(extra or {}),
        )
        self._next_id += 1
        self._items[item.id] = item
        self.log.append(created_by, "enqueue", {"id": item.id, "kind": kind, "platform": platform})
        return item

    def get(self, item_id: int) -> QueueItem:
        try:
            return self._items[item_id]
        except KeyError as exc:
            raise ApprovalError(f"no queue item {item_id}") from exc

    def list(self, status: str | None = None) -> list[QueueItem]:
        items = [self._items[i] for i in sorted(self._items)]
        if status is not None:
            items = [it for it in items if it.status == status]
        return items

    def reject(self, item_id: int, rejected_by: str, reason: str | None = None) -> QueueItem:
        item = self.get(item_id)
        if item.status != "pending":
            raise ApprovalError(f"item {item_id} is {item.status}, not pending")
        item.status = "rejected"
        item.result = {"rejected_by": rejected_by, "reason": reason}
        self.log.append(rejected_by, "reject", {"id": item_id, "reason": reason})
        return item

    def approve(
        self,
        item_id: int,
        approved_by: str,
        expected_body: str | None = None,
    ) -> QueueItem:
        if self.kill_switch.engaged():
            raise ApprovalError("kill switch engaged")
        if self.policy.require_expected_body and expected_body is None:
            raise ApprovalError("expected_body is required by policy")
        item = self.get(item_id)
        if item.status != "pending":
            raise ApprovalError(f"item {item_id} is {item.status}, not pending")
        if expected_body is not None and expected_body != item.body:
            raise ApprovalError("expected_body does not match the queued body")
        item.approved_by = approved_by
        item.approved_at = _now_ms()
        if not self.live or self.publisher is None:
            item.status = "dry_run"
            item.result = {"dry_run": True, "would_publish": item.body}
            self.log.append(approved_by, "approve", {"id": item_id, "mode": "dry_run"})
            return item
        try:
            item.result = self.publisher(item)
            item.status = "published"
            self.log.append(approved_by, "approve", {"id": item_id, "mode": "live"})
        except Exception as exc:  # publisher errors become failed items, not retries
            item.status = "failed"
            item.result = {"error": str(exc)}
            self.log.append(approved_by, "approve", {"id": item_id, "mode": "live", "error": str(exc)})
        return item
