@echo off
REM ==============================================================================
REM 1-Click Localhost Dev Environment Launcher for Windows
REM Next Location Prediction Platform
REM Localhost ONLY: FastAPI (http://localhost:8000) + React/Vite (http://localhost:5173)
REM ==============================================================================

setlocal enabledelayedexpansion

echo ==================================================================
echo  Starting Next Location Prediction Platform (Windows Localhost)
echo ==================================================================

REM 1. Check Python
echo [1/5] Checking Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH. Please install Python 3.10+.
    pause
    exit /b 1
)

REM 2. Check Node
echo [2/5] Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH. Please install Node.js 18+.
    pause
    exit /b 1
)

REM 3. Virtual Environment
echo [3/5] Checking backend virtual environment...
if not exist "backend\.venv" (
    echo   - Creating virtual environment in backend\.venv...
    python -m venv backend\.venv
    call backend\.venv\Scripts\pip install --upgrade pip setuptools wheel
    call backend\.venv\Scripts\pip install -r backend\requirements.txt
) else (
    echo   - Virtual environment found.
)

REM 4. Frontend Packages
echo [4/5] Checking frontend packages...
if not exist "frontend\node_modules" (
    echo   - Installing frontend packages...
    cd frontend && call npm install && cd ..
) else (
    echo   - Frontend packages verified.
)

REM 5. SQLite Database
echo [5/5] Checking database...
if not exist "backend\next_location.db" (
    echo   - Running Alembic migrations...
    cd backend && ..\backend\.venv\Scripts\python -m alembic upgrade head && cd ..
    echo   - Seeding database...
    backend\.venv\Scripts\python scripts\seed_db.py
    backend\.venv\Scripts\python scripts\data_pipeline.py
)

echo.
echo ==================================================================
echo  PLATFORM READY (Localhost Execution):
echo ==================================================================
echo  - React Frontend UI:  http://localhost:5173
echo  - FastAPI Backend:    http://localhost:8000
echo  - Interactive Docs:   http://localhost:8000/docs
echo  - WebSocket Stream:   ws://localhost:8000/ws/location/{user_id}
echo.
echo  Demo Accounts (password: demo123):
echo    1. aditi@urbantech.in   (Tech Professional / Indiranagar)
echo    2. rahul@student.in     (University Student / Malleshwaram)
echo    3. priya@freelance.in   (Freelance Designer / Koramangala)
echo    4. vikram@execblr.in    (Corporate Executive / Whitefield)
echo    5. sneha@fitnessblr.in  (Fitness ^& Health / HSR Layout)
echo ==================================================================
echo.

start "FastAPI Backend" cmd /k "backend\.venv\Scripts\uvicorn backend.app.main:app --host 127.0.0.1 --port 8000"
start "Vite Frontend" cmd /k "cd frontend && npm run dev -- --host 127.0.0.1 --port 5173"
