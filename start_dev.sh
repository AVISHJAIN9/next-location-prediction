#!/usr/bin/env bash
# ==============================================================================
# 1-Click Localhost Dev Environment Launcher
# Next Location Prediction Platform
# Localhost ONLY: FastAPI (http://localhost:8000) + React/Vite (http://localhost:5173)
# ==============================================================================

set -e

# Resolve repository root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Ensure Homebrew toolchains (Python 3.11, Node, etc.) are in PATH
export PATH="/opt/homebrew/bin:$PATH"

echo "=================================================================="
echo " Starting Next Location Prediction Platform (Localhost Dev)"
echo "=================================================================="

# 1. Validate Host Toolchains (Python 3.10+ and Node.js)
echo "[1/5] Checking host environment requirements..."

# Determine python3 executable
PYTHON_BIN=""
if command -v python3.11 >/dev/null 2>&1; then
    PYTHON_BIN="python3.11"
elif command -v python3.12 >/dev/null 2>&1; then
    PYTHON_BIN="python3.12"
elif command -v python3.10 >/dev/null 2>&1; then
    PYTHON_BIN="python3.10"
elif command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
else
    echo "ERROR: Python 3 is not found in PATH. Please install Python 3.10+."
    exit 1
fi

PY_VERSION=$($PYTHON_BIN -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
PY_MAJOR=$($PYTHON_BIN -c "import sys; print(sys.version_info.major)")
PY_MINOR=$($PYTHON_BIN -c "import sys; print(sys.version_info.minor)")

if [ "$PY_MAJOR" -lt 3 ] || ([ "$PY_MAJOR" -eq 3 ] && [ "$PY_MINOR" -lt 10 ]); then
    echo "ERROR: Found Python $PY_VERSION, but Python 3.10+ is strictly required."
    exit 1
fi
echo "  - Python: OK ($PYTHON_BIN version $PY_VERSION)"

# Determine node and npm
if ! command -v node >/dev/null 2>&1; then
    if [ -x "/opt/homebrew/bin/node" ]; then
        export PATH="/opt/homebrew/bin:$PATH"
    fi
fi

if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js is not found in PATH. Please install Node.js 18+."
    exit 1
fi
echo "  - Node:   OK ($(node -v))"

# 2. Check / Provision Python Virtual Environment
echo "[2/5] Checking Python backend virtual environment..."
VENV_DIR="$SCRIPT_DIR/backend/.venv"
VENV_PYTHON="$VENV_DIR/bin/python"
VENV_UVICORN="$VENV_DIR/bin/uvicorn"

if [ ! -d "$VENV_DIR" ] || [ ! -f "$VENV_PYTHON" ]; then
    echo "  - Provisioning backend virtual environment in $VENV_DIR..."
    $PYTHON_BIN -m venv "$VENV_DIR"
    "$VENV_DIR/bin/pip" install --upgrade pip setuptools wheel
    "$VENV_DIR/bin/pip" install -r "$SCRIPT_DIR/backend/requirements.txt"
else
    echo "  - Virtual environment found: $VENV_DIR"
fi

# 3. Check / Provision Frontend Node Modules
echo "[3/5] Checking frontend dependencies..."
if [ ! -d "$SCRIPT_DIR/frontend/node_modules" ]; then
    echo "  - Installing frontend packages via npm..."
    (cd "$SCRIPT_DIR/frontend" && npm install)
else
    echo "  - Frontend packages verified."
fi

# 4. Check / Seed Local SQLite Database
echo "[4/5] Checking SQLite database and seed data..."
DB_FILE="$SCRIPT_DIR/backend/next_location.db"
if [ ! -f "$DB_FILE" ]; then
    echo "  - Database $DB_FILE not found. Running Alembic migrations..."
    (cd "$SCRIPT_DIR/backend" && "$VENV_PYTHON" -m alembic upgrade head)
    echo "  - Seeding Bengaluru venues, 5 demo personas, and check-in history..."
    "$VENV_PYTHON" "$SCRIPT_DIR/scripts/seed_db.py"
    echo "  - Rebuilding data pipeline feature stores and splits..."
    "$VENV_PYTHON" "$SCRIPT_DIR/scripts/data_pipeline.py"
else
    echo "  - SQLite database present: $DB_FILE"
fi

# 5. Launch Backend & Frontend with Clean Process Management
echo "[5/5] Launching FastAPI backend and Vite frontend..."

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
    echo ""
    echo "=================================================================="
    echo " Shutting down servers gracefully..."
    echo "=================================================================="
    if [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
        echo " Stopping Vite frontend (PID: $FRONTEND_PID)..."
        kill -TERM "$FRONTEND_PID" 2>/dev/null || true
    fi
    if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo " Stopping FastAPI backend (PID: $BACKEND_PID)..."
        kill -TERM "$BACKEND_PID" 2>/dev/null || true
    fi
    # Wait for processes to exit
    wait "$BACKEND_PID" 2>/dev/null || true
    wait "$FRONTEND_PID" 2>/dev/null || true
    echo " All processes terminated. Clean exit."
    exit 0
}

# Trap termination signals
trap cleanup SIGINT SIGTERM EXIT

# Start FastAPI backend
"$VENV_UVICORN" backend.app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir backend --reload-dir ml_models &
BACKEND_PID=$!

# Wait for backend health before launching frontend
echo " Waiting for FastAPI backend to be ready on http://127.0.0.1:8000/health..."
MAX_TRIES=30
COUNT=0
while [ $COUNT -lt $MAX_TRIES ]; do
    if curl -s http://127.0.0.1:8000/health >/dev/null 2>&1; then
        echo " Backend is healthy and accepting connections."
        break
    fi
    sleep 0.5
    COUNT=$((COUNT + 1))
done

# Start Vite frontend
(cd "$SCRIPT_DIR/frontend" && npm run dev -- --host 127.0.0.1 --port 5173) &
FRONTEND_PID=$!

# Display startup banner
echo ""
echo "=================================================================="
echo " PLATFORM READY (Localhost Execution):"
echo "=================================================================="
echo " - React Frontend UI:  http://localhost:5173"
echo " - FastAPI Backend:    http://localhost:8000"
echo " - Interactive Docs:   http://localhost:8000/docs"
echo " - WebSocket Stream:   ws://localhost:8000/ws/location/{user_id}"
echo ""
echo " Demo Accounts (password: password123):"
echo "   1. aarav@demo.local     (Daily Commuter / Indiranagar)"
echo "   2. maya@demo.local      (University Student / Jayanagar)"
echo "   3. rohan@demo.local     (Remote Developer / Koramangala)"
echo "   4. priya@demo.local     (Fitness & Cafe / HSR Layout)"
echo "   5. coldstart@demo.local (Cold-Start Persona / Zero History)"
echo "=================================================================="
echo " Press CTRL+C to stop both servers."
echo ""

# Wait on background processes
wait "$BACKEND_PID" "$FRONTEND_PID"
