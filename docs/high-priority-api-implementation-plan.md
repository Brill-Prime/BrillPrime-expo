# High-Priority API Implementation Plan

## Objective

Deliver the high-priority API capabilities identified in
[`missing-api-endpoints-analysis.md`](./missing-api-endpoints-analysis.md) without
regressing existing app flows. The scope covers authentication, order tracking
and management, transaction history, notifications, KYC, communication, and
admin user management.

This is an implementation plan, not a claim that all listed endpoints are
currently missing. The existing analysis is dated October 2025, and the app
already contains domain services and Supabase Edge Functions in several of
these areas. Verify each route and behavior against the current backend before
adding or replacing anything.

## Current implementation context

- The client is an Expo / React Native app.
- API routes are centralized in `services/apiEndpoints.ts` and requests are
  handled through `services/api.ts`.
- Domain behavior is organized in service modules such as `authService`,
  `orderService`, `transactionService`, `notificationService`,
  `communicationService`, `kycService`, and `adminService`.
- The backend includes Supabase Edge Functions for account, admin, KYC,
  transactions, and other domains; Supabase Realtime is already used for some
  order and communication flows.
- Jest tests exist under `services/__tests__`.

These are existing patterns to extend. Avoid introducing parallel clients,
duplicated services, new styling systems, or alternate auth/session behavior.

## Scope and first decision gate

The analysis labels 47 endpoints as high priority, but its category totals,
endpoint tables, and priority labels do not consistently reconcile. Several
routes are described as “needs verification,” and some features already have
client services or backend functions. Therefore:

1. Reconcile the 47-item scope into an explicit endpoint register before
   implementation. Record method, route, owning service/function, auth and role
   requirements, current behavior, and test evidence.
2. Verify whether each endpoint is implemented, partially implemented, absent,
   or intentionally represented by a different route or Supabase operation.
3. Keep the 47-item target visible in the register; do not silently broaden
   scope to the 98 endpoints in the source analysis.
4. Treat the register—not the stale analysis—as the execution checklist after
   review of the existing code and backend.

The order/cart/payment APIs marked critical in the source analysis are
dependencies for reliable order and transaction experiences. Include only the
minimum dependency work needed for the high-priority scope, and track any
additional critical work separately rather than folding it into this scope.

## Implementation principles

- **Preserve working behavior:** capture existing request/response shapes and
  user journeys before changing them. Prefer additive, backward-compatible
  backend changes and keep current routes working during migration.
- **Reuse app conventions:** keep endpoint constants centralized, put network
  and persistence behavior in the existing domain service, and follow the
  current screen/component, navigation, loading, empty, and error-state
  patterns.
- **Keep responsibilities clear:** UI components call domain services; services
  own API/Supabase interactions and typed response mapping. Do not put backend
  logic in screens.
- **Enforce identity and roles on the server:** client-side route hiding is not
  authorization. Validate ownership, role, and resource state for every
  protected operation.
- **Make failures visible:** return and present actionable errors using
  repository conventions; do not substitute empty or success-shaped results
  for failed operations.
- **Ship incrementally:** limit each change to a domain slice, keep existing
  flows testable, and avoid unrelated refactors.

## Delivery sequence

### Phase 0 — Baseline and endpoint contract

**Work**

- Build the endpoint register described above from the analysis, endpoint
  constants, service calls, Supabase Functions, database policies, and current
  screens.
- Confirm route/method and payload compatibility, including mixed `/api` and
  `/functions/v1` paths and any direct Supabase queries or Realtime channels.
- Capture baseline behavior for signup/sign-in, order status and tracking,
  transactions, notifications, KYC submission, messaging, and admin user
  operations.
- Identify existing test coverage and add characterization tests for critical
  behavior before changing contracts.

**Exit criteria**

- The list has an explicit, reviewed 47-endpoint scope with duplicate routes
  and out-of-scope dependencies identified.
- Each item has a verified status and an owner on the client and backend.
- Existing supported user journeys and authorization rules are documented well
  enough to regression-test.

### Phase 1 — Authentication flows

**Work**

- Verify OTP verification/resend and password-reset verification/completion
  against the current Firebase-auth flow and backend account functions.
- Verify social provider login, token/session establishment, logout, and
  restored sessions on supported platforms.
- Map provider errors and verification states into the existing auth service
  response types and familiar sign-in/onboarding screens.
- Ensure one source of truth for the authenticated identity and token; do not
  introduce a second session store.

**Exit criteria**

- New and existing users can complete supported auth flows without changing
  current sign-in or registration behavior.
- Invalid, expired, throttled, and network-failure cases are handled explicitly.
- Authenticated requests and logout/session cleanup are covered by tests.

### Phase 2 — Orders, tracking, and transactions

**Work**

- Verify order detail, status update/cancellation, tracking, and summary
  operations against existing order services, Edge Functions, database
  subscriptions, and status mappings.
- Verify transaction history/detail/confirmation/refund behavior and its
  relationship to payment processing and order state.
- Preserve existing realtime tracking where it is already the supported
  mechanism; add polling or another transport only where the current contract
  requires it.
- Make status transitions, ownership checks, duplicate submissions, and
  payment/order consistency explicit in the API contract.
- Resolve only required cart/payment dependencies that block these journeys;
  document any larger critical-path work separately.

**Exit criteria**

- Consumers, merchants, and drivers see only authorized order/transaction
  data and valid state transitions.
- Refreshing or reconnecting does not duplicate actions or lose the latest
  order state.
- Order and transaction histories, details, and failure states are covered by
  service and integration tests.

### Phase 3 — Notifications

**Work**

- Verify mark-read, mark-all-read, unread count, device registration, and
  preferences against existing notification service and push setup.
- Confirm notification ownership and device-token lifecycle, including token
  replacement and sign-out.
- Preserve current notification presentation and navigation; use existing
  shared UI patterns for loading, empty, and failure states.

**Exit criteria**

- Read state and unread count remain consistent across refresh and devices.
- A user cannot read, delete, or manage another user's notifications/devices.
- Push-registration and notification action paths are covered by targeted tests.

### Phase 4 — KYC verification

**Work**

- Verify role-specific profile, personal/business/driver information,
  requirements, document upload, submission, and status endpoints against the
  existing KYC service and Edge Function.
- Confirm secure document storage, allowed file types/sizes, private access,
  and upload error/retry behavior before changing document handling.
- Preserve draft and submission states. Ensure the UI does not imply a
  verification decision before the backend confirms it.
- Coordinate admin review endpoints with the admin phase and define audit
  events for decisions.

**Exit criteria**

- Each supported role sees only applicable requirements and can resume an
  incomplete submission.
- Documents are private and accessible only to authorized users/reviewers.
- Submitted, pending, approved, and rejected states render consistently with
  useful next steps and rejection feedback.

### Phase 5 — Communication

**Work**

- Verify conversation list/create, message history/send, read state, deletion,
  user block/unblock, and call lifecycle routes against the existing
  communication service and Realtime channel.
- Define authorization for conversation membership and message/call
  participants; validate payload and attachment handling server-side.
- Preserve current message ordering, unread behavior, subscriptions, and
  unsubscribe/cleanup lifecycle.
- Treat voice/video call signaling as its own capability gate if the current
  platform/backend does not support a complete call flow; do not expose
  incomplete call controls.

**Exit criteria**

- Only conversation participants can read or send messages or signal calls.
- Reconnects do not create duplicate messages and subscriptions are cleaned up
  when the relevant screen/session closes.
- Messaging, read state, blocking, and supported call transitions have focused
  tests.

### Phase 6 — Admin user management

**Work**

- Verify filtered user listing, block/unblock/suspend, and related admin
  dashboard or KYC review dependencies.
- Enforce administrator authorization in backend functions and database
  policies; validate input and record auditable actor, target, action, and
  timestamp.
- Make destructive or privilege-affecting actions explicit in the UI with
  confirmation and clear success/failure feedback.
- Keep admin-only navigation and screens consistent with existing app
  components while ensuring backend authorization remains authoritative.

**Exit criteria**

- Non-admin requests are rejected server-side, including direct API calls.
- Admin actions are auditable, idempotent where appropriate, and have clear
  confirmation/error behavior.
- User filters, pagination, and state updates do not expose unauthorized data
  or disrupt existing admin views.

## Quality and regression gates

Apply these gates to each phase, not only at the end:

- **Contract tests:** route, HTTP method, request validation, response shape,
  authentication, authorization, and error cases.
- **Service tests:** focused Jest tests following existing `services/__tests__`
  patterns, including success, empty, and failure paths.
- **Integration checks:** verify database policies and Edge Function behavior
  for the changed operation; exercise affected end-to-end flows where the
  project has coverage.
- **UI checks:** verify loading, empty, success, and error states on the
  existing screen and navigation path; retain established spacing, typography,
  color, component, and platform conventions.
- **Regression checks:** run targeted tests for the changed services/screens,
  then `npm run typecheck` and the relevant wider test suite before merge.
- **Operational checks:** confirm logs are useful and contain no passwords,
  OTPs, access tokens, payment secrets, or KYC document contents.

Do not treat a non-404 response as proof that an endpoint works. Verify
authenticated behavior, authorization boundaries, expected state changes, and
the client-visible result.

## Rollout and change control

1. Deliver one phase at a time in small reviewable changes.
2. Keep existing API routes and response contracts compatible; if a contract
   must change, support both forms during transition and update all call sites
   in the same reviewed slice.
3. Use an existing feature-flag/configuration mechanism for any risky rollout
   only if one is already available; do not add a new flag system as part of
   this plan.
4. For each phase, document the verified endpoint register changes, tests run,
   known backend dependencies, and any route intentionally left unsupported.
5. Reconcile the final register and source analysis after implementation so
   counts and endpoint status no longer imply unverified coverage.

## Completion criteria

- All agreed items in the reviewed 47-endpoint register are implemented or
  explicitly marked as already working, intentionally unsupported, or blocked
  by an external dependency.
- Existing supported authentication, order, payment, notification, KYC,
  communication, and admin journeys still pass their regression checks.
- Protected operations enforce ownership and role requirements on the server.
- Client code follows the existing service, endpoint, navigation, component,
  and error-handling conventions without redundant implementations.
- Relevant tests and type checking pass, and the endpoint analysis is updated
  to reflect verified—not assumed—behavior.
