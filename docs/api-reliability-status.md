# API Reliability: Changes, Deployment, and Remaining Work

Updated: 2026-11-28

## Summary

The local API reliability fixes were deployed to the linked Supabase project `lkfprjjlqmtpamukoatl`. The deployment adds the account, catalog, KYC, transactions, and analytics functions, and updates admin. Payment processing remains intentionally unavailable; no payment function, payment transaction, database migration, or production data rewrite was run as part of this deployment.

## Changes made

### API routes and Edge Function paths

- Updated the cart route map to use the deployed `cart-get`, `cart-add`, `cart-update`, and `cart-delete` Edge Functions. [apiEndpoints.ts](../services/apiEndpoints.ts) and [cartService.ts](../services/cartService.ts) now use one route definition.
- Added a shared path parser for Edge Functions, covering both full Supabase gateway paths and paths where the gateway has already removed the function prefix. [function-path.ts](../supabase/functions/_shared/function-path.ts)
- Applied the parser to [account](../supabase/functions/account/index.ts), [admin](../supabase/functions/admin/index.ts), [catalog](../supabase/functions/catalog/index.ts), [kyc](../supabase/functions/kyc/index.ts), and [transactions](../supabase/functions/transactions/index.ts). A live catalog read exposed the path assumption; after the fix it returned HTTP 200.

### Account, profile, catalog, KYC, and admin behavior

- Account routes support addresses, payment methods, account settings, privacy settings, notifications/preferences, and account-deletion requests. Raw card and bank details are rejected by the server.
- Catalog reads and merchant/product operations use the existing Supabase schema and Firebase identity checks for protected writes.
- KYC routes use Firebase identity checks and private signed document URLs.
- Admin GET requests no longer require a JSON body. The function supports user listing and activation/suspension, KYC document review, system metrics, maintenance mode, and announcements. Unsupported moderation, escrow, analytics, and report workflows return explicit 501 responses instead of placeholder success.
- Admin service calls now target supported function routes for metrics and user activation/suspension: [adminService.ts](../services/adminService.ts).
- Admin screens show request errors and unavailable metrics rather than remaining in placeholder/loading states: [analytics.tsx](../app/admin/analytics.tsx), [control-center.tsx](../app/admin/control-center.tsx).

### Realtime and driver location

- The typing listener is installed before subscription; cleanup no longer unsubscribes a shared channel. [typingIndicatorService.ts](../services/typingIndicatorService.ts)
- Driver location writes resolve the Firebase identity to the internal user UUID and restrict writes to drivers. [locationService.ts](../services/locationService.ts)
- Firebase ID tokens are still not a Supabase Realtime identity. The app does not contain a service-role or signing secret; a server-validated Realtime identity path remains outstanding.

### Payments and stored payment methods

- Payment-method creation and raw bank-number updates fail explicitly rather than sending or storing raw account details. [paymentService.ts](../services/paymentService.ts), [profileService.ts](../services/profileService.ts), and [account/index.ts](../supabase/functions/account/index.ts).
- Card/bank entry screens now explain that secure setup is unavailable. The payment-method list uses the API rather than generated demo entries: [add-payment-method.tsx](../app/payment/add-payment-method.tsx), [add-method.tsx](../app/payment/add-method.tsx), [add-bank-details.tsx](../app/payment/add-bank-details.tsx), [payment-methods.tsx](../app/profile/payment-methods.tsx).
- `payment-process` remains an explicit 503 stub. Existing payment-method rows were not changed and no live or sandbox charge was attempted.

### Tests added or updated

- Added [adminService.test.ts](../services/__tests__/adminService.test.ts), [cartService.test.ts](../services/__tests__/cartService.test.ts), [functionPath.test.ts](../services/__tests__/functionPath.test.ts), and [paymentService.test.ts](../services/__tests__/paymentService.test.ts).
- Expanded [typingIndicatorService.test.ts](../services/__tests__/typingIndicatorService.test.ts).

## Deployment and verification

Deployed with Supabase CLI to the linked project. The currently active versions reported by the CLI are:

| Function | Version |
|---|---:|
| `account` | 2 |
| `admin` | 3 |
| `analytics` | 1 |
| `catalog` | 2 |
| `kyc` | 2 |
| `transactions` | 2 |

These functions have Supabase gateway JWT verification disabled because their handlers validate Firebase identity themselves where authentication is required. The unauthenticated probes confirmed those guards return HTTP 401 for account, KYC, transactions, admin, and analytics; the public catalog read returned HTTP 200.

Validation completed:

- Targeted Jest: 8 suites, 19 tests passed.
- TypeScript typecheck passed.
- `git diff --check` passed.
- The Android app opened on the emulator, but only the unauthenticated landing state was checked.

No authenticated API smoke test was possible without an approved Firebase test identity. [Supabase Functions dashboard](https://supabase.com/dashboard/project/lkfprjjlqmtpamukoatl/functions)

The migration [20261128000000_add_profile_bio.sql](../supabase/migrations/20261128000000_add_profile_bio.sql) was part of the earlier profile fix and was reported as applied to the linked database then. It was not applied or re-run during this function deployment; confirm migration history before attempting it again.

## Next priorities

1. **Run authenticated sandbox smoke tests.** Use a designated Firebase test user, and an admin test user for admin routes. Verify account reads/writes, catalog access, KYC status/documents, transaction history, and admin metrics/review in the intended environment. Avoid real payment operations.
2. **Resolve Supabase Realtime authentication.** Implement a server-validated Supabase-compatible identity and retain user-scoped RLS; never put service-role or signing secrets in the app.
3. **Implement payment processing safely.** Review the existing deployed Paystack-related function contracts and sandbox configuration first. Use provider tokens/references, test only with sandbox credentials, and keep `payment-process` unavailable until verification is complete.
4. **Secure push notifications before deployment.** The local `send-push-notification` handler currently accepts an arbitrary recipient without authenticating the caller, so it was deliberately not deployed. Add caller/recipient authorization or a separate trusted server-to-server path and test it first.
5. **Resolve remaining API gaps.** The active commodity screen uses `merchantService` and the `catalog` Edge Function. Browse categories are now derived from real product category values; merchant entry options include the category values already used by the catalog. No separate category table is used. Moderation, escrow, and admin analytics/reporting should remain explicit errors until their backing workflows are defined.

## Minor follow-ups

- Add Edge Function-level tests for auth failures, path parsing, and supported/unsupported route contracts.
- Review stale, unused API endpoint constants and service modules so they cannot be mistaken for live routes.
- Re-test the payment-method screens and masked-method list on the emulator after sign-in.
- Monitor deployed function logs during authenticated sandbox checks; investigate any schema or storage-bucket errors before enabling dependent UI.

## Scope notes

- The deployment did not include `send-push-notification`, `payment-process`, or any database migration.
- Existing stored payment-method rows were preserved.
- The pre-existing `.idea/workspace.xml` worktree change is unrelated to these API fixes and is not documented as an application change.
