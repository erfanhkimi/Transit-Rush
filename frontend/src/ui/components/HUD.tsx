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
  const [pct, setPct]  = useState(0);
  const startRef       = useRef<number | null>(null);
  const rafRef         = useRef<number>(0);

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

// ── Minimap ─────────────────────────────────────────────────────────────────
// mode 0 = minimized (header only)
// mode 1 = normal    (240×180 corner widget)
// mode 2 = fullscreen (fills the game canvas as an overlay)

const ROUTE_COLORS = ['#4ade80', '#ff8a3d', '#c084fc', '#38e8ff', '#ffd166'];

function routeForStop(x: number, y: number): number {
  if (Math.abs(x - 278)  < 50) return 3;
  if (Math.abs(x - 1278) < 50) return 4;
  if (Math.abs(y - 208)  < 50) return 0;
  if (Math.abs(y - 468)  < 50) return 1;
  return 2;
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  data: MinimapData,
  W: number,
  H: number,
  full: boolean,
) {
  const sx = (wx: number) => (wx / data.worldW) * W;
  const sy = (wy: number) => (wy / data.worldH) * H;
  const dot  = full ? 9  : 4.5;
  const tick = full ? 10 : 4;
  const busW = full ? 14 : 10;
  const busH = full ? 7  : 5;

  // Background
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(0, 0, W, H);

  // Grid lines (subtle) in fullscreen
  if (full) {
    ctx.strokeStyle = '#ffffff08';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    for (let gx = 0; gx < W; gx += 80) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
  }

  // Rail loop
  ctx.strokeStyle = '#8896bb';
  ctx.lineWidth = full ? 4 : 2.5;
  ctx.setLineDash([]);
  ctx.strokeRect(sx(20), sy(20), sx(1580) - sx(20), sy(1180) - sy(20));

  // Station tick marks on rail
  data.stops.filter(s => s.kind === 'train_station').forEach(s => {
    ctx.strokeStyle = '#e8355a';
    ctx.lineWidth = full ? 3 : 2;
    ctx.beginPath();
    const onTop = s.y < 50, onBottom = s.y > 1100, onLeft = s.x < 50, onRight = s.x > 1500;
    if (onTop || onBottom) {
      ctx.moveTo(sx(s.x), sy(s.y) - tick); ctx.lineTo(sx(s.x), sy(s.y) + tick);
    } else if (onLeft || onRight) {
      ctx.moveTo(sx(s.x) - tick, sy(s.y)); ctx.lineTo(sx(s.x) + tick, sy(s.y));
    }
    ctx.stroke();
  });

  // Bus route lines
  data.busRoutes.forEach((route, ri) => {
    if (route.length < 2) return;
    ctx.strokeStyle = ROUTE_COLORS[ri % ROUTE_COLORS.length];
    ctx.lineWidth = full ? 3 : 1.5;
    ctx.setLineDash([full ? 12 : 5, full ? 6 : 3]);
    ctx.beginPath();
    ctx.moveTo(sx(route[0].x), sy(route[0].y));
    for (let i = 1; i < route.length; i++) ctx.lineTo(sx(route[i].x), sy(route[i].y));
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Train stations
  data.stops.filter(s => s.kind === 'train_station').forEach(s => {
    ctx.fillStyle = '#e8355a'; ctx.strokeStyle = '#ff8fa3'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), dot, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  });

  // Bus stops
  data.stops.filter(s => s.kind === 'bus_stop').forEach(s => {
    const ri = routeForStop(s.x, s.y);
    const sz = full ? 7 : 4;
    ctx.fillStyle = ROUTE_COLORS[ri]; ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1;
    ctx.fillRect(sx(s.x) - sz, sy(s.y) - sz, sz * 2, sz * 2);
    ctx.strokeRect(sx(s.x) - sz, sy(s.y) - sz, sz * 2, sz * 2);
  });

  // Live buses
  data.buses.forEach(b => {
    if (b.x < -60 || b.x > data.worldW + 60 || b.y < -60 || b.y > data.worldH + 60) return;
    ctx.fillStyle = ROUTE_COLORS[b.route % ROUTE_COLORS.length];
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.fillRect(sx(b.x) - busW / 2, sy(b.y) - busH / 2, busW, busH);
    ctx.strokeRect(sx(b.x) - busW / 2, sy(b.y) - busH / 2, busW, busH);
  });

  // Destination
  const dR = full ? 10 : 5.5;
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#fff0a0'; ctx.lineWidth = full ? 3 : 2;
  ctx.beginPath(); ctx.arc(sx(data.dx), sy(data.dy), dR, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0a0f1e';
  ctx.beginPath(); ctx.arc(sx(data.dx), sy(data.dy), dR / 2.5, 0, Math.PI * 2); ctx.fill();

  // Player
  const pR = full ? 10 : 5.5;
  ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = full ? 3 : 2;
  ctx.beginPath(); ctx.arc(sx(data.px), sy(data.py), pR, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#38e8ff';
  ctx.beginPath(); ctx.arc(sx(data.px), sy(data.py), pR / 2, 0, Math.PI * 2); ctx.fill();
}

const LEGEND = [
  { color: '#e8355a', label: '● Train' },
  { color: '#4ade80', label: '■ A' },
  { color: '#ff8a3d', label: '■ B' },
  { color: '#c084fc', label: '■ C' },
  { color: '#38e8ff', label: '■ D' },
  { color: '#ffd166', label: '■ E' },
  { color: '#ffd166', label: '● Dest' },
  { color: '#38e8ff', label: '◎ You' },
];

function Minimap({ data }: { data: MinimapData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<0 | 1 | 2>(1); // 0=mini, 1=normal, 2=fullscreen

  const W = mode === 2 ? 1560 : 240;
  const H = mode === 2 ? 1160 : 180;

  useEffect(() => {
    if (mode === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMinimap(ctx, data, W, H, mode === 2);
  });

  // ── Fullscreen overlay ─────────────────────────────────────────────────
  if (mode === 2) {
    return (
      <div style={{
        position: 'absolute', inset: 0, zIndex: 50,
        background: '#060910f2',
        display: 'flex', flexDirection: 'column',
        pointerEvents: 'auto',
      }}>
        {/* Title bar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '6px 14px', borderBottom: '1px solid #38e8ff33', flexShrink: 0,
        }}>
          <span style={{ color: '#38e8ff', fontWeight: 700, fontSize: 14, letterSpacing: '0.15em' }}>
            CITY MAP
          </span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {LEGEND.map(l => (
              <span key={l.label} style={{ fontSize: 11, color: l.color }}>{l.label}</span>
            ))}
          </div>
          <button
            onClick={() => setMode(1)}
            style={{
              background: '#ff4d6d22', border: '1px solid #ff4d6d88', borderRadius: 4,
              color: '#ff4d6d', fontSize: 14, cursor: 'pointer', padding: '2px 12px', fontWeight: 700,
            }}
          >
            ✕ Close
          </button>
        </div>

        {/* Canvas — fills remaining space */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: 8 }}>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            style={{ display: 'block', borderRadius: 6, maxWidth: '100%', maxHeight: '100%', border: '1px solid #38e8ff22' }}
          />
        </div>
      </div>
    );
  }

  // ── Corner widget (normal or minimized) ───────────────────────────────
  return (
    <div style={{
      position: 'absolute', bottom: 72, right: 8,
      border: '1px solid #38e8ff55', borderRadius: 8,
      background: '#0a0f1eee', padding: '4px 6px',
      boxShadow: '0 4px 20px #000c',
      pointerEvents: 'auto',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', userSelect: 'none' }}>
        {/* Clicking the label toggles minimized */}
        <span
          onClick={() => setMode(m => (m === 0 ? 1 : 0) as 0 | 1)}
          style={{ color: '#38e8ff', fontSize: 8, letterSpacing: '0.18em', fontWeight: 600, cursor: 'pointer' }}
        >
          MAP {mode === 0 ? '▲' : '▼'}
        </span>

        {/* Fullscreen button — only shown when normal */}
        {mode === 1 && (
          <button
            onClick={() => setMode(2)}
            title="Open fullscreen map"
            style={{
              background: 'none', border: '1px solid #38e8ff55', borderRadius: 3,
              color: '#38e8ff', fontSize: 11, cursor: 'pointer',
              padding: '1px 5px', marginLeft: 8, lineHeight: 1,
            }}
          >
            ⛶
          </button>
        )}
      </div>

      {/* Canvas + legend */}
      {mode === 1 && (
        <>
          <canvas ref={canvasRef} width={W} height={H} style={{ display: 'block', borderRadius: 4, marginTop: 3 }} />
          <div style={{ display: 'flex', gap: 6, marginTop: 4, justifyContent: 'center', flexWrap: 'wrap' }}>
            {LEGEND.map(l => (
              <span key={l.label} style={{ fontSize: 7, color: l.color }}>{l.label}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Main HUD ─────────────────────────────────────────────────────────────────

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
  void boardingPct;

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
            <span className="font-bold text-sm">{transportIcon(card.type)} {card.name}</span>
            <span className="text-[#ffd166] font-bold text-sm">{card.cost > 0 ? `$${card.cost}` : 'Free'}</span>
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
