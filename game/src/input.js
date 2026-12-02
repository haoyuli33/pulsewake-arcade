// Keyboard and mouse input. Keys steer, Space / Shift / click fires the pulse dash,
// Enter / click confirms, P pauses, M mutes. A held mouse also steers toward the pointer.
//
// The world never reads keys directly: each frame main.js asks for a plain steering
// object { sx, sy, dash } plus the edge-triggered actions below, which is also what the
// screenshot autopilot hands the world, so staged frames run the real rules.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const STEER_KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(canvas) {
  const down = new Set();
  const pointer = { x: 0, y: 0, held: false, inside: false };
  let actions = 0;
  let dashQueued = false;

  function press(code) {
    if (code === 'Enter' || code === 'NumpadEnter') actions |= ACTION_CONFIRM;
    else if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    else if (code === 'KeyM') actions |= ACTION_MUTE;
    else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') dashQueued = true;
  }

  function keyDown(event) {
    if (event.repeat) return;
    if (STEER_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    down.add(event.code);
    press(event.code);
  }

  function keyUp(event) {
    down.delete(event.code);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function pointerDown(event) {
    const p = pointerPosition(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.held = true;
    pointer.inside = true;
    dashQueued = true;
    actions |= ACTION_CONFIRM;
  }

  function pointerMove(event) {
    const p = pointerPosition(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  }

  function pointerUp() {
    pointer.held = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointermove', pointerMove);
  window.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Steering for this frame, in canvas pixels: keys first, else a held pointer.
  // Returns the vector and the canvas size so the caller can scale it into the arena.
  function steering() {
    let x = 0;
    let y = 0;
    for (const code of down) {
      const d = STEER_KEYS[code];
      if (d) {
        x += d[0];
        y += d[1];
      }
    }
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len, pointer: false };
    }
    if (pointer.held && pointer.inside) {
      const rect = canvas.getBoundingClientRect();
      return { x: pointer.x, y: pointer.y, pointer: true, width: rect.width, height: rect.height };
    }
    return { x: 0, y: 0, pointer: false };
  }

  return {
    steering,
    takeDash() {
      const queued = dashQueued;
      dashQueued = false;
      return queued;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
