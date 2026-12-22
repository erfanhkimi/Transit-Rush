import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { gameConfig } from './game/config/game.config';
import {
  EVT_RESOURCES_UPDATE,
  EVT_JOURNEY_COMPLETE,
  EVT_DISRUPTION,
  type MinimapData,
} from './game/scenes/GameScene';
import HUD, { type StopInfo, type Notice } from './ui/components/HUD';
import MainMenu      from './ui/screens/MainMenu';
import ResultsScreen from './ui/screens/ResultsScreen';
import TutorialScreen from './ui/screens/TutorialScreen';
import type { Resources, TransitEvent, JourneyResult, TransitEventType } from './shared/types';
import { STARTING_MONEY, STARTING_STRESS, AI_CACHE_TTL_MS } from './shared/constants';
import { loadProgression, recordJourneyResult } from './progression/storage';
import { fetchDirectorEvent } from './api/director';
import { buildStats, emptySession, type SessionData } from './ai/analyzer';
import { MusicPlayer } from './audio/music';

type Screen = 'menu' | 'tutorial' | 'game' | 'results';

const DESTINATION_NAMES: Record<string, string> = {
  office:  'City Office',
  stadium: 'Stadium',
  airport: 'Airport',
};

const DEFAULT_RESOURCES: Resources = {
  timeRemaining: 120,
  money:         STARTING_MONEY,
  stress:        STARTING_STRESS,
};

export default function App() {
  const [screen,      setScreen]      = useState<Screen>('menu');
  const [resources,   setResources]   = useState<Resources>(DEFAULT_RESOURCES);
  const [disruption,  setDisruption]  = useState<TransitEvent | null>(null);
  const [result,      setResult]      = useState<JourneyResult | null>(null);
  const [destName,    setDestName]    = useState('City Office');
  const [highScore,   setHighScore]   = useState(() => loadProgression().highScore);

  const [deadline, setDeadline] = useState(120);
  const [prompt, setPrompt] = useState<StopInfo | null>(null);
  const [boarding, setBoarding] = useState<StopInfo | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [scale, setScale] = useState(1);
  const [minimap, setMinimap] = useState<MinimapData | null>(null);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1600, window.innerHeight / 1200));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const gameRef     = useRef<Phaser.Game | null>(null);
  const disruptRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef  = useRef<SessionData>(emptySession());
  const resourcesRef = useRef<Resources>(DEFAULT_RESOURCES);

  useEffect(() => () => { gameRef.current?.destroy(true); gameRef.current = null; }, []);

  // ── Music — switches per screen ────────────────────────────────────────
  useEffect(() => {
    if (screen === 'menu' || screen === 'tutorial' || screen === 'results') {
      MusicPlayer.play('menu');
    } else if (screen === 'game') {
      MusicPlayer.play('game');
    }
  }, [screen]);

  // ── Boot Phaser when entering the game screen ───────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;

    // Small defer so the DOM node exists before Phaser tries to find it
    const timer = setTimeout(() => {
      if (gameRef.current) return;

      const game = new Phaser.Game(gameConfig);
      gameRef.current = game;

      game.events.on('destination', (d: { name: string; deadline: number }) => {
        setDestName(d.name);
        setDeadline(d.deadline);
        setPrompt(null);
        setBoarding(null);
        setNotice(null);
      });
      game.events.on('prompt', setPrompt);
      game.events.on('boarding-start', setBoarding);
      game.events.on('notice', (text: string, good: boolean) => setNotice({ id: Date.now(), text, good }));

      game.events.on('minimap-update', (data: MinimapData) => {
        setMinimap(data);
      });

      game.events.on(EVT_RESOURCES_UPDATE, (r: Resources) => {
        setResources({ ...r });
        resourcesRef.current = r;
        // Switch to urgent music when time is running low
        MusicPlayer.setUrgent(r.timeRemaining <= 20);
      });

      game.events.on(EVT_JOURNEY_COMPLETE, (r: JourneyResult) => {
        setResult(r);
        setDestName(DESTINATION_NAMES[r.destinationId] ?? r.destinationId);
        // Track transport used in session
        const session = sessionRef.current;
        if (r.success) {
          session.journeysCompleted += 1;
        } else {
          session.journeysFailed += 1;
        }
        session.scores.push(r.score);
        const updated = recordJourneyResult(r.score, r.success, r.transportUsed, r.waitSeconds);
        r.transportUsed.forEach(t => { session.transportUsage[t] += 1; });
        session.totalWaitTime += r.waitSeconds;
        setHighScore(updated.highScore);
        game.scene.pause('GameScene');
        setScreen('results');
      });

      game.events.on(EVT_DISRUPTION, (evt: TransitEvent) => {
        setDisruption(evt);
        sessionRef.current.previousDisruptions.push(evt.event as TransitEventType);
        if (disruptRef.current) clearTimeout(disruptRef.current);
        disruptRef.current = setTimeout(() => setDisruption(null), 5000);
      });
    }, 50);

    return () => clearTimeout(timer);
  }, [screen]);

  // One Director poll, alive only while a journey is on screen
  useEffect(() => {
    if (screen !== 'game') return;
    let active = true;
    const id = setInterval(async () => {
      const resp = await fetchDirectorEvent(buildStats(sessionRef.current, resourcesRef.current));
      if (active) gameRef.current?.events.emit('inject-event', resp.upcomingEvent);
    }, AI_CACHE_TTL_MS);
    return () => { active = false; clearInterval(id); };
  }, [screen]);

  // ── Destroy Phaser when leaving game screen ─────────────────────────────
  useEffect(() => {
    if ((screen === 'menu' || screen === 'tutorial') && gameRef.current) {
      gameRef.current.destroy(true);
      gameRef.current = null;
      sessionRef.current = emptySession();
    }
  }, [screen]);

  // ── Handlers ────────────────────────────────────────────────────────────
  function handleStart() {
    setResources(DEFAULT_RESOURCES);
    setDisruption(null);
    setResult(null);
    setScreen('game');
  }

  function handleRestart() {
    setDisruption(null);
    setResult(null);
    setScreen('game');
    // Tell the running Phaser instance to advance to the next journey
    gameRef.current?.scene.resume('GameScene');
    gameRef.current?.events.emit('restart-journey');
  }

  function handleMenu() {
    setScreen('menu');
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex items-center justify-center w-screen h-screen bg-[#060910] overflow-hidden">
      {/* Outer wrapper — natural layout size matches the scaled game */}
      <div style={{ width: 1600 * scale, height: 1200 * scale, position: 'relative', flexShrink: 0 }}>
        {/* Inner 1600×1200 canvas — scaled from top-left */}
        <div style={{
          width: 1600, height: 1200,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'absolute', top: 0, left: 0,
        }}>
          {/* Phaser canvas — always mounted, hidden when not on game screen */}
          <div id="phaser-container" className="absolute inset-0"
               style={{ display: screen === 'game' ? 'block' : 'none' }} />

          {screen === 'menu' && (
            <div className="absolute inset-0">
              <MainMenu onStart={handleStart} onTutorial={() => setScreen('tutorial')} highScore={highScore} />
            </div>
          )}

          {screen === 'tutorial' && (
            <div className="absolute inset-0">
              <TutorialScreen onBack={() => setScreen('menu')} />
            </div>
          )}

          {screen === 'game' && (
            <HUD
              resources={resources}
              disruption={disruption}
              destinationName={destName}
              deadline={deadline}
              prompt={prompt}
              boarding={boarding}
              notice={notice}
              minimap={minimap}
            />
          )}

          {screen === 'results' && result && (
            <div className="absolute inset-0">
              <ResultsScreen
                result={result}
                destinationName={destName}
                highScore={highScore}
                onRestart={handleRestart}
                onMenu={handleMenu}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
