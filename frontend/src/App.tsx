import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { gameConfig } from './game/config/game.config';
import {
  EVT_RESOURCES_UPDATE,
  EVT_JOURNEY_COMPLETE,
  EVT_DISRUPTION,
} from './game/scenes/GameScene';
import HUD           from './ui/components/HUD';
import MainMenu      from './ui/screens/MainMenu';
import ResultsScreen from './ui/screens/ResultsScreen';
import type { Resources, TransitEvent, JourneyResult } from './shared/types';
import { STARTING_MONEY, STARTING_STRESS } from './shared/constants';

type Screen = 'menu' | 'game' | 'results';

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

  const gameRef     = useRef<Phaser.Game | null>(null);
  const disruptRef  = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Boot Phaser when entering the game screen ───────────────────────────
  useEffect(() => {
    if (screen !== 'game') return;

    // Small defer so the DOM node exists before Phaser tries to find it
    const timer = setTimeout(() => {
      if (gameRef.current) return;

      const game = new Phaser.Game(gameConfig);
      gameRef.current = game;

      game.events.on(EVT_RESOURCES_UPDATE, (r: Resources) => {
        setResources({ ...r });
      });

      game.events.on(EVT_JOURNEY_COMPLETE, (r: JourneyResult) => {
        setResult(r);
        setDestName(DESTINATION_NAMES[r.destinationId] ?? r.destinationId);
        setScreen('results');
      });

      game.events.on(EVT_DISRUPTION, (evt: TransitEvent) => {
        setDisruption(evt);
        // Auto-clear disruption banner after 5 seconds
        if (disruptRef.current) clearTimeout(disruptRef.current);
        disruptRef.current = setTimeout(() => setDisruption(null), 5000);
      });
    }, 50);

    return () => clearTimeout(timer);
  }, [screen]);

  // ── Destroy Phaser when leaving game screen ─────────────────────────────
  useEffect(() => {
    if (screen !== 'game' && gameRef.current) {
      gameRef.current.destroy(true);
      gameRef.current = null;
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
    gameRef.current?.events.emit('restart-journey');
  }

  function handleMenu() {
    setScreen('menu');
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex items-center justify-center w-screen h-screen bg-black overflow-hidden">
      <div className="relative" style={{ width: 800, height: 600 }}>

        {/* Phaser canvas mount point — always in DOM so Phaser can find it */}
        <div
          id="phaser-container"
          className="absolute inset-0"
          style={{ display: screen === 'game' ? 'block' : 'none' }}
        />

        {/* React overlays */}
        {screen === 'menu' && (
          <div className="absolute inset-0">
            <MainMenu onStart={handleStart} />
          </div>
        )}

        {screen === 'game' && (
          <HUD
            resources={resources}
            disruption={disruption}
            destinationName={destName || 'City Office'}
          />
        )}

        {screen === 'results' && result && (
          <div className="absolute inset-0">
            <ResultsScreen
              result={result}
              destinationName={destName}
              onRestart={handleRestart}
              onMenu={handleMenu}
            />
          </div>
        )}
      </div>
    </div>
  );
}
