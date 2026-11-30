// Keyboard and pointer input. Held keys give a steering direction and a sail change; one-shot
// presses (start or restart, pause, fire) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. The mouse position is
// kept in window pixels and turned into field coordinates by the renderer.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FIRE = 4;

const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const SAIL_UP = new Set(['ArrowUp', 'KeyW']);
const SAIL_DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const FIRE = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let sailUp = false;
  let sailDown = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  window.addEventListener('keydown', (event) => {
    if (TURN_LEFT.has(event.code)) left = true;
    else if (TURN_RIGHT.has(event.code)) right = true;
    else if (SAIL_UP.has(event.code)) sailUp = true;
    else if (SAIL_DOWN.has(event.code)) sailDown = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (FIRE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_FIRE;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (TURN_LEFT.has(event.code)) left = false;
    else if (TURN_RIGHT.has(event.code)) right = false;
    else if (SAIL_UP.has(event.code)) sailUp = false;
    else if (SAIL_DOWN.has(event.code)) sailDown = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    sailUp = false;
    sailDown = false;
  });
  target.addEventListener('pointermove', (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    mouseSeen = true;
  });
  target.addEventListener('pointerdown', (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    mouseSeen = true;
    actions |= ACTION_FIRE;
  });

  return {
    /** -1 for port, 1 for starboard, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** -1 to lower sail, 1 to raise sail, 0 for neither or both. */
    sail() {
      return (sailUp ? 1 : 0) - (sailDown ? 1 : 0);
    },
    /** The mouse position in window pixels, or null before the mouse has moved. */
    mouse() {
      return mouseSeen ? { x: mouseX, y: mouseY } : null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
