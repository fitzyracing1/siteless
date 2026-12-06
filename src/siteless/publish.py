# Copyright (c) 2026 Joshua Almeida
"""Publishers (docs/IDEA.md sections 7.3 and 10.3).

A live publisher is an outbound client to a public platform API.
Dry-run is the default and must not make a network call. This sketch
never opens a port; a test publisher records payloads in memory.
"""

from __future__ import annotations

from typing import Any, Protocol

from .queue import QueueItem


class Publisher(Protocol):
    def __call__(self, item: QueueItem) -> dict[str, Any]: ...


class DryRunPublisher:
    def __call__(self, item: QueueItem) -> dict[str, Any]:
        return {"dry_run": True, "kind": item.kind, "platform": item.platform, "body": item.body}


class MemoryPublisher:
    """Stand-in for a platform client. Records published items; no network."""

    def __init__(self) -> None:
        self.published: list[QueueItem] = []

    def __call__(self, item: QueueItem) -> dict[str, Any]:
        self.published.append(item)
        return {"id": f"{item.platform}:{len(self.published)}", "body": item.body}
