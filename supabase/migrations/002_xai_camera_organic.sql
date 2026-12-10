-- ============================================================================
-- RFIN Gadag Bengal Gram Operational Workbench — Migration 002
-- Phase 5B Upgrade: Live Camera Capture, Explainable AI (XAI) & Organic Protocols
-- Target Table: public.leaf_scans
-- ============================================================================

BEGIN;

ALTER TABLE public.leaf_scans
    ADD COLUMN IF NOT EXISTS capture_source TEXT NOT NULL DEFAULT 'upload',
    ADD COLUMN IF NOT EXISTS heatmap_url TEXT,
    ADD COLUMN IF NOT EXISTS xai_method TEXT,
    ADD COLUMN IF NOT EXISTS xai_explanation_en TEXT,
    ADD COLUMN IF NOT EXISTS xai_explanation_kn TEXT,
    ADD COLUMN IF NOT EXISTS attention_regions JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS organic_protocol JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_leaf_scans_capture_source'
          AND conrelid = 'public.leaf_scans'::regclass
    ) THEN
        ALTER TABLE public.leaf_scans
            ADD CONSTRAINT chk_leaf_scans_capture_source
            CHECK (capture_source IN ('camera', 'upload', 'sample'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_leaf_scans_xai_method'
          AND conrelid = 'public.leaf_scans'::regclass
    ) THEN
        ALTER TABLE public.leaf_scans
            ADD CONSTRAINT chk_leaf_scans_xai_method
            CHECK (
                xai_method IS NULL
                OR xai_method IN ('gradcam_mobilenetv2', 'opencv_lesion_saliency')
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_leaf_scans_attention_regions_array'
          AND conrelid = 'public.leaf_scans'::regclass
    ) THEN
        ALTER TABLE public.leaf_scans
            ADD CONSTRAINT chk_leaf_scans_attention_regions_array
            CHECK (jsonb_typeof(attention_regions) = 'array');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_leaf_scans_organic_protocol_object'
          AND conrelid = 'public.leaf_scans'::regclass
    ) THEN
        ALTER TABLE public.leaf_scans
            ADD CONSTRAINT chk_leaf_scans_organic_protocol_object
            CHECK (jsonb_typeof(organic_protocol) = 'object');
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_leaf_scans_capture_source
    ON public.leaf_scans (capture_source, created_at DESC);

COMMIT;
