from decimal import Decimal
import pytest

from bi.finance import money, summarize_confirmed_sales


def test_money_rounds_decimal_from_float_string():
    assert money(3.505) == Decimal("3.51")


def test_money_rejects_missing_or_nonfinite():
    for value in (None, "NaN", "Infinity"):
        with pytest.raises(ValueError):
            money(value)


def test_only_confirmed_online_sales_count():
    orders = [
        {"payment_method": "online", "payment_status": "paid", "cancelled": False, "total_amount": 14.00},
        {"payment_method": "online", "payment_status": "pending", "cancelled": False, "total_amount": 9},
        {"payment_method": "pay_at_pickup", "payment_status": "paid", "cancelled": False, "total_amount": 20},
        {"payment_method": "online", "payment_status": "paid", "cancelled": True, "total_amount": 10},
        {"payment_method": "online", "payment_status": "paid", "cancelled": False, "total_amount": 3.50},
    ]
    result = summarize_confirmed_sales(orders)
    assert result["confirmed_online_orders"] == 2
    assert result["excluded_orders"] == 3
    assert result["gross_collected_online"] == "17.50"
    assert result["average_confirmed_order"] == "8.75"


def test_empty_summary():
    assert summarize_confirmed_sales([])["gross_collected_online"] == "0.00"
