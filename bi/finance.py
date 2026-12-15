"""Read-only financial calculations; no database or payment side effects.

This initial metric counts only Stripe-confirmed paid orders. Pay-at-pickup
transactions require a separately verified collection policy before inclusion.
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable, Mapping, Any

CENT = Decimal("0.01")


def money(value: Any) -> Decimal:
    """Convert a stored amount to cents without binary float arithmetic."""
    if value is None:
        raise ValueError("Missing monetary amount")
    amount = Decimal(str(value))
    if not amount.is_finite():
        raise ValueError("Non-finite monetary amount")
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def summarize_confirmed_sales(orders: Iterable[Mapping[str, Any]]) -> dict:
    """Summarize Stripe-confirmed paid, noncancelled orders.

    Excludes unverified pay-at-pickup transactions, missing amounts, and
    cancelled orders. Refund handling is NOT implemented: use this as a
    preliminary gross collected amount, not net revenue or profit.
    """
    total = Decimal("0.00")
    count = 0
    excluded = 0
    for order in orders:
        if (order.get("payment_method") != "online"
                or order.get("payment_status") != "paid"
                or order.get("cancelled") is True
                or order.get("total_amount") is None):
            excluded += 1
            continue
        amount = money(order["total_amount"])
        if amount < 0:
            excluded += 1
            continue
        total += amount
        count += 1
    return {
        "confirmed_online_orders": count,
        "excluded_orders": excluded,
        "gross_collected_online": str(total.quantize(CENT)),
        "average_confirmed_order": str((total / count).quantize(CENT, rounding=ROUND_HALF_UP)) if count else "0.00",
        "caveat": "Preliminary gross collection only; refunds, taxes, fees, and pay-at-pickup not reconciled.",
    }
