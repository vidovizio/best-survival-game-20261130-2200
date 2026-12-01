// Keyboard, mouse, and touch input.
// Held keys give movement direction; one-shot presses are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost
// and never counted twice.

import { ACTION } from './config.js';

const KEY_LEFT = new Set(['ArrowLeft', 'KeyA']);
const KEY_RIGHT = new Set(['ArrowRight', 'KeyD']);
const KEY_UP = new Set(['ArrowUp', 'KeyW']);
const KEY_DOWN = new Set(['ArrowDown', 'KeyS']);
const KEY_CONFIRM = new Set(['Space', 'Enter']);
const KEY_PAUSE = new Set(['KeyP', 'Escape']);
const KEY_GATHER = new Set(['KeyE']);
const KEY_BUILD = new Set(['KeyB']);
const KEY_COOK = new Set(['KeyC']);
const KEY_SWING = new Set(['Space']);
const KEY_EAT = new Set(['KeyF']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let canvasRect = canvas.getBoundingClientRect();

  function updateRect() {
    canvasRect = canvas.getBoundingClientRect();
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (KEY_LEFT.has(code)) left = true;
    else if (KEY_RIGHT.has(code)) right = true;
    else if (KEY_UP.has(code)) up = true;
    else if (KEY_DOWN.has(code)) down = true;
    else if (KEY_CONFIRM.has(code)) {
      if (!event.repeat) actions |= ACTION.CONFIRM;
      if (!event.repeat) actions |= ACTION.SWING;
    } else if (KEY_PAUSE.has(code)) {
      if (!event.repeat) actions |= ACTION.PAUSE;
    } else if (KEY_GATHER.has(code)) {
      if (!event.repeat) actions |= ACTION.GATHER;
    } else if (KEY_BUILD.has(code)) {
      if (!event.repeat) actions |= ACTION.BUILD;
    } else if (KEY_COOK.has(code)) {
      if (!event.repeat) actions |= ACTION.COOK;
    } else if (KEY_EAT.has(code)) {
      if (!event.repeat) actions |= ACTION.EAT;
    } else if (KEY_SWING.has(code)) {
      if (!event.repeat) actions |= ACTION.SWING;
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const code = event.code;
    if (KEY_LEFT.has(code)) left = false;
    else if (KEY_RIGHT.has(code)) right = false;
    else if (KEY_UP.has(code)) up = false;
    else if (KEY_DOWN.has(code)) down = false;
  });

  window.addEventListener('blur', () => {
    left = right = up = down = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    mouseX = event.clientX - canvasRect.left;
    mouseY = event.clientY - canvasRect.top;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      mouseDown = true;
      actions |= ACTION.SWING;
    }
    event.preventDefault();
  });

  canvas.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouseDown = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    if (touch) {
      mouseX = touch.clientX - canvasRect.left;
      mouseY = touch.clientY - canvasRect.top;
      mouseDown = true;
      actions |= ACTION.SWING;
    }
    event.preventDefault();
  }, { passive: false });

  canvas.addEventListener('touchmove', (event) => {
    const touch = event.touches[0];
    if (touch) {
      mouseX = touch.clientX - canvasRect.left;
      mouseY = touch.clientY - canvasRect.top;
    }
    event.preventDefault();
  }, { passive: false });

  canvas.addEventListener('touchend', () => {
    mouseDown = false;
  });

  window.addEventListener('resize', updateRect);

  return {
    /** Returns { x, y } where -1, 0, 1 for each axis. */
    direction() {
      return {
        x: (right ? 1 : 0) - (left ? 1 : 0),
        y: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    /** Mouse position in canvas CSS pixels. */
    mousePosition() {
      return { x: mouseX, y: mouseY };
    },
    /** Whether mouse button is held. */
    isMouseDown() {
      return mouseDown;
    },
    /** One-shot presses since last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}