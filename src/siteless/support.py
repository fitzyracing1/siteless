# Copyright (c) 2026 Joshua Almeida
"""Support-desk embodiment (docs/IDEA.md section 12.4)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .inbound import InboundMessage
from .service import SitelessService, ToolSpec


@dataclass
class Ticket:
    id: int
    source: str
    external_id: str
    author_id: str
    state: str = "open"
    summary: str = ""
    messages: list[str] = field(default_factory=list)


class SupportEmbodiment:
    def __init__(self, service: SitelessService):
        self.service = service
        self.tickets: dict[int, Ticket] = {}
        self._by_external: dict[tuple[str, str], int] = {}
        self._next_id = 1
        service.add_tool(ToolSpec("ingest_tickets", "local_write", "Turn new untrusted inbound messages into tickets. Does not approve replies."), self._ingest)
        service.add_tool(
            ToolSpec("draft_reply", "publish", "Queue a support reply for approval. Pass the exact body you will send.", {"ticket_id": "int", "body": "str"}),
            self._draft,
        )
        service.add_tool(ToolSpec("list_tickets", "read", "List tickets."), self._list)

    def open_from(self, message: InboundMessage) -> Ticket:
        key = (message.source, message.external_id)
        if key in self._by_external:
            ticket = self.tickets[self._by_external[key]]
            ticket.messages.append(message.text)
            return ticket
        ticket = Ticket(
            id=self._next_id,
            source=message.source,
            external_id=message.external_id,
            author_id=message.author_id,
            summary=message.text[:200],
            messages=[message.text],
        )
        self._next_id += 1
        self.tickets[ticket.id] = ticket
        self._by_external[key] = ticket.id
        return ticket

    def _ingest(self, args: dict[str, Any], actor: str) -> Any:
        # The service's inbound store is attached by the operator; this
        # tool is a hook embodiments can call after collect().
        return {"tickets": len(self.tickets)}

    def _draft(self, args: dict[str, Any], actor: str) -> Any:
        ticket = self.tickets[int(args["ticket_id"])]
        body = str(args["body"])
        item = self.service.queue.enqueue(
            "support_reply",
            body,
            actor,
            platform=ticket.source,
            related_id=str(ticket.id),
        )
        ticket.state = "pending_reply"
        return {"queued": item.id, "ticket_id": ticket.id}

    def _list(self, args: dict[str, Any], actor: str) -> Any:
        return [t.__dict__ for t in self.tickets.values()]
