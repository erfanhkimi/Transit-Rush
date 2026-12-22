// Browser client for the AI Transit Director (owner: Person 2).
// Calls Gemini directly from the browser during development.
// In production this should proxy through /api/director to keep the key server-side.

import type { PlayerStats, TransitEvent, DirectorResponse } from '../shared/types';
import { pickFallback } from '../ai/events';
import { AI_CACHE_TTL_MS } from '../shared/constants';

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

let lastCallTime  = 0;
let cachedEvent: TransitEvent | null = null;

function buildPrompt(stats: PlayerStats): string {
  const { journeysCompleted, journeysFailed, transportUsage, currentResources, averageScore } = stats;
  return `You are the AI Transit Director for a city transport arcade game called Transit Rush.

Player stats right now:
- Journeys completed: ${journeysCompleted}, failed: ${journeysFailed}
- Transport used: train ×${transportUsage.train}, bus ×${transportUsage.bus}, walk ×${transportUsage.walk}
- Current time remaining: ${currentResources.timeRemaining}s, money: $${currentResources.money}, stress: ${Math.round(currentResources.stress)}%
- Average score: ${averageScore}/100

Your job: generate ONE transit disruption event that creates interesting challenge based on these stats.
- If the player uses trains a lot, prefer a train disruption.
- If stress is high (>70), keep severity low or medium — don't pile on.
- If the player is doing well (score >70, low stress), escalate with high severity.
- If money is low (<$15), suggest a free alternative route.

Respond with ONLY valid JSON matching this exact shape, no markdown, no explanation:
{
  "event": "train_delay" | "bus_delay" | "station_congestion" | "missed_connection" | "route_disruption" | "alternative_route" | "crowd_surge" | "service_cancelled",
  "stationId": "central" | "north" | "market" | "east",
  "duration": <integer seconds 0-30>,
  "severity": "low" | "medium" | "high",
  "reason": "<one sentence shown to the player, max 80 chars>",
  "alternative": "train" | "bus" | "walk" | null
}`;
}

function parseResponse(text: string): TransitEvent | null {
  try {
    // Strip any accidental markdown fences
    const clean = text.replace(/```json|```/g, '').trim();
    const obj   = JSON.parse(clean);

    // Validate required fields
    const validEvents   = ['train_delay','bus_delay','station_congestion','missed_connection','route_disruption','alternative_route','crowd_surge','service_cancelled'];
    const validStations = ['central','north','market','east'];
    const validSev      = ['low','medium','high'];

    if (!validEvents.includes(obj.event))     return null;
    if (!validStations.includes(obj.stationId)) return null;
    if (!validSev.includes(obj.severity))     return null;
    if (typeof obj.reason !== 'string')       return null;

    const evt: TransitEvent = {
      event:       obj.event,
      stationId:   obj.stationId,
      duration:    Math.max(0, Math.min(30, Number(obj.duration) || 0)),
      severity:    obj.severity,
      reason:      String(obj.reason).slice(0, 100),
    };
    if (obj.alternative && ['train','bus','walk'].includes(obj.alternative)) {
      evt.alternative = obj.alternative;
    }
    return evt;
  } catch {
    return null;
  }
}

export async function fetchDirectorEvent(stats: PlayerStats): Promise<DirectorResponse> {
  const now = Date.now();

  // Return cached response if still fresh
  if (cachedEvent && now - lastCallTime < AI_CACHE_TTL_MS) {
    return { upcomingEvent: cachedEvent, isFallback: false };
  }

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  if (!apiKey || apiKey === 'your_api_key_here') {
    // No key configured — use fallback silently
    return { upcomingEvent: pickFallback(stats.previousDisruptions as string[]), isFallback: true };
  }

  try {
    const res = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(stats) }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 256 },
      }),
    });

    if (!res.ok) throw new Error(`Gemini ${res.status}`);

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const evt  = parseResponse(text);

    if (evt) {
      cachedEvent  = evt;
      lastCallTime = now;
      return { upcomingEvent: evt, isFallback: false };
    }
  } catch (err) {
    console.warn('[Director] Gemini call failed, using fallback:', err);
  }

  return { upcomingEvent: pickFallback(stats.previousDisruptions as string[]), isFallback: true };
}
