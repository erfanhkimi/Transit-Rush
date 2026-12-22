import type { Resources, TransitEvent } from '../../shared/types';

interface HUDProps {
  resources: Resources;
  disruption: TransitEvent | null;
  destinationName: string;
}

export default function HUD({ resources, disruption, destinationName }: HUDProps) {
  const { timeRemaining, money, stress } = resources;

  const mins    = Math.floor(timeRemaining / 60);
  const secs    = timeRemaining % 60;
  const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

  const stressColor = stress >= 90 ? 'bg-red-500'
                    : stress >= 70 ? 'bg-orange-400'
                    : 'bg-green-500';

  const timeColor = timeRemaining <= 20 ? 'text-red-400 animate-pulse'
                  : timeRemaining <= 60 ? 'text-orange-300'
                  : 'text-cyan-300';

  return (
    <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-black/70 backdrop-blur-sm border-b border-cyan-900">
        {/* Destination */}
        <div className="flex items-center gap-2">
          <span className="text-yellow-400 text-sm">🏁</span>
          <span className="text-white text-sm font-medium">{destinationName}</span>
        </div>

        {/* Timer */}
        <div className={`text-2xl font-bold font-mono ${timeColor}`}>
          ⏱ {timeStr}
        </div>

        {/* Money */}
        <div className="text-green-400 text-sm font-semibold">
          💰 ${money}
        </div>
      </div>

      {/* Stress bar */}
      <div className="px-4 py-1 bg-black/50">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 w-12">Stress</span>
          <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${stressColor}`}
              style={{ width: `${stress}%` }}
            />
          </div>
          <span className="text-xs text-gray-400 w-8 text-right">{Math.round(stress)}%</span>
        </div>
      </div>

      {/* Disruption alert */}
      {disruption && (
        <div className="mx-4 mt-2 px-4 py-2 bg-red-900/80 border border-red-500 rounded text-sm text-red-200 animate-pulse">
          <span className="font-bold text-red-400">⚠ DISRUPTION: </span>
          {disruption.reason}
          {disruption.alternative && (
            <span className="ml-2 text-yellow-300">
              → Take {disruption.alternative} instead
            </span>
          )}
        </div>
      )}

      {/* Controls hint */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-gray-500 pointer-events-none">
        WASD / Arrow keys to move &nbsp;·&nbsp; E to board transport
      </div>
    </div>
  );
}
