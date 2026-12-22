// Player behaviour analysis (owner: Person 2).
// Builds a PlayerStats snapshot from accumulated session data.

import type { PlayerStats, TransportType, TransitEventType, Resources } from '../shared/types';

export interface SessionData {
  journeysCompleted: number;
  journeysFailed: number;
  transportUsage: Record<TransportType, number>;
  routeChanges: number;
  totalWaitTime: number;
  scores: number[];
  previousDisruptions: TransitEventType[];
}

export function emptySession(): SessionData {
  return {
    journeysCompleted:   0,
    journeysFailed:      0,
    transportUsage:      { walk: 0, train: 0, bus: 0 },
    routeChanges:        0,
    totalWaitTime:       0,
    scores:              [],
    previousDisruptions: [],
  };
}

export function buildStats(session: SessionData, current: Resources): PlayerStats {
  const total  = session.journeysCompleted + session.journeysFailed;
  const avgScore = session.scores.length > 0
    ? Math.round(session.scores.reduce((a, b) => a + b, 0) / session.scores.length)
    : 0;

  return {
    journeysCompleted:   session.journeysCompleted,
    journeysFailed:      session.journeysFailed,
    transportUsage:      { ...session.transportUsage },
    routeChanges:        session.routeChanges,
    totalWaitTime:       session.totalWaitTime,
    currentResources:    current,
    previousDisruptions: session.previousDisruptions.slice(-5),
    averageScore:        avgScore,
  };

  void total; // suppress unused warning
}
