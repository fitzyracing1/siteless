# Copyright (c) 2026 Joshua Almeida
"""Status / outage embodiment (docs/IDEA.md section 12.2).

Health checks run as a client. A state change enqueues a status post;
nothing is published without approval, unless a named template has
been pre-approved as a policy entry.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable

from .service import SitelessService, ToolSpec

Checker = Callable[[], str]  # returns "ok", "degraded", or "down"


@dataclass
class Check:
    name: str
    state: str = "ok"
    last_note: str = ""
    template: str | None = None  # if set, may auto-enqueue this template on change
    extra: dict[str, Any] = field(default_factory=dict)


class StatusEmbodiment:
    def __init__(self, service: SitelessService):
        self.service = service
        self.checks: dict[str, Check] = {}
        self._checkers: dict[str, Checker] = {}
        service.add_tool(
            ToolSpec("add_check", "local_write", "Register a named check. Optionally pre-approve a post template.", {"name": "str", "template": "optional"}),
            self._add_check,
        )
        service.add_tool(ToolSpec("run_checks", "local_write", "Run registered checks and enqueue posts on state change."), self._run_checks)
        service.add_tool(ToolSpec("list_checks", "read", "List check states."), self._list)

    def set_checker(self, name: str, checker: Checker) -> None:
        self._checkers[name] = checker
        self.checks.setdefault(name, Check(name=name))

    def _add_check(self, args: dict[str, Any], actor: str) -> Any:
        name = str(args["name"])
        check = self.checks.setdefault(name, Check(name=name))
        if "template" in args and args["template"] is not None:
            check.template = str(args["template"])
        return check.__dict__

    def _list(self, args: dict[str, Any], actor: str) -> Any:
        return [c.__dict__ for c in self.checks.values()]

    def record(self, name: str, state: str, note: str, actor: str) -> dict[str, Any]:
        check = self.checks.setdefault(name, Check(name=name))
        previous = check.state
        check.state = state
        check.last_note = note
        queued = None
        if previous != state:
            body = (check.template or "STATUS {name}: {state}. {note}").format(name=name, state=state, note=note)
            item = self.service.queue.enqueue("status_update", body, actor, platform="x", related_id=name)
            queued = item.id
        return {"name": name, "previous": previous, "state": state, "queued": queued}

    def _run_checks(self, args: dict[str, Any], actor: str) -> Any:
        results = []
        for name, checker in self._checkers.items():
            state = checker()
            results.append(self.record(name, state, "", actor))
        return results
