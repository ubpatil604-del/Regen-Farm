# PROJECT_RULES.md — RFIN Gadag Bengal Gram Operational Workbench

> **Status:** Persistent & Non-Negotiable. Every subsequent phase (backend services, ML/vision inference, frontend workbench, charts, and tests) MUST obey all constraints in this document.

---

## 1. Domain Lock (Strict Boundaries)

### 1.1 Crop Scope
- **Allowed Crop:** Strictly **Bengal Gram** (*Cicer arietinum* / ಕಡಲೆ / Kadale).
- Do NOT introduce other crops as primary targets in advisories, leaf-scan classifiers, APMC market trackers, or farm profile primary crop fields.
- Other Kharif crops (e.g., Kharif Maize, Kharif Green Gram, Kharif Groundnut, Kharif Cotton, Pearl Millet, Fallow) may appear **only** inside `farm_profiles.previous_crop` as historical rotation context for Rabi Bengal Gram soil/disease risk scoring.

### 1.2 Geographic Scope — Gadag District, Karnataka Only
- **Agro-Climatic Context:** Northern Dry Zone (Zone 3) of Karnataka and transitional border toward Zone 8; low/erratic Rabi rainfall (~105–145 mm Oct–Dec) with residual moisture reliance on calcareous Black Cotton Soils (Vertisols, pH 7.6–8.3) and Red Sandy Loams (Alfisols, pH 7.2–7.7).
- **Allowed Taluks (Exactly 7):**
  1. `gadag` — **Gadag** (`ಗದಗ`)
  2. `rona` — **Rona** (`ರೋಣ`)
  3. `nargund` — **Nargund** (`ನರಗುಂದ`)
  4. `shirahatti` — **Shirahatti** (`ಶಿರಹಟ್ಟಿ`)
  5. `mundaragi` — **Mundaragi** (`ಮುಂಡರಗಿ`)
  6. `gajendragad` — **Gajendragad** (`ಗಜೇಂದ್ರಗಡ`)
  7. `lakshmeshwar` — **Lakshmeshwar** (`ಲಕ್ಷ್ಮೇಶ್ವರ`)
- **Allowed APMC Yards (Exactly 5):**
  1. `Gadag`
  2. `Rona`
  3. `Laxmeshwar`
  4. `Mundaragi`
  5. `Nargund`
- **Approved Cultivars / Varieties (Exactly 5):**
  1. `JG-11`
  2. `Super Annigeri-1`
  3. `JAKI-9218`
  4. `JG-14`
  5. `Kabuli Kripa`

### 1.3 MSP & Market Benchmarks
- **RMS 2026-27 MSP Benchmark:** ₹5,875 / quintal
- **RMS 2027-28 MSP Benchmark:** ₹5,958 / quintal
- All price charts and haulage-adjusted net realization comparisons must clearly anchor against these official MSP lines.

### 1.4 Agronomic Accountability Standards
- Every advisory persisted in `advisory_records` must provide complete decision transparency:
  - `what_to_do`, `when_to_do`, `why_recommended`, `expected_benefit`
  - `confidence_score` (normalized probability `0.0000`–`1.0000`)
  - `risk_caveats` and `alternative_action`
  - `kvk_review_requested` boolean escalation hook (Krishi Vigyan Kendra, Hulkoti/Gadag)

---

## 2. Anti-AI-Slop UI Rules (Strict Visual & Interaction Contract)

### 2.1 Reference Archetypes
The UI must operate as a calm, dense, high-trust **agronomic and market workbench** modeled strictly after:
- **Zerodha Kite:** Dense tabular layout, restrained chrome, instant numeric scanning, zero decorative clutter.
- **GOV.UK Farming Services:** Plain-English/plain-Kannada action checklists, clear `4px` left-border callouts, unambiguous field warnings.
- **Our World in Data (OWID):** Clean multi-series charts, direct inline legend/benchmark labeling (RMS MSP lines), crisp light gridlines, zero chartjunk.
- **OpenET:** Geospatial taluk context and soil/moisture telemetry precision.

### 2.2 Color Palette Tokens
| Token | Hex | Usage |
| :--- | :--- | :--- |
| Canvas | `#FFFFFF` | Primary workbench canvas and data card backgrounds |
| Surface / Sidebar | `#F7F8FA` | Left navigation rail, table headers, subtle panel wells |
| Border | `#E2E5EA` | `1px solid #E2E5EA` hairline dividers and cell rules |
| Agronomic Green | `#14532D` | Primary actions, positive agronomic compliance, healthy canopy baseline |
| Alert Red | `#B91C1C` | Critical agronomic warnings, necrosis/disease alerts, GOV.UK `4px` left-border callouts (`border-left: 4px solid #B91C1C`) |
| Chart Blue | `#1D4ED8` | Primary analytical series, APMC modal price lines, interactive focus links |

### 2.3 Typography Rules
- **Primary Latin / UI:** `'IBM Plex Sans', sans-serif`
- **Kannada Script:** `'Noto Sans Kannada', sans-serif`
- **Tabular Telemetry & Numerals:** `'IBM Plex Mono', monospace` with `font-variant-numeric: tabular-nums` enforced on **all** prices (₹/qtl), pH values, percentages, lat/lng coordinates, arrival tonnages, yields, and confidence scores.

### 2.4 Strictly Banned UI Patterns
The following patterns are **STRICTLY FORBIDDEN** anywhere in the frontend:
- **NO** purple, magenta, or neon gradients (no decorative gradients of any kind).
- **NO** glassmorphism (`backdrop-filter: blur(...)`, translucent frosted panels).
- **NO** `Inter` or `Roboto` default font families.
- **NO** marketing hero sections, promotional banners, testimonials, or SaaS landing copy.
- **NO** rounded pill badges (`border-radius: 9999px` status pills) — use sharp `2px`–`4px` rectangular tags or plain monospace text labels.
- **NO** pulsing dots, ping animations, or fake "live AI thinking" spinners/pulses.
- **NO** sparkle icons, magic wand icons, or AI-fluff iconography.
- **NO** emoji icons anywhere in UI chrome, navigation, headers, buttons, alerts, or table cells.

---

## 3. Repository & Security Discipline

- **Monorepo Layout:**
  - `supabase/` — Authoritative PostgreSQL DDL (`schema.sql`) and Gadag seed data (`seed_gadag.sql`).
  - `backend/` — Python 3.11+ FastAPI services; local Bengal gram leaf datasets reside solely under `backend/data/` (gitignored except `.gitkeep`).
  - `frontend/` — React 19 + Vite TypeScript workbench.
- **Secrets & Model Artifacts:**
  - Never commit `.env` files, Supabase service-role keys, or model weights (`*.h5`, `*.pt`).
  - All environment keys must be documented in `.env.example` in both `backend/` and `frontend/`.
- **Database Integrity:**
  - Do not bypass foreign keys or domain `CHECK` constraints (`taluks`, `variety`, `apmc_name`, `commodity = 'Bengal Gram'`).
  - Keep RLS policies explicit and clearly documented before any production authentication rollout.
