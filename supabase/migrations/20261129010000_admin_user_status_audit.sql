CREATE TABLE IF NOT EXISTS public.admin_user_status_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  target_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('activate', 'suspend')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_user_status_audit_target_created_idx
  ON public.admin_user_status_audit (target_user_id, created_at DESC);

ALTER TABLE public.admin_user_status_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_user_status_audit FROM anon, authenticated;
GRANT ALL ON TABLE public.admin_user_status_audit TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_admin_user_id uuid,
  p_target_user_id uuid,
  p_action text,
  p_reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_active boolean;
  v_status text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('activate', 'suspend') THEN
    RAISE EXCEPTION 'Invalid user status action';
  END IF;

  v_is_active := p_action = 'activate';
  v_status := CASE WHEN v_is_active THEN 'ACTIVE' ELSE 'SUSPENDED' END;

  UPDATE public.users
  SET is_active = v_is_active, updated_at = now()
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.admin_user_status_audit (
    admin_user_id,
    target_user_id,
    action,
    reason
  )
  VALUES (
    p_admin_user_id,
    p_target_user_id,
    p_action,
    NULLIF(left(trim(COALESCE(p_reason, '')), 500), '')
  );

  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_status(uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_status(uuid, uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.admin_review_kyc_documents(
  p_admin_user_id uuid,
  p_document_ids uuid[],
  p_action text,
  p_reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_document_count integer;
  v_user_id uuid;
  v_user_role text;
  v_required_documents text[];
  v_is_complete boolean;
  v_status text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('approve', 'reject') OR
    p_document_ids IS NULL OR cardinality(p_document_ids) = 0 THEN
    RAISE EXCEPTION 'Invalid KYC review request';
  END IF;

  SELECT count(DISTINCT id)
  INTO v_document_count
  FROM public.kyc_documents
  WHERE id = ANY(p_document_ids);

  IF v_document_count <> cardinality(p_document_ids) THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.kyc_documents AS document
    LEFT JOIN public.kyc_profiles AS profile ON profile.user_id = document.user_id
    WHERE document.id = ANY(p_document_ids)
      AND profile.status IS DISTINCT FROM 'pending'
  ) THEN
    RETURN 'NOT_PENDING';
  END IF;

  v_status := CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END;
  UPDATE public.kyc_documents
  SET verification_status = v_status,
      verified_at = now(),
      verified_by = p_admin_user_id,
      rejection_reason = CASE
        WHEN p_action = 'reject' THEN NULLIF(left(trim(COALESCE(p_reason, '')), 500), '')
        ELSE NULL
      END,
      updated_at = now()
  WHERE id = ANY(p_document_ids);

  FOR v_user_id IN
    SELECT DISTINCT user_id
    FROM public.kyc_documents
    WHERE id = ANY(p_document_ids)
  LOOP
    SELECT role INTO v_user_role
    FROM public.users
    WHERE id = v_user_id;

    IF p_action = 'reject' THEN
      UPDATE public.kyc_profiles
      SET status = 'rejected', updated_at = now()
      WHERE user_id = v_user_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'KYC profile not found';
      END IF;
      IF v_user_role = 'merchant' THEN
        UPDATE public.merchants SET is_verified = false, updated_at = now()
        WHERE user_id = v_user_id;
      ELSIF v_user_role = 'driver' THEN
        UPDATE public.drivers SET is_verified = false, updated_at = now()
        WHERE user_id = v_user_id;
      END IF;
    ELSE
      v_required_documents := CASE
        WHEN v_user_role = 'driver' THEN ARRAY['id_card', 'drivers_license', 'vehicle_registration', 'address']
        WHEN v_user_role = 'merchant' THEN ARRAY['id_card', 'business_license', 'address']
        ELSE ARRAY['id_card', 'address']
      END;

      SELECT NOT EXISTS (
        SELECT 1
        FROM unnest(v_required_documents) AS required(document_type)
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.kyc_documents AS document
          WHERE document.user_id = v_user_id
            AND document.document_type = required.document_type
            AND document.verification_status = 'approved'
        )
      )
      INTO v_is_complete;

      UPDATE public.kyc_profiles
      SET status = CASE WHEN v_is_complete THEN 'verified' ELSE 'pending' END,
          updated_at = now()
      WHERE user_id = v_user_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'KYC profile not found';
      END IF;
      IF v_user_role = 'merchant' THEN
        UPDATE public.merchants SET is_verified = v_is_complete, updated_at = now()
        WHERE user_id = v_user_id;
      ELSIF v_user_role = 'driver' THEN
        UPDATE public.drivers SET is_verified = v_is_complete, updated_at = now()
        WHERE user_id = v_user_id;
      END IF;
    END IF;
  END LOOP;

  RETURN upper(v_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_kyc_documents(uuid, uuid[], text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_kyc_documents(uuid, uuid[], text, text)
  TO service_role;
