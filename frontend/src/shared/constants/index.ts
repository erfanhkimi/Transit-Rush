// Game-wide tunable constants.
// Import from here rather than scattering magic numbers through the codebase.

// ---------------------------------------------------------------------------
// Resources — starting values
// ---------------------------------------------------------------------------
export const STARTING_MONEY = 50;
export const STARTING_STRESS = 0;

// ---------------------------------------------------------------------------
// Stress
// ---------------------------------------------------------------------------
/** Stress gained per second of waiting at a stop */
export const STRESS_PER_WAIT_SECOND = 0.5;
/** Stress gained per second of walking (encourages using transit) */
export const STRESS_PER_WALK_SECOND = 0.25;
/** Stress gained when a disruption fires */
export const STRESS_PER_DISRUPTION: Record<'low' | 'medium' | 'high', number> = {
  low: 5,
  medium: 12,
  high: 20,
};
/** Stress threshold above which the player moves 20 % slower */
export const STRESS_SLOW_THRESHOLD = 70;
/** Stress threshold above which the player moves 40 % slower */
export const STRESS_CRITICAL_THRESHOLD = 90;

// ---------------------------------------------------------------------------
// Transport costs and timings (seconds / money units)
// ---------------------------------------------------------------------------
export const TRANSPORT_DEFAULTS = {
  walk:  { cost: 0,  duration: 60, waitTime: 0,  reliability: 1.0 },
  train: { cost: 10, duration: 20, waitTime: 15, reliability: 0.75 },
  bus:   { cost: 5,  duration: 35, waitTime: 10, reliability: 0.65 },
} as const;

// ---------------------------------------------------------------------------
// Journey scoring weights (must sum to 1)
// ---------------------------------------------------------------------------
export const SCORE_WEIGHT_TIME       = 0.4;
export const SCORE_WEIGHT_MONEY      = 0.2;
export const SCORE_WEIGHT_STRESS     = 0.2;
export const SCORE_WEIGHT_EFFICIENCY = 0.2;

// ---------------------------------------------------------------------------
// AI Director
// ---------------------------------------------------------------------------
/** Minimum journeys completed before the AI escalates difficulty */
export const AI_DIFFICULTY_RAMP_THRESHOLD = 3;
/** Maximum delay the AI is allowed to add, in seconds */
export const AI_MAX_DELAY_SECONDS = 60;
/** How long to cache an AI response before requesting a new one (ms) */
export const AI_CACHE_TTL_MS = 30_000;

// ---------------------------------------------------------------------------
// Phaser / rendering
// ---------------------------------------------------------------------------
export const GAME_WIDTH  = 1600;
export const GAME_HEIGHT = 1200;
export const TILE_SIZE   = 32;
export const PLAYER_SPEED = 160; // pixels per second
