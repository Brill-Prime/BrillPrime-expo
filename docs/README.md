# Documentation index

Start with the [project README](../README.md) for product overview, local setup, environment variables, API conventions, and architecture.

## Current references

- [API reliability status](api-reliability-status.md) — implemented routes, known backend limitations, and verification notes.
- [Architecture overview](architecture/ARCHITECTURE.md) — Firebase, Supabase, and Expo responsibilities.
- [Supabase + Firebase architecture](architecture/SUPABASE_ARCHITECTURE.md) — additional backend integration notes.
- [Cross-platform verification](CROSS_PLATFORM_VERIFICATION.md) — platform-specific verification details.
- [API test report](api-test-report.md) — API-related test and verification notes.

## Historical inventories and implementation notes

- [API endpoint catalog](api-endpoints-catalog.json) — historical endpoint inventory. Its legacy `/api/*` paths and base URL are not a guarantee of current hosted routes; use the API reliability status and the Edge Function source as the current implementation references.
- [API integration guide](api-integration-complete.md) — implementation investigation and outstanding integration gaps.
- [Test app flow](test-app-flow.md) — manual app flow notes.
- [File structure](FILE_STRUCTURE.md) — repository organization notes.

Some documents record point-in-time investigations. Check their context and date before treating deployment or hosted-service observations as current.
