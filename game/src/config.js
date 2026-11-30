// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Black Sail: a top-down pirate sea battle. You sail with the wind, aim the cannons with the
// mouse, and sink the ships that sail in from the horizon.

export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The player's ship. */
export const SHIP = {
  length: 64,
  beam: 24,
  turnRate: 2.1,
  maxSpeed: 168,
  accel: 60,
  maxHull: 100,
  startCrew: 12,
  startBalls: 20,
  maxBalls: 30,
  invulnerable: 0.8,
};

/** The wind: a direction the ships sail with or against, and a strength. */
export const WIND = { strength: 1 };

/** The player's cannons. */
export const CANNON = {
  range: 340,
  reload: 0.85,
  ballSpeed: 540,
  damage: 34,
};

/** Enemy ships: a fast sloop and a slow, tough brig. */
export const ENEMY = {
  sloop: { speed: 82, hull: 45, fireInterval: 2.6, damage: 6, range: 400, score: 100, radius: 26 },
  brig: { speed: 58, hull: 95, fireInterval: 3.2, damage: 9, range: 400, score: 150, radius: 30 },
  maxAtOnce: 5,
  firstDelay: 3,
  ramDamage: 10,
};

/** Driftwood barrels (supplies) and treasure chests (gold) floating on the sea. */
export const PICKUP = {
  barrelBalls: 6,
  barrelHull: 12,
  barrelPoints: 10,
  chestGold: 25,
  chestPoints: 25,
  interval: 5.5,
  maxAtOnce: 4,
};

/** Seconds of play per wave is not the clock: a wave rises every three ships sunk. */
export const WAVE = { sunkPerWave: 3, max: 12 };

/** Pool sizes: allocated once, at boot, and never grown. */
export const POOL = { enemies: 8, balls: 24, pickups: 6, particles: 48 };

export const PALETTE = {
  backdrop: '#0a1a26',
  seaDeep: '#0d2f45',
  seaShallow: '#14607e',
  chartLine: 'rgba(190, 220, 235, 0.10)',
  chartText: 'rgba(190, 220, 235, 0.28)',
  foam: 'rgba(220, 240, 248, 0.55)',
  islandSand: '#c9a86a',
  islandRock: '#5d5346',
  islandPalm: '#2f7d4f',
  hull: '#6b4a2f',
  hullDark: '#4a3220',
  deck: '#8a6238',
  sailPlayer: '#e8e4d8',
  sailEnemy: '#8e2f26',
  flagPlayer: '#1c1c22',
  flagEnemy: '#c0392b',
  gold: '#f2c94c',
  barrel: '#7a5230',
  panel: 'rgba(16, 28, 38, 0.88)',
  panelEdge: '#c9a86a',
  text: '#eef1f5',
  muted: '#9fb2bd',
  hullBar: '#58b368',
  hullBarLow: '#e5534b',
  arc: 'rgba(242, 201, 76, 0.9)',
  arcFaint: 'rgba(242, 201, 76, 0.25)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'black-sail.best';
