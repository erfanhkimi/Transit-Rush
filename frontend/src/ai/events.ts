// Disruption and challenge event definitions (owner: Person 2).

import type { TransitEvent, TransitEventType } from '../shared/types';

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
export function pickFallback(exclude: TransitEventType[] = []): TransitEvent {
  const pool = FALLBACK_EVENTS.filter(e => !exclude.includes(e.event));
  const src  = pool.length > 0 ? pool : FALLBACK_EVENTS;
  return src[Math.floor(Math.random() * src.length)];
}

const EVENT_TYPES = ['train_delay','bus_delay','station_congestion','missed_connection','route_disruption','alternative_route','crowd_surge','service_cancelled'];

/** Returns a clean event, or null if the input is malformed. */
export function validateEvent(input: unknown): TransitEvent | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  if (!EVENT_TYPES.includes(o.event as string)) return null;
  if (!['central', 'north', 'market', 'east'].includes(o.stationId as string)) return null;
  if (!['low', 'medium', 'high'].includes(o.severity as string)) return null;
  if (typeof o.duration !== 'number' || !Number.isFinite(o.duration)) return null;
  if (typeof o.reason !== 'string' || !o.reason.trim()) return null;
  const evt = {
    event: o.event, stationId: o.stationId, severity: o.severity,
    duration: Math.round(Math.max(0, Math.min(30, o.duration))),
    reason: o.reason.slice(0, 100),
  } as TransitEvent;
  if (['train', 'bus', 'walk'].includes(o.alternative as string)) evt.alternative = o.alternative as TransitEvent['alternative'];
  return evt;
}
