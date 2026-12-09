"""Strict Pydantic v2 schemas enforcing PROJECT_RULES.md domain locks."""

from app.schemas.advisory import (
    AdvisoryGenerateRequest,
    AdvisoryGenerateResponse,
    ExplainableAdvisory,
    RabiStageItem,
    TransitionYearPlan,
)
from app.schemas.common import (
    APMCName,
    BengalGramVariety,
    DatasetMode,
    LeafClass,
    LeafDiagnosisLabel,
    MSPYear,
    TalukId,
    TalukInfo,
    WaterSource,
    normalize_apmc_name,
    normalize_taluk_id,
)
from app.schemas.disease import (
    DiseaseClinicalInfo,
    LeafScanHistoryRow,
    LeafScanResponse,
)
from app.schemas.field_logs import FieldLogCreate, FieldLogRecord
from app.schemas.market import (
    APMCLedgerRow,
    APMCPriceRow,
    MarketPricesResponse,
    MSPBenchmark,
    RealizationRequest,
    RealizationResponse,
)
from app.schemas.overview import (
    CalcareousRiskStatus,
    HealthResponse,
    KPIItem,
    OverviewResponse,
    RegenerativeIndicatorRow,
)
from app.schemas.translate import (
    SupportedLang,
    TranslateBatchRequest,
    TranslateBatchResponse,
    TranslationProvider,
)
from app.schemas.weather import (
    TalukWeatherSummary,
    WeatherAgronomySignal,
    WeatherForecastDay,
)

__all__ = [
    "APMCLedgerRow",
    "APMCName",
    "APMCPriceRow",
    "AdvisoryGenerateRequest",
    "AdvisoryGenerateResponse",
    "BengalGramVariety",
    "CalcareousRiskStatus",
    "DatasetMode",
    "DiseaseClinicalInfo",
    "ExplainableAdvisory",
    "FieldLogCreate",
    "FieldLogRecord",
    "HealthResponse",
    "KPIItem",
    "LeafClass",
    "LeafDiagnosisLabel",
    "LeafScanHistoryRow",
    "LeafScanResponse",
    "MSPBenchmark",
    "MSPYear",
    "MarketPricesResponse",
    "OverviewResponse",
    "RabiStageItem",
    "RealizationRequest",
    "RealizationResponse",
    "RegenerativeIndicatorRow",
    "SupportedLang",
    "TalukId",
    "TalukInfo",
    "TalukWeatherSummary",
    "TransitionYearPlan",
    "TranslateBatchRequest",
    "TranslateBatchResponse",
    "TranslationProvider",
    "WaterSource",
    "WeatherAgronomySignal",
    "WeatherForecastDay",
    "normalize_apmc_name",
    "normalize_taluk_id",
]
