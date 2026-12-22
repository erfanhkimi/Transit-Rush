import Phaser from 'phaser';
import {
  GAME_WIDTH, GAME_HEIGHT, PLAYER_SPEED, TILE_SIZE,
  STARTING_MONEY, STARTING_STRESS,
  STRESS_PER_WAIT_SECOND, STRESS_PER_DISRUPTION,
  TRANSPORT_DEFAULTS,
} from '../../shared/constants';
import type {
  Resources, TransitStop, Destination, TransitEvent, JourneyResult, TransportType,
} from '../../shared/types';

// ─── Event keys used to talk to React ───────────────────────────────────────
export const EVT_RESOURCES_UPDATE = 'resources-update';
export const EVT_JOURNEY_COMPLETE  = 'journey-complete';
export const EVT_DISRUPTION        = 'disruption';
export const EVT_BOARDING          = 'boarding';

// ─── City layout ────────────────────────────────────────────────────────────
const STOPS: TransitStop[] = [
  { id: 'central',  kind: 'train_station', name: 'Central Station',  position: { x: 200, y: 150 }, options: ['train'] },
  { id: 'north',    kind: 'train_station', name: 'North Terminal',   position: { x: 580, y: 120 }, options: ['train'] },
  { id: 'market',   kind: 'bus_stop',      name: 'Market Bus Stop',  position: { x: 120, y: 400 }, options: ['bus']   },
  { id: 'east',     kind: 'bus_stop',      name: 'East Bus Stop',    position: { x: 650, y: 420 }, options: ['bus']   },
];

const DESTINATIONS: Destination[] = [
  { id: 'office',  name: 'City Office',    position: { x: 680, y: 80  }, deadline: 120 },
  { id: 'stadium', name: 'Stadium',        position: { x: 100, y: 480 }, deadline: 150 },
  { id: 'airport', name: 'Airport',        position: { x: 720, y: 500 }, deadline: 180 },
];

export class GameScene extends Phaser.Scene {
  // Player
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };

  // Map objects
  private stopSprites: Phaser.GameObjects.Sprite[] = [];
  private stopLabels: Phaser.GameObjects.Text[]    = [];
  private destSprite!: Phaser.GameObjects.Sprite;
  private destLabel!: Phaser.GameObjects.Text;
  private buildings!: Phaser.Physics.Arcade.StaticGroup;
  private crowds!: Phaser.Physics.Arcade.StaticGroup;

  // State
  private resources!: Resources;
  private currentDestIndex = 0;
  private journeyStartTime = 0;
  private timerEvent!: Phaser.Time.TimerEvent;
  private pendingEvent: TransitEvent | null = null;
  private boardingStop: TransitStop | null  = null;
  private boarding = false;
  private boardingBar!: Phaser.GameObjects.Rectangle;
  private boardingProgress = 0;

  // HUD (minimal in-scene text — React handles the main HUD)
  private interactHint!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'GameScene' });
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  create(): void {
    this.buildCity();
    this.spawnPlayer();
    this.placeStops();
    this.placeDestination();
    this.setupInput();
    this.startJourney();
    this.setupBoardingUI();

    // Listen for AI events injected from React
    this.game.events.on('inject-event', (evt: TransitEvent) => {
      this.pendingEvent = evt;
    });

    this.game.events.on('restart-journey', () => {
      this.restartJourney();
    });
  }

  update(): void {
    if (this.boarding) {
      this.updateBoarding();
      return;
    }

    this.movePlayer();
    this.checkStopProximity();
    this.checkDestinationReached();
  }

  // ── City construction ──────────────────────────────────────────────────────

  private buildCity(): void {
    // Ground fill
    this.add.tileSprite(0, 0, GAME_WIDTH * 2, GAME_HEIGHT * 2, 'ground').setOrigin(0, 0);

    // Roads (horizontal + vertical bands)
    this.add.tileSprite(0, 180, GAME_WIDTH, TILE_SIZE, 'road').setOrigin(0, 0);
    this.add.tileSprite(0, 360, GAME_WIDTH, TILE_SIZE, 'road').setOrigin(0, 0);
    this.add.tileSprite(180, 0, TILE_SIZE, GAME_HEIGHT, 'road').setOrigin(0, 0);
    this.add.tileSprite(560, 0, TILE_SIZE, GAME_HEIGHT, 'road').setOrigin(0, 0);

    // Sidewalks alongside roads
    this.add.tileSprite(0, 212, GAME_WIDTH, 8, 'sidewalk').setOrigin(0, 0);
    this.add.tileSprite(0, 356, GAME_WIDTH, 8, 'sidewalk').setOrigin(0, 0);

    // Buildings (static physics bodies = collision walls)
    this.buildings = this.physics.add.staticGroup();

    const buildingLayout = [
      { x: 60,  y: 60,  w: 96, h: 96 },
      { x: 300, y: 50,  w: 96, h: 96 },
      { x: 460, y: 50,  w: 96, h: 96 },
      { x: 60,  y: 240, w: 96, h: 80 },
      { x: 300, y: 240, w: 96, h: 80 },
      { x: 460, y: 240, w: 96, h: 80 },
      { x: 60,  y: 420, w: 96, h: 96 },
      { x: 300, y: 420, w: 96, h: 96 },
      { x: 460, y: 420, w: 64, h: 96 },
      { x: 650, y: 240, w: 96, h: 96 },
    ];

    buildingLayout.forEach(({ x, y, w, h }) => {
      const key = w > 64 ? 'building_lg' : 'building';
      const b   = this.buildings.create(x + w / 2, y + h / 2, key) as Phaser.Physics.Arcade.Sprite;
      b.setDisplaySize(w, h).refreshBody();
    });

    // Peak-hour crowds near the train stations
    this.crowds = this.physics.add.staticGroup();
    const crowdPositions = [
      { x: 220, y: 155 }, { x: 240, y: 165 }, { x: 210, y: 170 },
      { x: 600, y: 125 }, { x: 615, y: 115 }, { x: 590, y: 135 },
    ];
    crowdPositions.forEach(({ x, y }) => {
      this.crowds.create(x, y, 'crowd');
    });
  }

  private spawnPlayer(): void {
    this.player = this.physics.add.sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    this.physics.add.collider(this.player, this.buildings);

    // Crowds slow the player (overlap, not hard stop)
    this.physics.add.overlap(this.player, this.crowds, () => {
      const stressModifier = this.resources.stress > 70 ? 0.4 : 0.6;
      this.player.setMaxVelocity(PLAYER_SPEED * stressModifier);
    });
  }

  private placeStops(): void {
    STOPS.forEach(stop => {
      const key    = stop.kind === 'train_station' ? 'train_stop' : 'bus_stop';
      const sprite = this.add.sprite(stop.position.x, stop.position.y, key).setDepth(5);
      const label  = this.add.text(stop.position.x, stop.position.y + 30, stop.name, {
        fontSize: '9px', color: '#ffffff', backgroundColor: '#00000088',
      }).setOrigin(0.5).setDepth(6);
      this.stopSprites.push(sprite);
      this.stopLabels.push(label);
    });
  }

  private placeDestination(): void {
    const dest      = DESTINATIONS[this.currentDestIndex];
    this.destSprite = this.add.sprite(dest.position.x, dest.position.y, 'destination').setDepth(5);
    this.destLabel  = this.add.text(dest.position.x, dest.position.y - 30, `🏁 ${dest.name}`, {
      fontSize: '10px', color: '#ffd700', backgroundColor: '#00000099',
    }).setOrigin(0.5).setDepth(6);

    // Pulsing animation on the destination marker
    this.tweens.add({
      targets: this.destSprite,
      scaleX: 1.3, scaleY: 1.3,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });
  }

  private setupBoardingUI(): void {
    // Boarding progress bar (hidden until player boards)
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT - 20, 200, 14, 0x333355)
      .setOrigin(0.5, 0.5).setDepth(19);
    this.boardingBar = this.add.rectangle(GAME_WIDTH / 2 - 100, GAME_HEIGHT - 20, 0, 12, 0x00d4ff)
      .setOrigin(0, 0.5).setDepth(20).setVisible(false);

    this.interactHint = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 50, '', {
      fontSize: '11px', color: '#00d4ff', backgroundColor: '#00000099',
      padding: { x: 6, y: 3 },
    }).setOrigin(0.5).setDepth(20);
  }

  // ── Input ──────────────────────────────────────────────────────────────────

  private setupInput(): void {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
  }

  // ── Journey lifecycle ──────────────────────────────────────────────────────

  private startJourney(): void {
    const dest = DESTINATIONS[this.currentDestIndex];
    this.resources = {
      timeRemaining: dest.deadline,
      money:         STARTING_MONEY,
      stress:        STARTING_STRESS,
    };
    this.journeyStartTime = this.time.now;

    this.timerEvent = this.time.addEvent({
      delay:    1000,
      callback: this.onTick,
      callbackScope: this,
      loop:     true,
    });

    this.emitResources();
  }

  private restartJourney(): void {
    this.currentDestIndex = (this.currentDestIndex + 1) % DESTINATIONS.length;
    this.timerEvent?.destroy();
    this.destSprite?.destroy();
    this.destLabel?.destroy();
    this.player.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.placeDestination();
    this.startJourney();
    this.pendingEvent = null;
    this.boarding     = false;
    this.boardingBar.setVisible(false);
    this.player.setMaxVelocity(PLAYER_SPEED);
  }

  private onTick(): void {
    this.resources.timeRemaining -= 1;

    // Apply pending AI event when it arrives
    if (this.pendingEvent) {
      this.applyDisruption(this.pendingEvent);
      this.pendingEvent = null;
    }

    this.emitResources();

    if (this.resources.timeRemaining <= 0) {
      this.endJourney(false);
    }
  }

  private endJourney(success: boolean): void {
    this.timerEvent?.destroy();
    this.boarding = false;
    this.boardingBar.setVisible(false);

    const elapsed   = (this.time.now - this.journeyStartTime) / 1000;
    const dest      = DESTINATIONS[this.currentDestIndex];
    const timePct   = Math.max(0, this.resources.timeRemaining / dest.deadline);
    const moneyPct  = this.resources.money / STARTING_MONEY;
    const stressPct = 1 - this.resources.stress / 100;
    const score     = success
      ? Math.round((timePct * 40 + moneyPct * 20 + stressPct * 20 + 20))
      : 0;

    const result: JourneyResult = {
      success,
      destinationId: dest.id,
      score,
      breakdown: {
        timeBonus:       Math.round(timePct * 40),
        moneyBonus:      Math.round(moneyPct * 20),
        stressPenalty:   Math.round((1 - stressPct) * 20),
        efficiencyBonus: success ? 20 : 0,
      },
      durationSeconds:  elapsed,
      resourcesAtEnd:   { ...this.resources },
    };

    this.game.events.emit(EVT_JOURNEY_COMPLETE, result);
  }

  // ── Movement ───────────────────────────────────────────────────────────────

  private movePlayer(): void {
    const speed = PLAYER_SPEED;
    let vx = 0, vy = 0;

    if (this.cursors.left.isDown  || this.wasd.left.isDown)  vx = -speed;
    if (this.cursors.right.isDown || this.wasd.right.isDown) vx =  speed;
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    vy = -speed;
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  vy =  speed;

    // Diagonal normalisation
    if (vx !== 0 && vy !== 0) {
      vx *= 0.707;
      vy *= 0.707;
    }

    // Stress slows movement
    const stressMod = this.resources.stress >= 90 ? 0.6
                    : this.resources.stress >= 70 ? 0.8
                    : 1.0;

    this.player.setVelocity(vx * stressMod, vy * stressMod);
    this.player.setMaxVelocity(speed);
  }

  // ── Stop proximity & boarding ──────────────────────────────────────────────

  private checkStopProximity(): void {
    const px = this.player.x, py = this.player.y;
    let nearestStop: TransitStop | null = null;
    let nearestDist = Infinity;

    STOPS.forEach(stop => {
      const dist = Phaser.Math.Distance.Between(px, py, stop.position.x, stop.position.y);
      if (dist < 55 && dist < nearestDist) {
        nearestDist = dist;
        nearestStop = stop;
      }
    });

    if (nearestStop) {
      const stop = nearestStop as TransitStop;
      // Check if the stop is affected by a disruption
      const disrupted = this.pendingEvent && this.pendingEvent.stationId === stop.id;
      const hint = disrupted
        ? `⚠ ${stop.name} disrupted! Press E to board anyway`
        : `Press E to board at ${stop.name}`;
      this.interactHint.setText(hint);

      if (Phaser.Input.Keyboard.JustDown(this.input.keyboard!.addKey('E'))) {
        this.startBoarding(stop);
      }
    } else {
      this.interactHint.setText('');
    }
  }

  private startBoarding(stop: TransitStop): void {
    if (this.resources.money <= 0 && stop.kind !== 'bus_stop') return;

    const type    = stop.options[0] as TransportType;
    const config  = (TRANSPORT_DEFAULTS as unknown as Record<string, { cost: number; duration: number; waitTime: number; reliability: number }>)[type];
    const cost    = config.cost;

    if (this.resources.money < cost) {
      this.interactHint.setText('Not enough money! Walk instead.');
      return;
    }

    this.boardingStop    = stop;
    this.boarding        = true;
    this.boardingProgress = 0;
    this.player.setVelocity(0, 0);

    this.game.events.emit(EVT_BOARDING, { stop, type });
    this.boardingBar.setSize(0, 12).setVisible(true);

    // Add stress from waiting
    this.resources.stress = Math.min(100, this.resources.stress + STRESS_PER_WAIT_SECOND * config.waitTime);
    this.resources.money  = Math.max(0, this.resources.money - cost);
    this.emitResources();

    // After wait time, complete the journey segment
    this.time.delayedCall(config.waitTime * 1000, () => {
      this.completeBoarding(stop, type);
    });
  }

  private updateBoarding(): void {
    if (!this.boardingStop) return;
    const type   = this.boardingStop.options[0];
    const wait   = TRANSPORT_DEFAULTS[type].waitTime;
    this.boardingProgress = Math.min(1, this.boardingProgress + (1 / (wait * 60)));
    this.boardingBar.setSize(200 * this.boardingProgress, 12);
  }

  private completeBoarding(_stop: TransitStop, type: TransportType): void {
    const dest   = DESTINATIONS[this.currentDestIndex];
    const config = (TRANSPORT_DEFAULTS as unknown as Record<string, { cost: number; duration: number; waitTime: number; reliability: number }>)[type];

    // Subtract travel time
    this.resources.timeRemaining = Math.max(0, this.resources.timeRemaining - config.duration);
    this.emitResources();

    // Move player near the destination
    this.player.setPosition(dest.position.x + 60, dest.position.y + 60);

    this.boarding     = false;
    this.boardingStop = null;
    this.boardingBar.setVisible(false);
    this.boardingProgress = 0;
    this.player.setMaxVelocity(PLAYER_SPEED);
  }

  // ── Destination check ──────────────────────────────────────────────────────

  private checkDestinationReached(): void {
    const dest = DESTINATIONS[this.currentDestIndex];
    const dist = Phaser.Math.Distance.Between(
      this.player.x, this.player.y,
      dest.position.x, dest.position.y,
    );
    if (dist < 35) {
      this.endJourney(true);
    }
  }

  // ── AI event application ───────────────────────────────────────────────────

  private applyDisruption(evt: TransitEvent): void {
    const stressHit = STRESS_PER_DISRUPTION[evt.severity];
    this.resources.stress = Math.min(100, this.resources.stress + stressHit);

    // Add delay to time remaining
    this.resources.timeRemaining = Math.max(0, this.resources.timeRemaining - evt.duration);

    this.game.events.emit(EVT_DISRUPTION, evt);
    this.emitResources();
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private emitResources(): void {
    this.game.events.emit(EVT_RESOURCES_UPDATE, { ...this.resources });
  }
}
