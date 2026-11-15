# BI integration gate

Do **not** mount the inventory router until the additive migration has
been applied and validated on a disposable PostgreSQL clone.

After the migration, in `main.py`, near app setup, integration can use:

```python
from database import engine
from bi.api import create_inventory_router
from bi.auth import make_admin_dependency

# Register AFTER verify_token and get_db have been defined.
bi_admin = make_admin_dependency(verify_token=verify_token, get_db=get_db)
app.include_router(create_inventory_router(engine=engine, authenticate_admin=bi_admin))
```

This is an example only: **not activated** in the running application.
Do not add an alternate login mechanism or pass tokens in URLs.

Validation checklist:
- Run `python -m pytest tests/test_bi_auth.py tests/test_bi_api.py tests/test_bi_schema.py tests/test_bi_inventory.py tests/test_bi_finance.py -q`.
- Test a disposable PostgreSQL migration with `psql -v ON_ERROR_STOP=1`.
- Verify no-auth, expired token, non-admin, admin, and query-token-only requests.
- Run the existing test suite and smoke-test storefront order placement.
- Confirm a migration rollback and database backup procedure.
- Only then approve deployment and frontend integration.
