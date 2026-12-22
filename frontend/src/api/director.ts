// Browser client for the AI Transit Director. The Gemini key lives only on the server.
import type { PlayerStats, TransitEvent, DirectorResponse } from '../shared/types';
import { pickFallback, validateEvent } from '../ai/events';
import { AI_CACHE_TTL_MS } from '../shared/constants';

let lastCallTime = 0;
let cachedEvent: TransitEvent | null = null;

export async function fetchDirectorEvent(stats: PlayerStats): Promise<DirectorResponse> {
  const now = Date.now();
  if (cachedEvent && now - lastCallTime < AI_CACHE_TTL_MS) return { upcomingEvent: cachedEvent, isFallback: false };
  try {
    const res = await fetch('/api/director', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stats }), signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = await res.json() as DirectorResponse;
      const evt = validateEvent(data.upcomingEvent);
      if (evt && !data.isFallback) {
        cachedEvent = evt;
        lastCallTime = now;
        return { upcomingEvent: evt, isFallback: false };
      }
    }
  } catch {
    // Offline or no backend: fall through
  }
  return { upcomingEvent: pickFallback(stats.previousDisruptions), isFallback: true };
}
