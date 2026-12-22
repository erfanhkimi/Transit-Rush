import { useState } from 'react';

interface Props { onBack: () => void }

const STEPS = [
  {
    icon: '🗺️',
    title: 'Your Goal',
    color: '#38e8ff',
    lines: [
      'Reach the destination flag before the timer hits zero.',
      'Each journey gives you a fresh map, a countdown, $50, and zero stress.',
      'Score up to 100 points per run — time, money, stress, and transit use all count.',
    ],
    keys: [],
  },
  {
    icon: '🚶',
    title: 'Moving Around',
    color: '#4ade80',
    lines: [
      'Use WASD or arrow keys to walk through the city.',
      'Buildings block you — roads and sidewalks are your paths.',
      'Walking slowly builds stress. High stress slows you down even further.',
    ],
    keys: ['W', 'A', 'S', 'D'],
  },
  {
    icon: '🚌',
    title: 'Taking the Bus',
    color: '#ff8a3d',
    lines: [
      'Walk up to an orange bus stop (off the side of the road).',
      'Press E to queue. Wait for the bus to pull in.',
      'Press E again when the bus is stopped to get off at any stop along the route.',
      'Bus costs $5. Five routes cover the city — check the minimap.',
    ],
    keys: ['E'],
  },
  {
    icon: '🚆',
    title: 'Taking the Train',
    color: '#e8355a',
    lines: [
      'Walk to a red train station on the outer rail loop.',
      'Press E to board when a train is at the platform.',
      'Press E again at any station to exit.',
      'Train costs $10 but is much faster than walking.',
    ],
    keys: ['E'],
  },
  {
    icon: '📊',
    title: 'Resources',
    color: '#ffd166',
    lines: [
      '⏱ Timer — runs down constantly. Disruptions steal seconds.',
      '💰 Money — spend on fares. Run out and you can only walk.',
      '😓 Stress — rises while walking and waiting. Spikes on disruptions. Slows you at 70% and 90%.',
    ],
    keys: [],
  },
  {
    icon: '⚠️',
    title: 'AI Disruptions',
    color: '#c084fc',
    lines: [
      'Every 30 seconds the AI Transit Director analyses your journey.',
      'It sends personalised disruptions — delays, cancellations, crowd surges.',
      'Each event steals time and adds stress. Use the suggested alternative if one appears.',
      'The AI gets harder as your score improves.',
    ],
    keys: [],
  },
  {
    icon: '🚗',
    title: 'Watch the Traffic',
    color: '#ff4d6d',
    lines: [
      'Cars and buses drive on the roads. Walk on the sidewalks.',
      'Getting hit by a moving car ends the journey instantly — score zero.',
      'You are safe while boarding or waiting at a stop.',
    ],
    keys: [],
  },
  {
    icon: '🗾',
    title: 'Using the Minimap',
    color: '#38e8ff',
    lines: [
      'The minimap is in the bottom-right corner.',
      'Click MAP ▼ to minimise it. Click ⛶ to open fullscreen.',
      'Red dots = train stations. Coloured squares = bus stops (colour = route).',
      'Moving rectangles = live buses. Gold ring = your destination. Cyan = you.',
    ],
    keys: [],
  },
  {
    icon: '🏆',
    title: 'Scoring',
    color: '#ffd166',
    lines: [
      '40 pts — time left as a fraction of the deadline.',
      '20 pts — money remaining as a fraction of $50.',
      '20 pts — low stress (100% − stress%).',
      '20 pts — efficiency bonus (only if you used a bus or train).',
      'Walk-only runs cap at 80/100. Take transit to go higher.',
    ],
    keys: [],
  },
];

export default function TutorialScreen({ onBack }: Props) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast  = step === STEPS.length - 1;

  return (
    <div className="scene relative flex flex-col items-center justify-center w-full h-full text-white select-none">

      {/* Progress dots */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {STEPS.map((_, i) => (
          <div
            key={i}
            onClick={() => setStep(i)}
            style={{
              width: i === step ? 20 : 8, height: 8, borderRadius: 4,
              background: i === step ? current.color : '#ffffff33',
              cursor: 'pointer', transition: 'width .2s, background .2s',
            }}
          />
        ))}
      </div>

      {/* Card */}
      <div className="panel pop" style={{ width: 500, padding: '28px 32px', textAlign: 'center' }}>
        {/* Icon + title */}
        <div style={{ fontSize: 48, marginBottom: 8 }}>{current.icon}</div>
        <h2 style={{
          fontSize: 22, fontWeight: 800, letterSpacing: '0.08em',
          color: current.color, marginBottom: 18, textTransform: 'uppercase',
        }}>
          {current.title}
        </h2>

        {/* Content */}
        <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
          {current.lines.map((line, i) => (
            <p key={i} style={{ fontSize: 13, color: '#c8d0e0', lineHeight: 1.5 }}>
              {line}
            </p>
          ))}
        </div>

        {/* Key badges */}
        {current.keys.length > 0 && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 20 }}>
            {current.keys.map(k => (
              <span key={k} className="key" style={{ fontSize: 14, padding: '4px 10px' }}>{k}</span>
            ))}
          </div>
        )}

        {/* Navigation */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)} className="btn btn-alt" style={{ fontSize: 13, padding: '8px 20px' }}>
              ← Back
            </button>
          )}
          {!isLast ? (
            <button onClick={() => setStep(s => s + 1)} className="btn btn-go" style={{ fontSize: 13, padding: '8px 24px' }}>
              Next →
            </button>
          ) : (
            <button onClick={onBack} className="btn btn-go" style={{ fontSize: 14, padding: '10px 28px' }}>
              Got it — Play!
            </button>
          )}
        </div>
      </div>

      {/* Skip link */}
      {!isLast && (
        <button onClick={onBack} style={{
          marginTop: 16, background: 'none', border: 'none',
          color: '#ffffff44', fontSize: 11, cursor: 'pointer', letterSpacing: '0.1em',
        }}>
          skip tutorial
        </button>
      )}
    </div>
  );
}
