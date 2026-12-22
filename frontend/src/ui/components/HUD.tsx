import { useEffect, useRef, useState } from 'react';
import type { Resources, TransitEvent } from '../../shared/types';
import type { MinimapData } from '../../game/scenes/GameScene';

export interface StopInfo {
  name: string; type: string; cost: number; wait: number; to: string;
  riding?: boolean;
  exitAvailable?: boolean;
  exitAt?: string;
}
export interface Notice { id: number; text: string; good: boolean }

interface HUDProps {
  resources:       Resources;
  disruption:      TransitEvent | null;
  destinationName: string;
  deadline:        number;
  prompt:          StopInfo | null;
  boarding:        StopInfo | null;
  notice:          Notice | null;
  minimap:         MinimapData | null;
}

const transportIcon = (t: string) => ({ walk: '🚶', bus: '🚌', train: '🚆' }[t] ?? '🚆');

function useBoardingProgress(boarding: StopInfo | null): number {
  const [pct, setPct]      = useState(0);
  const startRef           = useRef<number | null>(null);
  const rafRef             = useRef<number>(0);

  useEffect(() => {
    if (!boarding || boarding.riding) {
      setPct(0); startRef.current = null;
      cancelAnimationFrame(rafRef.current); return;
    }
    const durationMs = boarding.wait * 1000;
    startRef.current = null;
    const step = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const elapsed = now - startRef.current;
      setPct(Math.min(1, elapsed / durationMs));
      if (elapsed < durationMs) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [boarding]);

  return pct;
}

/** Minimap drawn on a canvas element, updated each render. Supports minimize/maximize. */
function Minimap({ data }: { data: MinimapData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [minimized, setMinimized] = useState(false);
  const W = 240, H = 180;
  const routeColors = ['#4ade80', '#ff8a3d', '#c084fc', '#38e8ff', '#ffd166'];

  // Colour bus stops by which route they belong to
  const routeForStop = (x: number, y: number) => {
    if (Math.abs(x - 278)  < 50) return 3;   // Route D — left vertical
    if (Math.abs(x - 1278) < 50) return 4;   // Route E — right vertical
    if (Math.abs(y - 208)  < 50) return 0;   // Route A — top horizontal
    if (Math.abs(y - 468)  < 50) return 1;   // Route B — middle horizontal
    return 2;                                  // Route C — bottom horizontal
  };

  useEffect(() => {
    if (minimized) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = (wx: number) => (wx / data.worldW) * W;
    const sy = (wy: number) => (wy / data.worldH) * H;

    // Background
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(0, 0, W, H);

    // Rail loop
    ctx.strokeStyle = '#8896bb';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([]);
    ctx.strokeRect(sx(20), sy(20), sx(1580) - sx(20), sy(1180) - sy(20));

    // Station tick marks on rail
    data.stops.filter(s => s.kind === 'train_station').forEach(s => {
      ctx.strokeStyle = '#e8355a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const onTop = s.y < 50, onBottom = s.y > 1100;
      const onLeft = s.x < 50, onRight = s.x > 1500;
      if (onTop || onBottom) { ctx.moveTo(sx(s.x), sy(s.y) - 4); ctx.lineTo(sx(s.x), sy(s.y) + 4); }
      else if (onLeft || onRight) { ctx.moveTo(sx(s.x) - 4, sy(s.y)); ctx.lineTo(sx(s.x) + 4, sy(s.y)); }
      ctx.stroke();
    });

    // Bus route lines — dashed, one colour per route
    data.busRoutes.forEach((route, ri) => {
      if (route.length < 2) return;
      ctx.strokeStyle = routeColors[ri % routeColors.length];
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(route[0].x), sy(route[0].y));
      for (let i = 1; i < route.length; i++) ctx.lineTo(sx(route[i].x), sy(route[i].y));
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Train stations
    data.stops.filter(s => s.kind === 'train_station').forEach(s => {
      ctx.fillStyle = '#e8355a';
      ctx.strokeStyle = '#ff8fa3';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx(s.x), sy(s.y), 4.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    });

    // Bus stops — coloured by route
    data.stops.filter(s => s.kind === 'bus_stop').forEach(s => {
      const ri = routeForStop(s.x, s.y);
      ctx.fillStyle = routeColors[ri];
      ctx.strokeStyle = '#ffffff55';
      ctx.lineWidth = 0.8;
      ctx.fillRect(sx(s.x) - 4, sy(s.y) - 4, 8, 8);
      ctx.strokeRect(sx(s.x) - 4, sy(s.y) - 4, 8, 8);
    });

    // Live buses — use route index directly for correct colour
    data.buses.forEach(b => {
      if (b.x < -60 || b.x > data.worldW + 60 || b.y < -60 || b.y > data.worldH + 60) return;
      ctx.fillStyle = routeColors[b.route % routeColors.length];
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.8;
      ctx.fillRect(sx(b.x) - 5, sy(b.y) - 2.5, 10, 5);
      ctx.strokeRect(sx(b.x) - 5, sy(b.y) - 2.5, 10, 5);
    });

    // Destination
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#fff0a0'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx(data.dx), sy(data.dy), 5.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0a0f1e';
    ctx.beginPath(); ctx.arc(sx(data.dx), sy(data.dy), 2, 0, Math.PI * 2); ctx.fill();

    // Player
    ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(data.px), sy(data.py), 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath(); ctx.arc(sx(data.px), sy(data.py), 3, 0, Math.PI * 2); ctx.fill();
  });

  return (
    <div style={{
      position: 'absolute', bottom: 72, right: 8,
      border: '1px solid #38e8ff55', borderRadius: 8,
      background: '#0a0f1eee', padding: '4px 6px',
      boxShadow: '0 4px 20px #000c',
      pointerEvents: 'auto',
    }}>
      {/* Header — always visible, click to toggle */}
      <div
        onClick={() => setMinimized(m => !m)}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          cursor: 'pointer', marginBottom: minimized ? 0 : 3, userSelect: 'none',
        }}
      >
        <span style={{ color: '#38e8ff', fontSize: 8, letterSpacing: '0.18em', fontWeight: 600 }}>MAP</span>
        <span style={{ color: '#38e8ff', fontSize: 10, marginLeft: 10, lineHeight: 1 }}>
          {minimized ? '▲' : '▼'}
        </span>
      </div>

      {/* Canvas + legend — hidden when minimized */}
      {!minimized && (
        <>
          <canvas ref={canvasRef} width={W} height={H} style={{ display: 'block', borderRadius: 4 }} />
          <div style={{ display: 'flex', gap: 6, marginTop: 4, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 7, color: '#e8355a' }}>● Train</span>
            <span style={{ fontSize: 7, color: '#4ade80' }}>■ A</span>
            <span style={{ fontSize: 7, color: '#ff8a3d' }}>■ B</span>
            <span style={{ fontSize: 7, color: '#c084fc' }}>■ C</span>
            <span style={{ fontSize: 7, color: '#38e8ff' }}>■ D</span>
            <span style={{ fontSize: 7, color: '#ffd166' }}>■ E</span>
            <span style={{ fontSize: 7, color: '#ffd166' }}>● Dest</span>
            <span style={{ fontSize: 7, color: '#38e8ff' }}>◎ You</span>
          </div>
        </>
      )}
    </div>
  );
}

export default function HUD({
  resources, disruption, destinationName, deadline,
  prompt, boarding, notice, minimap,
}: HUDProps) {
  const { timeRemaining: t, money, stress } = resources;

  const timeColour   = t <= 20 ? '#ff4d6d' : t <= 60 ? '#ff8a3d' : '#38e8ff';
  const stressColour = stress >= 90 ? '#ff4d6d' : stress >= 70 ? '#ff8a3d' : '#4ade80';
  const timePct      = Math.min(100, (t / deadline) * 100);

  const [shown, setShown] = useState<Notice | null>(null);
  useEffect(() => {
    setShown(notice);
    const id = setTimeout(() => setShown(null), 2500);
    return () => clearTimeout(id);
  }, [notice]);

  const boardingPct = useBoardingProgress(boarding);
  void boardingPct; // used implicitly to trigger re-render for progress bar

  const kind      = disruption ? String(disruption.event) : '';
  const alertIcon = /bus/i.test(kind) ? '🚌' : /crowd/i.test(kind) ? '👥' : /train/i.test(kind) ? '🚆' : '⚠️';

  const card = boarding ?? prompt;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none select-none text-white">

      {/* ── Top bar ───────────────────────────────────────────────────── */}
      <div className="absolute top-0 inset-x-0 flex items-start justify-between px-2 pt-2 gap-2">

        <div className="panel px-3 py-1.5 min-w-[140px]">
          <p className="text-[9px] tracking-[.2em] text-slate-400 uppercase mb-0.5">Destination</p>
          <p className="font-bold text-sm text-[#ffd166] leading-tight">🏁 {destinationName}</p>
        </div>

        <div className={`relative w-16 h-16 rounded-full bg-[#080d1ee0] flex-shrink-0 ${t <= 20 ? 'urgent' : ''}`}
             style={{ boxShadow: `0 0 0 2px ${timeColour}22, 0 4px 20px #0005` }}>
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="14.5" fill="none" strokeWidth="2.5" stroke="#ffffff0f" />
            <circle cx="18" cy="18" r="14.5" fill="none" strokeWidth="2.5"
                    stroke={timeColour} pathLength="100"
                    strokeDasharray={`${timePct} 100`} strokeLinecap="round" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono font-bold text-base"
                style={{ color: timeColour }}>
            {Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}
          </span>
        </div>

        <div className="panel px-3 py-1.5 min-w-[140px]">
          <p className="flex justify-between items-center font-bold text-sm mb-1">
            <span className="text-slate-300">🪙 Money</span>
            <span key={money} className="flash text-[#4ade80]">${money}</span>
          </p>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px]" style={{ color: stressColour }}>
              {stress >= 90 ? '😵' : stress >= 70 ? '😣' : '🙂'}
            </span>
            <div className="flex-1 flex gap-px">
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className="h-1.5 flex-1 rounded-full"
                     style={{ background: stress > i * 10 ? stressColour : '#ffffff18' }} />
              ))}
            </div>
            <span className="text-[10px] text-slate-400">{Math.round(stress)}%</span>
          </div>
        </div>
      </div>

      {/* ── Disruption alert ──────────────────────────────────────────── */}
      {disruption && (
        <div className="panel pop absolute top-20 left-1/2 -translate-x-1/2 max-w-sm w-[90%] px-4 py-2 text-sm"
             style={{ borderLeft: `4px solid ${disruption.severity === 'high' ? '#ff4d6d' : '#ff8a3d'}` }}>
          <span className="mr-1">{alertIcon}</span>
          <b>{disruption.reason}</b>
          {disruption.alternative && (
            <span className="text-[#ffd166] ml-1">→ Try {disruption.alternative}.</span>
          )}
        </div>
      )}

      {/* ── Toast notice ──────────────────────────────────────────────── */}
      {shown && (
        <div key={shown.id}
             className="panel pop absolute bottom-28 left-1/2 -translate-x-1/2 px-5 py-2 text-sm font-bold whitespace-nowrap"
             style={{ color: shown.good ? '#4ade80' : '#ff4d6d' }}>
          {shown.text}
        </div>
      )}

      {/* ── Transport card ────────────────────────────────────────────── */}
      {card && (
        <div className="panel pop absolute bottom-3 left-1/2 -translate-x-1/2 w-80 px-4 py-3">
          <div className="flex justify-between items-center mb-1.5">
            <span className="font-bold text-sm">
              {transportIcon(card.type)} {card.name}
            </span>
            <span className="text-[#ffd166] font-bold text-sm">
              {card.cost > 0 ? `$${card.cost}` : 'Free'}
            </span>
          </div>

          {boarding ? (
            boarding.riding ? (
              boarding.exitAvailable ? (
                <p className="text-sm text-[#4ade80]">
                  Stopped at <b>{boarding.exitAt}</b> — press <span className="key">E</span> to get off
                </p>
              ) : (
                <p className="text-sm text-slate-300">On board — next stop: {boarding.to}</p>
              )
            ) : (
              <>
                <p className="text-sm text-slate-300 mb-1.5">
                  Waiting for the next {boarding.type}. Step away to cancel.
                </p>
                <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-[#38e8ff] rounded-full transition-none"
                       style={{ width: `${boardingPct * 100}%` }} />
                </div>
              </>
            )
          ) : (
            <p className="text-sm text-slate-300">
              Press <span className="key">E</span> to board → {card.to}
            </p>
          )}
        </div>
      )}

      {/* ── Minimap ───────────────────────────────────────────────────── */}
      {minimap && <Minimap data={minimap} />}

    </div>
  );
}
