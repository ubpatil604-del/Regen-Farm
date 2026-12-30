-- Migration: 3-Level Soil Intelligence & Expert Connect Tables
-- Preserves existing schema and enforces explicit RLS policies.

BEGIN;

CREATE TABLE IF NOT EXISTS public.soil_test_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    taluk_id TEXT NOT NULL CHECK (taluk_id IN ('gadag','rona','nargund','shirahatti','mundaragi','gajendragad','lakshmeshwar')),
    farmer_name TEXT NOT NULL,
    acreage NUMERIC(6,2) NOT NULL CHECK (acreage > 0),
    irrigation_regime TEXT NOT NULL CHECK (irrigation_regime IN ('rainfed','irrigated','residual_moisture')),
    variety TEXT NOT NULL,
    shc_card_number TEXT,
    measurements JSONB NOT NULL,
    suitability_class TEXT NOT NULL,
    analysis_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.soil_expert_consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    report_id UUID REFERENCES public.soil_test_reports(id) ON DELETE SET NULL,
    taluk_id TEXT NOT NULL,
    farmer_name TEXT NOT NULL,
    specialist_role TEXT NOT NULL,
    institution_name TEXT NOT NULL,
    farmer_question TEXT NOT NULL,
    consultation_summary TEXT NOT NULL,
    farmer_approved_share BOOLEAN NOT NULL DEFAULT false,
    status TEXT NOT NULL DEFAULT 'Queued for Institutional Review',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.soil_test_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_expert_consultations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "soil_reports_select" ON public.soil_test_reports;
CREATE POLICY "soil_reports_select"
    ON public.soil_test_reports FOR SELECT
    TO anon, authenticated
    USING (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "soil_reports_insert" ON public.soil_test_reports;
CREATE POLICY "soil_reports_insert"
    ON public.soil_test_reports FOR INSERT
    TO anon, authenticated
    WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "soil_consults_select" ON public.soil_expert_consultations;
CREATE POLICY "soil_consults_select"
    ON public.soil_expert_consultations FOR SELECT
    TO anon, authenticated
    USING (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "soil_consults_insert" ON public.soil_expert_consultations;
CREATE POLICY "soil_consults_insert"
    ON public.soil_expert_consultations FOR INSERT
    TO anon, authenticated
    WITH CHECK (farmer_approved_share = true AND (user_id IS NULL OR auth.uid() = user_id));

COMMIT;
