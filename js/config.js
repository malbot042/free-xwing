// Game-wide constants: window, camera, flight model and world.
// WIDTH and HEIGHT follow the browser window (in CSS pixels).

export const C = {
  WIDTH: 960,
  HEIGHT: 600,
  TITLE: "ALAS LIBRES: FRONTERA",

  // Camera
  FOV: 50, // degrees across the window's shorter side
  CAM_DISTANCE: 34, // m behind the fighter
  CAM_HEIGHT: 8, // m above it
  CAM_TILT: -9, // degrees the camera looks down
  CAM_YAW_LAG: 3.5,
  CAM_ROLL_SHARE: 0.35,

  // Flight model of the Vencejo fighter: the free-wing arcade model, a bit faster
  MIN_SPEED: 45,
  MAX_SPEED: 250, // 900 km/h
  ENGINE_IDLE_SPEED: 55,
  ENGINE_FULL_SPEED: 230, // ~830 km/h level flight at full power
  ENGINE_RESPONSE: 0.22,
  GROUND_ENGINE_RESPONSE: 0.07,
  ENGINE_MAX_ACCEL: 6.0,
  ENGINE_MAX_DECEL: 5.0,
  STALL_SPEED: 58,
  TAKEOFF_SPEED: 64,
  THROTTLE_RATE: 0.4,
  ROLL_RATE: 1.7,
  MAX_ROLL: 75,
  PITCH_RATE: 0.7,
  MAX_PITCH: 50,
  TURN_GAIN: 2.0,
  START_SPEED: 160,
  START_THROTTLE: 0.6,
  WINGSPAN: 12,

  // Touching the ground
  GROUND_CLEARANCE: 1.6,
  LANDING_MAX_SINK: 7,
  LANDING_MAX_ROLL: 15,

  // World
  SEED: 2026,
  TARGETS: 10,
  MISSION_BONUS: 1000,
  MISSION_PAR: 300,
  NEXT_MISSION_DELAY: 6.0,
  TARGET_DISTANCE: [1800, 5000],
  GLIDE_SLOPE: 3.0,
  APPROACH_SPEED: 100,

  // Weapons
  GUN_ROUNDS: 1200, // laser shots
  GUN_SHOTS_PER_SEC: 12,
  GUN_ROUNDS_PER_SHOT: 5,
  GUN_SPEED: 1400,
  GUN_SPREAD: 0.003,
  GUN_LIFE: 1.6,
  MISSILES: 6,
  MISSILE_COOLDOWN: 0.6,
  MISSILE_TOP_SPEED: 380,
  MISSILE_ACCEL: 90,
  MISSILE_TURN: 2.4,
  MISSILE_LIFE: 10.0,
  MISSILE_DAMAGE: 100,
  MISSILE_SPLASH: 25,
  BOMBS: 6,
  BOMB_DAMAGE: 150,
  BOMB_SPLASH: 30,
  BOMB_DRAG: 0.03,
  ROCKETS: 38,
  ROCKET_SALVO: 4,
  ROCKET_SPEED: 650,
  ROCKET_SPREAD: 0.006,
  ROCKET_DAMAGE: 40,
  ROCKET_SPLASH: 8,
  ROCKET_LIFE: 5.0,

  // Enemy air defences
  AAA_RANGE: 2400,
  AAA_SPEED: 900,
  AAA_SPREAD: 0.012,
  AAA_BURST: 8,
  AAA_RELOAD: [1.8, 3.2],
  FLAK_RADIUS: 16,
  AAA_DAMAGE: 7,
  SAM_RANGE: 4800,
  SAM_RELOAD: 9.0,
  SAM_TOP_SPEED: 460,
  SAM_ACCEL: 120,
  SAM_TURN: 1.5,
  SAM_LIFE: 14.0,
  SAM_DAMAGE: 65,
  SAM_FUSE: 18,
  FLARES: 30,
  FLARE_RANGE: 1500,
  PLANE_DAMAGED: 50,
  DEFENSE_MIN_RUNWAY: 3200,
  RUNWAY_SAFE_RADIUS: 2600,

  // Burst: the full-speed effect
  BURST_START: 228,
  BURST_FULL: 243,
  BURST_FOV: 0.08,
  LOCK_RANGE: 2800,
  LOCK_CONE: 15,
  REARM_SPEED: 3,

  // Fuel
  FUEL_MINUTES: 6,
  FUEL_LOW: 0.2,

  // Radar and minimap
  RADAR_RANGE: 7000,
  MINIMAP_TILES: 64,

  // HUD colors
  WHITE: [245, 248, 255],
  YELLOW: [255, 225, 90],
  RED: [235, 70, 60],
  GREEN: [110, 230, 120],
  DARK: [20, 24, 35],
};

// Difficulty levels: multipliers on the enemy values above, how many air defences a mission
// has (`defenses` + mission number, at most `max_defenses`) and how many fighters a game gives you.
export const DIFFICULTIES = {
  "fácil": { damage: 0.4, reload: 1.8, spread: 1.8, sam_turn: 0.75, decoy: 0.8, defenses: 0, max_defenses: 3, aircraft: 5 },
  "normal": { damage: 0.7, reload: 1.3, spread: 1.3, sam_turn: 0.9, decoy: 0.65, defenses: 1, max_defenses: 4, aircraft: 4 },
  "difícil": { damage: 1.0, reload: 1.0, spread: 1.0, sam_turn: 1.0, decoy: 0.55, defenses: 2, max_defenses: 6, aircraft: 3 },
};

export const GRAVITY = 9.81;

// Gravity where you fly now: 0 in space, where nothing falls and slowing down leaves you floating.
export const PHYS = { g: GRAVITY, space: false };

export function setSpace(space) {
  PHYS.space = space;
  PHYS.g = space ? 0 : GRAVITY;
}
