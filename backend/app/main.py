from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.services.ml_service import load_ml_artifacts
from backend.app.routers.api import router as api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_ml_artifacts()
    yield


app = FastAPI(
    title="HimSense AI API",
    description="Himalayan mountain hazard prediction, route risk scoring, and Explainable AI (XAI) travel advisories.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/")
def health_check():
    return {
        "status": "online",
        "service": "HimSense AI Backend",
        "active_corridor": "NH-3 (Shimla - Manali)",
    }
