import asyncio
import logging
from collections import defaultdict
from datetime import datetime, timezone
import threading
from typing import Any, Dict, List, Optional, Set
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

try:
    from backend.app.core.spatial import haversine_km, latlng_to_h3
    from backend.app.db.session import SessionLocal
    from backend.app.models.place import Place
    from backend.app.services.model_registry import cold_start_predict
except ImportError:
    from app.core.spatial import haversine_km, latlng_to_h3
    from app.db.session import SessionLocal
    from app.models.place import Place
    from app.services.model_registry import cold_start_predict

logger = logging.getLogger("app.ws")
router = APIRouter(tags=["WebSocket"])


class ConnectionManager:
    """
    Manages active WebSocket connections grouped by user_id.
    Thread-safe and async-safe.
    """

    def __init__(self):
        self._connections: Dict[int, Set[WebSocket]] = defaultdict(set)
        self._lock = threading.RLock()

    async def connect(self, websocket: WebSocket, user_id: int):
        await websocket.accept()
        with self._lock:
            self._connections[user_id].add(websocket)

    def disconnect(self, websocket: WebSocket, user_id: int):
        with self._lock:
            if user_id in self._connections and websocket in self._connections[user_id]:
                self._connections[user_id].remove(websocket)
                if not self._connections[user_id]:
                    del self._connections[user_id]

    async def broadcast_to_user(self, user_id: int, message: Dict[str, Any]):
        with self._lock:
            sockets = list(self._connections.get(user_id, set()))

        for ws in sockets:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send to user {user_id} socket: {e}")
                self.disconnect(ws, user_id)

    def get_active_count(self) -> int:
        with self._lock:
            return sum(len(conns) for conns in self._connections.values())


# Global singleton instance
connection_manager = ConnectionManager()


@router.websocket("/ws/location/{user_id}")
async def websocket_location_stream(websocket: WebSocket, user_id: int):
    """
    Real-time bidirectional WebSocket stream:
    1. Sends initial connection handshake.
    2. Receives live location updates {"type": "location_update", "lat": float, "lon": float}.
    3. Responds with spatial index, nearest venue, and real-time live predictions.
    4. Supports ping/pong heartbeat.
    """
    await connection_manager.connect(websocket, user_id)
    try:
        # Handshake greeting
        await websocket.send_json({
            "type": "connected",
            "user_id": user_id,
            "message": "Live location stream active",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })

        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type", "")

            if msg_type == "ping":
                await websocket.send_json({
                    "type": "pong",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })

            elif msg_type == "location_update":
                lat = float(data.get("lat", 40.7128))
                lon = float(data.get("lon", -74.0060))
                h3_cell = latlng_to_h3(lat, lon, res=8)

                # Query nearest place and quick predictions
                with SessionLocal() as db:
                    places = db.query(Place).all()
                    nearest_place = None
                    if places:
                        nearest_place = min(
                            places, key=lambda p: haversine_km(lat, lon, p.lat, p.lon)
                        )

                    live_preds = cold_start_predict(db, top_k=3, current_lat=lat, current_lon=lon)

                payload = {
                    "type": "live_position",
                    "user_id": user_id,
                    "lat": lat,
                    "lon": lon,
                    "h3_cell": h3_cell,
                    "nearest_place": {
                        "place_id": nearest_place.place_id if nearest_place else "unknown",
                        "name": nearest_place.name if nearest_place else "Unknown",
                        "category": nearest_place.category if nearest_place else "Unknown",
                        "distance_km": round(
                            haversine_km(lat, lon, nearest_place.lat, nearest_place.lon), 3
                        ) if nearest_place else 0.0,
                    },
                    "live_predictions": live_preds,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                await connection_manager.broadcast_to_user(user_id, payload)

    except WebSocketDisconnect:
        connection_manager.disconnect(websocket, user_id)
    except Exception as exc:
        logger.error(f"WebSocket error for user {user_id}: {exc}")
        connection_manager.disconnect(websocket, user_id)
