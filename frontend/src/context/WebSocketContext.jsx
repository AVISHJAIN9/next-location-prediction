import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WebSocketContext = createContext(null);

const WS_BASE_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';

export const WebSocketProvider = ({ children }) => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [status, setStatus] = useState('disconnected'); // 'connected' | 'connecting' | 'disconnected'
  const [latestPosition, setLatestPosition] = useState(null);
  const [recentEvents, setRecentEvents] = useState([]);
  const [isSimulatingWalk, setIsSimulatingWalk] = useState(false);

  const socketRef = useRef(null);
  const connectedUserIdRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const backoffRef = useRef(1000); // Exponential backoff starts at 1s, caps at 16s
  const pingIntervalRef = useRef(null);
  const lastPositionTimeRef = useRef(0);
  const walkIntervalRef = useRef(null);

  // Urban Walk Simulator coordinates path
  const walkRouteRef = useRef([
    [40.758, -73.9855], // Times Square
    [40.7505, -73.9934], // Penn Station
    [40.7484, -73.9857], // Empire State
    [40.7308, -73.9973], // Washington Square
    [40.7829, -73.9654], // Central Park
  ]);
  const walkStepRef = useRef(0);

  const cleanUpSocket = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (walkIntervalRef.current) {
      clearInterval(walkIntervalRef.current);
      walkIntervalRef.current = null;
    }
    if (socketRef.current) {
      try {
        socketRef.current.onopen = null;
        socketRef.current.onmessage = null;
        socketRef.current.onerror = null;
        socketRef.current.onclose = null;
        if (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING) {
          socketRef.current.close(1000, 'Client clean disconnect');
        }
      } catch (err) {
        // Safe catch on close
      }
      socketRef.current = null;
    }
    setStatus('disconnected');
    setIsSimulatingWalk(false);
  }, []);

  const connect = useCallback(() => {
    if (!user?.id) {
      connectedUserIdRef.current = null;
      cleanUpSocket();
      return;
    }

    // Cleanly rotate socket if user persona has switched
    if (connectedUserIdRef.current && connectedUserIdRef.current !== user.id) {
      cleanUpSocket();
    }
    connectedUserIdRef.current = user.id;

    // Prevent duplicate connection if already connected or connecting to current user
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setStatus('connecting');
    const wsUrl = `${WS_BASE_URL}/ws/location/${user.id}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      socketRef.current = ws;
    } catch (e) {
      console.warn('WebSocket initialization failed:', e);
      setStatus('disconnected');
      return;
    }

    ws.onopen = () => {
      setStatus('connected');
      backoffRef.current = 1000; // Reset backoff upon successful connection

      // Setup 30s heartbeat ping
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }));
          } catch (e) {}
        }
      }, 30000);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'connected') {
          setRecentEvents((prev) => [
            { type: 'connected', text: 'Live location stream active', time: new Date() },
            ...prev.slice(0, 9),
          ]);
        } else if (data.type === 'live_position') {
          const now = performance.now();
          // Throttle state update rate to at most once every 250ms (4 updates/sec)
          if (now - lastPositionTimeRef.current >= 250) {
            lastPositionTimeRef.current = now;
            setLatestPosition(data);
          }
          setRecentEvents((prev) => [
            {
              type: 'position',
              text: `Ping: ${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}`,
              h3: data.h3_cell,
              nearest: data.nearest_place?.name,
              time: new Date(),
            },
            ...prev.slice(0, 9),
          ]);
        } else if (data.type === 'new_checkin') {
          setRecentEvents((prev) => [
            {
              type: 'checkin',
              text: `Check-in: ${data.place_name || data.place_id}`,
              time: new Date(),
            },
            ...prev.slice(0, 9),
          ]);
        }
      } catch (err) {
        console.warn('WS message parse error:', err);
      }
    };

    ws.onerror = (err) => {
      console.warn('WebSocket error:', err);
    };

    ws.onclose = (event) => {
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      setStatus('disconnected');

      // Only attempt reconnect if user is still logged in and close was unexpected
      if (user?.id && event.code !== 1000) {
        const nextDelay = backoffRef.current;
        backoffRef.current = Math.min(16000, backoffRef.current * 2);
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, nextDelay);
      }
    };
  }, [user?.id, cleanUpSocket]);

  // Connect on user login, clean up on logout
  useEffect(() => {
    connect();
    return () => {
      cleanUpSocket();
    };
  }, [connect, cleanUpSocket]);

  const sendLocationUpdate = useCallback((lat, lon) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(
        JSON.stringify({
          type: 'location_update',
          lat: parseFloat(lat),
          lon: parseFloat(lon),
        })
      );
      return true;
    }
    return false;
  }, []);

  const startWalkSimulation = useCallback(() => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      addToast('WebSocket not connected. Please wait for connection.', 'warning');
      return;
    }

    setIsSimulatingWalk(true);
    addToast('Autonomous Walk Simulator started', 'info');

    if (walkIntervalRef.current) clearInterval(walkIntervalRef.current);

    walkIntervalRef.current = setInterval(() => {
      const route = walkRouteRef.current;
      const idx = walkStepRef.current % route.length;
      const [baseLat, baseLon] = route[idx];
      const jitterLat = baseLat + (Math.random() - 0.5) * 0.0012;
      const jitterLon = baseLon + (Math.random() - 0.5) * 0.0012;

      sendLocationUpdate(jitterLat, jitterLon);
      walkStepRef.current += 1;
    }, 2000); // 1 ping every 2s
  }, [addToast, sendLocationUpdate]);

  const stopWalkSimulation = useCallback(() => {
    if (walkIntervalRef.current) {
      clearInterval(walkIntervalRef.current);
      walkIntervalRef.current = null;
    }
    setIsSimulatingWalk(false);
    addToast('Walk simulation paused', 'info');
  }, [addToast]);

  const value = {
    status,
    latestPosition,
    recentEvents,
    isSimulatingWalk,
    sendLocationUpdate,
    startWalkSimulation,
    stopWalkSimulation,
    reconnect: connect,
  };

  return <WebSocketContext.Provider value={value}>{children}</WebSocketContext.Provider>;
};

export const useLocationStream = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useLocationStream must be used within a WebSocketProvider');
  }
  return context;
};

export default WebSocketContext;
