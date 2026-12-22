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

// ─── Fallback disruption pool (fires when no AI response is available) ───────
const FALLBACK_EVENTS: TransitEvent[] = [
  {
    event: 'train_delay', stationId: 'central', duration: 15, severity: 'low',
    reason: 'Signal fault at Central Station. Trains running 15 s late.',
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
];

// ─── Road geometry constants (must match buildCity road positions) ────────────
const ROAD_H1_Y   = 196;   // centre of horizontal road 1 (right lane)
const ROAD_H1_Y2  = 206;   // centre of horizontal road 1 (left lane)
const ROAD_H2_Y   = 372;   // centre of horizontal road 2 (right lane)
const ROAD_H2_Y2  = 382;   // centre of horizontal road 2 (left lane)
const ROAD_V1_X   = 190;   // centre of vertical road 1 (down lane)
const ROAD_V1_X2  = 202;   // centre of vertical road 1 (up lane)
const ROAD_V2_X   = 572;   // centre of vertical road 2 (down lane)
const ROAD_V2_X2  = 584;   // centre of vertical road 2 (up lane)

// ─── City layout ────────────────────────────────────────────────────────────
const STOPS: TransitStop[] = [
  { id: 'north',   kind: 'train_station', name: 'North Terminal',  position: { x: 393, y: 42 },  options: ['train'] },
  { id: 'harbour', kind: 'train_station', name: 'Harbour Station', position: { x: 766, y: 290 }, options: ['train'] },
  { id: 'park',    kind: 'train_station', name: 'Park Station',    position: { x: 393, y: 546 }, options: ['train'] },
  { id: 'central', kind: 'train_station', name: 'Central Station', position: { x: 34,  y: 290 }, options: ['train'] },
  { id: 'market',  kind: 'bus_stop',      name: 'Market Bus Stop', position: { x: 120, y: 400 }, options: ['bus'] },
  { id: 'east',    kind: 'bus_stop',      name: 'East Bus Stop',   position: { x: 650, y: 420 }, options: ['bus'] },
];

// Rail loop (clockwise). Station marks are distances along it, matching STOPS order.
const RAIL = new Phaser.Curves.Path(18, 22).lineTo(782, 22).lineTo(782, 570).lineTo(18, 570).lineTo(18, 22);
const LOOP = 2 * (764 + 548);
const MARKS = [393 - 18, 764 + 290 - 22, 764 + 548 + (782 - 393), 2 * 764 + 548 + (570 - 290)];
const TRAIN_SPEED = 150;

const DESTINATIONS: Destination[] = [
  { id: 'office',  name: 'City Office',    position: { x: 630, y: 80  }, deadline: 120 },
  { id: 'stadium', name: 'Stadium',        position: { x: 60,  y: 540 }, deadline: 150 },
  { id: 'airport', name: 'Airport',        position: { x: 740, y: 540 }, deadline: 180 },
];

export class GameScene extends Phaser.Scene {
  // Player
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };
  private keyE!: Phaser.Input.Keyboard.Key;

  // Map objects
  private stopSprites: Phaser.GameObjects.Sprite[] = [];
  private stopLabels: Phaser.GameObjects.Text[]    = [];
  private destSprite!: Phaser.GameObjects.Sprite;
  private destLabel!: Phaser.GameObjects.Text;
  private buildings!: Phaser.Physics.Arcade.StaticGroup;
  private crowds!: Phaser.Physics.Arcade.StaticGroup;
  private pedestrians: { sprite: Phaser.GameObjects.Rectangle; speed: number; axis: 'h'|'v'; min: number; max: number }[] = [];
  private dirArrow!: Phaser.GameObjects.Graphics;
  private trafficCars: { sprite: Phaser.GameObjects.Image; speed: number; currentSpeed: number; axis: 'h' | 'v'; lane: number; min: number; max: number; length: number; stops: number[]; dwell: number; nextStop: number | null }[] = [];
  private junctions = Array.from({ length: 4 }, () => new Set<number>());

  // State
  private resources!: Resources;
  private currentDestIndex = 0;
  private journeyStartTime = 0;
  private timerEvent!: Phaser.Time.TimerEvent;
  private disruptionTimer: Phaser.Time.TimerEvent | null = null;
  private pendingEvent: TransitEvent | null = null;
  private boarding = false;
  private waiting: TransitStop | null = null;
  private riding: Phaser.GameObjects.Image | null = null;
  private trains: { sprite: Phaser.GameObjects.Image; at: number; dwell: number; station: number }[] = [];
  private promptId = '';
  private ended = false;
  private used = new Set<TransportType>();
  private waited = 0;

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
    this.spawnTraffic();
    this.spawnBuses();
    this.spawnTrains();
    this.spawnPedestrians();
    this.setupDirectionArrow();

    // Listen for AI events injected from React
    this.game.events.on('inject-event', (evt: TransitEvent) => {
      this.pendingEvent = evt;
    });

    this.game.events.on('restart-journey', () => {
      this.restartJourney();
    });
  }

  update(): void {
    // Traffic and pedestrians always move regardless of boarding state
    this.updateTraffic();
    this.updatePedestrians();
    this.updateDirectionArrow();

    this.updateTrains();
    this.updateService();
    if (this.boarding) return;

    this.movePlayer();
    this.checkStopProximity();
    this.checkDestinationReached();
  }

  // ── City construction ──────────────────────────────────────────────────────

  private buildCity(): void {
    // ── Ground ────────────────────────────────────────────────────────────
    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'ground').setOrigin(0, 0).setDepth(0);

    // ── Roads — wider bands for two-lane traffic ──────────────────────────
    // Horizontal roads: y=172 (40px wide) and y=352 (40px wide)
    this.add.tileSprite(0, 172, GAME_WIDTH, 48, 'road').setOrigin(0, 0).setDepth(1);
    this.add.tileSprite(0, 352, GAME_WIDTH, 48, 'road').setOrigin(0, 0).setDepth(1);
    // Vertical roads: x=172 and x=556
    this.add.tileSprite(172, 0, 48, GAME_HEIGHT, 'road').setOrigin(0, 0).setDepth(1);
    this.add.tileSprite(556, 0, 48, GAME_HEIGHT, 'road').setOrigin(0, 0).setDepth(1);

    // ── Sidewalks ─────────────────────────────────────────────────────────
    this.add.tileSprite(0, 164, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(0, 218, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(0, 344, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(0, 398, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(164, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(218, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(548, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);
    this.add.tileSprite(602, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);

    // ── Road decorations ──────────────────────────────────────────────────
    this.drawRoadMarkings();
    this.drawRails();

    // ── Buildings ─────────────────────────────────────────────────────────
    this.buildings = this.physics.add.staticGroup();

    // Preserve original collision boxes exactly — only key/tint varies
    const buildingLayout: { x: number; y: number; w: number; h: number; key?: string }[] = [
      { x: 50,  y: 40,  w: 108, h: 110, key: 'building_lg' },
      { x: 250, y: 30,  w: 96,  h: 120, key: 'building_lg' },
      { x: 440, y: 30,  w: 96,  h: 110, key: 'building_lg' },
      { x: 650, y: 30,  w: 100, h: 120, key: 'building_lg' },
      { x: 50,  y: 236, w: 108, h: 90,  key: 'building_wide' },
      { x: 250, y: 236, w: 90,  h: 90,  key: 'building' },
      { x: 440, y: 236, w: 90,  h: 90,  key: 'building' },
      { x: 650, y: 236, w: 100, h: 90,  key: 'building_lg' },
      { x: 50,  y: 410, w: 108, h: 110, key: 'building_lg' },
      { x: 250, y: 416, w: 90,  h: 100, key: 'building' },
      { x: 440, y: 416, w: 90,  h: 100, key: 'building' },
      { x: 650, y: 410, w: 100, h: 110, key: 'building_lg' },
    ];

    const tintPalette = [0xffffff, 0xc9d6ff, 0xffd9c2, 0xd0ffe0, 0xffe0f0];
    buildingLayout.forEach(({ x, y, w, h, key = 'building' }, idx) => {
      const b = this.buildings.create(x + w / 2, y + h / 2, key) as Phaser.Physics.Arcade.Sprite;
      b.setDisplaySize(w, h).refreshBody().setDepth(3);
      b.setTint(tintPalette[idx % tintPalette.length]);
    });

    // ── Crowds near train stations ─────────────────────────────────────────
    this.crowds = this.physics.add.staticGroup();
    [
      { x: 58, y: 270 }, { x: 62, y: 310 }, { x: 420, y: 42 }, { x: 368, y: 48 },
      // Bus stop queues, kept on the pavement
      { x: 92, y: 404 }, { x: 104, y: 412 }, { x: 146, y: 405 },
      { x: 622, y: 406 }, { x: 676, y: 404 }, { x: 628, y: 424 },
    ].forEach(({ x, y }) => this.crowds.create(x, y, 'crowd').setDepth(7).setTint(Phaser.Utils.Array.GetRandom([0xff8fa3, 0x8fd3ff, 0xffd166, 0x9ef0b0])));
  }

  private drawRails(): void {
    const g = this.add.graphics().setDepth(2.5);
    g.lineStyle(14, 0x3a2f2a).strokeRect(18, 22, 764, 548);
    g.fillStyle(0x8b6b4a);
    for (let d = 0; d < LOOP; d += 14) {
      const p = RAIL.getPoint(d / LOOP);
      const across = p.y === 22 || p.y === 570;
      g.fillRect(p.x - (across ? 2 : 9), p.y - (across ? 9 : 2), across ? 4 : 18, across ? 18 : 4);
    }
    g.lineStyle(2, 0xd7dde8).strokeRect(13, 17, 774, 558).strokeRect(23, 27, 754, 538);
  }

  private spawnTrains(): void {
    this.trains.forEach(t => t.sprite.destroy());
    this.trains = [0, LOOP / 2].map(at => ({
      at, dwell: 0, station: -1,
      sprite: this.add.image(-99, -99, 'train_vehicle').setDisplaySize(46, 18).setDepth(8),
    }));
  }

  private updateTrains(): void {
    const dt = this.game.loop.delta / 1000;
    this.trains.forEach(t => {
      if (t.dwell > 0) t.dwell -= dt;
      else {
        t.station = -1;
        const step = TRAIN_SPEED * dt;
        const hit = MARKS.findIndex(m => { const ahead = (m - t.at + LOOP) % LOOP; return ahead > 0.01 && ahead <= step; });
        if (hit >= 0) { t.at = MARKS[hit]; t.station = hit; t.dwell = 3; }
        else t.at = (t.at + step) % LOOP;
      }
      const p = RAIL.getPoint(t.at / LOOP);
      t.sprite.setPosition(p.x, p.y).setAngle(p.y === 22 ? 0 : p.y === 570 ? 180 : p.x === 782 ? 90 : -90).setFlipY(p.y === 570);
    });
  }

  private drawRoadMarkings(): void {
    const g = this.add.graphics().setDepth(2);

    // Centre dashes — horizontal roads
    for (let x = 0; x < GAME_WIDTH; x += 28) {
      g.fillStyle(0xffd166, 0.6).fillRect(x, 194, 16, 3);
      g.fillStyle(0xffd166, 0.6).fillRect(x, 374, 16, 3);
    }
    // Centre dashes — vertical roads
    for (let y = 0; y < GAME_HEIGHT; y += 28) {
      g.fillStyle(0xffd166, 0.6).fillRect(192, y, 3, 16);
      g.fillStyle(0xffd166, 0.6).fillRect(576, y, 3, 16);
    }

    // Stop lines at intersections
    g.fillStyle(0xffffff, 0.5);
    // Horizontal road stop lines
    [170, 220].forEach(x => {
      g.fillRect(x, 172, 2, 48);
      g.fillRect(x, 352, 2, 48);
    });
    [554, 606].forEach(x => {
      g.fillRect(x, 172, 2, 48);
      g.fillRect(x, 352, 2, 48);
    });

    // Pedestrian crossings — white stripes
    g.fillStyle(0xffffff, 0.22);
    // Near intersections on horizontal roads
    [[130, 172], [130, 352], [615, 172], [615, 352]].forEach(([cx, cy]) => {
      for (let i = 0; i < 6; i++) g.fillRect(cx, cy + i * 8, 36, 4);
    });
    // On vertical roads
    [[172, 130], [172, 310], [556, 130], [556, 310]].forEach(([cx, cy]) => {
      for (let i = 0; i < 6; i++) g.fillRect(cx + i * 8, cy, 4, 36);
    });

    // Intersection boxes — slightly lighter asphalt
    g.fillStyle(0x222638, 0.4);
    g.fillRect(172, 172, 56, 56);
    g.fillRect(556, 172, 56, 56);
    g.fillRect(172, 352, 56, 56);
    g.fillRect(556, 352, 56, 56);

    // Street lights along roads
    const lightPositions = [
      [80, 162], [280, 162], [480, 162], [700, 162],
      [80, 406], [280, 406], [480, 406], [700, 406],
      [162, 80], [162, 280], [162, 470],
      [610, 80], [610, 280], [610, 470],
    ];
    lightPositions.forEach(([lx, ly]) => {
      this.add.image(lx, ly, 'streetlight').setDepth(3).setAlpha(0.9);
    });

    // Trees in block corners
    const treePositions = [
      [30, 155], [160, 155], [235, 155], [545, 155], [620, 155], [770, 155],
      [30, 400], [160, 400], [235, 400], [545, 400], [620, 400], [770, 400],
      [155, 30], [155, 320], [155, 530],
      [615, 30], [615, 320], [615, 530],
    ];
    treePositions.forEach(([tx, ty]) => {
      this.add.image(tx, ty, 'tree').setDepth(3);
    });
  }

  private spawnPlayer(): void {
    this.player = this.physics.add.sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    // Camera follows the player with a zoom so the city feels close
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.cameras.main.setZoom(1.6);
    this.cameras.main.setBounds(0, -50, GAME_WIDTH, GAME_HEIGHT + 50);

    this.physics.add.collider(this.player, this.buildings);

    // Crowds slow the player (overlap, not hard stop)
    this.physics.add.overlap(this.player, this.crowds, () => {
      const stressModifier = this.resources.stress > 70 ? 0.4 : 0.6;
      this.player.setMaxVelocity(PLAYER_SPEED * stressModifier);
    });

    // Reset max velocity each frame before the overlap callback may reduce it
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, () => {
      this.player.setMaxVelocity(PLAYER_SPEED);
    });
  }

  private placeStops(): void {
    STOPS.forEach(stop => {
      const key    = stop.kind === 'train_station' ? 'train_stop' : 'bus_stop';
      const sprite = this.add.sprite(stop.position.x, stop.position.y, key).setDepth(5);
      const label  = this.add.text(stop.position.x, stop.position.y + 30, stop.name, {
        fontSize: '10px', color: '#ffffff', backgroundColor: '#0b1026ee', padding: { x: 6, y: 3 },
      }).setOrigin(0.5).setDepth(6);
      this.stopSprites.push(sprite);
      this.stopLabels.push(label);
    });
  }

  private placeDestination(): void {
    const dest      = DESTINATIONS[this.currentDestIndex];
    this.destSprite = this.add.sprite(dest.position.x, dest.position.y, 'destination').setDepth(5);
    this.destLabel  = this.add.text(dest.position.x, dest.position.y < 100 ? dest.position.y + 32 : dest.position.y - 30, `🏁 ${dest.name}`, {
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
    this.interactHint = this.add.text(0, 0, '').setVisible(false);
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
    this.keyE = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E);
  }

  // ── Journey lifecycle ──────────────────────────────────────────────────────

  private startJourney(): void {
    const dest = DESTINATIONS[this.currentDestIndex];
    this.resources = {
      timeRemaining: dest.deadline,
      money:         STARTING_MONEY,
      stress:        STARTING_STRESS,
    };
    this.ended = false;
    this.used.clear();
    this.waited = 0;
    this.journeyStartTime = this.game.loop.time;
    this.promptId = '';
    this.game.events.emit('destination', dest);

    this.timerEvent = this.time.addEvent({
      delay:    1000,
      callback: this.onTick,
      callbackScope: this,
      loop:     true,
    });

    // Schedule one fallback disruption per journey (20–40 s in)
    const delay = Phaser.Math.Between(20_000, 40_000);
    this.disruptionTimer = this.time.delayedCall(delay, () => {
      // Only fire if the AI hasn't already queued something
      if (!this.pendingEvent) {
        const pool = FALLBACK_EVENTS;
        this.pendingEvent = pool[Phaser.Math.Between(0, pool.length - 1)];
      }
    });

    this.emitResources();
  }

  private restartJourney(): void {
    this.currentDestIndex = (this.currentDestIndex + 1) % DESTINATIONS.length;
    this.time.removeAllEvents();
    this.tweens.killAll();
    this.input.keyboard!.resetKeys();
    this.destSprite?.destroy();
    this.destLabel?.destroy();
    this.player.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.placeDestination();
    this.startJourney();
    this.pendingEvent    = null;
    this.boarding        = false;
    this.endRide();
    this.junctions.forEach(j => j.clear());
    this.trafficCars.forEach(c => c.sprite.destroy());
    this.trafficCars = [];
    this.pedestrians.forEach(p => p.sprite.destroy());
    this.pedestrians = [];
    this.spawnTraffic();
    this.spawnBuses();
    this.spawnTrains();
    this.spawnPedestrians();
    this.player.setMaxVelocity(PLAYER_SPEED);
  }

  private onTick(): void {
    if (this.ended) return;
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
    if (this.ended) return;
    this.ended = true;
    this.pendingEvent = null;
    this.disruptionTimer = null;
    this.timerEvent?.destroy();
    this.time.removeAllEvents();
    this.endRide();
    this.boarding = false;

    const elapsed   = (this.game.loop.time - this.journeyStartTime) / 1000;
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
      transportUsed:    this.used.size ? [...this.used] : ['walk'],
      waitSeconds:      Math.round(this.waited),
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
      this.interactHint.setText(hint).setVisible(false);
      this.showPrompt(stop);

      if (Phaser.Input.Keyboard.JustDown(this.keyE)) {
        this.startBoarding(stop);
      }
    } else {
      this.showPrompt(null);
    }
  }

  private showPrompt(stop: TransitStop | null): void {
    if ((stop?.id ?? '') === this.promptId) return;
    this.promptId = stop?.id ?? '';
    this.game.events.emit('prompt', stop && this.stopInfo(stop));
  }

  private stopInfo(stop: TransitStop) {
    const type = stop.options[0];
    const { cost, waitTime } = TRANSPORT_DEFAULTS[type];
    return { name: stop.name, type, cost, wait: waitTime, to: this.nextStop(stop).name };
  }

  /** Where the service from this stop takes you. */
  private nextStop(stop: TransitStop): TransitStop {
    if (stop.kind === 'bus_stop') return STOPS.find(s => s.kind === 'bus_stop' && s.id !== stop.id)!;
    return STOPS[(STOPS.indexOf(stop) + 1) % MARKS.length];
  }

  /** E at a stop joins the queue. You board when the scheduled vehicle pulls in. */
  private startBoarding(stop: TransitStop): void {
    if (this.waiting) return;
    if (this.resources.money < TRANSPORT_DEFAULTS[stop.options[0]].cost) {
      this.game.events.emit('notice', 'Not enough money. Walk instead.', false);
      return;
    }
    this.waiting = stop;
    this.game.events.emit('boarding-start', { ...this.stopInfo(stop), riding: false });
  }

  private updateService(): void {
    const dt = this.game.loop.delta / 1000;
    const stop = this.waiting;
    if (!stop) return;
    const type = stop.options[0];
    const bus = type === 'bus';

    if (!this.riding) {
      const { x, y } = stop.position;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) > 55) {
        this.waiting = null;
        this.game.events.emit('boarding-start', null);
        return;
      }
      this.waited += dt;
      this.resources.stress = Math.min(100, this.resources.stress + STRESS_PER_WAIT_SECOND * dt);
      const vehicle = bus
        ? this.trafficCars.find(c => c.stops.length && c.dwell > 0 && Math.abs(c.sprite.x - x) < 14 && c.speed > 0 === (stop.id === 'market'))
        : this.trains.find(t => t.dwell > 0 && t.station === STOPS.indexOf(stop));
      if (!vehicle) return;
      this.riding = vehicle.sprite;
      this.boarding = true;
      this.used.add(type);
      this.resources.money -= TRANSPORT_DEFAULTS[type].cost;
      this.player.setVelocity(0, 0).setVisible(false);
      (this.player.body as Phaser.Physics.Arcade.Body).enable = false;
      this.game.events.emit('boarding-start', { ...this.stopInfo(stop), riding: true });
      this.emitResources();
      return;
    }

    this.player.setPosition(this.riding.x, this.riding.y);
    const to = this.nextStop(stop);
    const arrived = bus
      ? this.trafficCars.some(c => c.sprite === this.riding && c.dwell > 0 && Math.abs(c.sprite.x - to.position.x) < 14)
      : this.trains.some(t => t.sprite === this.riding && t.dwell > 0 && t.station === STOPS.indexOf(to));
    if (!arrived) return;
    this.endRide();
    this.player.setPosition(to.position.x, to.position.y);
    this.game.events.emit('notice', `✓ Arrived at ${to.name}`, true);
  }

  private endRide(): void {
    this.waiting = null;
    this.riding = null;
    this.boarding = false;
    (this.player.body as Phaser.Physics.Arcade.Body).enable = true;
    this.player.setVisible(true);
    this.game.events.emit('boarding-start', null);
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

  // ── Direction arrow ────────────────────────────────────────────────────────

  private setupDirectionArrow(): void {
    this.dirArrow = this.add.graphics().setDepth(30);
  }

  private updateDirectionArrow(): void {
    const dest  = DESTINATIONS[this.currentDestIndex];
    const angle = Phaser.Math.Angle.Between(
      this.player.x, this.player.y,
      dest.position.x, dest.position.y,
    );
    const dist  = Phaser.Math.Distance.Between(
      this.player.x, this.player.y,
      dest.position.x, dest.position.y,
    );

    // Hide arrow when player is close enough to see the flag
    this.dirArrow.setVisible(dist > 80);
    if (dist <= 80) return;

    const r     = 36;   // radius from player centre
    const ax    = this.player.x + Math.cos(angle) * r;
    const ay    = this.player.y + Math.sin(angle) * r;
    const size  = 8;

    this.dirArrow.clear();
    this.dirArrow.fillStyle(0xffd166, 0.9);
    // Draw a small filled triangle pointing in the direction of the destination
    const tip  = { x: ax + Math.cos(angle) * size,       y: ay + Math.sin(angle) * size };
    const left = { x: ax + Math.cos(angle + 2.4) * size, y: ay + Math.sin(angle + 2.4) * size };
    const rght = { x: ax + Math.cos(angle - 2.4) * size, y: ay + Math.sin(angle - 2.4) * size };
    this.dirArrow.fillTriangle(tip.x, tip.y, left.x, left.y, rght.x, rght.y);
  }

  // ── Traffic — with simple braking collision avoidance ─────────────────────

  private spawnTraffic(): void {
    // Road lanes: horizontal roads at y≈196 (going right) and y≈374 (going left)
    // Vertical roads at x≈196 (going down) and x≈576 (going up)
    const tints = [0x38e8ff, 0xff8a3d, 0xffd166, 0xff4d6d, 0x4ade80, 0xc084fc, 0xffffff, 0xf87171, 0x60a5fa, 0xfb7185];

    const configs: { x: number; y: number; speed: number; axis: 'h'|'v'; flipX?: boolean; angle?: number }[] = [
      // Right lane (going right) y=190
      { x: -60,  y: 190, speed:  58, axis: 'h', flipX: false },
      { x: -200, y: 190, speed:  80, axis: 'h', flipX: false },
      { x: -380, y: 190, speed:  45, axis: 'h', flipX: false },
      // Left lane (going left) y=206
      { x: GAME_WIDTH + 60,  y: 206, speed: -62, axis: 'h', flipX: true },
      { x: GAME_WIDTH + 240, y: 206, speed: -48, axis: 'h', flipX: true },
      { x: GAME_WIDTH + 420, y: 206, speed: -88, axis: 'h', flipX: true },
      // Right lane (going right) y=370
      { x: -100, y: 370, speed:  70, axis: 'h', flipX: false },
      { x: -300, y: 370, speed:  52, axis: 'h', flipX: false },
      // Left lane (going left) y=386
      { x: GAME_WIDTH + 80,  y: 386, speed: -65, axis: 'h', flipX: true },
      { x: GAME_WIDTH + 300, y: 386, speed: -40, axis: 'h', flipX: true },
      // Down lane x=190
      { x: 190, y: -60,  speed:  55, axis: 'v', angle:  90 },
      { x: 190, y: -280, speed:  38, axis: 'v', angle:  90 },
      // Up lane x=206
      { x: 206, y: GAME_HEIGHT + 60,  speed: -60, axis: 'v', angle: -90 },
      { x: 206, y: GAME_HEIGHT + 280, speed: -42, axis: 'v', angle: -90 },
      // Down lane x=572
      { x: 572, y: -100, speed:  48, axis: 'v', angle:  90 },
      { x: 572, y: -320, speed:  72, axis: 'v', angle:  90 },
      // Up lane x=588
      { x: 588, y: GAME_HEIGHT + 100, speed: -55, axis: 'v', angle: -90 },
      { x: 588, y: GAME_HEIGHT + 320, speed: -38, axis: 'v', angle: -90 },
    ];

    configs.forEach(({ x, y, speed, axis, flipX = false, angle = 0 }, i) => {
      const sprite = this.add.image(x, y, 'car_h')
        .setDepth(4)
        .setFlipX(flipX)
        .setAngle(angle)
        .setTint(tints[i % tints.length]);
      this.trafficCars.push({
        sprite,
        speed,
        currentSpeed: speed,
        axis,
        lane: axis === 'h' ? y : x,
        min: -80,
        max: axis === 'h' ? GAME_WIDTH + 80 : GAME_HEIGHT + 80,
        length: 36, stops: [], dwell: 0, nextStop: null,
      });
    });
  }

  // Scheduled buses on the lower road. They never interact with boarding.
  private spawnBuses(): void {
    ([[-500, 370, 55], [GAME_WIDTH + 520, 386, -55]] as const).forEach(([x, y, speed]) => {
      const sprite = this.add.image(x, y, 'bus_vehicle').setDepth(5).setDisplaySize(40, 16).setFlipX(speed < 0);
      this.trafficCars.push({
        sprite, speed, currentSpeed: speed, axis: 'h', lane: y, min: -80, max: GAME_WIDTH + 80,
        length: 40, stops: speed > 0 ? [120, 650] : [650, 120], dwell: 0, nextStop: null,
      });
    });
  }

  private updateTraffic(): void {
    const dt        = this.game.loop.delta / 1000;
    const SAFE_GAP  = 14;   // minimum gap to maintain behind next car
    const BRAKE_D   = 70;   // distance at which braking begins
    const cars      = this.trafficCars;

    cars.forEach((car, idx) => {
      // Find the nearest car ahead on the same lane and direction
      let gapAhead = Infinity;
      let aheadLen = 36;
      const myPos  = car.axis === 'h' ? car.sprite.x : car.sprite.y;
      const goingPos = car.speed > 0;

      for (let j = 0; j < cars.length; j++) {
        if (j === idx) continue;
        const other = cars[j];
        if (other.axis !== car.axis || other.lane !== car.lane) continue;
        const otherPos = car.axis === 'h' ? other.sprite.x : other.sprite.y;
        const delta = otherPos - myPos;
        // Same direction, ahead
        const ahead = goingPos ? delta : -delta;
        if (ahead > 0 && ahead < gapAhead) { gapAhead = ahead; aheadLen = other.length; }
      }

      const targetSpeed = Math.abs(car.speed);
      let gap           = gapAhead - (car.length + aheadLen) / 2;
      const dir         = goingPos ? 1 : -1;
      const clear       = gap;

      // Junctions: one axis at a time, and only enter if there is room to leave
      let limit = Infinity;
      const boxes = car.axis === 'h' ? [172, 556] : [172, 352];
      boxes.forEach((edge, b) => {
        const across = car.axis === 'h' ? (car.lane < 280 ? 0 : 2) : (car.lane < 380 ? 0 : 1);
        const id = car.axis === 'h' ? across + b : across + b * 2;
        const box = this.junctions[id];
        const toLine = (dir > 0 ? edge - myPos : myPos - (edge + 48)) - car.length / 2;
        const past = toLine < -(48 + car.length);
        if (past || toLine > 40) { box.delete(idx); return; }
        if (box.has(idx)) return;
        const free = [...box].every(j => this.trafficCars[j].axis === car.axis);
        if (free && clear > toLine + 48 + SAFE_GAP) box.add(idx);
        else limit = Math.min(limit, Math.max(0, toLine - 2));
      });

      // Level crossings: give way to trains
      if (car.axis === 'v') [22, 570].forEach(railY => {
        const toLine = dir * (railY - myPos) - car.length / 2 - 14;
        if (toLine > -4 && toLine < 40 && this.trains.some(t => Math.abs(t.sprite.y - railY) < 4 && Math.abs(t.sprite.x - car.lane) < 75))
          limit = Math.min(limit, Math.max(0, toLine));
      });

      // Scheduled stops
      if (car.stops.length) {
        car.nextStop ??= car.stops[0];
        const toStop = dir * (car.nextStop - myPos);
        if (car.dwell > 0) {
          car.dwell -= dt;
          limit = 0;
          if (car.dwell <= 0) car.nextStop = car.stops[(car.stops.indexOf(car.nextStop) + 1) % car.stops.length];
        } else if (toStop > -8 && toStop < 2) {
          car.dwell = 2.5;
          limit = 0;
        } else if (toStop >= 2) {
          limit = Math.min(limit, toStop);
        }
      }

      let desiredSpeed: number;
      if (gap < SAFE_GAP) {
        desiredSpeed = 0;
      } else if (gap < BRAKE_D) {
        desiredSpeed = targetSpeed * ((gap - SAFE_GAP) / (BRAKE_D - SAFE_GAP));
      } else {
        desiredSpeed = targetSpeed;
      }

      // Smooth acceleration / braking
      const accel = desiredSpeed > Math.abs(car.currentSpeed) ? 60 : 200;
      const diff  = desiredSpeed - Math.abs(car.currentSpeed);
      car.currentSpeed += Math.sign(diff) * Math.min(Math.abs(diff), accel * dt);
      car.currentSpeed  = Math.max(0, car.currentSpeed);

      // Hard limit at stop lines and bus stops: ease in, never overshoot
      car.currentSpeed = Math.min(car.currentSpeed, limit * 3, limit / Math.max(dt, 0.001));

      const vel = car.speed > 0 ? car.currentSpeed : -car.currentSpeed;

      if (car.axis === 'h') {
        car.sprite.x += vel * dt;
        if (car.speed > 0 && car.sprite.x > car.max) car.sprite.x = car.min;
        if (car.speed < 0 && car.sprite.x < car.min) car.sprite.x = car.max;
      } else {
        car.sprite.y += vel * dt;
        if (car.speed > 0 && car.sprite.y > car.max) car.sprite.y = car.min;
        if (car.speed < 0 && car.sprite.y < car.min) car.sprite.y = car.max;
      }
    });
  }

  // ── Pedestrians ────────────────────────────────────────────────────────────

  private spawnPedestrians(): void {
    // Walk along the sidewalks: horizontal at y≈220 and y≈356, vertical at x≈216 and x≈556
    const walkers = [
      { x: 80,  y: 220, speed:  22, axis: 'h' as const },
      { x: 350, y: 220, speed: -18, axis: 'h' as const },
      { x: 500, y: 220, speed:  25, axis: 'h' as const },
      { x: 200, y: 356, speed: -20, axis: 'h' as const },
      { x: 600, y: 356, speed:  15, axis: 'h' as const },
      { x: 216, y: 80,  speed:  18, axis: 'v' as const },
      { x: 216, y: 440, speed: -22, axis: 'v' as const },
      { x: 556, y: 300, speed:  20, axis: 'v' as const },
      { x: 556, y: 500, speed: -16, axis: 'v' as const },
    ];

    walkers.forEach(({ x, y, speed, axis }) => {
      // Pedestrians are small coloured dots
      const colors = [0xffe0bd, 0xffd6a0, 0xc8a97a, 0xf4c2c2];
      const color  = colors[Phaser.Math.Between(0, colors.length - 1)];
      const p      = this.add.rectangle(x, y, 7, 10, color, 1).setDepth(8);
      this.pedestrians.push({
        sprite: p, speed, axis,
        min: axis === 'h' ? -10 : -10,
        max: axis === 'h' ? GAME_WIDTH + 10 : GAME_HEIGHT + 10,
      });
    });
  }

  private updatePedestrians(): void {
    const dt = this.game.loop.delta / 1000;
    this.pedestrians.forEach(p => {
      if (p.axis === 'h') {
        p.sprite.x += p.speed * dt;
        if (p.speed > 0 && p.sprite.x > p.max) p.sprite.x = p.min;
        if (p.speed < 0 && p.sprite.x < p.min) p.sprite.x = p.max;
      } else {
        p.sprite.y += p.speed * dt;
        if (p.speed > 0 && p.sprite.y > p.max) p.sprite.y = p.min;
        if (p.speed < 0 && p.sprite.y < p.min) p.sprite.y = p.max;
      }
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private emitResources(): void {
    this.game.events.emit(EVT_RESOURCES_UPDATE, { ...this.resources });
  }
}
