# Copyright (c) 2026 Joshua Almeida
"""Interface sketch for the Siteless Services disclosure (docs/IDEA.md).

This package is a readable reference, not a product. It shows the
service contract, the stdio control path, the approval queue, inbound
collectors, the hash-chained log, the policy, and five embodiments
so a skilled reader can reimplement them.
"""

from .control import ControlServer, assert_no_listener
from .inbound import InboundMessage, InboundStore, PollCollector
from .log import ActionLog
from .policy import KillSwitch, Policy
from .publish import DryRunPublisher, Publisher
from .queue import ApprovalQueue, QueueItem
from .service import SitelessService, ToolSpec

from .infra import InfraEmbodiment, CommandSpec
from .shop import ShopEmbodiment
from .social import SocialEmbodiment
from .status import StatusEmbodiment
from .support import SupportEmbodiment

__all__ = [
    "ControlServer",
    "assert_no_listener",
    "InboundMessage",
    "InboundStore",
    "PollCollector",
    "ActionLog",
    "KillSwitch",
    "Policy",
    "DryRunPublisher",
    "Publisher",
    "ApprovalQueue",
    "QueueItem",
    "SitelessService",
    "ToolSpec",
    "InfraEmbodiment",
    "CommandSpec",
    "ShopEmbodiment",
    "SocialEmbodiment",
    "StatusEmbodiment",
    "SupportEmbodiment",
]
