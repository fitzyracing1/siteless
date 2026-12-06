# Copyright (c) 2026 Joshua Almeida
"""Shop embodiment (docs/IDEA.md section 12.3).

Orders are local. Payment is a hosted checkout URL from an external
provider; this sketch never accepts a card number. Sending the link
to a customer on a public platform goes through the approval queue.
Payment state is learned by polling, not by a webhook listener.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable
from urllib.parse import urlparse

from .service import SitelessService, ToolSpec

# Hosted checkout pages the owner might use. A product would make this
# configurable; inbound text must not add hosts.
DEFAULT_CHECKOUT_HOSTS = frozenset({"buy.stripe.com", "checkout.stripe.com", "paypal.com", "www.paypal.com"})


@dataclass
class Item:
    id: str
    name: str
    price: int  # minor units
    currency: str = "USD"


@dataclass
class Order:
    id: int
    item_id: str
    qty: int
    amount: int
    currency: str
    customer_ref: str
    payment_status: str = "unpaid"
    fulfillment_status: str = "unfulfilled"
    checkout_url: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


CheckoutFactory = Callable[[Order], str]
PaymentPoller = Callable[[Order], str]


class ShopEmbodiment:
    def __init__(
        self,
        service: SitelessService,
        allowed_checkout_hosts: frozenset[str] | None = None,
        make_checkout: CheckoutFactory | None = None,
        poll_payment: PaymentPoller | None = None,
    ):
        self.service = service
        self.allowed_checkout_hosts = allowed_checkout_hosts or DEFAULT_CHECKOUT_HOSTS
        self.make_checkout = make_checkout
        self.poll_payment = poll_payment
        self.catalog: dict[str, Item] = {}
        self.orders: dict[int, Order] = {}
        self._next_id = 1
        service.add_tool(ToolSpec("add_item", "local_write", "Add a catalog item.", {"id": "str", "name": "str", "price": "int", "currency": "optional"}), self._add_item)
        service.add_tool(
            ToolSpec("create_order", "local_write", "Create a local order and a hosted checkout link. Does not take card numbers.", {"item_id": "str", "qty": "int", "customer_ref": "str"}),
            self._create_order,
        )
        service.add_tool(
            ToolSpec("queue_checkout_link", "publish", "Queue a checkout link to send to the customer.", {"order_id": "int"}),
            self._queue_link,
        )
        service.add_tool(ToolSpec("poll_payments", "local_write", "Poll the provider (as a client) for payment status."), self._poll)

    def _add_item(self, args: dict[str, Any], actor: str) -> Any:
        item = Item(str(args["id"]), str(args["name"]), int(args["price"]), str(args.get("currency") or "USD"))
        self.catalog[item.id] = item
        return item.__dict__

    def _create_order(self, args: dict[str, Any], actor: str) -> Any:
        item = self.catalog[str(args["item_id"])]
        qty = int(args["qty"])
        if qty < 1:
            raise ValueError("qty must be at least 1")
        order = Order(
            id=self._next_id,
            item_id=item.id,
            qty=qty,
            amount=item.price * qty,
            currency=item.currency,
            customer_ref=str(args["customer_ref"]),
        )
        self._next_id += 1
        if self.make_checkout is not None:
            url = self.make_checkout(order)
            self._assert_checkout_url(url)
            order.checkout_url = url
        else:
            # Placeholder shape a real provider client would replace.
            order.checkout_url = f"https://buy.stripe.com/example/{order.id}"
            self._assert_checkout_url(order.checkout_url)
        self.orders[order.id] = order
        return order.__dict__

    def _assert_checkout_url(self, url: str) -> None:
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.hostname not in self.allowed_checkout_hosts:
            raise ValueError(f"checkout host is not on the allowlist: {parsed.hostname!r}")

    def _queue_link(self, args: dict[str, Any], actor: str) -> Any:
        order = self.orders[int(args["order_id"])]
        if not order.checkout_url:
            raise ValueError("order has no checkout url")
        body = f"Order {order.id}: pay {order.amount} {order.currency} at {order.checkout_url}"
        item = self.service.queue.enqueue("order_reply", body, actor, platform="x", related_id=str(order.id))
        return {"queued": item.id, "order_id": order.id}

    def _poll(self, args: dict[str, Any], actor: str) -> Any:
        changed = []
        for order in self.orders.values():
            if self.poll_payment is None:
                continue
            status = self.poll_payment(order)
            if status != order.payment_status:
                order.payment_status = status
                changed.append(order.__dict__)
        return {"updated": changed}
