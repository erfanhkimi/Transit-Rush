import { useEffect, useState } from 'react';
import type { JourneyResult } from '../../shared/types';

interface ResultsScreenProps {
  result: JourneyResult;
  destinationName: string;
  highScore: number;
  onRestart: () => void;
  onMenu: () => void;
}

export default function ResultsScreen({ result, destinationName, highScore, onRestart, onMenu }: ResultsScreenProps) {
  const { success, score, breakdown, durationSeconds, resourcesAtEnd } = result;
  const mins = Math.floor(durationSeconds / 60);
  const secs = Math.floor(durationSeconds % 60);

  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1200);
      setShown(Math.round(score * p));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [score]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full scene pop text-white select-none">
      {/* Result banner */}
      <div className={`title !text-6xl mb-3 ${success ? 'text-[#4ade80]' : 'text-[#ff8a3d]'}`}>
        {success ? 'ARRIVED!' : 'TIME\'S UP!'}
      </div>
      <p className="text-gray-400 mb-6">
        {success
          ? `You reached ${destinationName} in time.`
          : `You didn't reach ${destinationName} in time.`}
      </p>

      {/* Score */}
      <div className="text-7xl font-black text-yellow-400 mb-1 drop-shadow-[0_0_20px_rgba(255,215,0,0.5)]">
        {shown}<span className="text-2xl text-slate-400"> / 100</span>
      </div>
      <p className="text-gray-500 text-sm mb-1">JOURNEY SCORE</p>
      <p className="text-sm mb-6" style={{ color: score >= highScore ? '#4ade80' : '#64748b' }}>
        {score >= highScore ? '🏆 New high score!' : `Best: ${highScore}`}
      </p>

      {/* Breakdown */}
      <div className="panel w-96 mb-6 space-y-2 px-6 py-4">
        <p className="text-cyan-300 font-semibold text-sm mb-3 text-center">SCORE BREAKDOWN</p>

        <ScoreRow label="⏱ Time Bonus"      value={success ? breakdown.timeBonus : 0}       max={40} color="cyan" />
        <ScoreRow label="💰 Money Bonus"     value={success ? breakdown.moneyBonus : 0}      max={20} color="green" />
        <ScoreRow label="😌 Calm Bonus"  value={success ? 20 - breakdown.stressPenalty : 0}  max={20} color="orange" />
        <ScoreRow label="🗺 Efficiency"      value={breakdown.efficiencyBonus} max={20} color="yellow" />

        <hr className="border-gray-700 my-2" />

        <div className="flex justify-between text-xs text-gray-400">
          <span>Journey time</span>
          <span>{mins}m {secs}s</span>
        </div>
        <div className="flex justify-between text-xs text-gray-400">
          <span>Money left</span>
          <span className="text-green-400">${resourcesAtEnd.money}</span>
        </div>
        <div className="flex justify-between text-xs text-gray-400">
          <span>Final stress</span>
          <span className={resourcesAtEnd.stress >= 70 ? 'text-orange-400' : 'text-gray-300'}>
            {Math.round(resourcesAtEnd.stress)}%
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-4">
        <button
          onClick={onRestart}
          className="btn btn-go"
        >
          NEXT JOURNEY
        </button>
        <button
          onClick={onMenu}
          className="btn btn-alt"
        >
          MAIN MENU
        </button>
      </div>
    </div>
  );
}

function ScoreRow({
  label, value, max, color,
}: {
  label: string; value: number; max: number; color: string;
}) {
  const colorMap: Record<string, string> = {
    cyan:   'bg-cyan-500',
    green:  'bg-green-500',
    orange: 'bg-orange-400',
    yellow: 'bg-yellow-400',
  };
  const pct  = Math.min(100, Math.abs(value) / max * 100);
  const sign = value >= 0 ? '+' : '';

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-gray-400 w-32 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${colorMap[color]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`w-8 text-right ${value >= 0 ? 'text-white' : 'text-red-400'}`}>
        {sign}{value}
      </span>
    </div>
  );
}
