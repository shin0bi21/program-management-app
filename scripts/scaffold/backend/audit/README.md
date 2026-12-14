# Backend Audit Scaffold

From the repository root, run `npm run --silent scaffold:backend -- audit save schools` to print a service outline. Use `audit --help` in place of `audit save schools` for the available presets.

Adapt the scope, validation, and queries to the feature. The mutation outlines assume a signed-in actor and a UUID primary key. For `getAuditSnapshot(trx, row)`, reuse the canonical projection when its fields fit the event. Otherwise select the safe business fields and historical relationship IDs in the same transaction. Capture the old values before writing.

See the [business audit contract](../../../../docs/backend/database.md#record-audited-changes) and [audit test guidance](../../../../docs/backend/testing.md#verify-business-audits).
