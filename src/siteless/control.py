# Copyright (c) 2026 Joshua Almeida
"""Stdio MCP / CLI control path (docs/IDEA.md section 6.2).

The process speaks JSON-RPC over stdin/stdout. It never binds a
socket. assert_no_listener() walks a source tree and fails if a
listener pattern appears, matching the universal-social test.
"""

from __future__ import annotations

import ast
import json
import re
import sys
from pathlib import Path
from typing import Any, Iterable, TextIO

from .service import SitelessService

LISTENER_PATTERNS = (
    r"createServer",
    r"\.listen\(",
    r"socket\.bind",
    r"asyncio\.start_server",
    r"http\.server",
    r"HTTPServer",
    r"ThreadingHTTPServer",
    r"WebSocketServer",
    r"uvicorn\.run",
    r"app\.run\(",
)

# Also forbidden as imports of server libraries (not outbound clients).
FORBIDDEN_IMPORTS = frozenset({
    "http.server",
    "socketserver",
    "xmlrpc.server",
    "wsgiref.simple_server",
})


class ControlError(RuntimeError):
    pass


def assert_no_listener(root: str | Path) -> None:
    root = Path(root)
    files = list(root.rglob("*.py"))
    problems: list[str] = []
    combined = re.compile("|".join(LISTENER_PATTERNS))
    for path in files:
        text = path.read_text(encoding="utf-8")
        # Do not flag this file's own pattern list or comments about listening.
        if path.name == "control.py":
            # Still parse imports on this file.
            _check_imports(path, text, problems)
            continue
        if combined.search(text):
            problems.append(f"{path}: matches a listener pattern")
        _check_imports(path, text, problems)
    if problems:
        raise ControlError("listening patterns found:\n" + "\n".join(problems))


def _check_imports(path: Path, text: str, problems: list[str]) -> None:
    try:
        tree = ast.parse(text)
    except SyntaxError:
        return
    for node in ast.walk(tree):
        names: list[str] = []
        if isinstance(node, ast.Import):
            names = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module:
            names = [node.module]
        for name in names:
            if name in FORBIDDEN_IMPORTS:
                problems.append(f"{path}: forbidden import {name}")


class ControlServer:
    """Minimal JSON-RPC 2.0 MCP-style server over stdio."""

    def __init__(self, service: SitelessService, stdin: TextIO | None = None, stdout: TextIO | None = None):
        self.service = service
        self.stdin = stdin if stdin is not None else sys.stdin
        self.stdout = stdout if stdout is not None else sys.stdout

    def handle(self, request: dict[str, Any]) -> dict[str, Any]:
        req_id = request.get("id")
        method = request.get("method")
        params = request.get("params") or {}
        try:
            result = self.dispatch(method, params)
            return {"jsonrpc": "2.0", "id": req_id, "result": result}
        except Exception as exc:
            return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32000, "message": str(exc)}}

    def dispatch(self, method: str, params: dict[str, Any]) -> Any:
        if method in {"initialize", "initialized"}:
            return {
                "protocolVersion": "2024-11-05",
                "serverInfo": {"name": "siteless", "version": "0.1.0"},
                "capabilities": {"tools": {}},
            }
        if method == "tools/list":
            return {
                "tools": [
                    {
                        "name": t.name,
                        "description": t.description,
                        "side_effect": t.side_effect,
                        "arguments": t.arguments,
                    }
                    for t in self.service.tools()
                ]
            }
        if method == "tools/call":
            name = params["name"]
            args = params.get("arguments") or params.get("args") or {}
            actor = params.get("actor") or "operator"
            return self.service.call(name, args, actor)
        raise ControlError(f"unknown method: {method}")

    def serve_stdio(self) -> None:
        for line in self.stdin:
            line = line.strip()
            if not line:
                continue
            request = json.loads(line)
            response = self.handle(request)
            self.stdout.write(json.dumps(response, default=str) + "\n")
            self.stdout.flush()


def cli(argv: Iterable[str], service: SitelessService) -> Any:
    """Tiny CLI: siteless <tool> [--key value ...]."""
    args = list(argv)
    if not args:
        raise SystemExit("usage: siteless <tool> [--key value ...]")
    name, rest = args[0], args[1:]
    payload: dict[str, Any] = {}
    actor = "operator"
    i = 0
    while i < len(rest):
        tok = rest[i]
        if tok in {"--actor"} and i + 1 < len(rest):
            actor = rest[i + 1]
            i += 2
            continue
        if tok.startswith("--") and i + 1 < len(rest):
            payload[tok[2:]] = rest[i + 1]
            i += 2
            continue
        raise SystemExit(f"bad argument: {tok}")
    return service.call(name, payload, actor)
