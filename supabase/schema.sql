-- ============================================================================
-- Paddy Khata — Raw Rice (Paddy) Collector & Procurement Database Schema
-- Target: Supabase (PostgreSQL 15+)
-- Strict Date & Time tracking via TIMESTAMPTZ on all records
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_phone(p TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p IS NULL THEN ''
    ELSE RIGHT(REGEXP_REPLACE(p, '\D', '', 'g'), 10)
  END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Collector Role Mapping
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('collector')),
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.is_collector()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'collector'
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. Business Settings (Singleton Row id = 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name TEXT NOT NULL DEFAULT 'GreenGrain Paddy Procurement',
  collector_name TEXT NOT NULL DEFAULT 'Chief Collector',
  collector_phone TEXT NOT NULL DEFAULT '',
  business_address TEXT NOT NULL DEFAULT '',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  default_tare_weight_kg NUMERIC(8, 3) NOT NULL DEFAULT 0.500 CHECK (default_tare_weight_kg >= 0),
  default_rate_per_kg NUMERIC(10, 2) NOT NULL DEFAULT 23.00 CHECK (default_rate_per_kg >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.business_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_business_settings_updated_at ON public.business_settings;
CREATE TRIGGER trg_business_settings_updated_at
  BEFORE UPDATE ON public.business_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Farmers Table (Individual & Joint Accounts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.farmers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_type TEXT NOT NULL DEFAULT 'individual' CHECK (account_type IN ('individual', 'joint')),
  primary_name TEXT NOT NULL CHECK (LENGTH(TRIM(primary_name)) > 0),
  primary_phone TEXT NOT NULL CHECK (LENGTH(TRIM(primary_phone)) > 0),
  email TEXT,
  joint_holders JSONB NOT NULL DEFAULT '[]'::jsonb,
  address TEXT NOT NULL CHECK (LENGTH(TRIM(address)) > 0),
  notes TEXT,
  total_pending_advance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_joint_holders_is_array CHECK (jsonb_typeof(joint_holders) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_farmers_primary_phone
  ON public.farmers (public.normalize_phone(primary_phone));

CREATE INDEX IF NOT EXISTS idx_farmers_email_lower
  ON public.farmers (LOWER(email))
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_farmers_joint_holders_gin
  ON public.farmers USING GIN (joint_holders);

DROP TRIGGER IF EXISTS trg_farmers_updated_at ON public.farmers;
CREATE TRIGGER trg_farmers_updated_at
  BEFORE UPDATE ON public.farmers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Procurements Table (Rice Weigh-In Sessions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.procurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.farmers(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paddy_variety TEXT,
  packet_weights JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_bags INTEGER NOT NULL CHECK (total_bags > 0),
  gross_weight_kg NUMERIC(12, 3) NOT NULL CHECK (gross_weight_kg > 0),
  tare_weight_per_bag_kg NUMERIC(8, 3) NOT NULL DEFAULT 0.000 CHECK (tare_weight_per_bag_kg >= 0),
  moisture_deduction_kg NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (moisture_deduction_kg >= 0),
  net_weight_kg NUMERIC(12, 3) NOT NULL CHECK (net_weight_kg >= 0),
  rate_per_kg NUMERIC(10, 2) NOT NULL CHECK (rate_per_kg >= 0),
  gross_earnings NUMERIC(12, 2) NOT NULL CHECK (gross_earnings >= 0),
  advance_deducted NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (advance_deducted >= 0),
  net_payable NUMERIC(12, 2) NOT NULL,
  cash_paid_now NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (cash_paid_now >= 0),
  remaining_balance_after NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_packet_weights_is_array CHECK (jsonb_typeof(packet_weights) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_procurements_farmer_recorded
  ON public.procurements (farmer_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_procurements_recorded_at
  ON public.procurements (recorded_at DESC);

DROP TRIGGER IF EXISTS trg_procurements_updated_at ON public.procurements;
CREATE TRIGGER trg_procurements_updated_at
  BEFORE UPDATE ON public.procurements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Advances Table (Pre-harvest Resources, Cash Advances & Repayments)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.farmers(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (
    category IN ('Seeds', 'Fertilizer', 'Pesticides', 'Tractor/Labor', 'Cash Advance', 'Other')
  ),
  reason TEXT NOT NULL CHECK (LENGTH(TRIM(reason)) > 0),
  type TEXT NOT NULL CHECK (type IN ('debit', 'credit')),
  procurement_id UUID REFERENCES public.procurements(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advances_farmer_recorded
  ON public.advances (farmer_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_advances_recorded_at
  ON public.advances (recorded_at DESC);

DROP TRIGGER IF EXISTS trg_advances_updated_at ON public.advances;
CREATE TRIGGER trg_advances_updated_at
  BEFORE UPDATE ON public.advances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Auto-Maintain farmers.total_pending_advance Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recalculate_farmer_pending_advance(target_farmer_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC(12, 2);
BEGIN
  SELECT GREATEST(
    0.00,
    COALESCE(
      SUM(CASE WHEN type = 'debit' THEN amount ELSE -amount END),
      0.00
    )
  )
  INTO v_balance
  FROM public.advances
  WHERE farmer_id = target_farmer_id;

  UPDATE public.farmers
  SET total_pending_advance = v_balance,
      updated_at = NOW()
  WHERE id = target_farmer_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_farmer_advance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_farmer_pending_advance(OLD.farmer_id);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.farmer_id IS DISTINCT FROM NEW.farmer_id THEN
      PERFORM public.recalculate_farmer_pending_advance(OLD.farmer_id);
    END IF;
    PERFORM public.recalculate_farmer_pending_advance(NEW.farmer_id);
    RETURN NEW;
  ELSE
    PERFORM public.recalculate_farmer_pending_advance(NEW.farmer_id);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_advances_sync_farmer ON public.advances;
CREATE TRIGGER trg_advances_sync_farmer
  AFTER INSERT OR UPDATE OR DELETE ON public.advances
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_farmer_advance();

-- ----------------------------------------------------------------------------
-- 8. Atomic Procurement RPC (Inserts Procurement + Linked Advance Credit)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_procurement_atomic(
  p_id UUID,
  p_farmer_id UUID,
  p_recorded_at TIMESTAMPTZ,
  p_paddy_variety TEXT,
  p_packet_weights JSONB,
  p_total_bags INTEGER,
  p_gross_weight_kg NUMERIC,
  p_tare_weight_per_bag_kg NUMERIC,
  p_moisture_deduction_kg NUMERIC,
  p_net_weight_kg NUMERIC,
  p_rate_per_kg NUMERIC,
  p_gross_earnings NUMERIC,
  p_advance_deducted NUMERIC,
  p_net_payable NUMERIC,
  p_cash_paid_now NUMERIC,
  p_remaining_balance_after NUMERIC,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.procurements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.procurements;
BEGIN
  IF NOT public.is_collector() THEN
    RAISE EXCEPTION 'Only authenticated collectors can record procurements';
  END IF;

  INSERT INTO public.procurements (
    id,
    farmer_id,
    recorded_at,
    paddy_variety,
    packet_weights,
    total_bags,
    gross_weight_kg,
    tare_weight_per_bag_kg,
    moisture_deduction_kg,
    net_weight_kg,
    rate_per_kg,
    gross_earnings,
    advance_deducted,
    net_payable,
    cash_paid_now,
    remaining_balance_after,
    notes
  )
  VALUES (
    COALESCE(p_id, gen_random_uuid()),
    p_farmer_id,
    COALESCE(p_recorded_at, NOW()),
    p_paddy_variety,
    p_packet_weights,
    p_total_bags,
    p_gross_weight_kg,
    p_tare_weight_per_bag_kg,
    p_moisture_deduction_kg,
    p_net_weight_kg,
    p_rate_per_kg,
    p_gross_earnings,
    p_advance_deducted,
    p_net_payable,
    p_cash_paid_now,
    p_remaining_balance_after,
    p_notes
  )
  RETURNING * INTO v_row;

  IF p_advance_deducted > 0 THEN
    INSERT INTO public.advances (
      farmer_id,
      recorded_at,
      amount,
      category,
      reason,
      type,
      procurement_id
    )
    VALUES (
      p_farmer_id,
      v_row.recorded_at,
      p_advance_deducted,
      'Other',
      FORMAT(
        'Adjusted from Rice Weigh-In (%s bags, %s kg net)',
        p_total_bags,
        ROUND(p_net_weight_kg, 2)
      ),
      'credit',
      v_row.id
    );
  END IF;

  RETURN v_row;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. Read-Only Farmer Portal Lookup RPC (Individual & Joint Account Support)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.farmer_portal_login(p_identifier TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trimmed TEXT := TRIM(COALESCE(p_identifier, ''));
  v_norm_phone TEXT := public.normalize_phone(v_trimmed);
  v_farmer public.farmers;
  v_matched_holder TEXT;
  v_advances JSONB;
  v_procurements JSONB;
  v_settings JSONB;
BEGIN
  IF v_trimmed = '' THEN
    RETURN NULL;
  END IF;

  SELECT f.*
  INTO v_farmer
  FROM public.farmers f
  WHERE (v_norm_phone <> '' AND public.normalize_phone(f.primary_phone) = v_norm_phone)
     OR (f.email IS NOT NULL AND LOWER(TRIM(f.email)) = LOWER(v_trimmed))
     OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements(f.joint_holders) AS jh
          WHERE v_norm_phone <> ''
            AND public.normalize_phone(jh->>'phone') = v_norm_phone
        )
  LIMIT 1;

  IF v_farmer.id IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_norm_phone <> '' AND public.normalize_phone(v_farmer.primary_phone) = v_norm_phone THEN
    v_matched_holder := v_farmer.primary_name;
  ELSIF v_farmer.email IS NOT NULL AND LOWER(TRIM(v_farmer.email)) = LOWER(v_trimmed) THEN
    v_matched_holder := v_farmer.primary_name;
  ELSE
    SELECT jh->>'name'
    INTO v_matched_holder
    FROM jsonb_array_elements(v_farmer.joint_holders) AS jh
    WHERE public.normalize_phone(jh->>'phone') = v_norm_phone
    LIMIT 1;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.recorded_at DESC), '[]'::jsonb)
  INTO v_advances
  FROM public.advances a
  WHERE a.farmer_id = v_farmer.id;

  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.recorded_at DESC), '[]'::jsonb)
  INTO v_procurements
  FROM public.procurements p
  WHERE p.farmer_id = v_farmer.id;

  SELECT to_jsonb(s)
  INTO v_settings
  FROM public.business_settings s
  WHERE s.id = 1;

  RETURN jsonb_build_object(
    'farmer', to_jsonb(v_farmer),
    'matched_holder_name', COALESCE(v_matched_holder, v_farmer.primary_name),
    'advances', v_advances,
    'procurements', v_procurements,
    'settings', v_settings
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. Row-Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procurements ENABLE ROW LEVEL SECURITY;

-- user_roles policies
DROP POLICY IF EXISTS "Users can view own role" ON public.user_roles;
CREATE POLICY "Users can view own role"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id);

-- business_settings policies
DROP POLICY IF EXISTS "Collector full access to settings" ON public.business_settings;
CREATE POLICY "Collector full access to settings"
  ON public.business_settings FOR ALL
  USING (public.is_collector())
  WITH CHECK (public.is_collector());

-- farmers policies
DROP POLICY IF EXISTS "Collector full access to farmers" ON public.farmers;
CREATE POLICY "Collector full access to farmers"
  ON public.farmers FOR ALL
  USING (public.is_collector())
  WITH CHECK (public.is_collector());

DROP POLICY IF EXISTS "Farmer read own profile via auth" ON public.farmers;
CREATE POLICY "Farmer read own profile via auth"
  ON public.farmers FOR SELECT
  USING (
    (auth.jwt()->>'email' IS NOT NULL AND LOWER(email) = LOWER(auth.jwt()->>'email'))
    OR (
      auth.jwt()->>'phone' IS NOT NULL
      AND (
        public.normalize_phone(primary_phone) = public.normalize_phone(auth.jwt()->>'phone')
        OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(joint_holders) AS jh
          WHERE public.normalize_phone(jh->>'phone') = public.normalize_phone(auth.jwt()->>'phone')
        )
      )
    )
  );

-- advances policies
DROP POLICY IF EXISTS "Collector full access to advances" ON public.advances;
CREATE POLICY "Collector full access to advances"
  ON public.advances FOR ALL
  USING (public.is_collector())
  WITH CHECK (public.is_collector());

DROP POLICY IF EXISTS "Farmer read own advances via auth" ON public.advances;
CREATE POLICY "Farmer read own advances via auth"
  ON public.advances FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.farmers f
      WHERE f.id = advances.farmer_id
        AND (
          (auth.jwt()->>'email' IS NOT NULL AND LOWER(f.email) = LOWER(auth.jwt()->>'email'))
          OR (
            auth.jwt()->>'phone' IS NOT NULL
            AND (
              public.normalize_phone(f.primary_phone) = public.normalize_phone(auth.jwt()->>'phone')
              OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(f.joint_holders) AS jh
                WHERE public.normalize_phone(jh->>'phone') = public.normalize_phone(auth.jwt()->>'phone')
              )
            )
          )
        )
    )
  );

-- procurements policies
DROP POLICY IF EXISTS "Collector full access to procurements" ON public.procurements;
CREATE POLICY "Collector full access to procurements"
  ON public.procurements FOR ALL
  USING (public.is_collector())
  WITH CHECK (public.is_collector());

DROP POLICY IF EXISTS "Farmer read own procurements via auth" ON public.procurements;
CREATE POLICY "Farmer read own procurements via auth"
  ON public.procurements FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.farmers f
      WHERE f.id = procurements.farmer_id
        AND (
          (auth.jwt()->>'email' IS NOT NULL AND LOWER(f.email) = LOWER(auth.jwt()->>'email'))
          OR (
            auth.jwt()->>'phone' IS NOT NULL
            AND (
              public.normalize_phone(f.primary_phone) = public.normalize_phone(auth.jwt()->>'phone')
              OR EXISTS (
                SELECT 1 FROM jsonb_array_elements(f.joint_holders) AS jh
                WHERE public.normalize_phone(jh->>'phone') = public.normalize_phone(auth.jwt()->>'phone')
              )
            )
          )
        )
    )
  );

-- Grant RPC execution to anon & authenticated clients for Farmer Portal lookup
GRANT EXECUTE ON FUNCTION public.farmer_portal_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_procurement_atomic(
  UUID, UUID, TIMESTAMPTZ, TEXT, JSONB, INTEGER, NUMERIC, NUMERIC, NUMERIC,
  NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT
) TO authenticated;

-- ----------------------------------------------------------------------------
-- 11. Enable Supabase Realtime
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.farmers;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.advances;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.procurements;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.business_settings;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- SETUP INSTRUCTIONS:
-- 1. Create a Supabase user in Authentication -> Users (e.g. collector@yourdomain.com).
-- 2. Run the following SQL replacing <USER_UUID> with that user's UUID:
--    INSERT INTO public.user_roles (user_id, role, full_name)
--    VALUES ('<USER_UUID>', 'collector', 'Collector Name');
-- ============================================================================
