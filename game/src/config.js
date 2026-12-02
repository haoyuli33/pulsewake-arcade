// PULSEWAKE tuning: every number and colour in one place. The playfield is a fixed
// 1280x720 logical arena; the renderer scales it to the window, so no rule below
// depends on the screen size.

/** The simulation's fixed step, in seconds: 120 updates a second whatever the display's rate. */
export const STEP = 1 / 120;

export const FIELD = { width: 1280, height: 720, wall: 26 };

/** One wave lasts this long; each wave escalates spawns, caps and drone speed. */
export const WAVE = { seconds: 24, max: 99 };

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 345,
  damping: 3.4,
  dashSpeed: 980,
  dashTime: 0.22,
  dashCooldown: 1.05,
  shield: 2.2,
  turnRate: 14,
};

export const HULLS = 3;

export const DRONE = {
  chaser: { radius: 13, speed: 138, speedPerWave: 13, turnRate: 2.7 },
  weaver: { radius: 12, speed: 158, speedPerWave: 11, turnRate: 1.1, wobble: 2.4, wobbleAmp: 74 },
  spawnInterval: 1.5,
  spawnScale: 0.88,
  minInterval: 0.42,
  fieldCap: 4,
  capPerWave: 2,
  maxCap: 16,
  shatterPoints: 25,
  grazeRadius: 48,
  grazePoints: 5,
};

export const CELL = {
  radius: 9,
  interval: 0.9,
  maxOnField: 6,
  lifetime: 9,
  points: 10,
};

export const COMBO = {
  cellsPerStep: 4,
  max: 8,
  bleedSeconds: 3.6,
};

/** Pools are allocated once, at boot, and recycled. */
export const POOL = { particles: 420, popups: 24, rings: 16, trail: 26 };

export const PALETTE = {
  backdrop: '#070a18',
  arena: '#0b1024',
  wall: '#19e3ff',
  wallLow: '#ff2e4d',
  grid: '#16204a',
  player: '#37f6ff',
  playerCore: '#eafcff',
  flame: '#ffb347',
  chaser: '#ff2ec4',
  chaserCore: '#ffd7f2',
  weaver: '#ff9a1f',
  weaverCore: '#fff0d6',
  cell: '#39ff88',
  cellCore: '#eafff2',
  text: '#eef4ff',
  muted: '#8b96b8',
  danger: '#ff2e4d',
  gold: '#ffd34d',
  panel: '#0d1330',
  panelEdge: '#2b3a6e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'pulsewake.best';
