// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over. The cannons aim where the
// mouse points; the gold arc on the water shows their reach.
//
// ?seed=N fixes the wind, the spawns and the drift. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, CANNON, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FIRE, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_SINK } from './world.js';
import { ACTION_CONFIRM, ACTION_FIRE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { soundCannon, soundHit, soundPickup, soundSink, unlockSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let aim = { x: world.state.player.x, y: world.state.player.y - CANNON.range };
  let sailTarget = 0.75;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Sink the enemy ships.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Shipwrecked. Score ${world.state.score}. Best ${best}.`);
  }

  function playSounds(events) {
    if (events & EVENT_FIRE) soundCannon();
    if (events & EVENT_HIT) soundHit();
    if (events & EVENT_SINK) soundSink();
    if (events & EVENT_PICKUP) soundPickup();
    if (events & EVENT_OVER) soundSink();
  }

  /** The title screen's backdrop: the ship holds station below the panel, under half sail. */
  function titleInput() {
    const state = world.state;
    let enemy = null;
    let bestD = Infinity;
    for (const e of state.enemies) {
      if (!e.active) continue;
      const dx = e.x - state.player.x;
      const dy = e.y - state.player.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        enemy = e;
      }
    }
    if (enemy) {
      state.aim.x = enemy.x;
      state.aim.y = enemy.y;
    }
    // Hold station near the bottom-centre anchor, so the ship stays below the title panel.
    const ax = FIELD.width / 2 - state.player.x;
    const ay = FIELD.height - 120 - state.player.y;
    let turn = Math.sin(state.elapsed * 0.15) * 0.5;
    if (Math.hypot(ax, ay) > 80) {
      const want = Math.atan2(ay, ax);
      let diff = (want - state.player.heading) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      turn = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
    }
    return { turn, sail: 0.5, aimX: state.aim.x, aimY: state.aim.y, fire: false };
  }

  function clickedButton() {
    const mouse = input.mouse();
    const rect = renderer.button();
    if (!mouse || !rect) return false;
    const p = renderer.toField(mouse.x, mouse.y);
    return p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions) unlockSound();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return actions;
    }
    if (actions & ACTION_FIRE && (screen === SCREEN_TITLE || screen === SCREEN_OVER) && clickedButton()) {
      startGame();
      return actions;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, titleInput(), true);
      return;
    }
    const mouse = input.mouse();
    if (mouse) aim = renderer.toField(mouse.x, mouse.y);
    else {
      aim.x = world.state.player.x + Math.cos(world.state.player.heading) * CANNON.range;
      aim.y = world.state.player.y + Math.sin(world.state.player.heading) * CANNON.range;
    }
    const fire = step.fireFlag;
    sailTarget = Math.min(1, Math.max(0, sailTarget + input.sail() * 0.9 * STEP));
    const events = world.step(STEP, {
      turn: input.turn(),
      sail: sailTarget,
      aimX: aim.x,
      aimY: aim.y,
      fire,
    }, false);
    step.fireFlag = false;
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(`Hit. Hull ${world.state.player.hull}.`);
    else if (events & EVENT_SINK) announce(`Enemy sunk. Score ${world.state.score}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // A fire press counts for the first step of this frame only.
      step.fireFlag = Boolean(actions & ACTION_FIRE);
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting ships close unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Black Sail. Press Enter or click Set Sail to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
