// LocalStorage persistence for TRANSIT RUSH (owner: Person 3).
// All reads and writes go through this module — nothing else touches localStorage directly.

import type { ProgressionData, PlayerStats, TransportType } from '../../shared/types';

const STORAGE_KEY = 'transit-rush-progression';

const DEFAULT_STATS: PlayerStats = {
  journeysCompleted:    0,
  journeysFailed:       0,
  transportUsage:       { walk: 0, train: 0, bus: 0 },
  routeChanges:         0,
  totalWaitTime:        0,
  currentResources:     { timeRemaining: 0, money: 0, stress: 0 },
  previousDisruptions:  [],
  averageScore:         0,
};

export const DEFAULT_PROGRESSION: ProgressionData = {
  highScore:               0,
  totalJourneysCompleted:  0,
  unlockedAreas:           [],
  stats:                   DEFAULT_STATS,
};

/** Load progression from LocalStorage. Returns defaults if nothing is stored. */
export function loadProgression(): ProgressionData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESSION, stats: { ...DEFAULT_STATS, transportUsage: { ...DEFAULT_STATS.transportUsage } } };
    return JSON.parse(raw) as ProgressionData;
  } catch {
    return { ...DEFAULT_PROGRESSION, stats: { ...DEFAULT_STATS, transportUsage: { ...DEFAULT_STATS.transportUsage } } };
  }
}

/** Persist the full progression object. */
export function saveProgression(data: ProgressionData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable — fail silently
  }
}

/** Record the outcome of one journey and persist. Returns the updated data. */
export function recordJourneyResult(
  score: number,
  success: boolean,
  transportUsed: TransportType[],
  waitSeconds: number,
): ProgressionData {
  const data = loadProgression();
  const s    = data.stats;

  if (success) {
    data.totalJourneysCompleted += 1;
    s.journeysCompleted         += 1;
  } else {
    s.journeysFailed += 1;
  }

  transportUsed.forEach(t => { s.transportUsage[t] += 1; });
  s.totalWaitTime += waitSeconds;

  const totalJourneys = s.journeysCompleted + s.journeysFailed;
  s.averageScore = totalJourneys > 0
    ? Math.round((s.averageScore * (totalJourneys - 1) + score) / totalJourneys)
    : score;

  if (score > data.highScore) data.highScore = score;

  saveProgression(data);
  return data;
}

/** Wipe all stored progression (used by a "reset" option if added later). */
export function resetProgression(): void {
  localStorage.removeItem(STORAGE_KEY);
}
