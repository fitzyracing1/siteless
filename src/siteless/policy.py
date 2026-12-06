# Copyright (c) 2026 Joshua Almeida
"""Identity, approval policy, and the file-based kill switch (docs/IDEA.md sections 6.3 and 9)."""

from __future__ import annotations

from pathlib import Path


class KillSwitch:
    def __init__(self, path: str | Path = "siteless.disabled"):
        self.path = Path(path)

    def engaged(self) -> bool:
        return self.path.exists()

    def engage(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text("disabled\n", encoding="utf-8")

    def clear(self) -> None:
        if self.path.exists():
            self.path.unlink()


class Policy:
    """Who may approve, and which tool classes require the queue."""

    # Tools in these classes must enqueue rather than act, except approve/reject.
    QUEUED_CLASSES = frozenset({"publish", "destructive", "mutating"})

    def __init__(self, owners: tuple[str, ...] = ("owner",), require_expected_body: bool = False):
        if not owners:
            raise ValueError("at least one owner is required")
        self.owners = tuple(owners)
        self.require_expected_body = require_expected_body

    def is_owner(self, actor: str) -> bool:
        return actor in self.owners

    def may_invoke(self, actor: str, tool_class: str) -> bool:
        # Outsiders have no tool access. Owner and operator share the
        # catalog; approve still has its own standing rule in the queue.
        if actor.startswith("inbound:"):
            return False
        return tool_class in {"read", "local_write", "publish", "mutating", "destructive", "approve"}
