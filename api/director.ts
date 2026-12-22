// Serverless endpoint for the AI Transit Director (owner: Person 2).
// POST /api/director — receives PlayerStats, returns DirectorResponse.
// Deploy to Vercel; set GEMINI_API_KEY in the project environment variables.

import type { DirectorRequest, DirectorResponse, TransitEvent } from '../frontend/src/shared/types';

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

export async function POST(req: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'GEMINI_API_KEY not configured' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: DirectorRequest;
  try {
    body = await req.json() as DirectorRequest;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const { stats } = body;
  const prompt = `You are the AI Transit Director for Transit Rush.
Player: ${stats.journeysCompleted} done, ${stats.journeysFailed} failed, stress ${Math.round(stats.currentResources.stress)}%, money $${stats.currentResources.money}.
Generate ONE disruption event as JSON only:
{"event":"train_delay"|"bus_delay"|"station_congestion"|"missed_connection"|"route_disruption"|"alternative_route"|"crowd_surge"|"service_cancelled","stationId":"central"|"north"|"market"|"east","duration":0-30,"severity":"low"|"medium"|"high","reason":"<80 chars>","alternative":"train"|"bus"|"walk"|null}`;

  try {
    const res  = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 256 },
      }),
    });

    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const clean = text.replace(/```json|```/g, '').trim();
    const evt   = JSON.parse(clean) as TransitEvent;

    const response: DirectorResponse = { upcomingEvent: evt, isFallback: false };
    return new Response(JSON.stringify(response), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[director] Gemini error:', err);
    return new Response(JSON.stringify({ error: 'AI unavailable' }), {
      status: 502, headers: { 'Content-Type': 'application/json' },
    });
  }
}
