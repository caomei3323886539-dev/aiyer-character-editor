# AMI RC3 deployment boundary
Deploy ami-inventory.sql first (already deployed), then ami-transactions.sql.
The private transaction primitive has no client or service-role execute grants.
It is not a reward entitlement endpoint. A trusted future caller must resolve approved reward entitlements, stable source transaction IDs, session/ownership and approved growth costs in the same transaction before calling it. Do not accept arbitrary client UUIDs or quantities as authority. Identical retries replay the original result, not current balance. No production write entry point is enabled.
All future growth paths must call the private primitive in the same transaction as progression; no direct material_balance updates. Existing ACD growth candidate remains undeployed.
The growth bridge provides confirmed deterministic XP/material routing and cap gates only; not actual leveling, skill costs, or inventory deductions. No XP curve or grant quantities approved here.
