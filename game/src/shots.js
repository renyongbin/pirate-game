// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot, so the frame
// is what a short game really looks like and the same seed always gives the same frame.
// The play scene's pilot hunts the nearest enemy and fires when it is in range; the end
// scene's pilot sails straight at the enemy and never fires, so the ship goes down.
import { CANNON, FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** The autopilot's steering: how far off course it tolerates before it turns. */
const STEER_DEAD = 0.06;

function angleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function nearestEnemy(state) {
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const dx = e.x - state.player.x;
    const dy = e.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function nearestPickup(state) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.pickups) {
    if (!p.active) continue;
    const dx = p.x - state.player.x;
    const dy = p.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Steer toward (tx, ty), swinging clear of an island that lies straight ahead. */
function steerToward(state, tx, ty) {
  const p = state.player;
  let want = Math.atan2(ty - p.y, tx - p.x);
  for (const isl of state.islands) {
    const dx = isl.x - p.x;
    const dy = isl.y - p.y;
    const ahead = dx * Math.cos(p.heading) + dy * Math.sin(p.heading);
    const side = -dx * Math.sin(p.heading) + dy * Math.cos(p.heading);
    if (ahead > 0 && ahead < 150 && Math.abs(side) < isl.r + 50) {
      want = p.heading + (side > 0 ? -1 : 1) * 0.9;
      break;
    }
  }
  const diff = angleDiff(p.heading, want);
  if (diff > STEER_DEAD) return 1;
  if (diff < -STEER_DEAD) return -1;
  return 0;
}

/** The play scene's pilot: hunt the nearest enemy, gather a barrel when the guns are empty. */
function autopilotPlay(state) {
  const p = state.player;
  const enemy = nearestEnemy(state);
  const pickup = nearestPickup(state);
  let target = enemy;
  if (p.balls < 6 && pickup) target = pickup;
  if (!target) return { turn: 0, sail: 1, aimX: p.x, aimY: p.y - CANNON.range, fire: false };
  const turn = steerToward(state, target.x, target.y);
  let aimX = target.x;
  let aimY = target.y;
  let fire = false;
  if (target === enemy) {
    const d = Math.hypot(target.x - p.x, target.y - p.y);
    const lead = (d / CANNON.ballSpeed) * 0.9;
    const evx = Math.cos(target.heading) * 80;
    const evy = Math.sin(target.heading) * 80;
    aimX = target.x + evx * lead;
    aimY = target.y + evy * lead;
    fire = d < CANNON.range && p.reload <= 0 && p.balls > 0;
  }
  return { turn, sail: 1, aimX, aimY, fire };
}

/** The title scene's pilot: hold station near the bottom-centre anchor under half sail, so
 * the ship stays below the title panel and in frame. */
function autopilotTitle(state) {
  const ax = FIELD.width / 2 - state.player.x;
  const ay = FIELD.height - 120 - state.player.y;
  let turn = Math.sin(state.elapsed * 0.2) > 0 ? 0.4 : -0.4;
  if (Math.hypot(ax, ay) > 80) {
    const want = Math.atan2(ay, ax);
    const diff = angleDiff(state.player.heading, want);
    turn = diff > STEER_DEAD ? 1 : diff < -STEER_DEAD ? -1 : 0;
  }
  return { turn, sail: 0.5, aimX: state.aim.x, aimY: state.aim.y, fire: false };
}

/** The end scene's pilot: full sail at the nearest enemy, firing when it is in range but never
 * dodging, so the ship goes down fighting. */
function autopilotEnd(state) {
  const enemy = nearestEnemy(state);
  if (!enemy) return { turn: 0, sail: 1, aimX: state.player.x, aimY: state.player.y - CANNON.range, fire: false };
  const p = state.player;
  const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
  return {
    turn: steerToward(state, enemy.x, enemy.y),
    sail: 1,
    aimX: enemy.x,
    aimY: enemy.y,
    fire: d < CANNON.range && p.reload <= 0 && p.balls > 0,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, autopilotTitle(state), true);
    // Aim the gold arc at the nearest enemy sail, so the title shows all four elements.
    const enemy = nearestEnemy(state);
    if (enemy) {
      state.aim.x = enemy.x;
      state.aim.y = enemy.y;
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const pilot = name === 'end' ? autopilotEnd : autopilotPlay;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (world.step(STEP, pilot(state), false) & EVENT_OVER) break;
  }
  const over = state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
