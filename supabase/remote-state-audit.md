# Supabase Remote State Audit

This is a read-only snapshot of the linked production project `brillpime_expo`
(`lkfprjjlqmtpamukoatl`). Catalog queries inspected schema metadata, RLS policy
metadata, effective table privileges, Storage configuration, Realtime publication
membership, and migration history. No application rows or secret values were
queried or recorded.

## Deployment status

- No database migrations or Storage changes from this audit have been applied.
- The proposed hardening migration is
  [`20261129000000_harden_live_rls_and_storage.sql`](./migrations/20261129000000_harden_live_rls_and_storage.sql).
  It passes a static PostgreSQL grammar parse. It has not been executed against
  a local Supabase database, so relation/column and runtime policy behavior
  still require validation before deployment.
- The remote `supabase_migrations.schema_migrations` ledger is empty. At
  inspection, the CLI reported the 13 pre-existing repository migrations as
  pending; this audit adds one separate draft migration, which is also not
  applied. Do not run a blanket `supabase db push`; reconcile each migration
  against the live schema.
- A generated database login credential was exposed in earlier CLI output.
  Rotation/invalidation has not been confirmed. The local `.env` was also found
  to contain a non-empty `EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY`; its value is
  intentionally not recorded. Do not apply production changes until both issues
  are resolved.

## Local remediation updates (not deployed)

- Driver order assignments, reads, updates, and Realtime filters now use the
  verified `public.users.id` value referenced by live `orders.driver_id`, while
  driver profile operations continue to use `drivers.id`.
- Conversation creation and participant resolution now use the verified
  `public.users.id` values stored in live conversation participant columns.
- The legacy geo migration's encoding, whitespace, trailing quote, delivery
  zone geometry column, and location-promotion parameter mismatch were
  corrected. The push notification trigger now uses `orders.user_id`.
- The hardening migration now includes user-scoped policies for device tokens,
  privacy settings, notifications, transactions, wallet reads, withdrawal
  reads, and KYC document reads, and removes known legacy public policies.
- The manual reconciliation draft now preflights its required live objects,
  creates the missing account, notification, KYC, admin, and analytics tables,
  adds the documented runtime columns/status values, and configures the missing
  private Storage buckets. It also recreates the missing delivery-zone,
  location-promotion, and clustered-heatmap RPCs with invoker security so
  table RLS remains in effect. These remain draft changes; they have not been
  applied to production.
- Static PostgreSQL grammar parsing passes for the modified migrations. The
  migration chain has not been executed against a local database, and no
  production migration was applied. A production push remains blocked because
  the remote ledger is empty, the pending history contains 14 migrations, and
  database credential rotation has not been confirmed.

## Public schema inventory

All 28 application tables below have RLS enabled and `FORCE ROW LEVEL SECURITY`
disabled. The extension-managed `spatial_ref_sys` table has RLS disabled.
`geography_columns` and `geometry_columns` are PostGIS-provided views.

Column names, PostgreSQL types, and `NOT NULL` flags were read from the live
catalog; defaults, constraints, indexes, and foreign keys are not reproduced
here.

| Table | Live columns |
|---|---|
| `addresses` | `id uuid NOT NULL`, `user_id uuid`, `label text`, `address_line1 text NOT NULL`, `address_line2 text`, `city text NOT NULL`, `state text NOT NULL`, `country text NOT NULL`, `postal_code text`, `location USER-DEFINED`, `is_default boolean`, `created_at timestamptz`, `updated_at timestamptz` |
| `cart_items` | `id uuid NOT NULL`, `user_id uuid`, `product_id uuid`, `quantity integer NOT NULL`, `created_at timestamptz`, `updated_at timestamptz` |
| `commodities` | `id uuid NOT NULL`, `merchant_id uuid`, `name text NOT NULL`, `description text`, `category text`, `unit text`, `price numeric NOT NULL`, `stock_quantity integer`, `image_url text`, `is_available boolean`, `created_at timestamptz`, `updated_at timestamptz` |
| `conversations` | `id uuid NOT NULL`, `order_id uuid`, `consumer_id uuid`, `merchant_id uuid`, `driver_id uuid`, `last_message text`, `last_message_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz` |
| `data_deletion_requests` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `email text NOT NULL`, `status text`, `requested_at timestamptz`, `processed_at timestamptz`, `notes text`, `created_at timestamptz`, `updated_at timestamptz` |
| `data_export_requests` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `email text NOT NULL`, `status text`, `download_url text`, `requested_at timestamptz`, `expires_at timestamptz`, `downloaded_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz` |
| `delivery_zones` | `id uuid NOT NULL`, `merchant_id uuid NOT NULL`, `name text NOT NULL`, `description text`, `geometry jsonb NOT NULL`, `delivery_fee numeric NOT NULL`, `min_order_amount numeric NOT NULL`, `max_delivery_time integer`, `is_active boolean NOT NULL`, `created_at timestamptz NOT NULL`, `updated_at timestamptz NOT NULL` |
| `driver_locations` | `id uuid NOT NULL`, `driver_id uuid NOT NULL`, `latitude numeric NOT NULL`, `longitude numeric NOT NULL`, `accuracy numeric`, `timestamp timestamptz NOT NULL`, `created_at timestamptz`, `updated_at timestamptz`, `is_active boolean` |
| `drivers` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `vehicle_type text`, `vehicle_number text`, `is_available boolean NOT NULL`, `is_verified boolean NOT NULL`, `created_at timestamptz NOT NULL`, `updated_at timestamptz NOT NULL` |
| `favorites` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `item_id uuid NOT NULL`, `item_type text NOT NULL`, `created_at timestamptz NOT NULL` |
| `kyc_documents` | `id uuid NOT NULL`, `user_id uuid`, `document_type text NOT NULL`, `document_url text NOT NULL`, `verification_status text`, `verified_at timestamptz`, `verified_by uuid`, `rejection_reason text`, `created_at timestamptz`, `updated_at timestamptz` |
| `merchants` | `id uuid NOT NULL`, `user_id uuid`, `business_name text NOT NULL`, `business_type text`, `location USER-DEFINED`, `address text`, `city text`, `state text`, `country text`, `operating_hours jsonb`, `rating numeric`, `total_reviews integer`, `is_verified boolean`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz`, `description text`, `latitude numeric`, `longitude numeric`, `category text` |
| `messages` | `id uuid NOT NULL`, `conversation_id uuid`, `sender_id uuid`, `message text NOT NULL`, `message_type text`, `read boolean`, `created_at timestamptz` |
| `notifications` | `id uuid NOT NULL`, `user_id uuid`, `title text NOT NULL`, `message text NOT NULL`, `type text NOT NULL`, `role text`, `read boolean`, `priority text`, `data jsonb`, `action text`, `created_at timestamptz` |
| `order_items` | `id uuid NOT NULL`, `order_id uuid`, `product_id uuid`, `quantity numeric NOT NULL`, `unit_price numeric NOT NULL`, `total_price numeric NOT NULL`, `created_at timestamptz` |
| `order_locations` | `id uuid NOT NULL`, `order_id uuid NOT NULL`, `location text NOT NULL`, `order_value numeric NOT NULL`, `created_at timestamptz NOT NULL`, `latitude numeric`, `longitude numeric`, `user_id uuid` |
| `orders` | `id uuid NOT NULL`, `user_id uuid`, `merchant_id uuid`, `status text NOT NULL`, `total_amount numeric NOT NULL`, `subtotal numeric NOT NULL`, `delivery_fee numeric`, `delivery_address text NOT NULL`, `delivery_type text`, `recipient_name text`, `recipient_phone text`, `payment_method text`, `payment_status text`, `notes text`, `estimated_delivery timestamptz`, `delivered_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz`, `driver_id uuid`, `delivery_latitude numeric`, `delivery_longitude numeric`, `service_fee numeric NOT NULL` |
| `payment_methods` | `id uuid NOT NULL`, `user_id uuid`, `type text NOT NULL`, `last_four text`, `card_brand text`, `bank_name text`, `account_number text`, `is_default boolean`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz` |
| `products` | `id uuid NOT NULL`, `merchant_id uuid`, `name text NOT NULL`, `description text`, `category text`, `unit text`, `price numeric NOT NULL`, `stock_quantity integer`, `image_url text`, `is_available boolean`, `created_at timestamptz`, `updated_at timestamptz` |
| `promotions` | `id uuid NOT NULL`, `merchant_id uuid`, `title text NOT NULL`, `description text`, `discount_type text NOT NULL`, `discount_value numeric NOT NULL`, `min_order_value numeric`, `max_discount numeric`, `location_lat numeric`, `location_lng numeric`, `radius_km numeric`, `start_date timestamptz NOT NULL`, `end_date timestamptz NOT NULL`, `is_active boolean`, `created_at timestamptz NOT NULL`, `updated_at timestamptz NOT NULL` |
| `review_responses` | `id uuid NOT NULL`, `review_id uuid NOT NULL`, `merchant_id uuid NOT NULL`, `response text NOT NULL`, `created_at timestamptz`, `updated_at timestamptz` |
| `review_votes` | `id uuid NOT NULL`, `review_id uuid NOT NULL`, `user_id uuid NOT NULL`, `helpful boolean NOT NULL`, `created_at timestamptz` |
| `reviews` | `id uuid NOT NULL`, `order_id uuid`, `merchant_id uuid`, `user_id uuid`, `rating integer NOT NULL`, `comment text`, `created_at timestamptz` |
| `spatial_ref_sys` | `srid integer NOT NULL`, `auth_name varchar`, `auth_srid integer`, `srtext varchar`, `proj4text varchar` |
| `transactions` | `id uuid NOT NULL`, `user_id uuid`, `order_id uuid`, `amount numeric NOT NULL`, `type text NOT NULL`, `status text NOT NULL`, `payment_method text`, `metadata jsonb`, `created_at timestamptz`, `updated_at timestamptz` |
| `user_privacy_settings` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `data_collection boolean`, `analytics boolean`, `marketing_emails boolean`, `location_tracking boolean`, `profile_visibility boolean`, `activity_status boolean`, `order_history boolean`, `share_with_partners boolean`, `created_at timestamptz`, `updated_at timestamptz` |
| `users` | `id uuid NOT NULL`, `firebase_uid text NOT NULL`, `email text NOT NULL`, `full_name text`, `role text NOT NULL`, `phone_number text`, `profile_image_url text`, `is_verified boolean`, `is_active boolean`, `created_at timestamptz`, `updated_at timestamptz`, `date_of_birth date`, `gender text`, `bio text` |
| `wallet_balances` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `balance numeric NOT NULL`, `currency text NOT NULL`, `created_at timestamptz`, `updated_at timestamptz` |
| `withdrawal_requests` | `id uuid NOT NULL`, `user_id uuid NOT NULL`, `amount numeric NOT NULL`, `currency text NOT NULL`, `status text NOT NULL`, `method text`, `metadata jsonb`, `created_at timestamptz`, `updated_at timestamptz` |

### Existing public-table policy inventory

Policy names and commands observed remotely (tables with no policy are marked
`none`):

- `addresses`: `addresses_insert_own` (INSERT), `addresses_select_own` (SELECT), `addresses_update_own` (UPDATE)
- `cart_items`: `Users can delete their own cart items` (DELETE), `Users can insert their own cart items` (INSERT), `Users can update their own cart items` (UPDATE), `Users can view their own cart items` (SELECT)
- `commodities`: `commodities_insert_own` (INSERT), `commodities_select_public` (SELECT), `commodities_update_own` (UPDATE)
- `conversations`: `conversations_select_own` (SELECT), `conversations_update_own` (UPDATE)
- `data_deletion_requests`: `Users can create deletion requests` (INSERT), `Users can view their own deletion requests` (SELECT)
- `data_export_requests`: `Users can create export requests` (INSERT), `Users can view their own export requests` (SELECT)
- `delivery_zones`: `delivery_zones_insert_own` (INSERT), `delivery_zones_select_public` (SELECT), `delivery_zones_update_own` (UPDATE)
- `driver_locations`: `driver_locations_insert_own` (INSERT), `driver_locations_select_public` (SELECT), `driver_locations_update_own` (UPDATE)
- `drivers`: `drivers_insert_self` (INSERT), `drivers_select_public` (SELECT), `drivers_update_self` (UPDATE)
- `favorites`: none
- `kyc_documents`: `kyc_documents_insert_own` (INSERT), `kyc_documents_select_admin_or_own` (SELECT), `kyc_documents_update_admin_only` (UPDATE)
- `merchants`: `merchants_insert_own` (INSERT), `merchants_select_public` (SELECT), `merchants_update_own` (UPDATE)
- `messages`: `messages_insert_own` (INSERT), `messages_select_own` (SELECT)
- `notifications`: `notifications_insert_own` (INSERT), `notifications_select_own` (SELECT), `notifications_update_own` (UPDATE)
- `order_items`: `order_items_insert_restrict` (INSERT), `order_items_select_own` (SELECT), `order_items_update_restrict` (UPDATE)
- `order_locations`: `order_locations_insert_own` (INSERT), `order_locations_select_public` (SELECT)
- `orders`: `orders_insert_own` (INSERT), `orders_select_own` (SELECT), `orders_update_own` (UPDATE)
- `payment_methods`: `payment_methods_insert_own` (INSERT), `payment_methods_select_own` (SELECT), `payment_methods_update_own` (UPDATE)
- `products`: `products_insert_own` (INSERT), `products_merchant_manage` (ALL), `products_public_select` (SELECT), `products_select_public` (SELECT), `products_update_own` (UPDATE)
- `promotions`: `promotions_merchant_manage_own` (ALL), `promotions_public_read_active` (SELECT)
- `review_responses`: `review_responses_merchant_insert` (INSERT), `review_responses_merchant_update` (UPDATE), `review_responses_public_select` (SELECT)
- `review_votes`: `review_votes_auth_insert` (INSERT), `review_votes_auth_update` (UPDATE), `review_votes_public_select` (SELECT)
- `reviews`: `reviews_insert_own` (INSERT), `reviews_select_public` (SELECT)
- `transactions`: `transactions_insert_own` (INSERT), `transactions_select_own` (SELECT)
- `user_privacy_settings`: `Users can insert their own privacy settings` (INSERT), `Users can update their own privacy settings` (UPDATE), `Users can view their own privacy settings` (SELECT)
- `users`: `users_insert_self` (INSERT), `users_select_own` (SELECT), `users_update_own` (UPDATE)
- `wallet_balances`: `wallet_balances_system_insert` (INSERT), `wallet_balances_user_update` (UPDATE), `wallet_balances_user_view` (SELECT)
- `withdrawal_requests`: `withdrawal_requests_user_insert` (INSERT), `withdrawal_requests_user_select` (SELECT), `withdrawal_requests_user_update` (UPDATE)

The Firebase ID token's `sub` is mapped to an internal `public.users.id` by
`app_private.current_user_profile_id()`. It is SECURITY DEFINER with an empty
`search_path`; policies must use this mapping rather than assume Firebase IDs
are Supabase Auth UUIDs.

### Effective table privileges

`has_table_privilege` confirmed that `anon`, `authenticated`, and `service_role`
effectively have SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, and
TRIGGER on every public table above except `favorites`, which has no effective
table privileges. These privileges are inherited through PostgreSQL `PUBLIC`,
not direct role grants. RLS filters rows for row-level operations, but does not
protect against `TRUNCATE`; overly broad privileges must be removed from
`PUBLIC`, `anon`, and `authenticated`, then required privileges granted back.
The trusted `service_role` must retain its backend privileges explicitly after
the public grants are removed. Revoking only from `anon` would not fix this.
The only observed column-level grants to these roles are 19 PUBLIC SELECT
grants on PostGIS metadata columns; no application-table column grants were
found.

## Storage configuration

| Bucket | Public | Max size | MIME allowlist |
|---|---:|---:|---|
| `BRILLPRIME_SUPABASE_STORAGE_BUCKET` | yes | none | none |
| `product-images` | yes | 5 MiB | JPEG, PNG, JPG, WebP |
| `profile-images` | yes | none | none |

The `attachments` and `kyc-documents` buckets do not exist remotely, although
the application and existing policies refer to them.

The 23 live `storage.objects` policies are:

- Public reads: `Anyone can view attachments`, `Anyone can view product images`, `Anyone can view profile images`.
- Bucket-scoped uploads: `Authenticated users can upload KYC documents`, `Authenticated users can upload attachments`, `Authenticated users can upload product images`, `Authenticated users can upload profile images`.
- Owner operations: `Users can delete their own KYC documents`, `Users can delete their own attachments`, `Users can delete their own product images`, `Users can delete their own profile images`, `Users can update their own attachments`, `Users can update their own product images`, `Users can update their own profile images`, `Users can view their own KYC documents`.
- Duplicate product-image policies: `storage_product_images_delete`, `storage_product_images_insert`, `storage_product_images_read`, `storage_product_images_update`.
- Duplicate profile-image policies: `storage_profile_images_delete`, `storage_profile_images_insert`, `storage_profile_images_read`, `storage_profile_images_update`.

The bucket-scoped upload policies do not bind the object path to a user or
resource. Duplicate product/profile-image policies allow any authenticated
caller to modify objects in those buckets. The hardening draft replaces these
with path/participant or owner checks and makes chat/KYC buckets private.

## Realtime publication

The `supabase_realtime` publication contains these 20 public tables:

`cart_items`, `conversations`, `data_deletion_requests`, `data_export_requests`,
`delivery_zones`, `driver_locations`, `drivers`, `merchants`, `messages`,
`notifications`, `order_items`, `order_locations`, `orders`, `products`,
`review_responses`, `review_votes`, `user_privacy_settings`, `users`,
`wallet_balances`, and `withdrawal_requests`.

Publication membership is present; it does not prove that Firebase-authenticated
subscriptions work correctly. An authenticated Realtime smoke test remains
unverified.

## Schema drift relevant to the application

- `messages.attachments` is absent remotely but used by chat code. The draft adds
  it as JSONB and stores private object paths resolved to signed URLs.
- `driver_locations.heading`, `speed`, and `is_moving` are absent remotely but
  read/written by the app. The draft adds these columns.
- `drivers.rating`, `total_deliveries`, and `vehicle_plate` are absent remotely
  but selected by app code. The manual reconciliation draft adds these fields
  and the other driver runtime columns used by the app.
- `kyc_documents.back_document_url` and
  `user_privacy_settings.allow_notifications` are absent remotely but referenced
  by Edge Function code. The manual reconciliation draft adds these fields.
- `device_tokens` and `scheduled_notifications` are absent remotely but used by
  notification service code. The manual reconciliation draft creates both with
  user-scoped access for token management and scheduled-notification reads and
  cancellations.
- The `products` and `commodities` tables have similar schemas; current catalog
  client code writes to `products`.

## Unresolved security findings

- Broad effective DML grants through `PUBLIC` exist across the public schema.
- The same inherited grants include `TRUNCATE`, `REFERENCES`, and `TRIGGER`,
  which are not constrained by RLS; in particular, `TRUNCATE` can bypass row
  policies entirely.
- Owner-only update policies on `users`, `merchants`, `drivers`, and `orders`
  do not restrict editable columns. The only observed account-table triggers
  update timestamps, so those policies allow self-editing role/verification
  flags and sensitive order fields.
- Client policies permit transaction creation, wallet balance mutation, and
  withdrawal state mutation.
- Driver records and precise driver locations are publicly readable.
- Message insert policy checks conversation participation but does not bind
  `sender_id` to the current user's profile.
- Storage upload and duplicate policies are not path-restricted; public buckets
  have incomplete size/MIME constraints.
- A non-empty service-role key was previously found under an Expo-public
  environment variable; its local `.env` entry was removed, but CI/EAS copies
  were not verified. A generated database credential still requires confirmed
  rotation. No values are stored here.

These are observed remote findings, not claims that the draft migration has
fixed them. Production remains unchanged pending validation and credential
remediation.
