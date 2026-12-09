-- ============================================================================
-- RFIN Gadag Bengal Gram Operational Workbench — Seed Data (Gadag District, KA)
-- Execute AFTER supabase/schema.sql in the Supabase SQL Editor.
-- MSP Benchmarks for OWID Market Charts (Bengal Gram / Chana):
--   * RMS 2026-27 MSP: INR 5,875.00 / quintal
--   * RMS 2027-28 MSP: INR 5,958.00 / quintal
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Seed all 7 Taluks of Gadag District
-- ----------------------------------------------------------------------------
INSERT INTO public.taluks (
    id,
    name_en,
    name_kn,
    lat,
    lng,
    agro_zone,
    dominant_soil,
    default_ph,
    avg_rabi_rainfall_mm,
    avg_moisture_index,
    nearest_apmc,
    haulage_km
) VALUES
    (
        'gadag',
        'Gadag',
        'ಗದಗ',
        15.42980,
        75.62970,
        'Northern Dry Zone (Zone 3)',
        'Medium-to-Deep Black Cotton (Calcareous Vertisol)',
        7.8,
        128.0,
        0.46,
        'Gadag',
        3.0
    ),
    (
        'rona',
        'Rona',
        'ರೋಣ',
        15.69940,
        75.73410,
        'Northern Dry Zone (Zone 3)',
        'Deep Black Cotton (Calcareous Vertisol)',
        8.1,
        118.0,
        0.48,
        'Rona',
        2.5
    ),
    (
        'nargund',
        'Nargund',
        'ನರಗುಂದ',
        15.72300,
        75.38670,
        'Northern Dry Zone (Zone 3)',
        'Deep Black Cotton (Heavy Calcareous Clay)',
        8.2,
        112.0,
        0.52,
        'Nargund',
        2.5
    ),
    (
        'shirahatti',
        'Shirahatti',
        'ಶಿರಹಟ್ಟಿ',
        15.23130,
        75.57720,
        'Northern Dry Zone / Transitional Margin (Zone 3-8)',
        'Red Loam & Medium Black Cotton Mix',
        7.4,
        138.0,
        0.44,
        'Laxmeshwar',
        20.0
    ),
    (
        'mundaragi',
        'Mundaragi',
        'ಮುಂಡರಗಿ',
        15.20680,
        75.88390,
        'Northern Dry Zone (Zone 3)',
        'Red Sandy Loam & Shallow Calcareous Black',
        7.7,
        105.0,
        0.39,
        'Mundaragi',
        2.5
    ),
    (
        'gajendragad',
        'Gajendragad',
        'ಗಜೇಂದ್ರಗಡ',
        15.73630,
        75.96980,
        'Northern Dry Zone (Zone 3)',
        'Red Sandy Loam with Shallow Black Pockets',
        7.5,
        110.0,
        0.40,
        'Rona',
        27.0
    ),
    (
        'lakshmeshwar',
        'Lakshmeshwar',
        'ಲಕ್ಷ್ಮೇಶ್ವರ',
        15.12690,
        75.46940,
        'Northern Dry Zone / Transitional Margin (Zone 3-8)',
        'Medium Black Cotton & Red Loam',
        7.6,
        142.0,
        0.47,
        'Laxmeshwar',
        2.0
    )
ON CONFLICT (id) DO UPDATE SET
    name_en = EXCLUDED.name_en,
    name_kn = EXCLUDED.name_kn,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    agro_zone = EXCLUDED.agro_zone,
    dominant_soil = EXCLUDED.dominant_soil,
    default_ph = EXCLUDED.default_ph,
    avg_rabi_rainfall_mm = EXCLUDED.avg_rabi_rainfall_mm,
    avg_moisture_index = EXCLUDED.avg_moisture_index,
    nearest_apmc = EXCLUDED.nearest_apmc,
    haulage_km = EXCLUDED.haulage_km;

-- ----------------------------------------------------------------------------
-- 2. Seed 8 Weeks of Bengal Gram Prices Across All 5 Gadag APMCs
-- Dates: Weekly Monday yard summaries (2026-10-19 through 2026-12-07)
-- Desi varieties track around RMS 2026-27 (5875) & 2027-28 (5958) MSP bands;
-- Kabuli Kripa reflects bold-Kabuli market premium.
-- ----------------------------------------------------------------------------
INSERT INTO public.apmc_prices (
    apmc_name,
    taluk_id,
    commodity,
    variety,
    modal_price_qtl,
    min_price_qtl,
    max_price_qtl,
    arrivals_tonnes,
    recorded_date
) VALUES
    -- ======================= GADAG APMC (taluk: gadag) =======================
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            5940.00, 5690.00, 6180.00, 118.50, '2026-10-19'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6020.00, 5780.00, 6240.00,  94.20, '2026-10-19'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        5975.00, 5730.00, 6200.00,  76.40, '2026-10-19'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5890.00, 5640.00, 6110.00,  42.80, '2026-10-19'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     7920.00, 7450.00, 8290.00,  28.60, '2026-10-19'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            5985.00, 5740.00, 6220.00, 124.00, '2026-10-26'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6065.00, 5810.00, 6290.00,  98.60, '2026-10-26'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        6010.00, 5765.00, 6250.00,  81.00, '2026-10-26'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5925.00, 5675.00, 6150.00,  45.20, '2026-10-26'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     8010.00, 7560.00, 8380.00,  31.40, '2026-10-26'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            5950.00, 5700.00, 6170.00, 136.40, '2026-11-02'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6015.00, 5770.00, 6240.00, 106.80, '2026-11-02'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        5970.00, 5720.00, 6190.00,  88.50, '2026-11-02'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5880.00, 5630.00, 6090.00,  49.10, '2026-11-02'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     7960.00, 7510.00, 8320.00,  34.00, '2026-11-02'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            5895.00, 5640.00, 6120.00, 148.90, '2026-11-09'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 5960.00, 5710.00, 6185.00, 114.30, '2026-11-09'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        5915.00, 5665.00, 6140.00,  92.70, '2026-11-09'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5835.00, 5580.00, 6045.00,  53.60, '2026-11-09'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     7880.00, 7420.00, 8240.00,  36.80, '2026-11-09'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            5925.00, 5680.00, 6160.00, 141.20, '2026-11-16'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 5995.00, 5740.00, 6225.00, 109.50, '2026-11-16'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        5945.00, 5690.00, 6175.00,  89.40, '2026-11-16'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5865.00, 5610.00, 6080.00,  50.20, '2026-11-16'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     7940.00, 7490.00, 8310.00,  33.10, '2026-11-16'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            6010.00, 5770.00, 6250.00, 129.60, '2026-11-23'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6090.00, 5840.00, 6320.00, 102.00, '2026-11-23'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        6035.00, 5790.00, 6270.00,  83.60, '2026-11-23'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            5955.00, 5705.00, 6180.00,  46.40, '2026-11-23'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     8090.00, 7640.00, 8440.00,  29.80, '2026-11-23'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            6115.00, 5865.00, 6360.00, 114.80, '2026-11-30'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6190.00, 5940.00, 6435.00,  91.40, '2026-11-30'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        6135.00, 5880.00, 6380.00,  75.20, '2026-11-30'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            6045.00, 5790.00, 6280.00,  41.90, '2026-11-30'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     8210.00, 7760.00, 8560.00,  27.50, '2026-11-30'),

    ('Gadag', 'gadag', 'Bengal Gram', 'JG-11',            6185.00, 5930.00, 6430.00, 108.30, '2026-12-07'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Super Annigeri-1', 6260.00, 6010.00, 6510.00,  86.70, '2026-12-07'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JAKI-9218',        6210.00, 5955.00, 6450.00,  71.80, '2026-12-07'),
    ('Gadag', 'gadag', 'Bengal Gram', 'JG-14',            6110.00, 5860.00, 6340.00,  38.50, '2026-12-07'),
    ('Gadag', 'gadag', 'Bengal Gram', 'Kabuli Kripa',     8320.00, 7870.00, 8680.00,  25.20, '2026-12-07'),

    -- ======================= RONA APMC (taluk: rona) =========================
    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5890.00, 5650.00, 6120.00,  84.50, '2026-10-19'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   5965.00, 5720.00, 6190.00,  71.20, '2026-10-19'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5920.00, 5675.00, 6145.00,  56.80, '2026-10-19'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5840.00, 5595.00, 6060.00,  31.40, '2026-10-19'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7810.00, 7380.00, 8160.00,  16.90, '2026-10-19'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5930.00, 5690.00, 6160.00,  89.00, '2026-10-26'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   6005.00, 5760.00, 6230.00,  74.60, '2026-10-26'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5955.00, 5710.00, 6180.00,  59.20, '2026-10-26'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5875.00, 5630.00, 6095.00,  33.00, '2026-10-26'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7890.00, 7450.00, 8240.00,  18.20, '2026-10-26'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5885.00, 5640.00, 6110.00,  96.30, '2026-11-02'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   5950.00, 5705.00, 6175.00,  80.10, '2026-11-02'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5905.00, 5660.00, 6130.00,  63.40, '2026-11-02'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5820.00, 5575.00, 6040.00,  35.70, '2026-11-02'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7835.00, 7390.00, 8190.00,  19.50, '2026-11-02'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5825.00, 5580.00, 6045.00, 105.40, '2026-11-09'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   5890.00, 5645.00, 6115.00,  86.80, '2026-11-09'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5845.00, 5600.00, 6070.00,  68.10, '2026-11-09'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5770.00, 5530.00, 5985.00,  38.90, '2026-11-09'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7760.00, 7320.00, 8110.00,  21.00, '2026-11-09'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5860.00, 5615.00, 6085.00,  98.70, '2026-11-16'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   5925.00, 5680.00, 6150.00,  81.90, '2026-11-16'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5880.00, 5635.00, 6105.00,  64.50, '2026-11-16'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5805.00, 5560.00, 6025.00,  36.10, '2026-11-16'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7825.00, 7380.00, 8180.00,  18.80, '2026-11-16'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              5945.00, 5700.00, 6180.00,  90.20, '2026-11-23'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   6020.00, 5775.00, 6250.00,  75.40, '2026-11-23'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          5970.00, 5725.00, 6200.00,  59.80, '2026-11-23'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5895.00, 5650.00, 6115.00,  32.60, '2026-11-23'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       7970.00, 7520.00, 8330.00,  17.40, '2026-11-23'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              6045.00, 5800.00, 6280.00,  81.60, '2026-11-30'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   6120.00, 5870.00, 6355.00,  68.90, '2026-11-30'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          6070.00, 5820.00, 6305.00,  54.30, '2026-11-30'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              5985.00, 5735.00, 6215.00,  29.80, '2026-11-30'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       8095.00, 7640.00, 8450.00,  15.60, '2026-11-30'),

    ('Rona', 'rona', 'Bengal Gram', 'JG-11',              6110.00, 5860.00, 6350.00,  76.40, '2026-12-07'),
    ('Rona', 'rona', 'Bengal Gram', 'Super Annigeri-1',   6185.00, 5935.00, 6425.00,  64.50, '2026-12-07'),
    ('Rona', 'rona', 'Bengal Gram', 'JAKI-9218',          6135.00, 5885.00, 6375.00,  51.00, '2026-12-07'),
    ('Rona', 'rona', 'Bengal Gram', 'JG-14',              6045.00, 5795.00, 6275.00,  27.40, '2026-12-07'),
    ('Rona', 'rona', 'Bengal Gram', 'Kabuli Kripa',       8190.00, 7735.00, 8550.00,  14.20, '2026-12-07'),

    -- ===================== NARGUND APMC (taluk: nargund) =====================
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5915.00, 5670.00, 6150.00,  78.40, '2026-10-19'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 5990.00, 5745.00, 6220.00,  66.10, '2026-10-19'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        5945.00, 5700.00, 6175.00,  58.00, '2026-10-19'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5860.00, 5615.00, 6085.00,  29.50, '2026-10-19'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     7870.00, 7420.00, 8220.00,  19.80, '2026-10-19'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5960.00, 5715.00, 6190.00,  82.10, '2026-10-26'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 6035.00, 5790.00, 6265.00,  69.80, '2026-10-26'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        5985.00, 5740.00, 6215.00,  61.30, '2026-10-26'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5900.00, 5655.00, 6125.00,  31.20, '2026-10-26'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     7955.00, 7500.00, 8310.00,  21.40, '2026-10-26'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5920.00, 5675.00, 6145.00,  88.90, '2026-11-02'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 5985.00, 5740.00, 6210.00,  75.00, '2026-11-02'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        5940.00, 5695.00, 6165.00,  65.70, '2026-11-02'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5855.00, 5610.00, 6075.00,  34.10, '2026-11-02'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     7905.00, 7450.00, 8260.00,  22.90, '2026-11-02'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5860.00, 5615.00, 6085.00,  96.50, '2026-11-09'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 5930.00, 5685.00, 6155.00,  81.20, '2026-11-09'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        5885.00, 5640.00, 6110.00,  70.40, '2026-11-09'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5800.00, 5560.00, 6015.00,  36.80, '2026-11-09'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     7830.00, 7380.00, 8185.00,  24.60, '2026-11-09'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5895.00, 5650.00, 6120.00,  91.00, '2026-11-16'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 5965.00, 5720.00, 6190.00,  76.90, '2026-11-16'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        5920.00, 5675.00, 6145.00,  66.20, '2026-11-16'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5835.00, 5590.00, 6055.00,  34.50, '2026-11-16'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     7895.00, 7440.00, 8250.00,  22.10, '2026-11-16'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            5980.00, 5735.00, 6215.00,  84.30, '2026-11-23'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 6055.00, 5810.00, 6285.00,  71.40, '2026-11-23'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        6005.00, 5760.00, 6235.00,  61.80, '2026-11-23'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            5925.00, 5680.00, 6150.00,  31.70, '2026-11-23'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     8035.00, 7580.00, 8395.00,  20.30, '2026-11-23'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            6080.00, 5835.00, 6320.00,  76.80, '2026-11-30'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 6155.00, 5910.00, 6390.00,  64.20, '2026-11-30'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        6105.00, 5860.00, 6340.00,  56.50, '2026-11-30'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            6015.00, 5770.00, 6245.00,  28.90, '2026-11-30'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     8155.00, 7700.00, 8515.00,  18.60, '2026-11-30'),

    ('Nargund', 'nargund', 'Bengal Gram', 'JG-11',            6150.00, 5900.00, 6390.00,  72.10, '2026-12-07'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Super Annigeri-1', 6225.00, 5975.00, 6465.00,  60.40, '2026-12-07'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JAKI-9218',        6175.00, 5925.00, 6415.00,  53.20, '2026-12-07'),
    ('Nargund', 'nargund', 'Bengal Gram', 'JG-14',            6080.00, 5830.00, 6310.00,  26.40, '2026-12-07'),
    ('Nargund', 'nargund', 'Bengal Gram', 'Kabuli Kripa',     8265.00, 7810.00, 8625.00,  17.10, '2026-12-07'),

    -- ============== LAXMESHWAR APMC (taluk: lakshmeshwar) ====================
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5845.00, 5600.00, 6070.00, 61.20, '2026-10-19'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5915.00, 5670.00, 6140.00, 52.80, '2026-10-19'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5875.00, 5630.00, 6100.00, 41.50, '2026-10-19'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5805.00, 5560.00, 6025.00, 34.60, '2026-10-19'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7740.00, 7310.00, 8090.00, 14.20, '2026-10-19'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5880.00, 5635.00, 6105.00, 64.80, '2026-10-26'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5955.00, 5710.00, 6180.00, 55.40, '2026-10-26'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5910.00, 5665.00, 6135.00, 43.90, '2026-10-26'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5835.00, 5590.00, 6055.00, 36.20, '2026-10-26'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7815.00, 7380.00, 8165.00, 15.10, '2026-10-26'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5830.00, 5585.00, 6050.00, 70.50, '2026-11-02'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5895.00, 5650.00, 6120.00, 60.10, '2026-11-02'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5855.00, 5610.00, 6080.00, 47.20, '2026-11-02'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5780.00, 5535.00, 6000.00, 39.00, '2026-11-02'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7760.00, 7325.00, 8110.00, 16.40, '2026-11-02'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5775.00, 5530.00, 5995.00, 77.30, '2026-11-09'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5840.00, 5595.00, 6060.00, 65.80, '2026-11-09'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5795.00, 5550.00, 6015.00, 51.40, '2026-11-09'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5725.00, 5485.00, 5940.00, 42.10, '2026-11-09'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7685.00, 7250.00, 8035.00, 17.80, '2026-11-09'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5805.00, 5560.00, 6025.00, 72.90, '2026-11-16'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5870.00, 5625.00, 6095.00, 62.00, '2026-11-16'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5825.00, 5580.00, 6050.00, 48.60, '2026-11-16'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5755.00, 5510.00, 5975.00, 39.40, '2026-11-16'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7745.00, 7310.00, 8095.00, 15.90, '2026-11-16'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5890.00, 5645.00, 6120.00, 66.40, '2026-11-23'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 5960.00, 5715.00, 6190.00, 56.70, '2026-11-23'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        5915.00, 5670.00, 6140.00, 44.80, '2026-11-23'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5845.00, 5600.00, 6065.00, 36.10, '2026-11-23'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     7885.00, 7440.00, 8240.00, 14.50, '2026-11-23'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            5990.00, 5745.00, 6225.00, 59.80, '2026-11-30'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 6065.00, 5820.00, 6295.00, 51.20, '2026-11-30'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        6015.00, 5770.00, 6245.00, 40.30, '2026-11-30'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5935.00, 5690.00, 6160.00, 32.80, '2026-11-30'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     8010.00, 7560.00, 8365.00, 13.00, '2026-11-30'),

    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-11',            6055.00, 5810.00, 6290.00, 55.90, '2026-12-07'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Super Annigeri-1', 6130.00, 5880.00, 6365.00, 47.60, '2026-12-07'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JAKI-9218',        6080.00, 5830.00, 6315.00, 37.90, '2026-12-07'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'JG-14',            5995.00, 5745.00, 6225.00, 30.40, '2026-12-07'),
    ('Laxmeshwar', 'lakshmeshwar', 'Bengal Gram', 'Kabuli Kripa',     8110.00, 7660.00, 8465.00, 12.10, '2026-12-07'),

    -- =================== MUNDARAGI APMC (taluk: mundaragi) ===================
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5795.00, 5550.00, 6015.00, 42.60, '2026-10-19'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5865.00, 5620.00, 6085.00, 36.40, '2026-10-19'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5825.00, 5580.00, 6045.00, 29.10, '2026-10-19'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5755.00, 5510.00, 5975.00, 24.80, '2026-10-19'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7660.00, 7230.00, 8010.00,  9.40, '2026-10-19'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5830.00, 5585.00, 6050.00, 45.10, '2026-10-26'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5900.00, 5655.00, 6120.00, 38.90, '2026-10-26'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5855.00, 5610.00, 6075.00, 31.20, '2026-10-26'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5785.00, 5540.00, 6005.00, 26.00, '2026-10-26'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7725.00, 7290.00, 8075.00, 10.20, '2026-10-26'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5775.00, 5530.00, 5995.00, 49.40, '2026-11-02'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5840.00, 5595.00, 6060.00, 42.30, '2026-11-02'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5800.00, 5555.00, 6020.00, 33.80, '2026-11-02'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5730.00, 5485.00, 5945.00, 28.50, '2026-11-02'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7670.00, 7240.00, 8015.00, 11.10, '2026-11-02'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5715.00, 5470.00, 5935.00, 54.80, '2026-11-09'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5785.00, 5540.00, 6005.00, 46.70, '2026-11-09'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5740.00, 5495.00, 5960.00, 37.00, '2026-11-09'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5675.00, 5435.00, 5890.00, 31.40, '2026-11-09'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7595.00, 7170.00, 7940.00, 12.30, '2026-11-09'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5745.00, 5500.00, 5965.00, 51.20, '2026-11-16'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5815.00, 5570.00, 6035.00, 43.80, '2026-11-16'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5770.00, 5525.00, 5990.00, 34.60, '2026-11-16'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5705.00, 5460.00, 5920.00, 29.20, '2026-11-16'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7650.00, 7220.00, 7995.00, 10.80, '2026-11-16'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5835.00, 5590.00, 6060.00, 46.50, '2026-11-23'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 5905.00, 5660.00, 6130.00, 39.40, '2026-11-23'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5860.00, 5615.00, 6085.00, 31.90, '2026-11-23'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5790.00, 5545.00, 6010.00, 26.70, '2026-11-23'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7790.00, 7350.00, 8140.00,  9.90, '2026-11-23'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5930.00, 5685.00, 6160.00, 41.80, '2026-11-30'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 6005.00, 5760.00, 6235.00, 35.60, '2026-11-30'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        5955.00, 5710.00, 6185.00, 28.40, '2026-11-30'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5880.00, 5635.00, 6105.00, 23.90, '2026-11-30'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     7915.00, 7470.00, 8270.00,  8.80, '2026-11-30'),

    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-11',            5995.00, 5750.00, 6230.00, 38.90, '2026-12-07'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Super Annigeri-1', 6070.00, 5820.00, 6300.00, 33.10, '2026-12-07'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JAKI-9218',        6020.00, 5770.00, 6250.00, 26.50, '2026-12-07'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'JG-14',            5940.00, 5690.00, 6170.00, 22.10, '2026-12-07'),
    ('Mundaragi', 'mundaragi', 'Bengal Gram', 'Kabuli Kripa',     8015.00, 7570.00, 8370.00,  8.10, '2026-12-07')
ON CONFLICT (apmc_name, variety, recorded_date) DO UPDATE SET
    taluk_id = EXCLUDED.taluk_id,
    commodity = EXCLUDED.commodity,
    modal_price_qtl = EXCLUDED.modal_price_qtl,
    min_price_qtl = EXCLUDED.min_price_qtl,
    max_price_qtl = EXCLUDED.max_price_qtl,
    arrivals_tonnes = EXCLUDED.arrivals_tonnes;

-- ----------------------------------------------------------------------------
-- 3. Seed 5 Initial Ground-Truth Field Logs Across Gadag Taluks
-- Deterministic UUIDs make re-running seed_gadag.sql idempotent.
-- ----------------------------------------------------------------------------
INSERT INTO public.field_logs (
    id,
    taluk_id,
    variety,
    advisory_followed,
    observed_outcome,
    yield_qtl_per_acre,
    notes,
    created_at
) VALUES
    (
        '11111111-1111-4111-8111-000000000001',
        'gadag',
        'JG-11',
        TRUE,
        'Uniform crop stand; negligible Fusarium wilt (<2% incidence)',
        6.80,
        'Seed treated with Trichoderma viride (4 g/kg) and Rhizobium biofertilizer before mid-October sowing in medium black cotton soil (pH 7.8). One protective irrigation given at pod-filling.',
        '2026-11-28T09:15:00+05:30'
    ),
    (
        '11111111-1111-4111-8111-000000000002',
        'rona',
        'Super Annigeri-1',
        TRUE,
        'Early calcareous iron chlorosis reversed within 10 days',
        6.45,
        'Applied foliar 0.5% FeSO4 + 0.1% citric acid at 28 DAS on calcareous deep black soil (pH 8.1); avoided excess flood irrigation during vegetative growth.',
        '2026-11-30T11:30:00+05:30'
    ),
    (
        '11111111-1111-4111-8111-000000000003',
        'nargund',
        'JAKI-9218',
        FALSE,
        'Moderate Helicoverpa pod borer damage (~14% pods affected)',
        4.60,
        'Pheromone traps (4/acre) and neem NSKE 5% spray skipped during early flowering; reactive chemical spray applied late after larval tunneling began.',
        '2026-12-02T16:10:00+05:30'
    ),
    (
        '11111111-1111-4111-8111-000000000004',
        'shirahatti',
        'JG-14',
        TRUE,
        'Strong terminal heat tolerance; bold clean Desi grain quality',
        5.90,
        'Late-October sowing after Kharif groundnut in red-black transition loam (pH 7.4); inter-row dust mulching conserved residual moisture.',
        '2026-12-04T10:45:00+05:30'
    ),
    (
        '11111111-1111-4111-8111-000000000005',
        'mundaragi',
        'Kabuli Kripa',
        FALSE,
        'Patchy emergence and dry root rot pockets in moisture-stressed strip',
        3.85,
        'Sown on rainfed shallow red sandy loam (pH 7.7) without protective farm-pond irrigation or organic mulch; moisture deficit accelerated Rhizoctonia bataticola.',
        '2026-12-06T14:20:00+05:30'
    )
ON CONFLICT (id) DO UPDATE SET
    taluk_id = EXCLUDED.taluk_id,
    variety = EXCLUDED.variety,
    advisory_followed = EXCLUDED.advisory_followed,
    observed_outcome = EXCLUDED.observed_outcome,
    yield_qtl_per_acre = EXCLUDED.yield_qtl_per_acre,
    notes = EXCLUDED.notes,
    created_at = EXCLUDED.created_at;

COMMIT;
