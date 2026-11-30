// The game's rules and state, with no drawing and no browser in it: the player's ship and
// the wind, the enemy ships that sail in from the horizon, the cannonballs, the barrels and
// chests adrift on the sea, the islands, and the score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (and play sounds) without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import { CANNON, ENEMY, FIELD, PICKUP, POOL, SHIP, WAVE, WIND } from './config.js';
import { range } from './random.js';

export const KIND_SLOOP = 0;
export const KIND_BRIG = 1;
export const KIND_BARREL = 0;
export const KIND_CHEST = 1;
export const KIND_SPLASH = 0;
export const KIND_SMOKE = 1;
export const KIND_SPARK = 2;
export const KIND_DEBRIS = 3;

export const EVENT_HIT = 1;
export const EVENT_SINK = 2;
export const EVENT_PICKUP = 4;
export const EVENT_OVER = 8;
export const EVENT_FIRE = 16;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** The smallest signed turn from `from` to `to`, in (-PI, PI]. */
function angleDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function createWorld(random) {
  const player = {
    x: 0, y: 0, heading: -Math.PI / 2, sail: 0.75, speed: 0,
    hull: SHIP.maxHull, crew: SHIP.startCrew, gold: 0, balls: SHIP.startBalls,
    reload: 0, invuln: 0, sinking: 0,
  };
  const wind = { base: 0, angle: 0, strength: WIND.strength };
  const aim = { x: 0, y: 0 };
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, kind: KIND_SLOOP, x: 0, y: 0, heading: 0, speed: 0, hull: 0, fireTimer: 0, phase: 0 });
  }
  const balls = [];
  for (let i = 0; i < POOL.balls; i += 1) {
    balls.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, fromPlayer: true, damage: 0, life: 0 });
  }
  const pickups = [];
  for (let i = 0; i < POOL.pickups; i += 1) {
    pickups.push({ active: false, kind: KIND_BARREL, x: 0, y: 0, bob: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) {
    particles.push({ active: false, kind: KIND_SPLASH, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4 });
  }
  // Three rocky islands, fixed for the whole game, placed off the centre lanes.
  const islands = [
    { x: 240, y: 180, r: 52 },
    { x: 1050, y: 620, r: 64 },
    { x: 980, y: 150, r: 44 },
  ];
  // Chart soundings: depth numbers printed on the sea, fixed per game.
  const decor = [];
  for (let i = 0; i < 14; i += 1) {
    decor.push({ x: 40 + random() * (FIELD.width - 80), y: 40 + random() * (FIELD.height - 80), text: String(8 + Math.floor(random() * 22)) });
  }
  const state = {
    player, wind, aim, enemies, balls, pickups, particles, islands, decor,
    score: 0, sunk: 0, wave: 1, elapsed: 0, spawnTimer: 0, pickupTimer: 0, over: false,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height - 120;
    player.heading = -Math.PI / 2;
    player.sail = 0.75;
    player.speed = 0;
    player.hull = SHIP.maxHull;
    player.crew = SHIP.startCrew;
    player.gold = 0;
    player.balls = SHIP.startBalls;
    player.reload = 0;
    player.invuln = 0;
    player.sinking = 0;
    wind.base = random() * TAU;
    wind.angle = wind.base;
    wind.strength = WIND.strength;
    aim.x = player.x;
    aim.y = player.y - CANNON.range;
    for (const e of enemies) e.active = false;
    for (const b of balls) b.active = false;
    for (const p of pickups) p.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.sunk = 0;
    state.wave = 1;
    state.elapsed = 0;
    state.spawnTimer = ENEMY.firstDelay;
    state.pickupTimer = 2;
    state.over = false;
    // Two enemy sails already on the horizon, so the sea never looks empty.
    spawnEnemy(true);
    spawnEnemy(true);
  }

  function freeEnemy() {
    for (let i = 0; i < enemies.length; i += 1) if (!enemies[i].active) return enemies[i];
    return null;
  }

  function freeBall() {
    for (let i = 0; i < balls.length; i += 1) if (!balls[i].active) return balls[i];
    return null;
  }

  function freePickup() {
    for (let i = 0; i < pickups.length; i += 1) if (!pickups[i].active) return pickups[i];
    return null;
  }

  function freeParticle() {
    for (let i = 0; i < particles.length; i += 1) if (!particles[i].active) return particles[i];
    return null;
  }

  function spawnParticle(kind, x, y, vx, vy, life, size) {
    const p = freeParticle();
    if (p === null) return;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
  }

  function burst(kind, x, y, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const v = speed * (0.4 + random() * 0.6);
      spawnParticle(kind, x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.6 + random() * 0.4), size);
    }
  }

  /** An enemy sails in from the horizon: a point on an edge, far from the player. */
  function spawnEnemy(far) {
    const e = freeEnemy();
    if (e === null) return;
    const edge = Math.floor(random() * 4);
    const m = 30;
    if (edge === 0) { e.x = random() * FIELD.width; e.y = m; }
    else if (edge === 1) { e.x = random() * FIELD.width; e.y = FIELD.height - m; }
    else if (edge === 2) { e.x = m; e.y = random() * FIELD.height; }
    else { e.x = FIELD.width - m; e.y = random() * FIELD.height; }
    if (far) {
      // Push a horizon spawn to the far side of the field from the player.
      if (dist2(e.x, e.y, player.x, player.y) < 500 * 500) {
        e.x = FIELD.width - e.x;
        e.y = FIELD.height - e.y;
      }
    }
    e.kind = random() < 0.7 ? KIND_SLOOP : KIND_BRIG;
    const spec = e.kind === KIND_SLOOP ? ENEMY.sloop : ENEMY.brig;
    e.heading = angleTo(e.x, e.y, player.x, player.y);
    e.speed = spec.speed;
    e.hull = spec.hull;
    e.fireTimer = range(random, 1.5, 3);
    e.phase = random() * TAU;
    e.active = true;
  }

  function spawnPickup() {
    const p = freePickup();
    if (p === null) return;
    for (let tries = 0; tries < 8; tries += 1) {
      p.x = 60 + random() * (FIELD.width - 120);
      p.y = 60 + random() * (FIELD.height - 120);
      let clear = dist2(p.x, p.y, player.x, player.y) > 120 * 120;
      for (const isl of islands) if (clear && dist2(p.x, p.y, isl.x, isl.y) < (isl.r + 40) * (isl.r + 40)) clear = false;
      if (clear) break;
    }
    p.kind = random() < 0.6 ? KIND_BARREL : KIND_CHEST;
    p.bob = random() * TAU;
    p.active = true;
  }

  function fireBall(fromX, fromY, targetX, targetY, fromPlayer, damage) {
    const b = freeBall();
    if (b === null) return false;
    const a = angleTo(fromX, fromY, targetX, targetY);
    b.active = true;
    b.x = fromX + Math.cos(a) * 30;
    b.y = fromY + Math.sin(a) * 30;
    b.vx = Math.cos(a) * CANNON.ballSpeed;
    b.vy = Math.sin(a) * CANNON.ballSpeed;
    b.fromPlayer = fromPlayer;
    b.damage = damage;
    b.life = CANNON.range / CANNON.ballSpeed + 0.15;
    return true;
  }

  function sinkEnemy(e) {
    e.active = false;
    const spec = e.kind === KIND_SLOOP ? ENEMY.sloop : ENEMY.brig;
    state.score += spec.score;
    state.sunk += 1;
    player.gold += 15 + Math.floor(random() * 11);
    burst(KIND_SMOKE, e.x, e.y, 10, 40, 1.6, 9);
    burst(KIND_DEBRIS, e.x, e.y, 8, 120, 1.1, 5);
    burst(KIND_SPLASH, e.x, e.y, 8, 90, 0.9, 6);
    state.wave = Math.min(WAVE.max, 1 + Math.floor(state.sunk / WAVE.sunkPerWave));
  }

  function damagePlayer(amount) {
    if (player.invuln > 0 || state.over) return 0;
    player.hull -= amount;
    player.crew = Math.max(0, player.crew - 1);
    player.invuln = SHIP.invulnerable;
    burst(KIND_SPARK, player.x, player.y, 6, 100, 0.5, 4);
    if (player.hull <= 0) {
      player.hull = 0;
      state.over = true;
      burst(KIND_SMOKE, player.x, player.y, 12, 50, 2, 10);
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function pushOutOfIslands(x, y, radius) {
    for (const isl of islands) {
      const d2 = dist2(x, y, isl.x, isl.y);
      const min = isl.r + radius;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        x += (x - isl.x) * push;
        y += (y - isl.y) * push;
      }
    }
    return { x, y };
  }

  /**
   * One fixed step. `input` is { turn, sail, aimX, aimY, fire } in field coordinates.
   * With `harmless` set (the title screen's backdrop) the sea lives but nothing shoots,
   * nothing is collected and nothing sinks.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    // The wind veers slowly, the same way every time for the same seed.
    wind.angle = wind.base + 0.12 * Math.sin(state.elapsed * 0.03);

    if (!state.over) {
      // --- the player's ship ---
      // `input.sail` is a target sail level (0..1); the crew raises or lowers toward it.
      const speedFrac = player.speed / SHIP.maxSpeed;
      player.heading += input.turn * SHIP.turnRate * (0.35 + 0.65 * speedFrac) * dt;
      const sailTarget = Math.min(1, Math.max(0, input.sail));
      const sailStep = 0.9 * dt;
      player.sail += Math.min(sailStep, Math.max(-sailStep, sailTarget - player.sail));
      const windAlong = 0.5 + 0.5 * Math.cos(player.heading - wind.angle);
      const windFactor = 0.45 + 0.55 * windAlong;
      const targetSpeed = SHIP.maxSpeed * player.sail * windFactor;
      const accel = SHIP.accel * dt;
      player.speed += Math.min(accel, Math.max(-accel, targetSpeed - player.speed));
      player.x += Math.cos(player.heading) * player.speed * dt;
      player.y += Math.sin(player.heading) * player.speed * dt;
      player.x = Math.min(FIELD.width - 30, Math.max(30, player.x));
      player.y = Math.min(FIELD.height - 30, Math.max(30, player.y));
      const fixed = pushOutOfIslands(player.x, player.y, SHIP.beam);
      player.x = fixed.x;
      player.y = fixed.y;
      if (player.reload > 0) player.reload -= dt;
      if (player.invuln > 0) player.invuln -= dt;
      aim.x = input.aimX;
      aim.y = input.aimY;

      if (!harmless && input.fire && player.balls > 0 && player.reload <= 0) {
        const bx = player.x + Math.cos(player.heading) * 34;
        const by = player.y + Math.sin(player.heading) * 34;
        if (fireBall(bx, by, aim.x, aim.y, true, CANNON.damage)) {
          player.balls -= 1;
          player.reload = CANNON.reload;
          events |= EVENT_FIRE;
        }
      }

      // --- spawning ---
      const activeEnemies = enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0);
      const maxEnemies = Math.min(ENEMY.maxAtOnce, 2 + Math.floor(state.wave / 2));
      state.spawnTimer -= dt;
      if (!harmless && state.spawnTimer <= 0 && activeEnemies < maxEnemies) {
        spawnEnemy(false);
        state.spawnTimer = Math.max(2.4, 5.5 - state.wave * 0.5);
      }
      const activePickups = pickups.reduce((n, p) => n + (p.active ? 1 : 0), 0);
      state.pickupTimer -= dt;
      if (state.pickupTimer <= 0 && activePickups < PICKUP.maxAtOnce) {
        spawnPickup();
        state.pickupTimer = PICKUP.interval;
      }

      // --- enemy ships ---
      for (const e of enemies) {
        if (!e.active) continue;
        const spec = e.kind === KIND_SLOOP ? ENEMY.sloop : ENEMY.brig;
        const dPlayer = Math.sqrt(dist2(e.x, e.y, player.x, player.y));
        const want = angleTo(e.x, e.y, player.x, player.y);
        let steer = angleDiff(e.heading, want);
        if (dPlayer < 170) steer = angleDiff(e.heading, want + Math.PI / 2);
        steer += 0.25 * Math.sin(state.elapsed * 0.7 + e.phase);
        const turn = Math.min(1.4 * dt, Math.max(-1.4 * dt, steer));
        e.heading += turn;
        const eSpeed = spec.speed + state.wave * 4;
        e.x += Math.cos(e.heading) * eSpeed * dt;
        e.y += Math.sin(e.heading) * eSpeed * dt;
        e.x = Math.min(FIELD.width - 30, Math.max(30, e.x));
        e.y = Math.min(FIELD.height - 30, Math.max(30, e.y));
        const ef = pushOutOfIslands(e.x, e.y, spec.radius);
        e.x = ef.x;
        e.y = ef.y;
        // Ramming: hulls meeting at speed hurt both sides.
        if (dPlayer < 52 && player.invuln === 0) {
          e.hull -= 20;
          events |= damagePlayer(ENEMY.ramDamage);
          const push = angleTo(player.x, player.y, e.x, e.y);
          e.x += Math.cos(push) * 30;
          e.y += Math.sin(push) * 30;
          if (e.hull <= 0) {
            sinkEnemy(e);
            events |= EVENT_SINK;
          }
        }
        if (harmless) continue;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dPlayer < spec.range) {
          const lead = (dPlayer / CANNON.ballSpeed) * 0.8;
          const tx = player.x + Math.cos(player.heading) * player.speed * lead + range(random, -36, 36);
          const ty = player.y + Math.sin(player.heading) * player.speed * lead + range(random, -36, 36);
          fireBall(e.x, e.y, tx, ty, false, spec.damage);
          e.fireTimer = Math.max(1.8, spec.fireInterval - state.wave * 0.08) + random() * 0.6;
        }
      }

      // --- cannonballs ---
      for (const b of balls) {
        if (!b.active) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0 || b.x < 0 || b.x > FIELD.width || b.y < 0 || b.y > FIELD.height) {
          b.active = false;
          if (b.life <= 0) spawnParticle(KIND_SPLASH, b.x, b.y, 0, 0, 0.5, 7);
          continue;
        }
        if (b.fromPlayer) {
          for (const e of enemies) {
            if (!e.active) continue;
            const spec = e.kind === KIND_SLOOP ? ENEMY.sloop : ENEMY.brig;
            if (dist2(b.x, b.y, e.x, e.y) < (spec.radius + 6) * (spec.radius + 6)) {
              b.active = false;
              e.hull -= b.damage;
              burst(KIND_SPARK, b.x, b.y, 5, 90, 0.4, 4);
              if (e.hull <= 0) {
                sinkEnemy(e);
                events |= EVENT_SINK;
              }
              break;
            }
          }
        } else if (dist2(b.x, b.y, player.x, player.y) < 30 * 30) {
          b.active = false;
          events |= damagePlayer(b.damage);
        }
      }

      // --- pickups ---
      for (const p of pickups) {
        if (!p.active) continue;
        p.bob += dt;
        p.x += Math.cos(wind.angle) * 6 * dt;
        p.y += Math.sin(wind.angle) * 6 * dt;
        if (harmless) continue;
        if (dist2(p.x, p.y, player.x, player.y) < 44 * 44) {
          p.active = false;
          if (p.kind === KIND_BARREL) {
            player.balls = Math.min(SHIP.maxBalls, player.balls + PICKUP.barrelBalls);
            player.hull = Math.min(SHIP.maxHull, player.hull + PICKUP.barrelHull);
            state.score += PICKUP.barrelPoints;
          } else {
            player.gold += PICKUP.chestGold;
            state.score += PICKUP.chestPoints;
          }
          events |= EVENT_PICKUP;
        }
      }
    } else {
      // The wreck goes down slowly while the sea carries on.
      player.sinking = Math.min(1, player.sinking + dt * 0.5);
      if (random() < 0.1) {
        spawnParticle(KIND_SMOKE, player.x + range(random, -20, 20), player.y + range(random, -14, 14), 0, -12, 1.4, 8);
      }
    }

    // --- particles always age ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === KIND_SMOKE) p.vy -= 6 * dt;
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
