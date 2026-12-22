import { useEffect, useRef, useState } from 'react';
import type { Resources, TransitEvent } from '../../shared/types';

export interface StopInfo { name: string; type: string; cost: number; wait: number }
export interface Notice   { id: number; text: string; good: boolean }

interface HUDProps {
  resources:       Resources;
  disruption:      TransitEvent | null;
  destinationName: string;
  deadline:        number;
  prompt:          StopInfo | null;
  boarding:        StopInfo | null;
  notice:          Notice | null;
}

const transportIcon = (t: string) => t === 'bus' ? '🚌' : '🚆';

/** rAF-driven boarding progress — survives HUD re-renders every second. */
function useBoardingProgress(boarding: StopInfo | null): number {
  const [pct,      setPct]      = useState(0);
  const startRef   = useRef<number | null>(null);
  const rafRef     = useRef<number>(0);

  useEffect(() => {
    if (!boarding) {
      setPct(0);
      startRef.current = null;
      cancelAnimationFrame(rafRef.current);
      return;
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

export default function HUD({
  resources, disruption, destinationName, deadline,
  prompt, boarding, notice,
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

  const kind      = disruption ? String(disruption.event) : '';
  const alertIcon = /bus/i.test(kind)   ? '🚌'
                  : /crowd/i.test(kind) ? '👥'
                  : /train/i.test(kind) ? '🚆'
                  : '⚠️';

  const card = boarding ?? prompt;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none select-none text-white">

      {/* ── Top bar: destination | timer | resources ──────────────────── */}
      <div className="absolute top-0 inset-x-0 flex items-start justify-between px-2 pt-2 gap-2">

        {/* Destination */}
        <div className="panel px-3 py-1.5 min-w-[140px]">
          <p className="text-[9px] tracking-[.2em] text-slate-400 uppercase mb-0.5">Destination</p>
          <p className="font-bold text-sm text-[#ffd166] leading-tight">🏁 {destinationName}</p>
        </div>

        {/* Timer ring */}
        <div className={`relative w-16 h-16 rounded-full bg-[#080d1ee0] flex-shrink-0 ${t <= 20 ? 'urgent' : ''}`}
             style={{ boxShadow: `0 0 0 2px ${timeColour}22, 0 4px 20px #0005` }}>
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="14.5" fill="none" strokeWidth="2.5"
                    stroke="#ffffff0f" />
            <circle cx="18" cy="18" r="14.5" fill="none" strokeWidth="2.5"
                    stroke={timeColour} pathLength="100"
                    strokeDasharray={`${timePct} 100`}
                    strokeLinecap="round" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono font-bold text-base"
                style={{ color: timeColour }}>
            {Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}
          </span>
        </div>

        {/* Money + stress */}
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

      {/* ── Transport card: boarding or approach prompt ───────────────── */}
      {card && (
        <div className="panel pop absolute bottom-3 left-1/2 -translate-x-1/2 w-72 px-4 py-3">
          <div className="flex justify-between items-center mb-2">
            <span className="font-bold text-sm">
              {transportIcon(card.type)} {card.name}
            </span>
            <span className="text-[#ffd166] font-bold text-sm">
              {card.cost > 0 ? `$${card.cost}` : 'Free'}
            </span>
          </div>

          {boarding ? (
            <>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Boarding…</span>
                <span style={{ color: '#38e8ff' }}>{Math.round(boardingPct * 100)}%</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: '#ffffff14' }}>
                <div className="h-full rounded-full transition-none"
                     style={{
                       width: `${boardingPct * 100}%`,
                       background: `linear-gradient(90deg, #38e8ff, #4d7cff)`,
                       boxShadow: '0 0 8px #38e8ff88',
                     }} />
              </div>
              <p className="text-[10px] text-slate-500 mt-1 text-center">
                Wait {card.wait}s — do not move
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-400 text-center">
              Press <span className="key">E</span> to board
              <span className="ml-2 text-slate-500">· {card.wait}s wait</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
