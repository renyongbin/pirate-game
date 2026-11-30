// Drawing only: the world's state and the current screen in, pixels out. The 1280x800
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The sea is a chart: a grid, soundings, a compass rose and a dotted route. The ships
// are drawn from above with their sails up; the gold arc on the water is the cannon's reach.
// Nothing here reads the clock or rolls dice: the waves move with the world's own elapsed
// time, so the same seed always paints the same frame.
import { CANNON, FIELD, FONT, PALETTE, SHIP } from './config.js';
import { KIND_BARREL, KIND_DEBRIS, KIND_SMOKE, KIND_SPARK, KIND_SPLASH } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { x: 12, y: 12, width: 220, height: 300, row: 26 };
const COMPASS = { x: 1196, y: 84, r: 46 };
const WAVE_COUNT = 26;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

const WIND_NAMES = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];

function windName(angle) {
  const idx = Math.round(((angle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
  return WIND_NAMES[idx];
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const hullLabel = cachedLabel('Hull ');
  const crewLabel = cachedLabel('Crew ');
  const goldLabel = cachedLabel('Gold ');
  const ballsLabel = cachedLabel('Balls ');
  const scoreLabel = cachedLabel('Score ');
  const waveLabel = cachedLabel('Wave ');
  const sailLabel = cachedLabel('Sail ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = size + (bold ? 'b' : '');
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSea(state) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.seaShallow);
    grad.addColorStop(1, PALETTE.seaDeep);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Chart grid.
    context.strokeStyle = PALETTE.chartLine;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) {
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
    }
    for (let y = 80; y < FIELD.height; y += 80) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();

    // A dotted shipping route across the chart.
    context.strokeStyle = PALETTE.chartText;
    context.setLineDash([3, 9]);
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(60, 700);
    context.bezierCurveTo(380, 560, 760, 300, 1220, 130);
    context.stroke();
    context.setLineDash([]);

    // Depth soundings.
    context.font = `13px ${FONT}`;
    context.fillStyle = PALETTE.chartText;
    context.textAlign = 'left';
    for (const d of state.decor) context.fillText(d.text, d.x, d.y);

    // Compass rose, top right.
    context.save();
    context.translate(COMPASS.x, COMPASS.y);
    context.strokeStyle = PALETTE.chartText;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, COMPASS.r, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(0, 0, COMPASS.r - 10, 0, Math.PI * 2);
    context.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const len = i % 2 === 0 ? COMPASS.r - 2 : COMPASS.r - 16;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      context.stroke();
    }
    context.restore();
    text('N', COMPASS.x, COMPASS.y - COMPASS.r - 8, 15, PALETTE.chartText, 'center');

    // Wavelets, marching with the world's own clock.
    context.strokeStyle = PALETTE.foam;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < WAVE_COUNT; i += 1) {
      const wx = (i * 97 + 60) % FIELD.width;
      const wy = (i * 173 + 90) % FIELD.height;
      const bob = Math.sin(state.elapsed * 1.2 + i * 1.7) * 3;
      context.moveTo(wx - 14, wy + bob);
      context.quadraticCurveTo(wx, wy - 6 + bob, wx + 14, wy + bob);
    }
    context.stroke();
  }

  function drawIslands(state) {
    for (const isl of state.islands) {
      context.fillStyle = PALETTE.islandSand;
      context.beginPath();
      context.arc(isl.x, isl.y, isl.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.islandRock;
      context.beginPath();
      context.arc(isl.x - isl.r * 0.2, isl.y - isl.r * 0.15, isl.r * 0.62, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.islandPalm;
      context.beginPath();
      context.arc(isl.x + isl.r * 0.3, isl.y + isl.r * 0.25, isl.r * 0.2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (!p.active) continue;
      const bob = Math.sin(p.bob) * 2;
      if (p.kind === KIND_BARREL) {
        context.fillStyle = PALETTE.barrel;
        context.beginPath();
        context.arc(p.x, p.y + bob, 13, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.hullDark;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y + bob, 13, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(p.x - 13, p.y + bob - 4);
        context.lineTo(p.x + 13, p.y + bob - 4);
        context.moveTo(p.x - 13, p.y + bob + 4);
        context.lineTo(p.x + 13, p.y + bob + 4);
        context.stroke();
      } else {
        context.fillStyle = PALETTE.gold;
        context.fillRect(p.x - 14, p.y + bob - 10, 28, 20);
        context.fillStyle = PALETTE.hullDark;
        context.fillRect(p.x - 14, p.y + bob - 10, 28, 5);
        context.fillStyle = '#fff3c4';
        context.fillRect(p.x - 2, p.y + bob - 3, 4, 6);
      }
    }
  }

  function drawBalls(state) {
    for (const b of state.balls) {
      if (!b.active) continue;
      context.fillStyle = '#111';
      context.beginPath();
      context.arc(b.x, b.y, 5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.6)';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const frac = p.life / p.maxLife;
      if (p.kind === KIND_SPLASH) {
        context.strokeStyle = `rgba(220, 240, 248, ${0.7 * frac})`;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, p.size + (1 - frac) * 14, 0, Math.PI * 2);
        context.stroke();
      } else if (p.kind === KIND_SMOKE) {
        context.fillStyle = `rgba(120, 120, 120, ${0.5 * frac})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size + (1 - frac) * 10, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === KIND_SPARK) {
        context.fillStyle = `rgba(242, 201, 76, ${frac})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * frac + 1, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === KIND_DEBRIS) {
        context.fillStyle = `rgba(107, 74, 47, ${frac})`;
        context.fillRect(p.x - 3, p.y - 3, 6, 6);
      }
    }
  }

  function drawShip(x, y, heading, scale, sailColor, flagColor, sinking, blink) {
    context.save();
    context.translate(x, y);
    context.rotate(heading + sinking * 0.6);
    context.scale(scale, scale);
    if (sinking > 0) context.globalAlpha = Math.max(0, 1 - sinking * 0.55);
    // Wake foam behind the stern.
    context.fillStyle = 'rgba(220, 240, 248, 0.5)';
    context.beginPath();
    context.ellipse(-42, 0, 22, 10, 0, 0, Math.PI * 2);
    context.fill();
    // Hull: a pointed bow and a square stern.
    context.fillStyle = PALETTE.hull;
    context.beginPath();
    context.moveTo(34, 0);
    context.quadraticCurveTo(20, -13, -26, -12);
    context.quadraticCurveTo(-36, 0, -26, 12);
    context.quadraticCurveTo(20, 13, 34, 0);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.hullDark;
    context.lineWidth = 2;
    context.stroke();
    // Deck planks.
    context.strokeStyle = 'rgba(74, 50, 32, 0.7)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-20, -7);
    context.lineTo(24, -7);
    context.moveTo(-20, 7);
    context.lineTo(24, 7);
    context.stroke();
    // The sail, billowing across the deck.
    if (blink) {
      context.fillStyle = sailColor;
      context.beginPath();
      context.moveTo(-12, -17);
      context.quadraticCurveTo(0, -24, 14, -16);
      context.lineTo(12, 16);
      context.quadraticCurveTo(0, 22, -14, 15);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 1;
      context.stroke();
    }
    // Mast and flag at the stern.
    context.strokeStyle = PALETTE.hullDark;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-30, 0);
    context.lineTo(-30, -16);
    context.stroke();
    context.fillStyle = flagColor;
    context.beginPath();
    context.moveTo(-30, -16);
    context.lineTo(-16, -12);
    context.lineTo(-30, -8);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawShips(state) {
    for (const e of state.enemies) {
      if (!e.active) continue;
      drawShip(e.x, e.y, e.heading, e.kind === 1 ? 1.12 : 0.92, PALETTE.sailEnemy, PALETTE.flagEnemy, 0, true);
    }
    const p = state.player;
    drawShip(p.x, p.y, p.heading, 1, PALETTE.sailPlayer, PALETTE.flagPlayer, p.sinking, true);
    // A pale ring while the hull is briefly untouchable after a hit: the ship itself never blinks out.
    if (p.invuln > 0 && p.sinking === 0) {
      context.strokeStyle = 'rgba(238, 241, 245, 0.6)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 46, 0, Math.PI * 2);
      context.stroke();
    }
  }

  /** The cannon's reach, drawn on the water: a dashed arc and a dotted aim line. */
  function drawArc(state) {
    const p = state.player;
    if (state.over && p.sinking > 0.4) return;
    const dx = state.aim.x - p.x;
    const dy = state.aim.y - p.y;
    const bearing = Math.atan2(dy, dx);
    const dist = Math.min(CANNON.range, Math.hypot(dx, dy));
    const tx = p.x + Math.cos(bearing) * dist;
    const ty = p.y + Math.sin(bearing) * dist;
    // The faint full reach, then the dashed arc across the aim.
    context.strokeStyle = PALETTE.arcFaint;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(p.x, p.y, CANNON.range, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.arc;
    context.lineWidth = 3;
    context.setLineDash([12, 9]);
    context.beginPath();
    context.arc(p.x, p.y, CANNON.range, bearing - 0.55, bearing + 0.55);
    context.stroke();
    context.setLineDash([2, 9]);
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(p.x + Math.cos(p.heading) * 34, p.y + Math.sin(p.heading) * 34);
    context.lineTo(tx, ty);
    context.stroke();
    context.setLineDash([]);
    // Reticle at the aim point.
    context.strokeStyle = PALETTE.arc;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(tx, ty, 11, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(tx - 17, ty);
    context.lineTo(tx - 6, ty);
    context.moveTo(tx + 6, ty);
    context.lineTo(tx + 17, ty);
    context.moveTo(tx, ty - 17);
    context.lineTo(tx, ty - 6);
    context.moveTo(tx, ty + 6);
    context.lineTo(tx, ty + 17);
    context.stroke();
  }

  function drawCrewPanel(state) {
    const p = state.player;
    context.fillStyle = PALETTE.panel;
    context.fillRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height);
    let y = PANEL.y + 30;
    text('BLACK SAIL', PANEL.x + 16, y, 22, PALETTE.gold, 'left', true);
    y += 34;
    text('HULL', PANEL.x + 16, y, 16, PALETTE.muted, 'left');
    context.fillStyle = '#222';
    context.fillRect(PANEL.x + 70, y - 13, 76, 16);
    context.fillStyle = p.hull > 30 ? PALETTE.hullBar : PALETTE.hullBarLow;
    context.fillRect(PANEL.x + 70, y - 13, 76 * (p.hull / SHIP.maxHull), 16);
    text(hullLabel(p.hull), PANEL.x + PANEL.width - 16, y, 15, PALETTE.text, 'right');
    y += PANEL.row;
    text(crewLabel(p.crew), PANEL.x + 16, y, 18, PALETTE.text, 'left');
    y += PANEL.row;
    text(goldLabel(p.gold), PANEL.x + 16, y, 18, PALETTE.gold, 'left');
    y += PANEL.row;
    text(ballsLabel(p.balls), PANEL.x + 16, y, 18, PALETTE.text, 'left');
    y += PANEL.row;
    text(scoreLabel(state.score), PANEL.x + 16, y, 18, PALETTE.text, 'left');
    y += PANEL.row;
    text(waveLabel(state.wave), PANEL.x + 16, y, 18, PALETTE.text, 'left');
    y += PANEL.row;
    text(sailLabel(Math.round(p.sail * 100) + '%'), PANEL.x + 16, y, 18, PALETTE.text, 'left');
    y += PANEL.row + 6;
    // Wind compass: an arrow pointing where the wind blows to.
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(PANEL.x + 32, y - 6, 15, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.arc;
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(PANEL.x + 32, y - 6);
    context.lineTo(PANEL.x + 32 + Math.cos(state.wind.angle) * 13, y - 6 + Math.sin(state.wind.angle) * 13);
    context.stroke();
    text(`Wind ${windName(state.wind.angle)}`, PANEL.x + 56, y, 18, PALETTE.muted, 'left');
  }

  function drawHint() {
    text('W A S D sail  ·  Mouse aim  ·  Click / Space fire  ·  P pause', FIELD.width / 2, FIELD.height - 24, 15, PALETTE.muted, 'center');
  }

  function drawButton(rect, label) {
    context.fillStyle = PALETTE.gold;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
    context.strokeStyle = PALETTE.hullDark;
    context.lineWidth = 2;
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);
    text(label, rect.x + rect.width / 2, rect.y + 41, 26, '#241a10', 'center', true);
  }

  /** A panel with a title, lines of text, a prompt and a button, at `px`. The button's
   * rectangle is remembered so the main loop can test clicks against it. */
  let buttonRect = null;
  function drawPanel(px, title, lines, prompt, buttonLabel) {
    const width = 560;
    const height = 272 + lines.length * 32;
    const x = px;
    const y = (FIELD.height - height) / 2 - 20;
    const cx = x + width / 2;
    context.fillStyle = 'rgba(6, 14, 20, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, cx, y + 72, 52, PALETTE.gold, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], cx, y + 128 + i * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, cx, y + 128 + lines.length * 32 + 18, 20, PALETTE.text, 'center');
    if (buttonLabel) {
      buttonRect = { x: cx - 150, y: y + 128 + lines.length * 32 + 52, width: 300, height: 64 };
      drawButton(buttonRect, buttonLabel);
    } else {
      buttonRect = null;
    }
  }

  /** Paint one frame: the sea, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSea(state);
    drawIslands(state);
    drawPickups(state);
    drawBalls(state);
    drawParticles(state);
    drawShips(state);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_OVER) drawArc(state);
    drawCrewPanel(state);
    if (screen === SCREEN_TITLE) {
      drawPanel((FIELD.width - 560) / 2, 'BLACK SAIL', [
        'A pirate sea battle on a charted sea.',
        'Sail with W A S D — the wind is your friend.',
        'Aim with the mouse: the gold arc is your cannon’s reach.',
        'Sink enemy ships. Gather barrels and chests. Mind the rocks.',
        best > 0 ? bestLabel(best) : '',
      ], 'Click SET SAIL or press Enter', 'SET SAIL');
      return;
    }
    drawHint();
    if (screen === SCREEN_PAUSED) {
      drawPanel((FIELD.width - 560) / 2, 'Paused', ['The sea will wait for you.'], 'Press P to resume', null);
    } else if (screen === SCREEN_OVER) {
      // Put the wreck's panel on the far side of the wreck, so the wreck stays in frame.
      const px = state.player.x < FIELD.width / 2 ? FIELD.width - 560 - 60 : 60;
      drawPanel(px, 'SHIPWRECKED!', [finalLabel(state.score), bestLabel(best)], 'Click SAIL AGAIN or press Enter', 'SAIL AGAIN');
    }
  }

  /** Window pixels to field coordinates, for the mouse aim. */
  function toField(clientX, clientY) {
    return { x: (clientX - view.x) / view.scale, y: (clientY - view.y) / view.scale };
  }

  /** The button rectangle from the last panel drawn, or null when none was drawn. */
  function button() {
    return buttonRect;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField, button };
}
