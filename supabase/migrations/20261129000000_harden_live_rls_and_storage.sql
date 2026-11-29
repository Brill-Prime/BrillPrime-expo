BEGIN;

-- Manual execution does not register migration history. Reconcile
-- supabase_migrations.schema_migrations before using `supabase db push`.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'public.addresses', 'public.cart_items', 'public.commodities',
      'public.conversations', 'public.data_deletion_requests',
      'public.data_export_requests', 'public.delivery_zones',
      'public.driver_locations', 'public.drivers', 'public.favorites',
      'public.kyc_documents', 'public.merchants', 'public.messages',
      'public.notifications', 'public.order_items', 'public.order_locations',
      'public.orders', 'public.payment_methods', 'public.products',
      'public.promotions', 'public.review_responses', 'public.review_votes',
      'public.reviews', 'public.transactions', 'public.user_privacy_settings',
      'public.users', 'public.wallet_balances', 'public.withdrawal_requests'
    ]) AS required(table_name)
    WHERE to_regclass(required.table_name) IS NULL
  ) THEN
    RAISE EXCEPTION 'Required application tables are missing; this script does not match the audited schema';
  END IF;

  IF to_regclass('storage.objects') IS NULL
     OR to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'Supabase Storage is not installed in this database';
  END IF;

  IF to_regprocedure('app_private.current_user_profile_id()') IS NULL THEN
    RAISE EXCEPTION 'Required Firebase-to-profile mapping function is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'postgis'
  ) THEN
    RAISE EXCEPTION 'Required PostGIS extension is missing';
  END IF;
END;
$preflight$;

CREATE TABLE IF NOT EXISTS public.account_settings (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  notifications BOOLEAN NOT NULL DEFAULT TRUE,
  location_services BOOLEAN NOT NULL DEFAULT TRUE,
  email_updates BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, platform)
);

CREATE TABLE IF NOT EXISTS public.scheduled_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'cancelled')),
  type TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.kyc_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  personal_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  driver_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'incomplete'
    CHECK (status IN ('incomplete', 'pending', 'verified', 'rejected')),
  submitted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_role_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('merchant', 'driver')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  registration_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES public.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS delivery_radius_km NUMERIC,
  ADD COLUMN IF NOT EXISTS minimum_order NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS accepts_orders BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS vehicle_type TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_model TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_plate TEXT,
  ADD COLUMN IF NOT EXISTS license_number TEXT,
  ADD COLUMN IF NOT EXISTS license_expiry DATE,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS rating NUMERIC(2, 1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_deliveries INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS driver_id UUID REFERENCES public.users(id),
  ADD COLUMN IF NOT EXISTS service_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE public.kyc_documents
  ADD COLUMN IF NOT EXISTS back_document_url TEXT,
  ADD COLUMN IF NOT EXISTS document_number_last4 TEXT,
  ADD COLUMN IF NOT EXISTS expiry_date DATE;
ALTER TABLE public.user_privacy_settings
  ADD COLUMN IF NOT EXISTS allow_notifications BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS device_tokens_user_id_idx
  ON public.device_tokens (user_id);
CREATE INDEX IF NOT EXISTS drivers_user_id_idx
  ON public.drivers (user_id);
CREATE INDEX IF NOT EXISTS drivers_availability_idx
  ON public.drivers (is_available, is_verified);
CREATE INDEX IF NOT EXISTS orders_driver_id_idx
  ON public.orders (driver_id);
CREATE INDEX IF NOT EXISTS scheduled_notifications_user_time_idx
  ON public.scheduled_notifications (user_id, scheduled_at);
CREATE INDEX IF NOT EXISTS analytics_events_user_occurred_idx
  ON public.analytics_events (user_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION public.is_within_delivery_zone(
  p_lat NUMERIC,
  p_lng NUMERIC,
  p_merchant_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = public, extensions, pg_temp
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.delivery_zones AS zone
    WHERE zone.is_active = TRUE
      AND (p_merchant_id IS NULL OR zone.merchant_id = p_merchant_id)
      AND ST_Contains(
        ST_SetSRID(
          ST_GeomFromGeoJSON(
            CASE jsonb_typeof(zone.geometry)
              WHEN 'string' THEN zone.geometry #>> '{}'
              ELSE zone.geometry::TEXT
            END
          )::geometry,
          4326
        ),
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.get_location_promotions(
  p_lat NUMERIC,
  p_lng NUMERIC,
  p_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  discount_type TEXT,
  discount_value NUMERIC,
  min_order_value NUMERIC,
  max_discount NUMERIC,
  distance_km NUMERIC
)
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = public, extensions, pg_temp
AS $function$
  WITH candidates AS (
    SELECT
      promo.id,
      promo.title,
      promo.description,
      promo.discount_type,
      promo.discount_value,
      promo.min_order_value,
      promo.max_discount,
      promo.radius_km,
      ST_Distance(
        ST_SetSRID(ST_MakePoint(promo.location_lng, promo.location_lat), 4326)::geography,
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
      ) / 1000 AS distance_km
    FROM public.promotions AS promo
    WHERE promo.is_active = TRUE
      AND promo.start_date <= NOW()
      AND promo.end_date >= NOW()
      AND promo.location_lat IS NOT NULL
      AND promo.location_lng IS NOT NULL
      AND (
        p_user_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.merchants AS merchant
          WHERE merchant.id = promo.merchant_id
            AND merchant.user_id = p_user_id
        )
      )
  )
  SELECT
    candidate.id,
    candidate.title,
    candidate.description,
    candidate.discount_type,
    candidate.discount_value,
    candidate.min_order_value,
    candidate.max_discount,
    candidate.distance_km
  FROM candidates AS candidate
  WHERE candidate.distance_km <= COALESCE(candidate.radius_km, 5)
  ORDER BY candidate.distance_km;
$function$;

CREATE OR REPLACE FUNCTION public.get_clustered_heatmap(
  min_lat NUMERIC,
  min_lng NUMERIC,
  max_lat NUMERIC,
  max_lng NUMERIC,
  grid_size NUMERIC DEFAULT 0.01,
  days_back INTEGER DEFAULT 30
)
RETURNS TABLE (
  grid_id TEXT,
  center_lat NUMERIC,
  center_lng NUMERIC,
  order_count BIGINT,
  total_value NUMERIC,
  intensity NUMERIC
)
LANGUAGE PLPGSQL
STABLE
SECURITY INVOKER
SET search_path = public, extensions, pg_temp
AS $function$
BEGIN
  IF grid_size IS NULL OR grid_size <= 0 OR days_back IS NULL OR days_back < 0 THEN
    RAISE EXCEPTION 'grid_size must be positive and days_back must not be negative';
  END IF;

  RETURN QUERY
  WITH cells AS (
    SELECT
      FLOOR(location.latitude / grid_size) AS cell_y,
      FLOOR(location.longitude / grid_size) AS cell_x,
      COUNT(*)::BIGINT AS cell_order_count,
      COALESCE(SUM(location.order_value), 0)::NUMERIC AS cell_total_value
    FROM public.order_locations AS location
    WHERE location.created_at >= NOW() - (days_back || ' days')::INTERVAL
      AND location.latitude BETWEEN min_lat AND max_lat
      AND location.longitude BETWEEN min_lng AND max_lng
    GROUP BY
      FLOOR(location.latitude / grid_size),
      FLOOR(location.longitude / grid_size)
  )
  SELECT
    ROUND((cells.cell_y + 0.5) * grid_size, 6)::TEXT
      || ','
      || ROUND((cells.cell_x + 0.5) * grid_size, 6)::TEXT,
    (cells.cell_y + 0.5) * grid_size,
    (cells.cell_x + 0.5) * grid_size,
    cells.cell_order_count,
    cells.cell_total_value,
    LEAST(1::NUMERIC, cells.cell_order_count::NUMERIC / 10)
  FROM cells
  ORDER BY cells.cell_order_count DESC;
END;
$function$;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN (
    'PENDING', 'CONFIRMED', 'PREPARING', 'READY',
    'IN_TRANSIT', 'DELIVERED', 'CANCELLED', 'REJECTED'
  )) NOT VALID;
ALTER TABLE public.orders VALIDATE CONSTRAINT orders_status_check;

ALTER TABLE public.kyc_documents
  DROP CONSTRAINT IF EXISTS kyc_documents_document_type_check;
ALTER TABLE public.kyc_documents
  ADD CONSTRAINT kyc_documents_document_type_check
  CHECK (document_type IN (
    'id_card', 'passport', 'drivers_license', 'business_license',
    'tax_id', 'address', 'vehicle_registration'
  )) NOT VALID;
ALTER TABLE public.kyc_documents
  VALIDATE CONSTRAINT kyc_documents_document_type_check;

ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commodities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_export_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_role_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.driver_locations
  ADD COLUMN IF NOT EXISTS heading NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS speed NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS is_moving BOOLEAN DEFAULT FALSE;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;

REVOKE ALL ON public.device_tokens FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_tokens TO authenticated;
DROP POLICY IF EXISTS device_tokens_select_own ON public.device_tokens;
DROP POLICY IF EXISTS device_tokens_insert_own ON public.device_tokens;
DROP POLICY IF EXISTS device_tokens_update_own ON public.device_tokens;
DROP POLICY IF EXISTS device_tokens_delete_own ON public.device_tokens;
CREATE POLICY device_tokens_select_own
  ON public.device_tokens FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY device_tokens_insert_own
  ON public.device_tokens FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY device_tokens_update_own
  ON public.device_tokens FOR UPDATE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()))
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY device_tokens_delete_own
  ON public.device_tokens FOR DELETE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));

REVOKE ALL ON TABLE
  public.account_settings,
  public.analytics_events,
  public.kyc_profiles,
  public.notification_preferences,
  public.platform_settings,
  public.user_role_registrations
FROM anon, authenticated;

DROP POLICY IF EXISTS scheduled_notifications_select_own
  ON public.scheduled_notifications;
DROP POLICY IF EXISTS scheduled_notifications_cancel_own
  ON public.scheduled_notifications;
CREATE POLICY scheduled_notifications_select_own
  ON public.scheduled_notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY scheduled_notifications_cancel_own
  ON public.scheduled_notifications FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT app_private.current_user_profile_id())
    AND status = 'pending'
  )
  WITH CHECK (
    user_id = (SELECT app_private.current_user_profile_id())
    AND status = 'cancelled'
  );
REVOKE INSERT, UPDATE, DELETE
  ON public.scheduled_notifications FROM authenticated;
GRANT SELECT
  ON public.scheduled_notifications TO authenticated;
GRANT UPDATE (status)
  ON public.scheduled_notifications TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.merchants,
  public.addresses,
  public.payment_methods,
  public.kyc_documents,
  public.transactions,
  public.wallet_balances,
  public.withdrawal_requests,
  public.commodities
FROM authenticated;

DROP POLICY IF EXISTS users_insert_self ON public.users;
DROP POLICY IF EXISTS users_select_own ON public.users;
DROP POLICY IF EXISTS users_update_own ON public.users;
DROP POLICY IF EXISTS merchants_insert_own ON public.merchants;
DROP POLICY IF EXISTS merchants_update_own ON public.merchants;
CREATE POLICY users_select_own
  ON public.users FOR SELECT TO authenticated
  USING (id = (SELECT app_private.current_user_profile_id()));

CREATE OR REPLACE FUNCTION app_private.current_user_driver_id(p_require_available BOOLEAN DEFAULT FALSE)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT d.user_id
  FROM public.drivers AS d
  WHERE d.user_id = (SELECT app_private.current_user_profile_id())
    AND d.is_verified IS TRUE
    AND (NOT p_require_available OR d.is_available IS TRUE)
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION app_private.current_user_driver_id(BOOLEAN) FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.current_user_driver_id(BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION app_private.can_view_driver(p_driver_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.drivers AS d
    WHERE d.id = p_driver_id
      AND (
        d.user_id = (SELECT app_private.current_user_profile_id())
        OR (
          d.is_verified IS TRUE
          AND d.is_available IS TRUE
          AND EXISTS (
            SELECT 1
            FROM public.merchants AS m
            WHERE m.user_id = (SELECT app_private.current_user_profile_id())
          )
        )
        OR EXISTS (
          SELECT 1
          FROM public.orders AS o
          LEFT JOIN public.merchants AS m ON m.id = o.merchant_id
          WHERE o.driver_id = d.user_id
            AND (
              o.user_id = (SELECT app_private.current_user_profile_id())
              OR m.user_id = (SELECT app_private.current_user_profile_id())
            )
        )
      )
  );
$function$;
REVOKE ALL ON FUNCTION app_private.can_view_driver(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.can_view_driver(UUID) TO authenticated;

DROP POLICY IF EXISTS drivers_insert_self ON public.drivers;
DROP POLICY IF EXISTS drivers_select_public ON public.drivers;
DROP POLICY IF EXISTS drivers_update_self ON public.drivers;
DROP POLICY IF EXISTS "Drivers can view their own profile" ON public.drivers;
DROP POLICY IF EXISTS "Drivers can update their own profile" ON public.drivers;
CREATE POLICY drivers_select_authorized
  ON public.drivers FOR SELECT TO authenticated
  USING (app_private.can_view_driver(id));
CREATE POLICY drivers_update_availability
  ON public.drivers FOR UPDATE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()))
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
GRANT UPDATE (is_available, updated_at) ON public.drivers TO authenticated;

DROP POLICY IF EXISTS driver_locations_select_public ON public.driver_locations;
DROP POLICY IF EXISTS "Drivers can view their own locations" ON public.driver_locations;
CREATE OR REPLACE FUNCTION app_private.can_view_driver_location(p_driver_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_driver_user_id = (SELECT app_private.current_user_profile_id())
    OR EXISTS (
      SELECT 1
      FROM public.drivers AS d
      JOIN public.orders AS o ON o.driver_id = d.user_id
      LEFT JOIN public.merchants AS m ON m.id = o.merchant_id
      WHERE d.user_id = p_driver_user_id
        AND UPPER(o.status) IN ('ACCEPTED', 'CONFIRMED', 'PREPARING', 'READY', 'IN_TRANSIT')
        AND (
          o.user_id = (SELECT app_private.current_user_profile_id())
          OR m.user_id = (SELECT app_private.current_user_profile_id())
        )
    );
$function$;
REVOKE ALL ON FUNCTION app_private.can_view_driver_location(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_private.can_view_driver_location(UUID) TO authenticated;

CREATE POLICY driver_locations_select_participants
  ON public.driver_locations FOR SELECT TO authenticated
  USING (app_private.can_view_driver_location(driver_id));
GRANT INSERT (driver_id, latitude, longitude, timestamp, accuracy, heading, speed, is_moving)
  ON public.driver_locations TO authenticated;
REVOKE UPDATE ON public.driver_locations FROM authenticated;
GRANT UPDATE (latitude, longitude, timestamp, accuracy, heading, speed, is_moving, updated_at)
  ON public.driver_locations TO authenticated;

DROP POLICY IF EXISTS merchants_select_public ON public.merchants;
CREATE POLICY merchants_select_catalog
  ON public.merchants FOR SELECT TO public
  USING (
    is_active IS TRUE
    OR user_id = (SELECT app_private.current_user_profile_id())
  );

DROP POLICY IF EXISTS promotions_merchant_manage_own ON public.promotions;
DROP POLICY IF EXISTS promotions_public_read_active ON public.promotions;
DROP POLICY IF EXISTS "Promotions are viewable by all" ON public.promotions;
DROP POLICY IF EXISTS "Merchants can manage their promotions" ON public.promotions;
CREATE POLICY promotions_public_read_active
  ON public.promotions FOR SELECT TO anon, authenticated
  USING (is_active IS TRUE AND start_date <= NOW() AND end_date >= NOW());
CREATE POLICY promotions_merchant_manage_own
  ON public.promotions FOR ALL TO authenticated
  USING (app_private.current_user_owns_merchant(merchant_id))
  WITH CHECK (app_private.current_user_owns_merchant(merchant_id));

DROP POLICY IF EXISTS products_insert_own ON public.products;
DROP POLICY IF EXISTS products_merchant_manage ON public.products;
DROP POLICY IF EXISTS products_public_select ON public.products;
DROP POLICY IF EXISTS products_select_public ON public.products;
DROP POLICY IF EXISTS products_update_own ON public.products;
CREATE POLICY products_select_available_or_owned
  ON public.products FOR SELECT TO public
  USING (
    is_available IS TRUE
    OR EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = products.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY products_insert_own
  ON public.products FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = products.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY products_update_own
  ON public.products FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = products.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = products.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY products_delete_own
  ON public.products FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = products.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
REVOKE INSERT, UPDATE, DELETE ON public.products FROM authenticated;
GRANT INSERT (merchant_id, name, description, category, unit, price, stock_quantity, image_url, is_available)
  ON public.products TO authenticated;
GRANT UPDATE (name, description, category, unit, price, stock_quantity, image_url, is_available, updated_at)
  ON public.products TO authenticated;
GRANT DELETE ON public.products TO authenticated;

DROP POLICY IF EXISTS delivery_zones_insert_own ON public.delivery_zones;
DROP POLICY IF EXISTS delivery_zones_update_own ON public.delivery_zones;
DROP POLICY IF EXISTS delivery_zones_delete_own ON public.delivery_zones;
DROP POLICY IF EXISTS "Merchants can manage their delivery zones" ON public.delivery_zones;
DROP POLICY IF EXISTS "Delivery zones are viewable by all" ON public.delivery_zones;
DROP POLICY IF EXISTS delivery_zones_select_public ON public.delivery_zones;
CREATE POLICY delivery_zones_select_public
  ON public.delivery_zones FOR SELECT TO public USING (TRUE);
CREATE POLICY delivery_zones_insert_own
  ON public.delivery_zones FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = delivery_zones.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY delivery_zones_update_own
  ON public.delivery_zones FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = delivery_zones.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = delivery_zones.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY delivery_zones_delete_own
  ON public.delivery_zones FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = delivery_zones.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
GRANT INSERT (
  merchant_id, name, description, geometry, delivery_fee,
  min_order_amount, max_delivery_time, is_active
) ON public.delivery_zones TO authenticated;
GRANT UPDATE (
  name, description, geometry, delivery_fee, min_order_amount,
  max_delivery_time, is_active, updated_at
) ON public.delivery_zones TO authenticated;
GRANT DELETE ON public.delivery_zones TO authenticated;

DROP POLICY IF EXISTS driver_locations_insert_own ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_update_own ON public.driver_locations;
CREATE POLICY driver_locations_insert_own
  ON public.driver_locations FOR INSERT TO authenticated
  WITH CHECK (driver_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY driver_locations_update_own
  ON public.driver_locations FOR UPDATE TO authenticated
  USING (driver_id = (SELECT app_private.current_user_profile_id()))
  WITH CHECK (driver_id = (SELECT app_private.current_user_profile_id()));

DROP POLICY IF EXISTS orders_insert_own ON public.orders;
DROP POLICY IF EXISTS orders_select_own ON public.orders;
DROP POLICY IF EXISTS orders_update_own ON public.orders;
CREATE POLICY orders_select_participants
  ON public.orders FOR SELECT TO authenticated
  USING (
    user_id = (SELECT app_private.current_user_profile_id())
    OR EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = orders.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
    OR EXISTS (
      SELECT 1
      FROM public.drivers AS d
      WHERE d.user_id = orders.driver_id
        AND d.user_id = app_private.current_user_driver_id(FALSE)
    )
    OR (
      driver_id IS NULL
      AND UPPER(status) = 'READY'
      AND app_private.current_user_driver_id(TRUE) IS NOT NULL
    )
  );
CREATE POLICY orders_update_customer
  ON public.orders FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT app_private.current_user_profile_id())
    AND UPPER(status) IN ('PENDING', 'CONFIRMED')
  )
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY orders_update_merchant
  ON public.orders FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = orders.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.merchants AS m
      WHERE m.id = orders.merchant_id
        AND m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY orders_update_driver
  ON public.orders FOR UPDATE TO authenticated
  USING (
    (
      orders.driver_id = app_private.current_user_driver_id(FALSE)
      OR (
        orders.driver_id IS NULL
        AND UPPER(orders.status) = 'READY'
        AND app_private.current_user_driver_id(TRUE) IS NOT NULL
      )
    )
  )
  WITH CHECK (orders.driver_id = app_private.current_user_driver_id(FALSE));
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM authenticated;
GRANT UPDATE (status, updated_at, notes, delivery_address, driver_id)
  ON public.orders TO authenticated;

DROP POLICY IF EXISTS order_items_insert_restrict ON public.order_items;
DROP POLICY IF EXISTS order_items_select_own ON public.order_items;
DROP POLICY IF EXISTS order_items_update_restrict ON public.order_items;
CREATE POLICY order_items_select_visible_order
  ON public.order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders AS o
      WHERE o.id = order_items.order_id
    )
  );
REVOKE INSERT, UPDATE, DELETE ON public.order_items FROM authenticated;

CREATE OR REPLACE FUNCTION app_private.guard_client_order_updates()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor_id UUID := app_private.current_user_profile_id();
  v_jwt_role TEXT := auth.jwt() ->> 'role';
  v_driver_id UUID;
  v_driver_verified BOOLEAN;
  v_driver_available BOOLEAN;
  v_old_status TEXT := UPPER(OLD.status);
  v_new_status TEXT := UPPER(NEW.status);
BEGIN
  IF v_jwt_role = 'service_role'
    OR (v_jwt_role IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated profile required to update an order';
  END IF;

  IF v_actor_id = OLD.user_id THEN
    IF NEW.driver_id IS DISTINCT FROM OLD.driver_id
      OR (
        NEW.status IS DISTINCT FROM OLD.status
        AND NOT (v_old_status IN ('PENDING', 'CONFIRMED') AND v_new_status = 'CANCELLED')
      )
      OR (
        NEW.delivery_address IS DISTINCT FROM OLD.delivery_address
        AND v_old_status NOT IN ('PENDING', 'CONFIRMED')
      )
      OR (
        NEW.notes IS DISTINCT FROM OLD.notes
        AND NOT (v_old_status IN ('PENDING', 'CONFIRMED') AND v_new_status = 'CANCELLED')
      ) THEN
      RAISE EXCEPTION 'Customer order updates are limited to cancellable orders and delivery addresses';
    END IF;
  ELSIF EXISTS (
    SELECT 1
    FROM public.merchants AS m
    WHERE m.id = OLD.merchant_id
      AND m.user_id = v_actor_id
  ) THEN
    IF NEW.delivery_address IS DISTINCT FROM OLD.delivery_address
      OR (
        NEW.status IS DISTINCT FROM OLD.status
        AND NOT (
          (v_old_status = 'PENDING' AND v_new_status IN ('CONFIRMED', 'REJECTED', 'CANCELLED'))
          OR (v_old_status = 'CONFIRMED' AND v_new_status IN ('PREPARING', 'CANCELLED'))
          OR (v_old_status = 'PREPARING' AND v_new_status IN ('READY', 'CANCELLED'))
        )
      )
      OR (
        NEW.notes IS DISTINCT FROM OLD.notes
        AND v_new_status NOT IN ('REJECTED', 'CANCELLED')
      ) THEN
      RAISE EXCEPTION 'Merchant order update is not an allowed status transition';
    END IF;

    IF NEW.driver_id IS DISTINCT FROM OLD.driver_id
      AND NOT (
        v_old_status IN ('PREPARING', 'READY')
        AND v_new_status = 'READY'
        AND (OLD.driver_id IS NULL OR OLD.driver_id = NEW.driver_id)
        AND EXISTS (
          SELECT 1
          FROM public.drivers AS d
          WHERE d.user_id = NEW.driver_id
            AND d.is_verified IS TRUE
            AND d.is_available IS TRUE
        )
      ) THEN
      RAISE EXCEPTION 'Merchant may only assign an available, verified driver to a ready order';
    END IF;
  ELSE
    SELECT d.user_id, d.is_verified, d.is_available
    INTO v_driver_id, v_driver_verified, v_driver_available
    FROM public.drivers AS d
    WHERE d.user_id = v_actor_id
    LIMIT 1;

    IF v_driver_id IS NULL OR v_driver_verified IS NOT TRUE
      OR NEW.delivery_address IS DISTINCT FROM OLD.delivery_address
      OR NEW.notes IS DISTINCT FROM OLD.notes THEN
      RAISE EXCEPTION 'Driver profile is not authorized to update this order';
    END IF;

    IF OLD.driver_id IS NULL THEN
      IF v_driver_available IS NOT TRUE
        OR v_old_status <> 'READY'
        OR v_new_status <> 'READY'
        OR NEW.driver_id IS DISTINCT FROM v_driver_id THEN
        RAISE EXCEPTION 'Driver may only claim an available ready order';
      END IF;
    ELSIF OLD.driver_id = v_driver_id THEN
      IF NEW.driver_id IS DISTINCT FROM OLD.driver_id
        OR NOT (
          (v_old_status = 'READY' AND v_new_status = 'IN_TRANSIT')
          OR (v_old_status = 'IN_TRANSIT' AND v_new_status = 'DELIVERED')
        ) THEN
        RAISE EXCEPTION 'Driver order status transition is not allowed';
      END IF;
    ELSE
      RAISE EXCEPTION 'Driver is not assigned to this order';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_client_order_updates ON public.orders;
CREATE TRIGGER guard_client_order_updates
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION app_private.guard_client_order_updates();
REVOKE ALL ON FUNCTION app_private.guard_client_order_updates() FROM PUBLIC;

REVOKE ALL ON FUNCTION public.is_within_delivery_zone(NUMERIC, NUMERIC, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_location_promotions(NUMERIC, NUMERIC, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_clustered_heatmap(NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_within_delivery_zone(NUMERIC, NUMERIC, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_location_promotions(NUMERIC, NUMERIC, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_clustered_heatmap(NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER)
  TO authenticated;

DROP POLICY IF EXISTS conversations_select_own ON public.conversations;
DROP POLICY IF EXISTS conversations_update_own ON public.conversations;
DROP POLICY IF EXISTS "Users can view their conversations" ON public.conversations;
CREATE OR REPLACE FUNCTION app_private.is_conversation_participant(p_conversation_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations AS c
    WHERE c.id = p_conversation_id
      AND (
        c.consumer_id = (SELECT app_private.current_user_profile_id())
        OR c.driver_id = (SELECT app_private.current_user_profile_id())
        OR c.merchant_id = (SELECT app_private.current_user_profile_id())
      )
  );
$function$;

CREATE OR REPLACE FUNCTION app_private.can_create_order_conversation(
  p_order_id UUID,
  p_consumer_id UUID,
  p_merchant_id UUID,
  p_driver_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders AS o
    JOIN public.merchants AS m ON m.id = o.merchant_id
    WHERE o.id = p_order_id
      AND o.user_id = p_consumer_id
      AND m.user_id = p_merchant_id
      AND (p_driver_id IS NULL OR p_driver_id = o.driver_id)
      AND (
        o.user_id = (SELECT app_private.current_user_profile_id())
        OR m.user_id = (SELECT app_private.current_user_profile_id())
        OR o.driver_id = (SELECT app_private.current_user_profile_id())
      )
  );
$function$;

REVOKE ALL ON FUNCTION app_private.is_conversation_participant(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_private.can_create_order_conversation(UUID, UUID, UUID, UUID) FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.is_conversation_participant(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.can_create_order_conversation(UUID, UUID, UUID, UUID) TO authenticated;

CREATE POLICY conversations_select_participants
  ON public.conversations FOR SELECT TO authenticated
  USING (app_private.is_conversation_participant(id));
CREATE POLICY conversations_insert_order_participants
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (app_private.can_create_order_conversation(order_id, consumer_id, merchant_id, driver_id));
CREATE POLICY conversations_update_participants
  ON public.conversations FOR UPDATE TO authenticated
  USING (app_private.is_conversation_participant(id))
  WITH CHECK (app_private.is_conversation_participant(id));
REVOKE INSERT, UPDATE, DELETE ON public.conversations FROM authenticated;
GRANT INSERT (order_id, consumer_id, merchant_id, driver_id)
  ON public.conversations TO authenticated;
GRANT UPDATE (last_message, last_message_at) ON public.conversations TO authenticated;

DROP POLICY IF EXISTS messages_insert_own ON public.messages;
DROP POLICY IF EXISTS messages_select_own ON public.messages;
CREATE POLICY messages_select_participants
  ON public.messages FOR SELECT TO authenticated
  USING (app_private.is_conversation_participant(conversation_id));
CREATE POLICY messages_insert_as_self
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT app_private.current_user_profile_id())
    AND read IS FALSE
    AND message_type IN ('text', 'image', 'location')
    AND app_private.is_conversation_participant(conversation_id)
  );
CREATE POLICY messages_mark_read_as_participant
  ON public.messages FOR UPDATE TO authenticated
  USING (
    sender_id <> (SELECT app_private.current_user_profile_id())
    AND app_private.is_conversation_participant(conversation_id)
  )
  WITH CHECK (
    read IS TRUE
    AND app_private.is_conversation_participant(conversation_id)
  );
REVOKE INSERT, UPDATE, DELETE ON public.messages FROM authenticated;
GRANT INSERT (conversation_id, sender_id, message, message_type, read, attachments)
  ON public.messages TO authenticated;
GRANT UPDATE (read) ON public.messages TO authenticated;

DROP POLICY IF EXISTS order_locations_select_public ON public.order_locations;
DROP POLICY IF EXISTS order_locations_insert_own ON public.order_locations;
CREATE POLICY order_locations_select_participants
  ON public.order_locations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders AS o
      LEFT JOIN public.merchants AS m ON m.id = o.merchant_id
      LEFT JOIN public.drivers AS d ON d.user_id = o.driver_id
      WHERE o.id = order_locations.order_id
        AND (
          o.user_id = (SELECT app_private.current_user_profile_id())
          OR m.user_id = (SELECT app_private.current_user_profile_id())
          OR o.driver_id = (SELECT app_private.current_user_profile_id())
        )
    )
  );

DROP POLICY IF EXISTS transactions_insert_own ON public.transactions;
DROP POLICY IF EXISTS transactions_select_own ON public.transactions;
DROP POLICY IF EXISTS "Users can view their own transactions" ON public.transactions;
DROP POLICY IF EXISTS wallet_balances_system_insert ON public.wallet_balances;
DROP POLICY IF EXISTS wallet_balances_user_update ON public.wallet_balances;
DROP POLICY IF EXISTS wallet_balances_user_view ON public.wallet_balances;
DROP POLICY IF EXISTS withdrawal_requests_user_insert ON public.withdrawal_requests;
DROP POLICY IF EXISTS withdrawal_requests_user_select ON public.withdrawal_requests;
DROP POLICY IF EXISTS withdrawal_requests_user_update ON public.withdrawal_requests;
DROP POLICY IF EXISTS kyc_documents_insert_own ON public.kyc_documents;
DROP POLICY IF EXISTS kyc_documents_select_admin_or_own ON public.kyc_documents;
DROP POLICY IF EXISTS kyc_documents_update_admin_only ON public.kyc_documents;
CREATE POLICY transactions_select_own
  ON public.transactions FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY wallet_balances_user_view
  ON public.wallet_balances FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY withdrawal_requests_user_select
  ON public.withdrawal_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY kyc_documents_select_own
  ON public.kyc_documents FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));

DROP POLICY IF EXISTS data_deletion_requests_insert_own ON public.data_deletion_requests;
DROP POLICY IF EXISTS data_export_requests_insert_own ON public.data_export_requests;
DROP POLICY IF EXISTS "Users can create deletion requests" ON public.data_deletion_requests;
DROP POLICY IF EXISTS "Users can create export requests" ON public.data_export_requests;
DROP POLICY IF EXISTS "Users can view their own deletion requests" ON public.data_deletion_requests;
DROP POLICY IF EXISTS "Users can view their own export requests" ON public.data_export_requests;
CREATE POLICY data_deletion_requests_select_own
  ON public.data_deletion_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY data_export_requests_select_own
  ON public.data_export_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY data_deletion_requests_insert_pending
  ON public.data_deletion_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT app_private.current_user_profile_id())
    AND status = 'pending'
    AND requested_at <= NOW()
  );
CREATE POLICY data_export_requests_insert_pending
  ON public.data_export_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT app_private.current_user_profile_id())
    AND status = 'pending'
    AND requested_at <= NOW()
  );
REVOKE UPDATE, DELETE ON public.data_deletion_requests FROM authenticated;
REVOKE UPDATE, DELETE ON public.data_export_requests FROM authenticated;
REVOKE INSERT ON public.data_deletion_requests FROM authenticated;
REVOKE INSERT ON public.data_export_requests FROM authenticated;
GRANT INSERT (user_id, email, status, requested_at)
  ON public.data_deletion_requests TO authenticated;
GRANT INSERT (user_id, email, status, requested_at)
  ON public.data_export_requests TO authenticated;

DROP POLICY IF EXISTS notifications_insert_own ON public.notifications;
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY notifications_insert_for_order_participants
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT app_private.current_user_profile_id())
    OR EXISTS (
      SELECT 1
      FROM public.orders AS o
      JOIN public.merchants AS m ON m.id = o.merchant_id
      LEFT JOIN public.drivers AS d ON d.user_id = o.driver_id
      WHERE o.id::TEXT = notifications.data ->> 'order_id'
        AND m.user_id = (SELECT app_private.current_user_profile_id())
        AND (o.user_id = notifications.user_id OR o.driver_id = notifications.user_id)
    )
  );
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()))
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY notifications_delete_own
  ON public.notifications FOR DELETE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM authenticated;
GRANT UPDATE (read) ON public.notifications TO authenticated;
GRANT DELETE ON public.notifications TO authenticated;

REVOKE INSERT ON public.notifications FROM authenticated;
GRANT INSERT (user_id, title, message, type, data, read) ON public.notifications TO authenticated;

DROP POLICY IF EXISTS "Users can view their own privacy settings" ON public.user_privacy_settings;
DROP POLICY IF EXISTS "Users can insert their own privacy settings" ON public.user_privacy_settings;
DROP POLICY IF EXISTS "Users can update their own privacy settings" ON public.user_privacy_settings;
CREATE POLICY user_privacy_settings_select_own
  ON public.user_privacy_settings FOR SELECT TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY user_privacy_settings_insert_own
  ON public.user_privacy_settings FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
CREATE POLICY user_privacy_settings_update_own
  ON public.user_privacy_settings FOR UPDATE TO authenticated
  USING (user_id = (SELECT app_private.current_user_profile_id()))
  WITH CHECK (user_id = (SELECT app_private.current_user_profile_id()));
REVOKE INSERT, UPDATE ON public.user_privacy_settings FROM authenticated;
GRANT INSERT (
  user_id,
  data_collection,
  analytics,
  marketing_emails,
  location_tracking,
  profile_visibility,
  activity_status,
  order_history,
  share_with_partners,
  updated_at
) ON public.user_privacy_settings TO authenticated;
GRANT UPDATE (
  data_collection,
  analytics,
  marketing_emails,
  location_tracking,
  profile_visibility,
  activity_status,
  order_history,
  share_with_partners,
  updated_at
) ON public.user_privacy_settings TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.drivers FROM authenticated;
GRANT UPDATE (is_available, updated_at) ON public.drivers TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.driver_locations FROM authenticated;
GRANT INSERT (driver_id, latitude, longitude, timestamp, accuracy, heading, speed, is_moving)
  ON public.driver_locations TO authenticated;
GRANT UPDATE (driver_id, latitude, longitude, timestamp, accuracy, heading, speed, is_moving, updated_at)
  ON public.driver_locations TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('attachments', 'attachments', FALSE, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']),
  ('kyc-documents', 'kyc-documents', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

UPDATE storage.buckets
SET public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/jpg', 'image/webp']
WHERE id = 'product-images';

UPDATE storage.buckets
SET public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'profile-images';

DROP POLICY IF EXISTS "Anyone can view attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload attachments" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own attachments" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own attachments" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view product images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own product images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own product images" ON storage.objects;
DROP POLICY IF EXISTS storage_product_images_delete ON storage.objects;
DROP POLICY IF EXISTS storage_product_images_insert ON storage.objects;
DROP POLICY IF EXISTS storage_product_images_read ON storage.objects;
DROP POLICY IF EXISTS storage_product_images_update ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view profile images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload profile images" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own profile images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own profile images" ON storage.objects;
DROP POLICY IF EXISTS storage_profile_images_delete ON storage.objects;
DROP POLICY IF EXISTS storage_profile_images_insert ON storage.objects;
DROP POLICY IF EXISTS storage_profile_images_read ON storage.objects;
DROP POLICY IF EXISTS storage_profile_images_update ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload KYC documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own KYC documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own KYC documents" ON storage.objects;

CREATE POLICY product_images_public_read
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'product-images');
CREATE POLICY product_images_owner_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND owner::TEXT = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.merchants AS m
      WHERE m.user_id = (SELECT app_private.current_user_profile_id())
    )
  );
CREATE POLICY product_images_owner_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND owner::TEXT = (auth.jwt() ->> 'sub'))
  WITH CHECK (bucket_id = 'product-images' AND owner::TEXT = (auth.jwt() ->> 'sub'));
CREATE POLICY product_images_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND owner::TEXT = (auth.jwt() ->> 'sub'));

CREATE POLICY profile_images_public_read
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'profile-images');
CREATE POLICY profile_images_owner_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'profile-images'
    AND owner::TEXT = (auth.jwt() ->> 'sub')
  );
CREATE POLICY profile_images_owner_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-images' AND owner::TEXT = (auth.jwt() ->> 'sub'))
  WITH CHECK (bucket_id = 'profile-images' AND owner::TEXT = (auth.jwt() ->> 'sub'));
CREATE POLICY profile_images_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'profile-images' AND owner::TEXT = (auth.jwt() ->> 'sub'));

CREATE POLICY attachments_participant_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'attachments'
    AND EXISTS (
      SELECT 1
      FROM public.conversations AS c
      WHERE c.id::TEXT = (storage.foldername(name))[2]
        AND (storage.foldername(name))[1] = 'chat-attachments'
        AND app_private.is_conversation_participant(c.id)
    )
  );
CREATE POLICY attachments_participant_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'attachments'
    AND owner::TEXT = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1
      FROM public.conversations AS c
      WHERE c.id::TEXT = (storage.foldername(name))[2]
        AND (storage.foldername(name))[1] = 'chat-attachments'
        AND app_private.is_conversation_participant(c.id)
    )
  );
CREATE POLICY attachments_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'attachments'
    AND owner::TEXT = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1
      FROM public.conversations AS c
      WHERE c.id::TEXT = (storage.foldername(name))[2]
        AND (storage.foldername(name))[1] = 'chat-attachments'
        AND app_private.is_conversation_participant(c.id)
    )
  );

CREATE POLICY kyc_documents_owner_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND (storage.foldername(name))[1] =
      (SELECT app_private.current_user_profile_id())::TEXT
  );
CREATE POLICY kyc_documents_owner_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'kyc-documents'
    AND (storage.foldername(name))[1] =
      (SELECT app_private.current_user_profile_id())::TEXT
  );

COMMIT;
