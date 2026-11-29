# BrillPrime

BrillPrime is a cross-platform marketplace and delivery application built with Expo and React Native. It brings together consumer, merchant, driver, and administrative workflows, including commodity discovery, carts and orders, merchant operations, delivery tracking, profiles, KYC, notifications, and messaging.

The client runs on Android, iOS, and web. Authentication is provided by Firebase; Supabase provides the PostgreSQL data layer, Edge Functions, Storage, and Realtime features.

> **Implementation status:** The app and backend are still under active integration. A screen or route in the client does not guarantee that its backend flow is deployed or production-ready. Payment processing is intentionally unavailable (the `payment-process` handler returns HTTP 503), push notification sending is not deployed, and some older `/api/*` service routes are not implemented by the Supabase backend. See [API reliability status](docs/api-reliability-status.md) before relying on an endpoint.

## What the app includes

- **Consumers:** browse commodities, manage a cart, place and track orders, and manage account details.
- **Merchants:** manage catalog and store information, review orders, and access customer and analytics screens.
- **Drivers:** view delivery workflows and location-aware order tracking.
- **Shared workflows:** Firebase sign-in, role onboarding, profile/KYC, notifications, messaging, maps, and administrative screens.

These are the app's client-side areas; backend availability varies by workflow.

## Technology

- Expo SDK 54, React Native, TypeScript, and Expo Router
- Firebase Authentication for user identity
- Supabase PostgreSQL, Row Level Security (RLS), Edge Functions, Storage, and Realtime
- Jest and React Native Testing Library
- GitHub Actions for lint, typecheck, tests, platform exports/builds, dependency auditing, and CodeQL

## Prerequisites

- Node.js 20 (the CI workflows use Node 20)
- npm
- A Firebase project and a Supabase project for authenticated, live backend use
- Android Studio and an Android SDK to build/run the native Android app
- macOS with Xcode to build/run the native iOS app
- Docker Desktop if running the local Supabase stack

Some native modules may not work in Expo Go. Use a development build when a feature requires native code.

## Local setup

1. Clone the repository and enter its root directory.
2. Install the lockfile-pinned dependencies:

   ```sh
   npm ci
   ```

3. Create a local environment file:

   ```sh
   cp .env.example .env
   ```

   In PowerShell, use `Copy-Item .env.example .env`. Fill in the client configuration described in [Environment variables](#environment-variables), using the names in [`.env.example`](.env.example). `.env` is ignored by Git.

4. Start the Expo development server:

   ```sh
   npx expo start
   ```

   Use the terminal shortcuts to open web (`w`) or a connected Android device/emulator (`a`). For the web app, `npm run web` starts the project's web launcher on port 5000.

### Native development

```sh
npm run android
npm run ios
```

`npm run android` requires a configured Android SDK and device/emulator. `npm run ios` requires macOS and Xcode. These commands create/run native development builds; they are not substitutes for the CI platform export and simulator/debug build checks.

## Environment variables

The Expo app reads `.env` when evaluating `app.config.js`. Variables prefixed with `EXPO_PUBLIC_` are bundled into the client and must be treated as public configuration, **not secrets**.

### Client configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Yes for backend access | Supabase project URL; used as the API base URL. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Yes for backend access | Supabase publishable/anon key sent by the client. Keep RLS enabled; this key is not a service-role key. |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase client configuration. |
| `EXPO_PUBLIC_FIREBASE_DATABASE_URL` | Optional | Firebase Realtime Database configuration, if used by the selected project. |
| `EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID` | Optional | Firebase Analytics configuration. |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | Optional | Maps and Places features on supported platforms. Restrict the key to the appropriate app/platform. |
| `GOOGLE_MAPS_API_KEY` | Optional fallback | Expo config fallback for the Google Maps key; prefer the `EXPO_PUBLIC_` name for client builds. |
| `EXPO_PUBLIC_API_TIMEOUT` | Optional | API request timeout in milliseconds; defaults to `30000`. |
| `EXPO_PUBLIC_MAX_RETRIES` | Optional | Configured retry count for retryable requests; defaults to `3`. The shared API client caps retries at two and only retries safe GET/HEAD requests. |
| `EXPO_PUBLIC_CACHE_TIMEOUT` | Optional | Cache timeout in milliseconds; defaults to `300000`. |
| `EXPO_PUBLIC_ENABLE_ANALYTICS` | Optional | Sets the analytics configuration flag; behavior depends on an integration consuming it. |
| `EXPO_PUBLIC_ENABLE_CRASH_REPORTING` | Optional | Sets the crash-reporting configuration flag; behavior depends on an integration consuming it. |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional | Exposed as configuration for a Sentry integration; setting it alone does not configure or enable Sentry. |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Optional | Exposed in Expo config for compatibility; the current shared API client reads `EXPO_PUBLIC_SUPABASE_ANON_KEY`. |
| `EXPO_PUBLIC_DEBUG_MODE` | Template only | Present in `.env.example`; no current runtime consumer was identified, so setting it has no documented effect. |

Firebase's client configuration values identify the Firebase app; they do not replace server-side authorization. Missing required Firebase values disable Firebase initialization, and missing Supabase values disable backend requests.

### Backend-only configuration

Set these in the Supabase Edge Function environment/secrets or an isolated local backend environment, **never as `EXPO_PUBLIC_` variables**:

| Variable | Used for |
| --- | --- |
| `SUPABASE_URL` | Supabase URL used by Edge Functions and backend scripts. |
| `SUPABASE_ANON_KEY` | Anon key used by selected Edge Functions. |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server-side Supabase operations. Never expose it to the app or commit it. |
| `FIREBASE_PROJECT_ID` | Validates Firebase ID tokens in protected Edge Function routes. |
| `SUPABASE_SERVICE_KEY` | Legacy name expected by `scripts/seed-via-api.ts`; keep it server-side and use only with a disposable development database. |

The seeding script upserts demo users and marketplace records. It is not part of the normal app startup or test workflow; verify the target project before running it.

## API and backend

### Request model

The app's API base URL is `EXPO_PUBLIC_SUPABASE_URL`. Supabase Edge Function routes use:

```text
{EXPO_PUBLIC_SUPABASE_URL}/functions/v1/{function-name}[/{route}]
```

The shared `apiClient` sends JSON headers and the Supabase anon key. When a Firebase user is signed in, it obtains a Firebase ID token and sends it as a Bearer token. Protected Edge Function handlers validate that token against the configured Firebase project. Do not send a Supabase service-role key from the client.

The following examples use Bash syntax (including Git Bash on Windows). Set these to values for a development or test project; `.env` is not automatically loaded into your terminal's environment:

```sh
SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
FIREBASE_ID_TOKEN="A_SHORT_LIVED_TOKEN_FROM_AN_AUTHORIZED_TEST_ACCOUNT"
```

Example public catalog request:

```sh
curl --fail-with-body \
  "$SUPABASE_URL/functions/v1/catalog/merchants" \
  -H "apikey: $SUPABASE_ANON_KEY"
```

Example authenticated account request:

```sh
curl --fail-with-body \
  "$SUPABASE_URL/functions/v1/account/addresses" \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN"
```

The Firebase token in these examples is a short-lived ID token from an authorized test account. Function response bodies are route-specific; the client API wrapper normalizes results into a `success`/`data`/`error` shape for service callers.

### Edge Function source

Function handlers are under [`supabase/functions/`](supabase/functions/). The source includes:

| Area | Function names |
| --- | --- |
| Account and identity | `account`, `profile`, `user-sync` |
| Catalog and discovery | `catalog`, `merchants-nearby`, `delivery-zone`, `favorites`, `geofence-promotions`, `heatmap-data` |
| Cart and orders | `cart-get`, `cart-add`, `cart-update`, `cart-delete`, `create-order` |
| KYC, transactions, analytics, administration | `kyc`, `transactions`, `analytics`, `admin` |
| Other | `payment-process`, `send-push-notification` |

Representative integrated routes include:

- `GET /functions/v1/catalog/merchants`
- `GET /functions/v1/catalog/merchants/{merchantId}/commodities`
- Authenticated account, notification-preference, and transaction routes under `/functions/v1/account/*` and `/functions/v1/transactions`
- KYC status and document workflows under `/functions/v1/kyc/*`

Consult the corresponding handler and service for supported methods, payloads, and authorization requirements. A function directory in source does **not** prove that the function is deployed to a particular Supabase project.

### Known limitations and route inventory

- `payment-process` is an explicit stub that returns HTTP 503; no payment is processed.
- `send-push-notification` is present in source but is not deployed pending caller/recipient authorization.
- Some admin workflows are intentionally unsupported and return explicit errors rather than placeholder success.
- Several older `/api/*` entries in [`services/apiEndpoints.ts`](services/apiEndpoints.ts) and [`docs/api-endpoints-catalog.json`](docs/api-endpoints-catalog.json) are historical/inventory entries, not proof of working routes. The JSON catalog contains an older API host and should not be used as the current base URL.
- For the latest known implementation/deployment caveats, see [API reliability status](docs/api-reliability-status.md). Verify the target project's deployed functions and migrations before integration testing.

## Architecture and decisions

```mermaid
flowchart LR
  App["Expo Router app<br/>Android · iOS · Web"]
  Services["Service layer<br/>services/"]
  Auth["Firebase Authentication<br/>Firebase ID token"]
  SupabaseClient["Supabase client<br/>RLS · Storage · Realtime"]
  Functions["Supabase Edge Functions<br/>Firebase token verification"]
  Database[("Supabase PostgreSQL")]

  App --> Services
  App --> Auth
  Services --> SupabaseClient
  Services --> Functions
  Auth -->|"ID token"| Functions
  Auth -->|"ID token where configured"| SupabaseClient
  SupabaseClient --> Database
  Functions --> Database
```

- **Cross-platform UI:** Expo Router maps files under `app/` to routes and allows platform-specific implementations where needed.
- **Identity and data are separate:** Firebase Auth is the client identity provider; Supabase is the primary application data/backend platform. Protected Edge Function routes verify Firebase ID tokens using `FIREBASE_PROJECT_ID`.
- **Keep privileged logic server-side:** service-role credentials belong only in server environments. Client-facing data access must rely on RLS and the anon/publishable key.
- **Use service modules:** API and domain logic is organized under `services/`; shared networking and authentication behavior is centralized in `services/api.ts`.
- **Use Realtime for live views:** order, driver-location, and notification experiences use Supabase Realtime where implemented. Firebase tokens and Supabase Realtime authorization still require validation against the target project's policies.
- **Backend is serverless:** this repository does not require a separate always-on Express API; custom backend endpoints are Supabase Edge Functions and Supabase client operations.

## Local Supabase development (optional)

The project includes Supabase configuration and migrations. With Docker installed:

```sh
npx supabase start
npx supabase status
npx supabase functions serve
```

`npx supabase db reset` resets the **local** database, reapplies migrations, and runs configured seed SQL. Do not run reset against a production database. Ensure the app's Supabase URL is reachable from the selected simulator/device before pointing the client at a local stack.

## Tests, builds, and CI

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm test -- --runInBand
npm run security:audit
npx expo export --platform all --output-dir dist
```

`test:unit` covers service tests. `test:integration` covers component/screen tests; those tests mock external service boundaries and are not live backend smoke tests. The dependency audit fails CI on critical production advisories; lower-severity findings remain visible in its output. GitHub Actions also runs Android debug and iOS simulator builds, plus CodeQL analysis. See [CI](.github/workflows/ci.yml) and [CodeQL](.github/workflows/codeql.yml).

## Repository map

| Path | Contents |
| --- | --- |
| `app/` | Expo Router screens and role-based workflows |
| `components/`, `contexts/`, `hooks/` | Shared UI, application state, and hooks |
| `services/` | API client and domain services |
| `config/` | Firebase, Supabase, and environment configuration |
| `supabase/functions/` | Supabase Edge Function source |
| `supabase/migrations/` | Database migrations |
| `docs/` | Architecture, API status, testing, and implementation notes |

Additional documentation is indexed in [`docs/README.md`](docs/README.md).
