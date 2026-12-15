# Business Intelligence — Phase 1

## Status
Isolated, opt-in financial calculation foundation. No API routes, schema changes,
production database queries, or frontend changes have been introduced.

## Existing architecture
- React/Vite frontend in `frontend/`
- FastAPI backend in `main.py`
- SQLAlchemy models and connection in `database.py`
- PostgreSQL via DATABASE_URL, local SQLite fallback
- Existing business admin page `frontend/src/pages/AdminBusiness.jsx`

## Important reporting constraints
- `OrderModel.total_amount` is a Float, populated for Stripe-confirmed payments.
- `payment_status`, `payment_method`, `cancelled` require reconciliation.
- Pay-at-pickup payments must not be assumed collected from `total_due`.
- Refunds, taxes, discounts, chargebacks, Stripe fees and cost of goods must
  be reconciled before labeling a figure net revenue or profit.
- Never expose user-level sales records through a public analytics endpoint.
- Existing admin token-in-query usage warrants separate security hardening.

## Run isolated tests
```bash
python -m pytest tests/test_bi_finance.py -q
```

## Next steps
1. Audit Stripe webhook/refund and pay-at-pickup collection transitions.
2. Establish authoritative revenue reconciliation policy.
3. Add read-only admin-protected API route behind an explicit feature flag.
4. Introduce additive Alembic migrations for ingredient, recipe, and stock ledger
   tables only after testing against a disposable PostgreSQL clone.
5. Validate existing tests and deployment rollback before merging to main.
