// Ember Fist: keyboard (and click) input. Two players share one keyboard; the title screen
// also takes a click. Actions are edge-triggered bits the main loop consumes each frame.
import { KEYS } from './config.js';
import { blankInput } from './world.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const held = new Set();
  const pressedActions = { value: 0 };
  let clicked = false;

  function keyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === KEYS.confirm || event.code === 'Space') pressedActions.value |= ACTION_CONFIRM;
    if (event.code === KEYS.pause || event.code === 'Escape') pressedActions.value |= ACTION_PAUSE;
    if (event.code === KEYS.restart) pressedActions.value |= ACTION_RESTART;
    if (event.code === KEYS.mute) pressedActions.value |= ACTION_MUTE;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  }

  function keyUp(event) {
    held.delete(event.code);
  }

  function pointerDown() {
    clicked = true;
    pressedActions.value |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', pointerDown);

  function readPlayer(map) {
    const input = blankInput();
    input.left = held.has(map.left);
    input.right = held.has(map.right);
    input.up = held.has(map.up);
    input.down = held.has(map.down);
    input.light = held.has(map.light);
    input.heavy = held.has(map.heavy);
    input.special = held.has(map.special);
    return input;
  }

  return {
    player1() {
      return readPlayer(KEYS.p1);
    },
    player2() {
      return readPlayer(KEYS.p2);
    },
    takeActions() {
      const actions = pressedActions.value;
      pressedActions.value = 0;
      const wasClicked = clicked;
      clicked = false;
      return { actions, clicked: wasClicked };
    },
  };
}
