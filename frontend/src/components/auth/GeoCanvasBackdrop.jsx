import React, { useRef, useEffect, useState } from 'react';

// Relative coordinates normalized to [0, 1] representing Bengaluru urban anchor hubs
const BENGALURU_NODES = [
  { id: 'hebbal', name: 'Hebbal', x: 0.44, y: 0.16, h3: '88618924b1fffff' },
  { id: 'malleswaram', name: 'Malleswaram', x: 0.32, y: 0.36, h3: '88618925d7fffff' },
  { id: 'mgroad', name: 'MG Road', x: 0.50, y: 0.44, h3: '88618925a1fffff' },
  { id: 'indiranagar', name: 'Indiranagar', x: 0.65, y: 0.46, h3: '88618925abfffff' },
  { id: 'koramangala', name: 'Koramangala', x: 0.58, y: 0.64, h3: '88618925e5fffff' },
  { id: 'jayanagar', name: 'Jayanagar', x: 0.42, y: 0.70, h3: '8861892523fffff' },
  { id: 'hsr', name: 'HSR Layout', x: 0.68, y: 0.78, h3: '8861892569fffff' },
  { id: 'whitefield', name: 'Whitefield', x: 0.88, y: 0.42, h3: '8861893417fffff' },
];

// Graph connections for quadratic curves
const ARCS = [
  { from: 0, to: 1, bend: -0.08 },
  { from: 0, to: 2, bend: 0.05 },
  { from: 1, to: 2, bend: -0.06 },
  { from: 1, to: 5, bend: -0.1 },
  { from: 2, to: 3, bend: 0.04 },
  { from: 2, to: 4, bend: -0.05 },
  { from: 3, to: 4, bend: 0.06 },
  { from: 3, to: 7, bend: -0.08 },
  { from: 4, to: 6, bend: 0.05 },
  { from: 4, to: 5, bend: -0.04 },
  { from: 5, to: 6, bend: -0.06 },
  { from: 6, to: 7, bend: 0.1 },
];

export const GeoCanvasBackdrop = () => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const mouseRef = useRef({ x: -1000, y: -1000 });
  const [telemetry, setTelemetry] = useState({
    activeH3: '88618925a1fffff',
    coords: '40.7128°N 74.0060°W',
    fps: 60,
    trips: 142,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = 0;
    let height = 0;
    let dpr = window.devicePixelRatio || 1;

    // Luminous travelling particles
    const particles = Array.from({ length: 28 }, (_, i) => ({
      arcIndex: i % ARCS.length,
      progress: Math.random(),
      speed: 0.002 + Math.random() * 0.0035,
      size: 1.5 + Math.random() * 1.5,
      trail: [],
    }));

    const resize = () => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = window.devicePixelRatio || 1;

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
    };

    const resizeObserver = new ResizeObserver(resize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    resize();

    // Mouse tracking for magnetic H3 illumination
    const handleMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const handleMouseLeave = () => {
      mouseRef.current = { x: -1000, y: -1000 };
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    // Quadratic Bezier point evaluator
    const getQuadraticPoint = (p0, p1, p2, t) => {
      const inv = 1 - t;
      return {
        x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
        y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
      };
    };

    let tick = 0;

    // Render Loop
    const render = () => {
      tick++;
      ctx.clearRect(0, 0, width, height);

      // 1. Draw subtle background Hexagonal Mesh
      const hexSize = 36;
      const xSpacing = hexSize * 1.732;
      const ySpacing = hexSize * 1.5;

      const cols = Math.ceil(width / xSpacing) + 2;
      const rows = Math.ceil(height / ySpacing) + 2;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;

      ctx.save();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = c * xSpacing + (r % 2 === 1 ? xSpacing / 2 : 0);
          const cy = r * ySpacing;

          const distToMouse = Math.hypot(cx - mx, cy - my);
          let alpha = 0.035;
          let strokeColor = 'rgba(255, 255, 255, ';

          // Interactive magnetic proximity glow
          if (distToMouse < 180) {
            const factor = 1 - distToMouse / 180;
            alpha = 0.035 + factor * 0.35;
            strokeColor = 'rgba(16, 185, 129, ';
          }

          ctx.strokeStyle = `${strokeColor}${alpha})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i + Math.PI / 6;
            const hx = cx + hexSize * 0.5 * Math.cos(angle);
            const hy = cy + hexSize * 0.5 * Math.sin(angle);
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();

      // 2. Resolve anchor screen positions
      const screenNodes = BENGALURU_NODES.map((n) => ({
        ...n,
        sx: n.x * width,
        sy: n.y * height,
      }));

      // 3. Draw curved quadratic trajectory arcs
      ctx.save();
      ARCS.forEach((arc) => {
        const fromNode = screenNodes[arc.from];
        const toNode = screenNodes[arc.to];

        const midX = (fromNode.sx + toNode.sx) / 2;
        const midY = (fromNode.sy + toNode.sy) / 2;
        const dx = toNode.sx - fromNode.sx;
        const dy = toNode.sy - fromNode.sy;

        // Perpendicular offset for organic Bezier curve
        const ctrlX = midX - dy * arc.bend;
        const ctrlY = midY + dx * arc.bend;

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fromNode.sx, fromNode.sy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, toNode.sx, toNode.sy);
        ctx.stroke();
      });
      ctx.restore();

      // 4. Update and draw luminous mobility particles with fading comet trails
      ctx.save();
      particles.forEach((p) => {
        const arc = ARCS[p.arcIndex];
        const fromNode = screenNodes[arc.from];
        const toNode = screenNodes[arc.to];
        const midX = (fromNode.sx + toNode.sx) / 2;
        const midY = (fromNode.sy + toNode.sy) / 2;
        const dx = toNode.sx - fromNode.sx;
        const dy = toNode.sy - fromNode.sy;
        const ctrlX = midX - dy * arc.bend;
        const ctrlY = midY + dx * arc.bend;

        p.progress += p.speed;
        if (p.progress >= 1) {
          p.progress = 0;
          p.arcIndex = Math.floor(Math.random() * ARCS.length);
          p.trail = [];
        }

        const pos = getQuadraticPoint(
          { x: fromNode.sx, y: fromNode.sy },
          { x: ctrlX, y: ctrlY },
          { x: toNode.sx, y: toNode.sy },
          p.progress
        );

        p.trail.push(pos);
        if (p.trail.length > 8) p.trail.shift();

        // Draw particle trail
        for (let i = 0; i < p.trail.length; i++) {
          const tPoint = p.trail[i];
          const trailAlpha = (i / p.trail.length) * 0.6;
          ctx.fillStyle = `rgba(6, 182, 212, ${trailAlpha})`;
          ctx.beginPath();
          ctx.arc(tPoint.x, tPoint.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Particle head (bright emerald glow)
        ctx.fillStyle = '#10B981';
        ctx.shadowColor = '#10B981';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      });
      ctx.restore();

      // 5. Draw Anchor Nodes with Pulsing Radar Rings
      screenNodes.forEach((node, idx) => {
        const pulse = (Math.sin(tick * 0.04 + idx) + 1) / 2;

        // Expanding radar halo
        ctx.strokeStyle = `rgba(16, 185, 129, ${0.15 + pulse * 0.25})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(node.sx, node.sy, 6 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();

        // Node center core
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(node.sx, node.sy, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Clean Editorial Label
        ctx.font = '500 11px "Space Grotesk", sans-serif';
        ctx.fillStyle = 'rgba(250, 250, 250, 0.85)';
        ctx.fillText(node.name, node.sx + 10, node.sy + 4);

        // Subtle H3 sub-label
        ctx.font = '400 8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(161, 161, 170, 0.45)';
        ctx.fillText(`H3:${node.h3.slice(0, 7)}`, node.sx + 10, node.sy + 14);
      });

      // Update random floating telemetry every ~1.5s
      if (tick % 90 === 0) {
        const activeNode = BENGALURU_NODES[Math.floor(Math.random() * BENGALURU_NODES.length)];
        setTelemetry({
          activeH3: activeNode.h3,
          coords: `${(12.92 + Math.random() * 0.08).toFixed(4)}°N ${(77.58 + Math.random() * 0.08).toFixed(4)}°E`,
          fps: 60,
          trips: 130 + Math.floor(Math.random() * 40),
        });
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#09090B]">
      {/* HTML5 Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />

      {/* Subtle vignette gradient overlays */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#09090B] via-transparent to-transparent opacity-80" />
      <div className="absolute inset-0 pointer-events-none bg-radial-vignette opacity-40" />

      {/* Top Monospace Telemetry Strip */}
      <div className="absolute top-6 left-6 pointer-events-none flex items-center gap-3 text-[10px] font-mono text-zinc-400/80 bg-[#111114]/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/[0.08]">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-zinc-200 font-semibold uppercase">SPATIAL RADAR</span>
        </span>
        <span className="text-zinc-600">//</span>
        <span>H3_RES8: {telemetry.activeH3}</span>
        <span className="text-zinc-600">//</span>
        <span className="text-emerald-400">{telemetry.trips} SIMULATED FLOWS</span>
      </div>

      {/* Bottom Spatial Coordinates HUD */}
      <div className="absolute bottom-6 right-6 pointer-events-none text-[10px] font-mono text-zinc-500 bg-[#111114]/50 backdrop-blur-md px-3 py-1 rounded-md border border-white/[0.06]">
        LOCAL SQLITE WAL :: {telemetry.coords}
      </div>
    </div>
  );
};

export default GeoCanvasBackdrop;
