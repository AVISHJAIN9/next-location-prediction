"""
Entry point for Vercel Python serverless deployment.
The ASGI `app` callable is exposed at the module level.
"""

from app.main import app

# For local invocation directly via python index.py
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
