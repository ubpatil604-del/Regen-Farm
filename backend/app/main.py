"""FastAPI application wiring for RFIN Gadag Bengal Gram Operational Workbench."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import SupabaseNotConfiguredError
from app.routers import (
    account,
    advisory,
    chat,
    disease,
    field_logs,
    health,
    helpdesk,
    market,
    overview,
    soil,
    translate,
    voice,
    weather,
)
from app.services.dataset_loader import initialize_dataset_context

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_dataset_context()
    yield


def create_app() -> FastAPI:
    settings = get_settings()

    application = FastAPI(
        title="RFIN Gadag Bengal Gram Workbench API",
        description=(
            "Operational agronomic, leaf-scan, and APMC intelligence API "
            "strictly locked to Bengal Gram in Gadag District, Karnataka."
        ),
        version="0.2.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(SupabaseNotConfiguredError)
    async def supabase_not_configured_handler(
        _request: Request,
        exc: SupabaseNotConfiguredError,
    ) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    @application.get("/", include_in_schema=False)
    async def root_status() -> dict[str, str]:
        return {
            "service": "RFIN Gadag Bengal Gram Workbench API",
            "status": "ok",
            "health": "/api/health",
            "docs": "/docs",
        }

    application.include_router(health.router)
    application.include_router(account.router)
    application.include_router(overview.router)
    application.include_router(weather.router)
    application.include_router(translate.router)
    application.include_router(advisory.router)
    application.include_router(disease.router)
    application.include_router(market.router)
    application.include_router(soil.router)
    application.include_router(helpdesk.router)
    application.include_router(field_logs.router)
    application.include_router(voice.router)
    application.include_router(chat.router)

    return application


app = create_app()
