// Disruption and challenge event definitions (owner: Person 2).

import type { TransitEvent } from '../shared/types';

export const FALLBACK_EVENTS: TransitEvent[] = [
  {
    event: 'train_delay', stationId: 'central', duration: 15, severity: 'low',
    reason: 'Signal fault at Central Station. Trains running 15s late.',
  },
  {
    event: 'crowd_surge', stationId: 'central', duration: 0, severity: 'medium',
    reason: 'Rush-hour crowd surge near Central Station. Expect delays.',
  },
  {
    event: 'bus_delay', stationId: 'market', duration: 10, severity: 'low',
    reason: 'Market Bus Stop is running behind schedule.',
    alternative: 'train',
  },
  {
    event: 'station_congestion', stationId: 'north', duration: 0, severity: 'medium',
    reason: 'North Terminal is congested. Movement is slower.',
  },
  {
    event: 'service_cancelled', stationId: 'east', duration: 20, severity: 'high',
    reason: 'East Bus service cancelled. Find an alternative route.',
    alternative: 'train',
  },
  {
    event: 'route_disruption', stationId: 'market', duration: 15, severity: 'medium',
    reason: 'Road works near Market Bus Stop causing disruption.',
    alternative: 'train',
  },
  {
    event: 'missed_connection', stationId: 'north', duration: 10, severity: 'low',
    reason: 'North Terminal train just left. Next one in 10s.',
  },
  {
    event: 'alternative_route', stationId: 'east', duration: 0, severity: 'low',
    reason: 'East Bus Stop has an express service available. Board quickly.',
    alternative: 'bus',
  },
];

/** Pick a random fallback event that hasn't fired recently. */
export function pickFallback(exclude: string[] = []): TransitEvent {
  const pool = FALLBACK_EVENTS.filter(e => !exclude.includes(e.event));
  const src  = pool.length > 0 ? pool : FALLBACK_EVENTS;
  return src[Math.floor(Math.random() * src.length)];
}
