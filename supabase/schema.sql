-- ============================================================================
-- RFIN Gadag Bengal Gram Operational Workbench — Supabase PostgreSQL Schema
-- Scope Lock: Strictly Bengal Gram (Cicer arietinum) in Gadag District, KA
-- Execute in Supabase SQL Editor BEFORE running supabase/seed_gadag.sql.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. taluks: Authoritative 7 taluks of Gadag District, Karnataka
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.taluks (
    id TEXT PRIMARY KEY CHECK (
        id IN (
            'gadag',
            'rona',
            'nargund',
            'shirahatti',
            'mundaragi',
            'gajendragad',
            'lakshmeshwar'
        )
    ),
    name_en TEXT NOT NULL UNIQUE,
    name_kn TEXT NOT NULL,
    lat NUMERIC(8, 5) NOT NULL CHECK (lat BETWEEN 14.5 AND 16.5),
    lng NUMERIC(8, 5) NOT NULL CHECK (lng BETWEEN 74.8 AND 76.5),
    agro_zone TEXT NOT NULL,
    dominant_soil TEXT NOT NULL,
    default_ph NUMERIC(3, 1) NOT NULL CHECK (default_ph BETWEEN 4.5 AND 9.5),
    avg_rabi_rainfall_mm NUMERIC(6, 1) NOT NULL CHECK (avg_rabi_rainfall_mm >= 0),
    avg_moisture_index NUMERIC(4, 2) NOT NULL CHECK (avg_moisture_index BETWEEN 0 AND 1),
    nearest_apmc TEXT NOT NULL CHECK (
        nearest_apmc IN ('Gadag', 'Rona', 'Laxmeshwar', 'Mundaragi', 'Nargund')
    ),
    haulage_km NUMERIC(5, 1) NOT NULL CHECK (haulage_km >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.taluks IS
    'Authoritative reference profile for the 7 taluks of Gadag District (Zone 3 Northern Dry Zone).';

-- ----------------------------------------------------------------------------
-- 2. farm_profiles: Farmer plot configuration for Bengal Gram advisory engine
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.farm_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_name TEXT NOT NULL CHECK (char_length(trim(farmer_name)) > 0),
    taluk_id TEXT NOT NULL REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    variety TEXT NOT NULL CHECK (
        variety IN ('JG-11', 'Super Annigeri-1', 'JAKI-9218', 'JG-14', 'Kabuli Kripa')
    ),
    soil_type TEXT NOT NULL CHECK (char_length(trim(soil_type)) > 0),
    soil_ph NUMERIC(3, 1) NOT NULL CHECK (soil_ph BETWEEN 4.0 AND 10.0),
    acreage NUMERIC(7, 2) NOT NULL CHECK (acreage > 0 AND acreage <= 500),
    water_source TEXT NOT NULL CHECK (char_length(trim(water_source)) > 0),
    previous_crop TEXT NOT NULL CHECK (char_length(trim(previous_crop)) > 0),
    regenerative_score NUMERIC(5, 2) NOT NULL DEFAULT 50.00 CHECK (
        regenerative_score BETWEEN 0 AND 100
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_farm_profiles_taluk_id
    ON public.farm_profiles (taluk_id);
CREATE INDEX IF NOT EXISTS idx_farm_profiles_created_at
    ON public.farm_profiles (created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. advisory_records: Transparent, actionable Bengal Gram recommendations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.advisory_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_profile_id UUID NOT NULL REFERENCES public.farm_profiles(id) ON DELETE CASCADE,
    what_to_do TEXT NOT NULL CHECK (char_length(trim(what_to_do)) > 0),
    when_to_do TEXT NOT NULL CHECK (char_length(trim(when_to_do)) > 0),
    why_recommended TEXT NOT NULL CHECK (char_length(trim(why_recommended)) > 0),
    expected_benefit TEXT NOT NULL CHECK (char_length(trim(expected_benefit)) > 0),
    -- Normalized probability in [0.0000, 1.0000]
    confidence_score NUMERIC(5, 4) NOT NULL CHECK (confidence_score BETWEEN 0 AND 1),
    risk_caveats TEXT NOT NULL CHECK (char_length(trim(risk_caveats)) > 0),
    alternative_action TEXT NOT NULL CHECK (char_length(trim(alternative_action)) > 0),
    kvk_review_requested BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advisory_records_farm_profile_created
    ON public.advisory_records (farm_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_advisory_records_kvk_review
    ON public.advisory_records (kvk_review_requested, created_at DESC)
    WHERE kvk_review_requested = TRUE;

-- ----------------------------------------------------------------------------
-- 4. leaf_scans: Bengal Gram foliar disease & chlorosis diagnostic logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leaf_scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    taluk_id TEXT NOT NULL REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    image_url TEXT NOT NULL CHECK (char_length(trim(image_url)) > 0),
    predicted_class TEXT NOT NULL CHECK (char_length(trim(predicted_class)) > 0),
    -- Normalized classifier confidence in [0.0000, 1.0000]
    confidence NUMERIC(5, 4) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    green_pct NUMERIC(5, 2) NOT NULL CHECK (green_pct BETWEEN 0 AND 100),
    chlorosis_pct NUMERIC(5, 2) NOT NULL CHECK (chlorosis_pct BETWEEN 0 AND 100),
    necrosis_pct NUMERIC(5, 2) NOT NULL CHECK (necrosis_pct BETWEEN 0 AND 100),
    recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (
        jsonb_typeof(recommended_actions) IN ('array', 'object')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leaf_scans_taluk_created
    ON public.leaf_scans (taluk_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leaf_scans_predicted_class
    ON public.leaf_scans (predicted_class);

-- ----------------------------------------------------------------------------
-- 5. apmc_prices: Weekly/daily APMC price telemetry across Gadag's 5 yards
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.apmc_prices (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    apmc_name TEXT NOT NULL CHECK (
        apmc_name IN ('Gadag', 'Rona', 'Laxmeshwar', 'Mundaragi', 'Nargund')
    ),
    taluk_id TEXT NOT NULL REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    commodity TEXT NOT NULL DEFAULT 'Bengal Gram' CHECK (commodity = 'Bengal Gram'),
    variety TEXT NOT NULL CHECK (
        variety IN ('JG-11', 'Super Annigeri-1', 'JAKI-9218', 'JG-14', 'Kabuli Kripa')
    ),
    modal_price_qtl NUMERIC(8, 2) NOT NULL CHECK (modal_price_qtl > 0),
    min_price_qtl NUMERIC(8, 2) NOT NULL CHECK (min_price_qtl > 0),
    max_price_qtl NUMERIC(8, 2) NOT NULL CHECK (
        max_price_qtl >= modal_price_qtl AND modal_price_qtl >= min_price_qtl
    ),
    arrivals_tonnes NUMERIC(8, 2) NOT NULL CHECK (arrivals_tonnes >= 0),
    recorded_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_apmc_prices_yard_variety_date UNIQUE (apmc_name, variety, recorded_date)
);

CREATE INDEX IF NOT EXISTS idx_apmc_prices_apmc_date
    ON public.apmc_prices (apmc_name, recorded_date DESC);
CREATE INDEX IF NOT EXISTS idx_apmc_prices_taluk_variety_date
    ON public.apmc_prices (taluk_id, variety, recorded_date DESC);

-- ----------------------------------------------------------------------------
-- 6. field_logs: Ground-truth outcome feedback loop from Gadag plots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.field_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    taluk_id TEXT NOT NULL REFERENCES public.taluks(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    variety TEXT NOT NULL CHECK (
        variety IN ('JG-11', 'Super Annigeri-1', 'JAKI-9218', 'JG-14', 'Kabuli Kripa')
    ),
    advisory_followed BOOLEAN NOT NULL DEFAULT TRUE,
    observed_outcome TEXT NOT NULL CHECK (char_length(trim(observed_outcome)) > 0),
    yield_qtl_per_acre NUMERIC(5, 2) CHECK (
        yield_qtl_per_acre IS NULL OR (yield_qtl_per_acre >= 0 AND yield_qtl_per_acre <= 25)
    ),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_field_logs_taluk_created
    ON public.field_logs (taluk_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_field_logs_variety
    ON public.field_logs (variety);

-- ============================================================================
-- Row Level Security (RLS) Policies — Prototype Development Configuration
-- PROTOTYPE NOTE: Writes on operational tables are currently permitted to
-- `anon` and `authenticated` roles for rapid workbench prototyping without auth.
-- Before production rollout, add user_id ownership and scope policies to auth.uid().
-- Note: `service_role` bypasses RLS automatically in Supabase.
-- ============================================================================

ALTER TABLE public.taluks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advisory_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaf_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apmc_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_logs ENABLE ROW LEVEL SECURITY;

-- Reference tables: read-only for clients (`anon` / `authenticated`)
DROP POLICY IF EXISTS "taluks_public_read" ON public.taluks;
CREATE POLICY "taluks_public_read"
    ON public.taluks FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "apmc_prices_public_read" ON public.apmc_prices;
CREATE POLICY "apmc_prices_public_read"
    ON public.apmc_prices FOR SELECT
    TO anon, authenticated
    USING (true);

-- Operational prototype tables: SELECT, INSERT, UPDATE for `anon` / `authenticated`
-- (DELETE intentionally withheld from `anon` to prevent accidental data loss)
DROP POLICY IF EXISTS "farm_profiles_prototype_select" ON public.farm_profiles;
CREATE POLICY "farm_profiles_prototype_select"
    ON public.farm_profiles FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "farm_profiles_prototype_insert" ON public.farm_profiles;
CREATE POLICY "farm_profiles_prototype_insert"
    ON public.farm_profiles FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "farm_profiles_prototype_update" ON public.farm_profiles;
CREATE POLICY "farm_profiles_prototype_update"
    ON public.farm_profiles FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "advisory_records_prototype_select" ON public.advisory_records;
CREATE POLICY "advisory_records_prototype_select"
    ON public.advisory_records FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "advisory_records_prototype_insert" ON public.advisory_records;
CREATE POLICY "advisory_records_prototype_insert"
    ON public.advisory_records FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "advisory_records_prototype_update" ON public.advisory_records;
CREATE POLICY "advisory_records_prototype_update"
    ON public.advisory_records FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "leaf_scans_prototype_select" ON public.leaf_scans;
CREATE POLICY "leaf_scans_prototype_select"
    ON public.leaf_scans FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "leaf_scans_prototype_insert" ON public.leaf_scans;
CREATE POLICY "leaf_scans_prototype_insert"
    ON public.leaf_scans FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "leaf_scans_prototype_update" ON public.leaf_scans;
CREATE POLICY "leaf_scans_prototype_update"
    ON public.leaf_scans FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "field_logs_prototype_select" ON public.field_logs;
CREATE POLICY "field_logs_prototype_select"
    ON public.field_logs FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "field_logs_prototype_insert" ON public.field_logs;
CREATE POLICY "field_logs_prototype_insert"
    ON public.field_logs FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "field_logs_prototype_update" ON public.field_logs;
CREATE POLICY "field_logs_prototype_update"
    ON public.field_logs FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

-- ============================================================================
-- Supabase Storage Bucket: `leaf-images` (Public read + Prototype upload)
-- Alternative UI fallback: Dashboard -> Storage -> New Bucket -> "leaf-images" (Public)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('leaf-images', 'leaf-images', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "leaf_images_public_read" ON storage.objects;
CREATE POLICY "leaf_images_public_read"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'leaf-images');

DROP POLICY IF EXISTS "leaf_images_prototype_upload" ON storage.objects;
CREATE POLICY "leaf_images_prototype_upload"
    ON storage.objects FOR INSERT
    TO anon, authenticated
    WITH CHECK (bucket_id = 'leaf-images');

DROP POLICY IF EXISTS "leaf_images_prototype_update" ON storage.objects;
CREATE POLICY "leaf_images_prototype_update"
    ON storage.objects FOR UPDATE
    TO anon, authenticated
    USING (bucket_id = 'leaf-images')
    WITH CHECK (bucket_id = 'leaf-images');

COMMIT;
