// Serverless endpoint for the AI Transit Director (owner: Person 2).
// POST /api/director — receives PlayerStats, returns DirectorResponse.
// Deploy to Vercel; set GEMINI_API_KEY in the project environment variables.

import type { DirectorRequest, DirectorResponse } from '../frontend/src/shared/types';
import { pickFallback, validateEvent } from '../frontend/src/ai/events.js';

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const fallback = () => reply({ upcomingEvent: pickFallback(), isFallback: true } satisfies DirectorResponse);

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

export async function POST(req: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback();

  let stats: DirectorRequest['stats'];
  try {
    stats = ((await req.json()) as DirectorRequest).stats;
  } catch {
    return reply({ error: 'Invalid JSON' }, 400);
  }
  const stress = Number(stats?.currentResources?.stress);
  const money = Number(stats?.currentResources?.money);
  if (![stress, money, stats?.journeysCompleted, stats?.journeysFailed].every(Number.isFinite)) {
    return reply({ error: 'Invalid stats' }, 400);
  }
  const prompt = `You are the AI Transit Director for Transit Rush.
Player: ${stats.journeysCompleted} done, ${stats.journeysFailed} failed, stress ${Math.round(stress)}%, money $${money}.
Generate ONE disruption event as JSON only:
{"event":"train_delay"|"bus_delay"|"station_congestion"|"missed_connection"|"route_disruption"|"alternative_route"|"crowd_surge"|"service_cancelled","stationId":"central"|"north"|"market"|"east","duration":0-30,"severity":"low"|"medium"|"high","reason":"<80 chars>","alternative":"train"|"bus"|"walk"|null}`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 256 },
      }),
    });
    if (!res.ok) return fallback();
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const evt = validateEvent(JSON.parse(text.replace(/```json|```/g, '').trim()));
    return evt ? reply({ upcomingEvent: evt, isFallback: false } satisfies DirectorResponse) : fallback();
  } catch {
    return fallback();
  }
}
