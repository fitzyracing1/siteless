# Copyright (c) 2026 Joshua Almeida
"""Infrastructure control-plane embodiment (docs/IDEA.md section 12.5).

Only allowlisted command names run. Arguments fill argv slots and are
never passed through a shell. Mutating and destructive names wait in
the approval queue. There is no generic "run this string" tool.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable

from .queue import QueueItem
from .service import SitelessService, ToolSpec

SAFE_ARG = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")

Runner = Callable[[list[str]], dict[str, Any]]


@dataclass(frozen=True)
class CommandSpec:
    name: str
    argv_template: tuple[str, ...]
    arguments: tuple[str, ...] = ()
    mutating: bool = False
    destructive: bool = False
    timeout_s: int = 30
    description: str = ""


@dataclass
class CommandReceipt:
    name: str
    argv: list[str]
    ok: bool
    output: str
    extra: dict[str, Any] = field(default_factory=dict)


class InfraEmbodiment:
    def __init__(self, service: SitelessService, catalog: list[CommandSpec], runner: Runner | None = None):
        self.service = service
        self.catalog = {spec.name: spec for spec in catalog}
        self.runner = runner or (lambda argv: {"ok": True, "argv": argv, "output": "(dry executor)"})
        # Live execution of approved commands uses the same live flag as publishers.
        service.queue.publisher = self._execute_approved
        service.add_tool(ToolSpec("list_commands", "read", "List allowlisted infrastructure commands."), self._list)
        service.add_tool(
            ToolSpec(
                "run_command",
                "local_write",
                "Run a read-only allowlisted command, or enqueue a mutating/destructive one.",
                {"name": "str", "args": "optional object"},
            ),
            self._run,
        )

    def _list(self, args: dict[str, Any], actor: str) -> Any:
        return [
            {
                "name": s.name,
                "arguments": list(s.arguments),
                "mutating": s.mutating,
                "destructive": s.destructive,
                "description": s.description,
            }
            for s in self.catalog.values()
        ]

    def bind_argv(self, spec: CommandSpec, arguments: dict[str, Any] | None) -> list[str]:
        arguments = dict(arguments or {})
        unexpected = set(arguments) - set(spec.arguments)
        if unexpected:
            raise ValueError(f"unexpected arguments: {sorted(unexpected)}")
        missing = [name for name in spec.arguments if name not in arguments]
        if missing:
            raise ValueError(f"missing arguments: {missing}")
        argv: list[str] = []
        for slot in spec.argv_template:
            if slot.startswith("{") and slot.endswith("}"):
                key = slot[1:-1]
                value = str(arguments[key])
                if not SAFE_ARG.match(value):
                    raise ValueError(f"argument {key} is not a safe argv slot")
                argv.append(value)
            else:
                argv.append(slot)
        return argv

    def _run(self, args: dict[str, Any], actor: str) -> Any:
        spec = self.catalog[str(args["name"])]
        raw_args = args.get("args") or {}
        if isinstance(raw_args, str):
            raise ValueError("args must be a mapping, not a shell string")
        argv = self.bind_argv(spec, raw_args)
        if spec.destructive or spec.mutating:
            item = self.service.queue.enqueue(
                "infra_command",
                " ".join(argv),
                actor,
                platform="infra",
                related_id=spec.name,
                extra={"name": spec.name, "argv": argv, "destructive": spec.destructive, "mutating": spec.mutating},
            )
            return {"queued": item.id, "name": spec.name, "argv": argv}
        receipt = self.runner(argv)
        return {"ran": True, "name": spec.name, "argv": argv, "receipt": receipt}

    def _execute_approved(self, item: QueueItem) -> dict[str, Any]:
        if item.kind != "infra_command":
            # A mixed service may have a real publisher for posts; this
            # sketch only executes infrastructure items.
            return {"skipped": True, "reason": "not an infra_command"}
        name = item.extra.get("name")
        if name not in self.catalog:
            raise ValueError(f"command {name} is not in the allowlist")
        spec = self.catalog[name]
        # Re-bind from the stored argv so a tampered body cannot skip the schema.
        if "argv" not in item.extra:
            raise ValueError("infra_command is missing a structured argv")
        argv = self.bind_argv(spec, _args_from_argv(spec, list(item.extra["argv"])))
        return self.runner(argv)


def _args_from_argv(spec: CommandSpec, argv: list[str]) -> dict[str, Any]:
    if len(argv) != len(spec.argv_template):
        raise ValueError("argv does not match the catalog template")
    out: dict[str, Any] = {}
    for slot, value in zip(spec.argv_template, argv):
        if slot.startswith("{") and slot.endswith("}"):
            out[slot[1:-1]] = value
        elif slot != value:
            raise ValueError("argv fixed slot does not match the catalog")
    return out
