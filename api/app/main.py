from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Next Location Prediction API",
    description="Backend API serving check-in history, feature extraction, and next-location Top-K predictions.",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

# CORS configuration for web frontend and local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check():
    """
    Health check endpoint to verify API and serverless function availability.
    """
    return {
        "status": "healthy",
        "service": "next-location-prediction-api",
        "version": "1.0.0",
        "models_available": ["markov"],
        "active_model": "markov",
    }


@app.get("/")
async def root():
    return {
        "message": "Next Location Prediction API is running. See /api/health or /api/docs"
    }
