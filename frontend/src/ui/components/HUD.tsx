import { useEffect, useRef, useState } from 'react';
import type { Resources, TransitEvent } from '../../shared/types';

export interface StopInfo { name: string; type: string; cost: number; wait: number }
export interface Notice { id: number; text: string; good: boolean }
interface HUDProps {
  resources: Resources; disruption: TransitEvent | null; destinationName: string; deadline: number;
  prompt: StopInfo | null; boarding: StopInfo | null; notice: Notice | null;
}
const icon = (t: string) => (t === 'bus' ? '🚌' : '🚆');

/** Tracks boarding progress via rAF so HUD re-renders don't reset the bar. */
function useBoardingProgress(boarding: StopInfo | null): number {
  const [pct, setPct] = useState(0);
  const startRef = useRef<number | null>(null);
  const rafRef   = useRef<number>(0);

  useEffect(() => {
    if (!boarding) {
      setPct(0);
      startRef.current = null;
      cancelAnimationFrame(rafRef.current);
      return;
    }
    const duration = boarding.wait * 1000;
    startRef.current = null;

    const step = (now: number) => {
      if (startRef.current === null) startRef.current = now;
      const elapsed = now - startRef.current;
      setPct(Math.min(1, elapsed / duration));
      if (elapsed < duration) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [boarding]);

  return pct;
}

export default function HUD({ resources, disruption, destinationName, deadline, prompt, boarding, notice }: HUDProps) {
  const { timeRemaining: t, money, stress } = resources;
  const colour  = t <= 20 ? '#ff4d6d' : t <= 60 ? '#ff8a3d' : '#38e8ff';
  const sColour = stress >= 90 ? '#ff4d6d' : stress >= 70 ? '#ff8a3d' : '#4ade80';

  const [shown, setShown] = useState<Notice | null>(null);
  useEffect(() => {
    setShown(notice);
    const id = setTimeout(() => setShown(null), 2500);
    return () => clearTimeout(id);
  }, [notice]);

  const boardingPct = useBoardingProgress(boarding);

  const kind      = disruption ? String(disruption.event) : '';
  const alertIcon = /bus/i.test(kind) ? '🚌' : /crowd/i.test(kind) ? '👥' : /train/i.test(kind) ? '🚆' : '⚠️';
  const card      = boarding ?? prompt;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none text-white select-none">
      <div className="panel absolute top-2 left-2 px-4 py-1.5 w-52">
        <p className="text-[10px] tracking-widest text-slate-400">DESTINATION</p>
        <p className="font-bold text-[#ffd166]">🏁 {destinationName}</p>
      </div>
      <div className={`absolute top-1 left-1/2 -ml-9 w-[72px] h-[72px] rounded-full bg-[#0e142ce6] ${t <= 20 ? 'urgent' : ''}`}>
        <svg viewBox="0 0 36 36" className="-rotate-90">
          <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="2.5" stroke={colour} pathLength="100"
            strokeDasharray={`${Math.min(100, (t / deadline) * 100)} 100`} />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-mono font-bold text-lg" style={{ color: colour }}>
          {Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}
        </span>
      </div>
      <div className="panel absolute top-2 right-2 px-4 py-1.5 w-52">
        <p className="flex justify-between font-bold"><span>🪙 Money</span><span key={money} className="flash text-[#4ade80]">${money}</span></p>
        <p className="flex justify-between text-[11px]" style={{ color: sColour }}>
          <span>{stress >= 90 ? '😵 Overwhelmed' : stress >= 70 ? '😣 Tense' : '🙂 Calm'}</span><span>{Math.round(stress)}%</span>
        </p>
        <div className="flex gap-0.5">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: stress > i * 10 ? sColour : '#ffffff1f' }} />
          ))}
        </div>
      </div>
      {disruption && (
        <div className="panel pop absolute top-20 left-1/2 -translate-x-1/2 w-96 px-4 py-2 text-sm" style={{ borderLeft: '6px solid #ff8a3d' }}>
          {alertIcon} <b>{disruption.reason}</b>
          {disruption.alternative && <span className="text-[#ffd166]"> Try the {disruption.alternative}.</span>}
        </div>
      )}
      {shown && (
        <div key={shown.id} className="panel pop absolute bottom-24 left-1/2 -translate-x-1/2 px-5 py-2 text-sm font-bold whitespace-nowrap" style={{ color: shown.good ? '#4ade80' : '#ff4d6d' }}>
          {shown.text}
        </div>
      )}
      {card && (
        <div className="panel pop absolute bottom-3 left-1/2 -translate-x-1/2 w-80 px-4 py-2">
          <p className="flex justify-between font-bold"><span>{icon(card.type)} {card.name}</span><span className="text-[#ffd166]">${card.cost}</span></p>
          {boarding ? (
            <>
              <p className="text-xs text-slate-300 mb-1">
                Boarding… <span className="text-[#38e8ff]">{Math.round(boardingPct * 100)}%</span>
              </p>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-[#38e8ff] transition-none" style={{ width: `${boardingPct * 100}%` }} />
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-300">Press <span className="key">E</span> to board</p>
          )}
        </div>
      )}
    </div>
  );
}
