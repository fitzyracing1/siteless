# Copyright (c) 2026 Joshua Almeida
"""Social-network embodiment sketch (docs/IDEA.md section 12.1).

A full implementation is fitzyracing1/universal-social. This sketch
shows compose-and-queue, a local post store, and how an adapter
collector is attached, without ranking internals.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .service import SitelessService, ToolSpec


@dataclass
class Post:
    id: int
    author: str
    text: str
    source: str = "local"
    extra: dict[str, Any] = field(default_factory=dict)


class SocialEmbodiment:
    def __init__(self, service: SitelessService):
        self.service = service
        self._posts: list[Post] = []
        self._next_id = 1
        service.add_tool(
            ToolSpec("compose_post", "local_write", "Create a local post; optionally queue it for the public face.", {"text": "str", "queue_for_x": "optional bool"}),
            self._compose,
        )
        service.add_tool(ToolSpec("list_posts", "read", "List local and ingested posts."), self._list)

    def _compose(self, args: dict[str, Any], actor: str) -> Any:
        text = str(args["text"])
        post = Post(self._next_id, actor, text)
        self._next_id += 1
        self._posts.append(post)
        queued = None
        if args.get("queue_for_x") in {True, "true", "1", "yes"}:
            queued = self.service.queue.enqueue("post", text, actor, platform="x", related_id=str(post.id))
        return {"post": post.__dict__, "queued": None if queued is None else queued.id}

    def _list(self, args: dict[str, Any], actor: str) -> Any:
        return [p.__dict__ for p in self._posts]
