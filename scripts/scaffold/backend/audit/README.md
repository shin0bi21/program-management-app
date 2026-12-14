# Backend Audit Scaffold

From the repository root, run `npm run --silent scaffold:backend -- audit save schools` to print a service outline. Use `audit --help` in place of `audit save schools` for the available presets.

The mutation outlines call the [shared data service](../../../../backend/src/common/services/dataService.ts), which opens the transaction tagged with the acting user and operation name and owns the canonical reads. Replace the placeholder operation with the service function's name, and supply the feature's scoped `read` and `write`. The outlines assume a signed-in actor and a UUID primary key. Multi-step workflows use `transaction(userId, operation, trx => ...)` directly.

See the [business audit contract](../../../../docs/backend/database.md#record-audited-changes) and [audit testing](../../../../docs/backend/testing.md#leave-audits-to-the-data-service).
