import Phaser from 'phaser';
import {
  GAME_WIDTH, GAME_HEIGHT, PLAYER_SPEED,
  STARTING_MONEY, STARTING_STRESS,
  STRESS_PER_WAIT_SECOND, STRESS_PER_WALK_SECOND, STRESS_PER_DISRUPTION,
  TRANSPORT_DEFAULTS,
} from '../../shared/constants';
import type {
  Resources, TransitStop, Destination, TransitEvent, JourneyResult, TransportType,
} from '../../shared/types';
import { playSFX } from '../scenes/PreloadScene';

// ─── Event keys used to talk to React ───────────────────────────────────────
export const EVT_RESOURCES_UPDATE = 'resources-update';
export const EVT_JOURNEY_COMPLETE  = 'journey-complete';
export const EVT_DISRUPTION        = 'disruption';

// ─── Fallback disruption pool ────────────────────────────────────────────────
const FALLBACK_EVENTS: TransitEvent[] = [
  { event: 'train_delay',       stationId: 'central',  duration: 15, severity: 'low',    reason: 'Signal fault at Central Station. Trains running 15 s late.' },
  { event: 'crowd_surge',       stationId: 'central',  duration: 0,  severity: 'medium', reason: 'Rush-hour crowd surge near Central Station. Expect delays.' },
  { event: 'bus_delay',         stationId: 'market',   duration: 10, severity: 'low',    reason: 'Market Bus Stop is running behind schedule.', alternative: 'train' },
  { event: 'station_congestion',stationId: 'north',    duration: 0,  severity: 'medium', reason: 'North Terminal is congested. Movement is slower.' },
  { event: 'service_cancelled', stationId: 'east',     duration: 20, severity: 'high',   reason: 'East Bus service cancelled. Find an alternative route.', alternative: 'train' },
  { event: 'route_disruption',  stationId: 'market',   duration: 15, severity: 'medium', reason: 'Road works near Market Bus Stop causing disruption.', alternative: 'train' },
];

// ─── Road-centre constants for the expanded 1600×1200 city ──────────────────
//
//  Horizontal roads at y = 240, 500, 760 (3 roads, each 48 px wide, two lanes)
//  Vertical   roads at x = 310, 660, 1010, 1310 (4 roads)
//
// Lane centres (vehicles use these):
const H_ROADS = [240, 500, 760] as const;      // y-centre of each H road band
const V_ROADS = [310, 660, 1010, 1310] as const;

// ─── Rail loop for the expanded city ────────────────────────────────────────
//  Outer rectangle: (20,20) → (1580,1180)
//  Plus one inner spur through the middle (Market Line).
//  For simplicity we keep a rectangular perimeter loop, with 6 stations.

const RAIL_LEFT   = 20;
const RAIL_RIGHT  = 1580;
const RAIL_TOP    = 20;
const RAIL_BOTTOM = 1180;
const RAIL_PERIM  = 2 * ((RAIL_RIGHT - RAIL_LEFT) + (RAIL_BOTTOM - RAIL_TOP));
// RAIL path object constructed lazily in the class (can't use 'new Phaser.Curves.Path' at module scope before Phaser loads)

// Train stations (must match order of MARKS below)
// Positions on the rectangular loop, clockwise from top-left:
//   North: top edge midpoint
//   East:  right edge midpoint
//   South: bottom edge midpoint
//   West:  left edge midpoint
//   NE:    top-right region
//   SW:    bottom-left region
const TRAIN_STATIONS: TransitStop[] = [
  { id: 'north',   kind: 'train_station', name: 'North Terminal',    position: { x: 530,  y: 20   }, options: ['train'] },
  { id: 'ne',      kind: 'train_station', name: 'Eastside Junction', position: { x: 1120, y: 20   }, options: ['train'] },
  { id: 'east',    kind: 'train_station', name: 'Harbour Station',   position: { x: 1580, y: 480  }, options: ['train'] },
  { id: 'south',   kind: 'train_station', name: 'Park Station',      position: { x: 1050, y: 1180 }, options: ['train'] },
  { id: 'sw',      kind: 'train_station', name: 'Central Station',   position: { x: 500,  y: 1180 }, options: ['train'] },
  { id: 'west',    kind: 'train_station', name: 'West Gate',         position: { x: 20,   y: 600  }, options: ['train'] },
];

// MARKS: cumulative distance along the loop at each station (clockwise from top-left corner)
function computeMarks(): number[] {
  // Segments: top→right, right→bottom, bottom→left, left→top
  const W = RAIL_RIGHT - RAIL_LEFT;   // 1560
  const H = RAIL_BOTTOM - RAIL_TOP;   // 1160
  return [
    // north  (530-20 from left on top edge)
    530 - RAIL_LEFT,
    // ne     (1120-20 from left on top edge)
    1120 - RAIL_LEFT,
    // east   (480-20 from top on right edge)
    W + (480 - RAIL_TOP),
    // south  (1580-1050 from right on bottom edge, i.e. W+H + (RAIL_RIGHT-1050))
    W + H + (RAIL_RIGHT - 1050),
    // sw     (1180-500 from bottom on bottom edge going left, i.e. W+H+(RAIL_RIGHT-500))
    W + H + (RAIL_RIGHT - 500),
    // west   (1180-600 from bottom going up on left edge)
    W + H + W + (RAIL_BOTTOM - 600),
  ];
}

const BUS_STOPS: TransitStop[] = [
  // Route A — above y=240 road (sidewalk at y=208) — 3 stops
  { id: 'northgate',  kind: 'bus_stop', name: 'North Gate',         position: { x: 200,  y: 208  }, options: ['bus'] },
  { id: 'midtown',    kind: 'bus_stop', name: 'Midtown',            position: { x: 790,  y: 208  }, options: ['bus'] },
  { id: 'eastgate',   kind: 'bus_stop', name: 'East Gate',          position: { x: 1380, y: 208  }, options: ['bus'] },
  // Route B — above y=500 road (sidewalk at y=468) — 3 stops
  { id: 'market',     kind: 'bus_stop', name: 'Market St',          position: { x: 220,  y: 468  }, options: ['bus'] },
  { id: 'plaza',      kind: 'bus_stop', name: 'City Plaza',         position: { x: 790,  y: 468  }, options: ['bus'] },
  { id: 'techpark',   kind: 'bus_stop', name: 'Tech Park',          position: { x: 1380, y: 468  }, options: ['bus'] },
  // Route C — above y=760 road (sidewalk at y=728) — 3 stops
  { id: 'stadium_s',  kind: 'bus_stop', name: 'Stadium',            position: { x: 220,  y: 728  }, options: ['bus'] },
  { id: 'riverside',  kind: 'bus_stop', name: 'Riverside',          position: { x: 790,  y: 728  }, options: ['bus'] },
  { id: 'airport_s',  kind: 'bus_stop', name: 'Airport Rd',         position: { x: 1380, y: 728  }, options: ['bus'] },
  // Route D — left of x=310 road (sidewalk at x=278) — connects left-side stops
  { id: 'northgate_v', kind: 'bus_stop', name: 'North Gate South',  position: { x: 278, y: 180  }, options: ['bus'] },
  { id: 'market_v',    kind: 'bus_stop', name: 'Market Junction',   position: { x: 278, y: 480  }, options: ['bus'] },
  { id: 'stadium_v',   kind: 'bus_stop', name: 'Stadium West',      position: { x: 278, y: 780  }, options: ['bus'] },
  // Route E — left of x=1310 road (sidewalk at x=1278) — connects right-side stops
  { id: 'eastgate_v',  kind: 'bus_stop', name: 'East Gate South',   position: { x: 1278, y: 180  }, options: ['bus'] },
  { id: 'techpark_v',  kind: 'bus_stop', name: 'Tech Park North',   position: { x: 1278, y: 480  }, options: ['bus'] },
  { id: 'airport_v',   kind: 'bus_stop', name: 'Airport West',      position: { x: 1278, y: 780  }, options: ['bus'] },
];

// Bus routes — ordered stop-id lists (each route has buses running both ways)
const BUS_ROUTE_A: string[] = ['northgate', 'midtown', 'eastgate'];         // y≈240 horizontal
const BUS_ROUTE_B: string[] = ['market',    'plaza',   'techpark'];         // y≈500 horizontal
const BUS_ROUTE_C: string[] = ['stadium_s', 'riverside','airport_s'];       // y≈760 horizontal
const BUS_ROUTE_D: string[] = ['northgate_v','market_v','stadium_v'];       // x≈310 vertical
const BUS_ROUTE_E: string[] = ['eastgate_v', 'techpark_v','airport_v'];     // x≈1310 vertical

const STOPS: TransitStop[] = [...TRAIN_STATIONS, ...BUS_STOPS];

const DESTINATIONS: Destination[] = [
  { id: 'office',  name: 'City Office',    position: { x: 1400, y: 120  }, deadline: 90  },
  { id: 'stadium', name: 'Stadium',        position: { x: 200,  y: 1050 }, deadline: 100 },
  { id: 'airport', name: 'Airport',        position: { x: 1450, y: 1050 }, deadline: 110 },
  { id: 'museum',  name: 'City Museum',    position: { x: 760,  y: 220  }, deadline: 80  },
];

const TRAIN_SPEED = 180;

// ─── Minimap data shape (emitted to React) ───────────────────────────────────
export interface MinimapData {
  px: number; py: number;          // player position (world coords)
  dx: number; dy: number;          // destination position
  stops: Array<{ x: number; y: number; kind: 'train_station' | 'bus_stop' }>;
  buses: Array<{ x: number; y: number; route: number }>;  // live bus positions + route index
  busRoutes: Array<Array<{ x: number; y: number }>>;  // route A and B stop sequences
  worldW: number; worldH: number;
}

export class GameScene extends Phaser.Scene {
  // Player
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: { up: Phaser.Input.Keyboard.Key; down: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key };
  private keyE!: Phaser.Input.Keyboard.Key;

  // Map objects
  private stopSprites:  Phaser.GameObjects.Sprite[] = [];
  private stopLabels:   Phaser.GameObjects.Text[]   = [];
  private destSprite!:  Phaser.GameObjects.Sprite;
  private destLabel!:   Phaser.GameObjects.Text;
  private buildings!:   Phaser.Physics.Arcade.StaticGroup;
  private crowds!:      Phaser.Physics.Arcade.StaticGroup;
  private pedestrians:  { sprite: Phaser.GameObjects.Rectangle; speed: number; axis: 'h' | 'v'; min: number; max: number }[] = [];
  private dirArrow!:    Phaser.GameObjects.Graphics;
  private trafficCars:  { sprite: Phaser.GameObjects.Image; speed: number; currentSpeed: number; axis: 'h' | 'v'; lane: number; min: number; max: number; length: number; stops: number[]; dwell: number; nextStop: number | null; routeIdx: number }[] = [];
  private junctions:    Set<number>[] = [];
  private carSprites:   Phaser.GameObjects.Image[] = []; // flat list for overlap checks

  // Rail
  private rail!: Phaser.Curves.Path;
  private marks: number[] = [];
  private trains: { sprite: Phaser.GameObjects.Image; at: number; dwell: number; station: number }[] = [];

  // State
  private resources!:         Resources;
  private currentDestIndex =  0;
  private journeyStartTime =  0;
  private timerEvent!:        Phaser.Time.TimerEvent;
  private disruptionTimer:    Phaser.Time.TimerEvent | null = null;
  private pendingEvent:       TransitEvent | null = null;
  private boarding =          false;
  private waiting:            TransitStop | null = null;
  private riding:             Phaser.GameObjects.Image | null = null;
  private promptId =          '';
  private ended =             false;
  private used =              new Set<TransportType>();
  private waited =            0;
  private interactHint!:      Phaser.GameObjects.Text;

  // For flexible exit: stations the train is currently at / just left
  private trainAtStation: number = -1;   // index into TRAIN_STATIONS of current dwell
  private hitByCar       = false;        // prevents re-triggering during death flash
  private walkStressWarned = false;      // fire the "walking raises stress" notice once per journey

  constructor() { super({ key: 'GameScene' }); }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  create(): void {
    // Build rail path and marks first (needed by drawRails)
    this.rail = new Phaser.Curves.Path(RAIL_LEFT, RAIL_TOP)
      .lineTo(RAIL_RIGHT, RAIL_TOP)
      .lineTo(RAIL_RIGHT, RAIL_BOTTOM)
      .lineTo(RAIL_LEFT, RAIL_BOTTOM)
      .lineTo(RAIL_LEFT, RAIL_TOP);
    this.marks = computeMarks();

    // Junctions: 3 H-roads × 4 V-roads = 12 boxes
    this.junctions = Array.from({ length: 12 }, () => new Set<number>());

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

    this.game.events.on('inject-event', (evt: TransitEvent) => { this.pendingEvent = evt; });
    this.game.events.on('restart-journey', () => { this.restartJourney(); });
  }

  update(): void {
    this.updateTraffic();
    this.updatePedestrians();
    this.updateDirectionArrow();
    this.updateTrains();
    this.updateService();
    this.emitMinimapData();
    if (this.boarding) return;
    this.movePlayer();
    this.checkCarCollision();
    this.checkStopProximity();
    this.checkDestinationReached();
  }

  // ── City construction ──────────────────────────────────────────────────────

  private buildCity(): void {
    // Ground
    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'ground').setOrigin(0, 0).setDepth(0);

    // Horizontal roads — 48 px wide bands
    H_ROADS.forEach(cy => {
      this.add.tileSprite(0, cy - 24, GAME_WIDTH, 48, 'road').setOrigin(0, 0).setDepth(1);
      this.add.tileSprite(0, cy - 32, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
      this.add.tileSprite(0, cy + 24, GAME_WIDTH, 10, 'sidewalk').setOrigin(0, 0).setDepth(2);
    });
    // Vertical roads — 48 px wide
    V_ROADS.forEach(cx => {
      this.add.tileSprite(cx - 24, 0, 48, GAME_HEIGHT, 'road').setOrigin(0, 0).setDepth(1);
      this.add.tileSprite(cx - 32, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);
      this.add.tileSprite(cx + 24, 0, 10, GAME_HEIGHT, 'sidewalk').setOrigin(0, 0).setDepth(2);
    });

    this.drawRoadMarkings();
    this.drawRails();

    // Buildings — populate the 12 city blocks (gaps between roads)
    this.buildings = this.physics.add.staticGroup();
    this.placeBuildings();

    // Crowds near stations
    this.crowds = this.physics.add.staticGroup();
    this.placeCrowds();
  }

  private placeBuildings(): void {
    const tintPalette = [0xffffff, 0xc9d6ff, 0xffd9c2, 0xd0ffe0, 0xffe0f0, 0xe0f0ff];

    // Grid of city blocks — columns between V-roads, rows between H-roads
    // X ranges: 0-310, 310-660, 660-1010, 1010-1310, 1310-1600  (5 cols, padded by roads)
    // Y ranges: 0-240, 240-500, 500-760, 760-1200                (4 rows)
    const blockXs = [0, 310 + 48, 660 + 48, 1010 + 48, 1310 + 48];
    const blockXe = [310 - 48, 660 - 48, 1010 - 48, 1310 - 48, 1600];
    const blockYs = [0, 240 + 48, 500 + 48, 760 + 48];
    const blockYe = [240 - 48, 500 - 48, 760 - 48, 1200];

    const layouts: { dx: number; dy: number; w: number; h: number; key: string }[][] = [
      // Large buildings top-left of each block, medium bottom-right
      [{ dx: 0.1, dy: 0.1, w: 0.35, h: 0.5, key: 'building_lg'   }, { dx: 0.5, dy: 0.1,  w: 0.4,  h: 0.4,  key: 'building_lg'   }, { dx: 0.1, dy: 0.55, w: 0.8, h: 0.35, key: 'building_wide' }],
      [{ dx: 0.1, dy: 0.1, w: 0.35, h: 0.8, key: 'building_lg'   }, { dx: 0.5, dy: 0.05, w: 0.4,  h: 0.45, key: 'building'      }, { dx: 0.5, dy: 0.55, w: 0.4,  h: 0.4,  key: 'building'      }],
      [{ dx: 0.1, dy: 0.1, w: 0.8,  h: 0.35, key: 'building_wide' }, { dx: 0.1, dy: 0.5, w: 0.35, h: 0.4,  key: 'building'      }, { dx: 0.5, dy: 0.5,  w: 0.4,  h: 0.4,  key: 'building_lg'   }],
    ];

    let idx = 0;
    for (let row = 0; row < blockYs.length; row++) {
      for (let col = 0; col < blockXs.length; col++) {
        const bx = blockXs[col], ex = blockXe[col];
        const by = blockYs[row], ey = blockYe[row];
        const bw = ex - bx, bh = ey - by;
        if (bw < 60 || bh < 60) { idx++; continue; }
        const tpl = layouts[idx % layouts.length];
        tpl.forEach(({ dx, dy, w, h, key }) => {
          const wx = Math.round(bx + dx * bw), wy = Math.round(by + dy * bh);
          const ww = Math.round(w * bw),        wh = Math.round(h * bh);
          if (ww < 40 || wh < 40) return;
          const b = this.buildings.create(wx + ww / 2, wy + wh / 2, key) as Phaser.Physics.Arcade.Sprite;
          // Scale uniformly to fit the slot — never stretch the texture
          const nativeW = key === 'building_lg' ? 96 : key === 'building_wide' ? 112 : 72;
          const nativeH = key === 'building_lg' ? 108 : key === 'building_wide' ? 64 : 72;
          const scale   = Math.min(ww / nativeW, wh / nativeH);
          b.setScale(scale).refreshBody().setDepth(3).setTint(tintPalette[idx % tintPalette.length]);
        });
        idx++;
      }
    }
  }

  private placeCrowds(): void {
    const crowdPositions = [
      // Near train stations
      { x: 530,  y: 50  }, { x: 560,  y: 60  },
      { x: 1120, y: 50  }, { x: 1150, y: 60  },
      { x: 1570, y: 500 }, { x: 1560, y: 460 },
      { x: 1050, y: 1165}, { x: 1080, y: 1155},
      { x: 480,  y: 1165}, { x: 510,  y: 1155},
      { x: 40,   y: 600 }, { x: 50,   y: 630 },
      // Near bus stops
      { x: 240,  y: 505 }, { x: 250,  y: 515 },
      { x: 800,  y: 505 }, { x: 810,  y: 515 },
      { x: 1130, y: 505 }, { x: 1120, y: 515 },
      { x: 460,  y: 765 }, { x: 470,  y: 775 },
    ];
    crowdPositions.forEach(({ x, y }) =>
      this.crowds.create(x, y, 'crowd').setDepth(7)
        .setTint(Phaser.Utils.Array.GetRandom([0xff8fa3, 0x8fd3ff, 0xffd166, 0x9ef0b0])));
  }

  private drawRails(): void {
    const g = this.add.graphics().setDepth(2.5);
    const W = RAIL_RIGHT - RAIL_LEFT;
    const H = RAIL_BOTTOM - RAIL_TOP;
    // Rails (two parallel lines 8 px apart)
    g.lineStyle(3, 0x9aa0b0, 1);
    g.strokeRect(RAIL_LEFT - 4, RAIL_TOP, W + 8, H);
    g.strokeRect(RAIL_LEFT + 4, RAIL_TOP, W - 8, H);
    // Sleepers
    g.fillStyle(0x8b6b4a, 0.8);
    const perim = RAIL_PERIM;
    for (let d = 0; d < perim; d += 20) {
      const p = this.rail.getPoint(d / perim);
      const across = Math.abs(p.y - RAIL_TOP) < 2 || Math.abs(p.y - RAIL_BOTTOM) < 2;
      g.fillRect(p.x - (across ? 2 : 10), p.y - (across ? 10 : 2), across ? 4 : 20, across ? 20 : 4);
    }
  }

  private drawRoadMarkings(): void {
    const g = this.add.graphics().setDepth(2);
    // Centre dashes on horizontal roads
    H_ROADS.forEach(cy => {
      for (let x = 0; x < GAME_WIDTH; x += 36) {
        g.fillStyle(0xffd166, 0.6).fillRect(x, cy - 2, 20, 3);
      }
    });
    // Centre dashes on vertical roads
    V_ROADS.forEach(cx => {
      for (let y = 0; y < GAME_HEIGHT; y += 36) {
        g.fillStyle(0xffd166, 0.6).fillRect(cx - 2, y, 3, 20);
      }
    });
    // Intersection crosswalk stripes
    H_ROADS.forEach(cy => {
      V_ROADS.forEach(cx => {
        g.fillStyle(0xffffff, 0.15);
        for (let i = 0; i < 6; i++) {
          g.fillRect(cx - 60 + i * 10, cy - 24, 6, 48);
          g.fillRect(cx - 24, cy - 60 + i * 10, 48, 6);
        }
        // Intersection box
        g.fillStyle(0x222638, 0.3).fillRect(cx - 24, cy - 24, 48, 48);
      });
    });
    // Street lights
    H_ROADS.forEach(cy => {
      for (let x = 80; x < GAME_WIDTH; x += 180) {
        this.add.image(x, cy - 36, 'streetlight').setDepth(3).setAlpha(0.9);
      }
    });
    V_ROADS.forEach(cx => {
      for (let y = 80; y < GAME_HEIGHT; y += 180) {
        this.add.image(cx - 36, y, 'streetlight').setDepth(3).setAlpha(0.9);
      }
    });
    // Trees between roads
    const treeXs = [120, 480, 840, 1140, 1440];
    const treeYs = [100, 360, 630, 980];
    treeXs.forEach(tx => treeYs.forEach(ty => {
      this.add.image(tx, ty, 'tree').setDepth(3);
      this.add.image(tx + 60, ty, 'tree').setDepth(3);
    }));
  }

  // ── Player ─────────────────────────────────────────────────────────────────

  private spawnPlayer(): void {
    this.player = this.physics.add.sprite(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'player');
    // Reduce visual size ~25% (original 22×30 → 16×22)
    this.player.setDisplaySize(16, 22);
    // Shrink physics body to match the smaller sprite
    this.player.setBodySize(12, 16, true);
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.cameras.main.setZoom(3.2);
    this.cameras.main.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);

    this.physics.add.collider(this.player, this.buildings);
    this.physics.add.overlap(this.player, this.crowds, () => {
      const stressModifier = this.resources.stress > 70 ? 0.4 : 0.6;
      this.player.setMaxVelocity(PLAYER_SPEED * stressModifier);
    });
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, () => {
      this.player.setMaxVelocity(PLAYER_SPEED);
    });
  }

  // ── Stops & destination ────────────────────────────────────────────────────

  private placeStops(): void {
    STOPS.forEach(stop => {
      const key    = stop.kind === 'train_station' ? 'train_stop' : 'bus_stop';
      const sprite = this.add.sprite(stop.position.x, stop.position.y, key).setDepth(5);
      const label  = this.add.text(stop.position.x, stop.position.y + 34, stop.name, {
        fontSize: '10px', color: '#ffffff', backgroundColor: '#0b1026ee', padding: { x: 6, y: 3 },
      }).setOrigin(0.5).setDepth(6);
      this.stopSprites.push(sprite);
      this.stopLabels.push(label);
    });
  }

  private placeDestination(): void {
    const dest = DESTINATIONS[this.currentDestIndex];
    this.destSprite = this.add.sprite(dest.position.x, dest.position.y, 'destination').setDepth(5);
    this.destLabel  = this.add.text(
      dest.position.x, dest.position.y < 100 ? dest.position.y + 36 : dest.position.y - 32,
      `🏁 ${dest.name}`,
      { fontSize: '10px', color: '#ffd700', backgroundColor: '#00000099' }
    ).setOrigin(0.5).setDepth(6);
    this.tweens.add({ targets: this.destSprite, scaleX: 1.3, scaleY: 1.3, duration: 600, yoyo: true, repeat: -1 });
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
    this.resources = { timeRemaining: dest.deadline, money: STARTING_MONEY, stress: STARTING_STRESS };
    this.ended = false;
    this.used.clear();
    this.waited = 0;
    this.hitByCar = false;
    this.walkStressWarned = false;
    this.journeyStartTime = this.game.loop.time;
    this.promptId = '';
    this.trainAtStation = -1;
    this.game.events.emit('destination', dest);
    // Remind the player that walking builds stress
    this.time.delayedCall(1500, () => {
      if (!this.ended) this.game.events.emit('notice', '🚌 Use transit to stay calm & score higher!', true);
    });

    this.timerEvent = this.time.addEvent({ delay: 1000, callback: this.onTick, callbackScope: this, loop: true });

    const delay = Phaser.Math.Between(25_000, 45_000);
    this.disruptionTimer = this.time.delayedCall(delay, () => {
      if (!this.pendingEvent) {
        this.pendingEvent = FALLBACK_EVENTS[Phaser.Math.Between(0, FALLBACK_EVENTS.length - 1)];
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
    this.pendingEvent = null;
    this.boarding = false;
    this.hitByCar = false;
    this.walkStressWarned = false;
    this.endRide();
    this.junctions.forEach(j => j.clear());
    this.trafficCars.forEach(c => c.sprite.destroy());
    this.trafficCars = [];
    this.carSprites = [];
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
    if (this.pendingEvent) { this.applyDisruption(this.pendingEvent); this.pendingEvent = null; }
    this.emitResources();
    if (this.resources.timeRemaining <= 0) this.endJourney(false);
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

    const elapsed  = (this.game.loop.time - this.journeyStartTime) / 1000;
    const dest     = DESTINATIONS[this.currentDestIndex];
    const timePct  = Math.max(0, this.resources.timeRemaining / dest.deadline);
    const moneyPct = this.resources.money / STARTING_MONEY;
    const stressPct= 1 - this.resources.stress / 100;
    // Efficiency bonus: full 20pts for using transit, 0 for walk-only
    const usedTransit = this.used.has('train') || this.used.has('bus');
    const score    = success ? Math.round(timePct * 40 + moneyPct * 20 + stressPct * 20 + (usedTransit ? 20 : 0)) : 0;

    const result: JourneyResult = {
      success, destinationId: dest.id, score,
      breakdown: {
        timeBonus:       Math.round(timePct * 40),
        moneyBonus:      Math.round(moneyPct * 20),
        stressPenalty:   Math.round((1 - stressPct) * 20),
        efficiencyBonus: success && usedTransit ? 20 : 0,
      },
      durationSeconds: elapsed,
      resourcesAtEnd:  { ...this.resources },
      transportUsed:   this.used.size ? [...this.used] : ['walk'],
      waitSeconds:     Math.round(this.waited),
    };
    this.game.events.emit(EVT_JOURNEY_COMPLETE, result);
    playSFX(success ? 'arrive' : 'fail');
  }

  // ── Movement ───────────────────────────────────────────────────────────────

  private movePlayer(): void {
    let vx = 0, vy = 0;
    if (this.cursors.left.isDown  || this.wasd.left.isDown)  vx = -PLAYER_SPEED;
    if (this.cursors.right.isDown || this.wasd.right.isDown) vx =  PLAYER_SPEED;
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    vy = -PLAYER_SPEED;
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  vy =  PLAYER_SPEED;
    if (vx !== 0 && vy !== 0) { vx *= 0.707; vy *= 0.707; }

    // Walking on foot builds stress — incentivises transit use
    const isMoving = vx !== 0 || vy !== 0;
    if (isMoving) {
      const dt = this.game.loop.delta / 1000;
      this.resources.stress = Math.min(100, this.resources.stress + STRESS_PER_WALK_SECOND * dt);

      // One-time warning once stress crosses 40 from walking
      if (!this.walkStressWarned && this.resources.stress >= 40 && this.used.size === 0) {
        this.walkStressWarned = true;
        this.game.events.emit('notice', '😓 Walking is stressful — try transit!', false);
      }
    }

    const stressMod = this.resources.stress >= 90 ? 0.6 : this.resources.stress >= 70 ? 0.8 : 1.0;
    this.player.setVelocity(vx * stressMod, vy * stressMod);
  }

  // ── Stop proximity & boarding ──────────────────────────────────────────────

  private checkStopProximity(): void {
    const px = this.player.x, py = this.player.y;
    let nearestStop: TransitStop | null = null;
    let nearestDist = Infinity;
    STOPS.forEach(stop => {
      const dist = Phaser.Math.Distance.Between(px, py, stop.position.x, stop.position.y);
      if (dist < 70 && dist < nearestDist) { nearestDist = dist; nearestStop = stop; }
    });
    if (nearestStop) {
      this.showPrompt(nearestStop as TransitStop);
      if (Phaser.Input.Keyboard.JustDown(this.keyE)) this.startBoarding(nearestStop as TransitStop);
    } else {
      this.showPrompt(null);
    }
  }

  private showPrompt(stop: TransitStop | null): void {
    if ((stop?.id ?? '') === this.promptId) return;
    this.promptId = stop?.id ?? '';
    this.game.events.emit('prompt', stop ? this.stopInfo(stop) : null);
  }

  private stopInfo(stop: TransitStop) {
    const type = stop.options[0];
    const { cost, waitTime } = TRANSPORT_DEFAULTS[type];
    // For trains: show 'next station'; for buses: show route end
    const nextS = this.nextTrainStation(stop);
    return { name: stop.name, type, cost, wait: waitTime, to: nextS ? nextS.name : stop.name };
  }

  /** Next train station (clockwise) for a given train station stop. */
  private nextTrainStation(stop: TransitStop): TransitStop | null {
    if (stop.kind !== 'train_station') return null;
    const idx = TRAIN_STATIONS.findIndex(s => s.id === stop.id);
    if (idx < 0) return null;
    return TRAIN_STATIONS[(idx + 1) % TRAIN_STATIONS.length];
  }

  private startBoarding(stop: TransitStop): void {
    if (this.waiting) return;
    if (this.resources.money < TRANSPORT_DEFAULTS[stop.options[0]].cost) {
      this.game.events.emit('notice', 'Not enough money. Walk instead.', false);
      return;
    }
    this.waiting = stop;
    this.game.events.emit('boarding-start', { ...this.stopInfo(stop), riding: false });
  }

  /**
   * updateService handles:
   *  - Waiting for a vehicle to arrive
   *  - Riding (tracking player to vehicle)
   *  - Flexible exit: press E at any valid stop while riding
   */
  private updateService(): void {
    const dt = this.game.loop.delta / 1000;
    const stop = this.waiting;
    if (!stop) return;
    const type = stop.options[0];
    const isBus = type === 'bus';

    // ─── Phase 1: waiting for vehicle to arrive ────────────────────────────
    if (!this.riding) {
      const { x, y } = stop.position;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) > 70) {
        this.waiting = null;
        this.game.events.emit('boarding-start', null);
        return;
      }
      this.waited += dt;
      this.resources.stress = Math.min(100, this.resources.stress + STRESS_PER_WAIT_SECOND * dt);

      let vehicle: { sprite: Phaser.GameObjects.Image } | null = null;
      if (isBus) {
        const car = this.trafficCars.find(c =>
          c.stops.length && c.dwell > 0 &&
          Math.abs(c.sprite.x - x) < 20 &&
          Math.abs(c.sprite.y - y) < 20
        );
        vehicle = car ?? null;
      } else {
        const stIdx = TRAIN_STATIONS.findIndex(s => s.id === stop.id);
        const t = this.trains.find(t => t.dwell > 0 && t.station === stIdx);
        if (t) { this.trainAtStation = t.station; }
        vehicle = t ?? null;
      }
      if (!vehicle) return;

      // Board
      this.riding = vehicle.sprite;
      this.boarding = true;
      this.used.add(type);
      this.resources.money -= TRANSPORT_DEFAULTS[type].cost;
      this.player.setVelocity(0, 0).setVisible(false);
      (this.player.body as Phaser.Physics.Arcade.Body).enable = false;
      playSFX('board');
      this.game.events.emit('boarding-start', { ...this.stopInfo(stop), riding: true });
      this.emitResources();
      return;
    }

    // ─── Phase 2: riding — track player to vehicle ─────────────────────────
    this.player.setPosition(this.riding.x, this.riding.y);

    // Check if currently at a valid stop where E will exit
    if (isBus) {
      // Find which bus stop the bus is currently dwelling at
      const dwellingCar = this.trafficCars.find(c => c.sprite === this.riding && c.dwell > 0);
      if (dwellingCar) {
        const nearbyBusStop = BUS_STOPS.find(bs =>
          Math.abs(bs.position.x - this.riding!.x) < 30 &&
          Math.abs(bs.position.y - this.riding!.y) < 30
        );
        if (nearbyBusStop) {
          // Show exit prompt
          this.game.events.emit('boarding-start', {
            ...this.stopInfo(stop), riding: true,
            exitAvailable: true, exitAt: nearbyBusStop.name,
          });
          if (Phaser.Input.Keyboard.JustDown(this.keyE)) {
            this.endRide();
            this.player.setPosition(nearbyBusStop.position.x, nearbyBusStop.position.y + 10);
            playSFX('ding');
            this.game.events.emit('notice', `✓ Got off at ${nearbyBusStop.name}`, true);
            return;
          }
        }
      }
    } else {
      // Train: check if any train is dwelling at a station
      const dwellingTrain = this.trains.find(t => t.sprite === this.riding && t.dwell > 0);
      if (dwellingTrain && dwellingTrain.station >= 0) {
        const st = TRAIN_STATIONS[dwellingTrain.station];
        if (st) {
          this.trainAtStation = dwellingTrain.station;
          this.game.events.emit('boarding-start', {
            ...this.stopInfo(stop), riding: true,
            exitAvailable: true, exitAt: st.name,
          });
          if (Phaser.Input.Keyboard.JustDown(this.keyE)) {
            this.endRide();
            this.player.setPosition(st.position.x, st.position.y + 12);
            playSFX('ding');
            this.game.events.emit('notice', `✓ Got off at ${st.name}`, true);
            return;
          }
        }
      }
    }
  }

  private endRide(): void {
    this.waiting = null;
    this.riding = null;
    this.boarding = false;
    this.trainAtStation = -1;
    (this.player.body as Phaser.Physics.Arcade.Body).enable = true;
    this.player.setVisible(true);
    this.game.events.emit('boarding-start', null);
  }

  // ── Car collision — instant game over ─────────────────────────────────────

  private checkCarCollision(): void {
    if (this.hitByCar || this.ended || this.boarding || this.waiting) return;
    const px = this.player.x, py = this.player.y;
    const hit = this.trafficCars.some(car => {
      // Skip stationary/offscreen cars
      if (Math.abs(car.currentSpeed) < 5) return false;
      const cx = car.sprite.x, cy = car.sprite.y;
      // Tight hitbox: half-car-length × 12px wide
      const hw = car.axis === 'h' ? car.length / 2 : 10;
      const hh = car.axis === 'h' ? 10 : car.length / 2;
      return Math.abs(px - cx) < hw + 6 && Math.abs(py - cy) < hh + 6;
    });
    if (!hit) return;

    this.hitByCar = true;
    playSFX('hit');
    // Flash the player red three times then end journey
    this.player.setTint(0xff2222);
    this.game.events.emit('notice', '🚗 Hit by a car!', false);
    this.cameras.main.shake(300, 0.015);

    this.time.addEvent({
      delay: 100,
      repeat: 5,
      callback: () => {
        this.player.setTint(this.player.tintTopLeft === 0xff2222 ? 0xffffff : 0xff2222);
      },
    });

    this.time.delayedCall(650, () => {
      this.player.clearTint();
      this.endJourney(false);
    });
  }

  // ── Destination check ──────────────────────────────────────────────────────

  private checkDestinationReached(): void {
    const dest = DESTINATIONS[this.currentDestIndex];
    const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, dest.position.x, dest.position.y);
    if (dist < 40) this.endJourney(true);
  }

  // ── AI event application ───────────────────────────────────────────────────

  private applyDisruption(evt: TransitEvent): void {
    this.resources.stress = Math.min(100, this.resources.stress + STRESS_PER_DISRUPTION[evt.severity]);
    this.resources.timeRemaining = Math.max(0, this.resources.timeRemaining - evt.duration);
    playSFX('disruption');
    this.game.events.emit(EVT_DISRUPTION, evt);
    this.emitResources();
  }

  // ── Trains ─────────────────────────────────────────────────────────────────

  private spawnTrains(): void {
    this.trains.forEach(t => t.sprite.destroy());
    this.trains = [0, 1, 2].map(i => ({
      at: (RAIL_PERIM / 3) * i, dwell: 0, station: -1,
      // Keep the native 80×26 aspect ratio — just scale down uniformly
      sprite: this.add.image(-99, -99, 'train_vehicle').setDisplaySize(60, 20).setDepth(8),
    }));
  }

  private updateTrains(): void {
    const dt = this.game.loop.delta / 1000;
    this.trains.forEach(t => {
      if (t.dwell > 0) { t.dwell -= dt; return; }
      t.station = -1;
      const step = TRAIN_SPEED * dt;
      const hitIdx = this.marks.findIndex(m => {
        const ahead = (m - t.at + RAIL_PERIM) % RAIL_PERIM;
        return ahead > 0.01 && ahead <= step;
      });
      if (hitIdx >= 0) {
        t.at = this.marks[hitIdx];
        t.station = hitIdx;
        t.dwell = 3.5;
      } else {
        t.at = (t.at + step) % RAIL_PERIM;
      }
      const p = this.rail.getPoint(t.at / RAIL_PERIM);
      const nextAt = (t.at + 10) % RAIL_PERIM;
      const pNext  = this.rail.getPoint(nextAt / RAIL_PERIM);
      const angle  = Phaser.Math.Angle.Between(p.x, p.y, pNext.x, pNext.y) * Phaser.Math.RAD_TO_DEG;
      t.sprite.setPosition(p.x, p.y).setAngle(angle);
    });
  }

  // ── Traffic ────────────────────────────────────────────────────────────────

  private spawnTraffic(): void {
    const tints = [0x38e8ff, 0xff8a3d, 0xffd166, 0xff4d6d, 0x4ade80, 0xc084fc, 0xffffff, 0xf87171, 0x60a5fa, 0xfb7185];
    const configs: { x: number; y: number; speed: number; axis: 'h' | 'v'; flipX?: boolean; angle?: number }[] = [];

    // 3 horizontal roads — 2 lanes each (right & left)
    H_ROADS.forEach((cy, ri) => {
      const spread = ri * 400;
      configs.push(
        { x: -60  - spread, y: cy - 7,  speed:  55 + ri * 8, axis: 'h', flipX: false },
        { x: -300 - spread, y: cy - 7,  speed:  75 + ri * 5, axis: 'h', flipX: false },
        { x: -600 - spread, y: cy - 7,  speed:  45 + ri * 6, axis: 'h', flipX: false },
        { x: GAME_WIDTH + 60  + spread, y: cy + 7, speed: -(60 + ri * 7), axis: 'h', flipX: true },
        { x: GAME_WIDTH + 300 + spread, y: cy + 7, speed: -(50 + ri * 4), axis: 'h', flipX: true },
        { x: GAME_WIDTH + 600 + spread, y: cy + 7, speed: -(80 + ri * 3), axis: 'h', flipX: true },
      );
    });
    // 4 vertical roads — 2 lanes each
    V_ROADS.forEach((cx, ci) => {
      const spread = ci * 300;
      configs.push(
        { x: cx - 7, y: -80  - spread, speed:  52 + ci * 7, axis: 'v', angle:  90 },
        { x: cx - 7, y: -400 - spread, speed:  38 + ci * 5, axis: 'v', angle:  90 },
        { x: cx + 7, y: GAME_HEIGHT + 80  + spread, speed: -(55 + ci * 6), axis: 'v', angle: -90 },
        { x: cx + 7, y: GAME_HEIGHT + 400 + spread, speed: -(40 + ci * 4), axis: 'v', angle: -90 },
      );
    });

    configs.forEach(({ x, y, speed, axis, flipX = false, angle = 0 }, i) => {
      const sprite = this.add.image(x, y, 'car_h')
        .setDepth(4).setFlipX(flipX).setAngle(angle)
        .setTint(tints[i % tints.length]);
      this.trafficCars.push({
        sprite, speed, currentSpeed: speed, axis,
        lane: axis === 'h' ? y : x,
        min: -100, max: axis === 'h' ? GAME_WIDTH + 100 : GAME_HEIGHT + 100,
        length: 36, stops: [], dwell: 0, nextStop: null, routeIdx: -1,
      });
      this.carSprites.push(sprite);
    });
  }

  private spawnBuses(): void {
    // Each route: two buses — one going forward, one going backward.
    // Stop positions must exactly match BUS_STOPS positions for boarding to work.

    // Horizontal routes — stop x coords (buses dwell near these x positions)
    const rAStops = [200, 790, 1380];   // Route A y≈240
    const rBStops = [220, 790, 1380];   // Route B y≈500
    const rCStops = [220, 790, 1380];   // Route C y≈760

    // Vertical routes — stop y coords
    const rDStops = [180, 480, 780];    // Route D x≈310
    const rEStops = [180, 480, 780];    // Route E x≈1310

    type HBusCfg = [number, number, number, number[], number];        // [startX, laneY, speed, stopXs, routeIdx]
    type VBusCfg = [number, number, number, number[], 'v', number];   // [laneX, startY, speed, stopYs, 'v', routeIdx]

    const hBuses: HBusCfg[] = [
      [-500,             H_ROADS[0] - 7,  52, rAStops, 0],
      [GAME_WIDTH + 400, H_ROADS[0] + 7, -52, [...rAStops].reverse(), 0],
      [-700,             H_ROADS[1] - 7,  50, rBStops, 1],
      [GAME_WIDTH + 600, H_ROADS[1] + 7, -50, [...rBStops].reverse(), 1],
      [-900,             H_ROADS[2] - 7,  48, rCStops, 2],
      [GAME_WIDTH + 800, H_ROADS[2] + 7, -48, [...rCStops].reverse(), 2],
    ];

    const vBuses: VBusCfg[] = [
      [V_ROADS[0] - 7, -300,              46, rDStops,              'v', 3],
      [V_ROADS[0] + 7, GAME_HEIGHT + 300, -46, [...rDStops].reverse(), 'v', 3],
      [V_ROADS[3] - 7, -400,              44, rEStops,              'v', 4],
      [V_ROADS[3] + 7, GAME_HEIGHT + 400, -44, [...rEStops].reverse(), 'v', 4],
    ];

    hBuses.forEach(([x, y, speed, stops, ri]) => {
      const sprite = this.add.image(x, y, 'bus_vehicle')
        .setDepth(5).setDisplaySize(44, 18).setFlipX(speed < 0);
      this.trafficCars.push({
        sprite, speed, currentSpeed: Math.abs(speed), axis: 'h', lane: y,
        min: -150, max: GAME_WIDTH + 150,
        length: 44, stops: stops as number[], dwell: 0, nextStop: null, routeIdx: ri,
      });
      this.carSprites.push(sprite);
    });

    vBuses.forEach(([laneX, startY, speed, stops, , ri]) => {
      // Rotate 90°, keep native bus proportions (44×18 same as horizontal buses)
      const sprite = this.add.image(laneX, startY, 'bus_vehicle')
        .setDepth(5).setDisplaySize(44, 18).setAngle(speed > 0 ? 90 : -90);
      this.trafficCars.push({
        sprite, speed, currentSpeed: Math.abs(speed), axis: 'v', lane: laneX,
        min: -150, max: GAME_HEIGHT + 150,
        length: 44, stops: stops as number[], dwell: 0, nextStop: null, routeIdx: ri,
      });
      this.carSprites.push(sprite);
    });
  }

  private updateTraffic(): void {
    const dt       = this.game.loop.delta / 1000;
    const SAFE_GAP = 16;
    const BRAKE_D  = 80;
    const cars     = this.trafficCars;

    // Junction boxes: H_ROADS × V_ROADS grid
    const jBoxes: { lx: number; ly: number; axis: 'h' | 'v'; id: number }[] = [];
    H_ROADS.forEach((cy, ri) => {
      V_ROADS.forEach((cx, ci) => {
        jBoxes.push({ lx: cx - 24, ly: cy - 24, axis: 'h', id: ri * V_ROADS.length + ci });
        jBoxes.push({ lx: cx - 24, ly: cy - 24, axis: 'v', id: ri * V_ROADS.length + ci });
      });
    });

    cars.forEach((car, idx) => {
      let gapAhead = Infinity;
      let aheadLen = 36;
      const myPos    = car.axis === 'h' ? car.sprite.x : car.sprite.y;
      const goingPos = car.speed > 0;
      const dir      = goingPos ? 1 : -1;

      for (let j = 0; j < cars.length; j++) {
        if (j === idx) continue;
        const other = cars[j];
        if (other.axis !== car.axis || other.lane !== car.lane) continue;
        const otherPos = car.axis === 'h' ? other.sprite.x : other.sprite.y;
        const delta = otherPos - myPos;
        const ahead = goingPos ? delta : -delta;
        if (ahead > 0 && ahead < gapAhead) { gapAhead = ahead; aheadLen = other.length; }
      }

      let limit = Infinity;

      // Junction right-of-way
      const edges = car.axis === 'h' ? V_ROADS.map(cx => cx - 24) : H_ROADS.map(cy => cy - 24);
      edges.forEach((edge, bi) => {
        const jid = car.axis === 'h'
          ? H_ROADS.findIndex(cy => Math.abs(cy - car.lane) < 14) * V_ROADS.length + bi
          : V_ROADS.findIndex(cx => Math.abs(cx - car.lane) < 14) * V_ROADS.length + bi;
        if (jid < 0 || jid >= this.junctions.length) return;
        const box   = this.junctions[jid];
        const toLine = (dir > 0 ? edge - myPos : myPos - (edge + 48)) - car.length / 2;
        const past   = toLine < -(48 + car.length);
        if (past || toLine > 50) { box.delete(idx); return; }
        if (box.has(idx)) return;
        const free = [...box].every(j => this.trafficCars[j]?.axis === car.axis);
        const clearGap = gapAhead - (car.length + aheadLen) / 2;
        if (free && clearGap > toLine + 48 + SAFE_GAP) box.add(idx);
        else limit = Math.min(limit, Math.max(0, toLine - 2));
      });

      // Level crossings for vertical cars
      if (car.axis === 'v') {
        [RAIL_TOP, RAIL_BOTTOM].forEach(railY => {
          const toLine = dir * (railY - myPos) - car.length / 2 - 16;
          if (toLine > -4 && toLine < 50 &&
              this.trains.some(t => Math.abs(t.sprite.y - railY) < 6 && Math.abs(t.sprite.x - car.lane) < 90))
            limit = Math.min(limit, Math.max(0, toLine));
        });
      }

      // Scheduled bus stops
      if (car.stops.length) {
        car.nextStop ??= car.stops[0];
        const toStop = dir * (car.nextStop - myPos);
        if (car.dwell > 0) {
          car.dwell -= dt; limit = 0;
          if (car.dwell <= 0) car.nextStop = car.stops[(car.stops.indexOf(car.nextStop) + 1) % car.stops.length];
        } else if (toStop > -10 && toStop < 2) {
          car.dwell = 3; limit = 0;
        } else if (toStop >= 2) {
          limit = Math.min(limit, toStop);
        }
      }

      const targetSpeed = Math.abs(car.speed);
      const gap = gapAhead - (car.length + aheadLen) / 2;
      let desiredSpeed: number;
      if (gap < SAFE_GAP)       desiredSpeed = 0;
      else if (gap < BRAKE_D)   desiredSpeed = targetSpeed * ((gap - SAFE_GAP) / (BRAKE_D - SAFE_GAP));
      else                      desiredSpeed = targetSpeed;

      const accel = desiredSpeed > Math.abs(car.currentSpeed) ? 60 : 200;
      const diff  = desiredSpeed - Math.abs(car.currentSpeed);
      car.currentSpeed += Math.sign(diff) * Math.min(Math.abs(diff), accel * dt);
      car.currentSpeed  = Math.max(0, car.currentSpeed);
      car.currentSpeed  = Math.min(car.currentSpeed, limit * 3, limit / Math.max(dt, 0.001));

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
    const walkers: { x: number; y: number; speed: number; axis: 'h' | 'v' }[] = [];
    // Along each horizontal sidewalk (above & below each H road)
    H_ROADS.forEach(cy => {
      walkers.push({ x: Phaser.Math.Between(80, 400),  y: cy - 28, speed:  Phaser.Math.Between(14, 28), axis: 'h' });
      walkers.push({ x: Phaser.Math.Between(500, 900), y: cy + 26, speed: -Phaser.Math.Between(14, 28), axis: 'h' });
      walkers.push({ x: Phaser.Math.Between(900,1400), y: cy - 28, speed:  Phaser.Math.Between(14, 28), axis: 'h' });
    });
    V_ROADS.forEach(cx => {
      walkers.push({ x: cx - 28, y: Phaser.Math.Between(80, 400),   speed:  Phaser.Math.Between(14, 28), axis: 'v' });
      walkers.push({ x: cx + 26, y: Phaser.Math.Between(500, 1000), speed: -Phaser.Math.Between(14, 28), axis: 'v' });
    });

    const colors = [0xffe0bd, 0xffd6a0, 0xc8a97a, 0xf4c2c2];
    walkers.forEach(({ x, y, speed, axis }) => {
      const color = colors[Phaser.Math.Between(0, colors.length - 1)];
      const p     = this.add.rectangle(x, y, 7, 10, color, 1).setDepth(8);
      this.pedestrians.push({ sprite: p, speed, axis, min: -20, max: axis === 'h' ? GAME_WIDTH + 20 : GAME_HEIGHT + 20 });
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

  // ── Direction arrow ────────────────────────────────────────────────────────

  private setupDirectionArrow(): void {
    this.dirArrow = this.add.graphics().setDepth(30);
  }

  private updateDirectionArrow(): void {
    const dest  = DESTINATIONS[this.currentDestIndex];
    const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, dest.position.x, dest.position.y);
    const dist  = Phaser.Math.Distance.Between(this.player.x, this.player.y, dest.position.x, dest.position.y);
    this.dirArrow.setVisible(dist > 100);
    if (dist <= 100) return;
    const r = 36;
    const ax = this.player.x + Math.cos(angle) * r;
    const ay = this.player.y + Math.sin(angle) * r;
    const size = 8;
    this.dirArrow.clear();
    this.dirArrow.fillStyle(0xffd166, 0.9);
    const tip  = { x: ax + Math.cos(angle) * size,       y: ay + Math.sin(angle) * size };
    const left = { x: ax + Math.cos(angle + 2.4) * size, y: ay + Math.sin(angle + 2.4) * size };
    const rght = { x: ax + Math.cos(angle - 2.4) * size, y: ay + Math.sin(angle - 2.4) * size };
    this.dirArrow.fillTriangle(tip.x, tip.y, left.x, left.y, rght.x, rght.y);
  }

  // ── Minimap data ───────────────────────────────────────────────────────────

  private emitMinimapData(): void {
    const dest = DESTINATIONS[this.currentDestIndex];

    // Collect live bus positions with their route index
    const buses = this.trafficCars
      .filter(c => c.stops.length > 0)
      .map(c => ({ x: c.sprite.x, y: c.sprite.y, route: c.routeIdx }));

    // Bus route polylines — one per route, in stop order
    const busRoutes = [
      BUS_STOPS.filter(s => BUS_ROUTE_A.includes(s.id))
               .sort((a, b) => BUS_ROUTE_A.indexOf(a.id) - BUS_ROUTE_A.indexOf(b.id))
               .map(s => ({ x: s.position.x, y: s.position.y })),
      BUS_STOPS.filter(s => BUS_ROUTE_B.includes(s.id))
               .sort((a, b) => BUS_ROUTE_B.indexOf(a.id) - BUS_ROUTE_B.indexOf(b.id))
               .map(s => ({ x: s.position.x, y: s.position.y })),
      BUS_STOPS.filter(s => BUS_ROUTE_C.includes(s.id))
               .sort((a, b) => BUS_ROUTE_C.indexOf(a.id) - BUS_ROUTE_C.indexOf(b.id))
               .map(s => ({ x: s.position.x, y: s.position.y })),
      BUS_STOPS.filter(s => BUS_ROUTE_D.includes(s.id))
               .sort((a, b) => BUS_ROUTE_D.indexOf(a.id) - BUS_ROUTE_D.indexOf(b.id))
               .map(s => ({ x: s.position.x, y: s.position.y })),
      BUS_STOPS.filter(s => BUS_ROUTE_E.includes(s.id))
               .sort((a, b) => BUS_ROUTE_E.indexOf(a.id) - BUS_ROUTE_E.indexOf(b.id))
               .map(s => ({ x: s.position.x, y: s.position.y })),
    ];

    const data: MinimapData = {
      px: this.player.x, py: this.player.y,
      dx: dest.position.x, dy: dest.position.y,
      stops: STOPS.map(s => ({ x: s.position.x, y: s.position.y, kind: s.kind })),
      buses,
      busRoutes,
      worldW: GAME_WIDTH, worldH: GAME_HEIGHT,
    };
    this.game.events.emit('minimap-update', data);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private emitResources(): void {
    this.game.events.emit(EVT_RESOURCES_UPDATE, { ...this.resources });
  }
}
