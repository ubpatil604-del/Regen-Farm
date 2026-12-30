-- Migration: Farmer Help Desk (ರೈತ ಸಹಾಯ ಕೇಂದ್ರ) Tables & RLS Policies

BEGIN;

CREATE TABLE IF NOT EXISTS public.helpdesk_categories (
    id TEXT PRIMARY KEY,
    title_en TEXT NOT NULL,
    title_kn TEXT NOT NULL,
    specialist_role TEXT NOT NULL,
    subtopics JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS public.agricultural_institutions (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_kn TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    address TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    official_website TEXT,
    services JSONB NOT NULL DEFAULT '[]'::jsonb,
    verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.expert_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    institution_id TEXT REFERENCES public.agricultural_institutions(id),
    full_name TEXT NOT NULL,
    specialization TEXT NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.farmer_queries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    category_id TEXT NOT NULL,
    subtopic TEXT NOT NULL,
    farmer_name TEXT NOT NULL,
    village TEXT,
    taluk_id TEXT NOT NULL CHECK (taluk_id IN ('gadag','rona','nargund','shirahatti','mundaragi','gajendragad','lakshmeshwar')),
    crop_variety TEXT NOT NULL,
    crop_age_days INTEGER,
    land_area_acres NUMERIC(6,2),
    irrigation_type TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    attached_summary TEXT,
    status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Draft','External Email Prepared','Submitted','Assigned','Under Review','Expert Responded','Follow-up Required','Resolved','Closed')),
    assigned_institution TEXT,
    assigned_specialist TEXT,
    farmer_approved_share BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.query_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    query_id UUID NOT NULL REFERENCES public.farmer_queries(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    storage_path TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.query_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    query_id UUID NOT NULL REFERENCES public.farmer_queries(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL CHECK (author_role IN ('farmer','expert','admin')),
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pest_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    taluk_id TEXT NOT NULL,
    village_general TEXT,
    crop_stage TEXT NOT NULL,
    symptoms TEXT NOT NULL,
    first_observed_date TEXT NOT NULL,
    affected_area_acres NUMERIC(6,2),
    preliminary_ai_screening TEXT,
    verification_stage TEXT NOT NULL DEFAULT 'Preliminary AI Screening',
    expert_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.disease_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pest_report_id UUID REFERENCES public.pest_reports(id) ON DELETE CASCADE,
    preliminary_label TEXT,
    confirmed_label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agricultural_advisories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    body_en TEXT NOT NULL,
    body_kn TEXT,
    source TEXT NOT NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.regional_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pest_or_disease TEXT NOT NULL,
    affected_crop TEXT NOT NULL DEFAULT 'Bengal Gram (Cicer arietinum)',
    affected_taluks JSONB NOT NULL,
    symptoms TEXT NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('RED','ORANGE','GREEN')),
    recommended_action TEXT NOT NULL,
    expert_contact TEXT NOT NULL,
    official_source TEXT NOT NULL,
    publication_date TEXT NOT NULL,
    expiry_date TEXT NOT NULL,
    advisory_kn TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    taluk_id TEXT NOT NULL,
    in_app_enabled BOOLEAN NOT NULL DEFAULT true,
    browser_enabled BOOLEAN NOT NULL DEFAULT false,
    preferred_lang TEXT NOT NULL DEFAULT 'kn',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.consultation_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    query_id UUID REFERENCES public.farmer_queries(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.farmer_queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.query_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pest_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "farmer_queries_owner_select" ON public.farmer_queries;
CREATE POLICY "farmer_queries_owner_select"
    ON public.farmer_queries FOR SELECT
    TO anon, authenticated
    USING (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "farmer_queries_owner_insert" ON public.farmer_queries;
CREATE POLICY "farmer_queries_owner_insert"
    ON public.farmer_queries FOR INSERT
    TO anon, authenticated
    WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "regional_alerts_public_read" ON public.regional_alerts;
CREATE POLICY "regional_alerts_public_read"
    ON public.regional_alerts FOR SELECT
    TO anon, authenticated
    USING (active = true);

COMMIT;
