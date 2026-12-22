// Shared TypeScript interfaces for TRANSIT RUSH.
// All three team members import from here. Agree changes before merging.

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

export type TransportType = 'walk' | 'train' | 'bus';

export interface TransportOption {
  type: TransportType;
  /** Display label shown in the UI */
  label: string;
  /** Cost in money units */
  cost: number;
  /** Travel duration in seconds */
  duration: number;
  /** Waiting time before departure in seconds */
  waitTime: number;
  /** 0–1 probability the service runs on time */
  reliability: number;
}

// ---------------------------------------------------------------------------
// City
// ---------------------------------------------------------------------------

export interface Position {
  x: number;
  y: number;
}

export type StopKind = 'train_station' | 'bus_stop';

export interface TransitStop {
  id: string;
  kind: StopKind;
  name: string;
  position: Position;
  /** Transport options available at this stop */
  options: TransportType[];
}

export interface Destination {
  id: string;
  name: string;
  position: Position;
  /** Deadline in seconds from journey start */
  deadline: number;
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

export interface Resources {
  /** Seconds remaining before the deadline */
  timeRemaining: number;
  /** Money remaining (integer units) */
  money: number;
  /** 0–100; at 100 consequences kick in */
  stress: number;
}

// ---------------------------------------------------------------------------
// Player behaviour stats (sent to the AI Transit Director)
// ---------------------------------------------------------------------------

export interface PlayerStats {
  /** Number of completed journeys this session */
  journeysCompleted: number;
  /** Number of journeys failed (ran out of time) */
  journeysFailed: number;
  /** How many times each transport type was used this session */
  transportUsage: Record<TransportType, number>;
  /** How many times the player changed route mid-journey */
  routeChanges: number;
  /** Total seconds spent waiting at stops this session */
  totalWaitTime: number;
  /** Resources at the moment stats are captured */
  currentResources: Resources;
  /** Disruptions the player has already encountered this session */
  previousDisruptions: TransitEventType[];
  /** Average journey score (0–100) over completed journeys */
  averageScore: number;
}

// ---------------------------------------------------------------------------
// AI-generated disruption events
// ---------------------------------------------------------------------------

export type TransitEventType =
  | 'train_delay'
  | 'bus_delay'
  | 'station_congestion'
  | 'missed_connection'
  | 'route_disruption'
  | 'alternative_route'
  | 'crowd_surge'
  | 'service_cancelled';

export type EventSeverity = 'low' | 'medium' | 'high';

export interface TransitEvent {
  event: TransitEventType;
  /** Stop or station this event affects */
  stationId: string;
  /** Extra delay added in seconds (0 for non-delay events) */
  duration: number;
  severity: EventSeverity;
  /** Optional transport type that becomes available as an alternative */
  alternative?: TransportType;
  /** Human-readable explanation from the AI (shown in HUD) */
  reason: string;
}

// ---------------------------------------------------------------------------
// API contract — POST /api/director
// ---------------------------------------------------------------------------

/** Request body sent from the frontend to /api/director */
export interface DirectorRequest {
  stats: PlayerStats;
}

/** Successful response from /api/director */
export interface DirectorResponse {
  /** The event Phaser should execute at the next safe checkpoint */
  upcomingEvent: TransitEvent;
  /** True when the response came from the fallback list, not the AI */
  isFallback: boolean;
}

// ---------------------------------------------------------------------------
// Journey scoring
// ---------------------------------------------------------------------------

export interface JourneyResult {
  /** Whether the player reached the destination before the deadline */
  success: boolean;
  /** Destination that was targeted */
  destinationId: string;
  /** Score 0–100 */
  score: number;
  /** Breakdown used to calculate the score */
  breakdown: {
    timeBonus: number;
    moneyBonus: number;
    stressPenalty: number;
    efficiencyBonus: number;
  };
  transportUsed: TransportType[];
  waitSeconds: number;
  /** How long the journey actually took in seconds */
  durationSeconds: number;
  resourcesAtEnd: Resources;
}

// ---------------------------------------------------------------------------
// Progression (LocalStorage)
// ---------------------------------------------------------------------------

export interface ProgressionData {
  highScore: number;
  totalJourneysCompleted: number;
  unlockedAreas: string[];
  stats: PlayerStats;
}
