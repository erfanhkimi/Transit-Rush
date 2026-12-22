import type { JourneyResult } from '../../shared/types';

interface ResultsScreenProps {
  result: JourneyResult;
  destinationName: string;
  onRestart: () => void;
  onMenu: () => void;
}

export default function ResultsScreen({ result, destinationName, onRestart, onMenu }: ResultsScreenProps) {
  const { success, score, breakdown, durationSeconds, resourcesAtEnd } = result;
  const mins = Math.floor(durationSeconds / 60);
  const secs = Math.floor(durationSeconds % 60);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-[#0d0d1a]/95 text-white select-none">
      {/* Result banner */}
      <div className={`text-5xl font-black mb-2 ${success ? 'text-green-400' : 'text-red-400'}`}>
        {success ? '✅ ARRIVED!' : '⏰ TIME\'S UP!'}
      </div>
      <p className="text-gray-400 mb-6">
        {success
          ? `You reached ${destinationName} in time.`
          : `You didn't reach ${destinationName} in time.`}
      </p>

      {/* Score */}
      <div className="text-7xl font-black text-yellow-400 mb-1 drop-shadow-[0_0_20px_rgba(255,215,0,0.5)]">
        {score}
      </div>
      <p className="text-gray-500 text-sm mb-6">JOURNEY SCORE</p>

      {/* Breakdown */}
      <div className="w-72 mb-6 space-y-2 border border-gray-700 rounded-lg px-6 py-4 bg-white/5">
        <p className="text-cyan-300 font-semibold text-sm mb-3 text-center">SCORE BREAKDOWN</p>

        <ScoreRow label="⏱ Time Bonus"      value={breakdown.timeBonus}       max={40} color="cyan" />
        <ScoreRow label="💰 Money Bonus"     value={breakdown.moneyBonus}      max={20} color="green" />
        <ScoreRow label="😤 Stress Penalty"  value={-breakdown.stressPenalty}  max={20} color="orange" invert />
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
          className="px-8 py-3 font-bold tracking-wider bg-cyan-500 hover:bg-cyan-400 text-black rounded-full transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          NEXT JOURNEY
        </button>
        <button
          onClick={onMenu}
          className="px-8 py-3 font-bold tracking-wider border border-gray-600 hover:border-gray-400 text-gray-300 hover:text-white rounded-full transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          MAIN MENU
        </button>
      </div>
    </div>
  );
}

function ScoreRow({
  label, value, max, color, invert = false,
}: {
  label: string; value: number; max: number; color: string; invert?: boolean;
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
          className={`h-full rounded-full ${invert && value < 0 ? 'bg-red-500' : colorMap[color]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`w-8 text-right ${value >= 0 ? 'text-white' : 'text-red-400'}`}>
        {sign}{value}
      </span>
    </div>
  );
}
