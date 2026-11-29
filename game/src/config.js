// Ember Fist: every number the game runs on. Two fighters, two stages, one fixed step.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const GROUND_Y = 612;
export const ARENA = { left: 90, right: 1190 };
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

// Attack heights: high whiffs a croucher, low whiffs a jumper, mid hits both on the ground.
export const HEIGHT_HIGH = 'high';
export const HEIGHT_MID = 'mid';
export const HEIGHT_LOW = 'low';

// A move: how far it reaches, how hard it hits, how long it takes to come out and to recover.
function move(reach, damage, startup, active, recovery, height, launch, knockback, hitStop) {
  return { reach, damage, startup, active, recovery, height, launch, knockback, hitStop };
}

export const FIGHTERS = {
  kira: {
    id: 'kira',
    name: 'KIRA',
    title: 'The Ember Striker',
    colour: '#e8442e',
    dark: '#8f1f12',
    accent: '#ffb347',
    skin: '#f2c79b',
    cloth: '#c22a1a',
    speed: 330,
    jumpSpeed: 980,
    width: 64,
    height: 168,
    crouchHeight: 108,
    health: 100,
    moves: {
      light: move(78, 4, 4, 3, 9, HEIGHT_MID, 0, 60, 4),
      heavy: move(104, 8, 10, 4, 17, HEIGHT_HIGH, 0, 170, 7),
      special: move(88, 11, 14, 4, 26, HEIGHT_MID, 1, 220, 10),
    },
  },
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'The Boulder Grappler',
    colour: '#2e8f8a',
    dark: '#14524e',
    accent: '#ffd166',
    skin: '#d9a06b',
    cloth: '#1f6f6a',
    speed: 250,
    jumpSpeed: 900,
    width: 92,
    height: 196,
    crouchHeight: 126,
    health: 100,
    moves: {
      light: move(84, 5, 6, 3, 12, HEIGHT_MID, 0, 80, 4),
      heavy: move(118, 10, 13, 5, 23, HEIGHT_LOW, 0, 260, 8),
      special: move(96, 13, 16, 5, 30, HEIGHT_MID, 1, 300, 11),
    },
  },
};

export const STAGES = {
  rooftop: {
    id: 'rooftop',
    name: 'SUNSET ROOFTOP',
    skyTop: '#2b1e4f',
    skyMid: '#c94b4b',
    skyLow: '#f2a65a',
    sun: '#ffd166',
    sunX: 881,
    sunY: 380,
    far: '#6b3a5e',
    near: '#3a2140',
    roof: '#4a2f35',
    roofTop: '#6b4536',
    accent: '#ffb347',
  },
  market: {
    id: 'market',
    name: 'NIGHT MARKET',
    skyTop: '#0d1530',
    skyMid: '#1d2a52',
    skyLow: '#3a2a6b',
    sun: '#f4e3c2',
    sunX: 881,
    sunY: 340,
    far: '#232a4d',
    near: '#141a33',
    roof: '#2c2438',
    roofTop: '#4a3a5e',
    accent: '#ff5d8f',
  },
};

// Keyboard: P1 on WASD + F/G/H, P2 on arrows + K/L/;. P pauses, M mutes, R restarts a finished match.
export const KEYS = {
  p1: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', light: 'KeyF', heavy: 'KeyG', special: 'KeyH' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', light: 'KeyK', heavy: 'KeyL', special: 'Semicolon' },
  pause: 'KeyP',
  mute: 'KeyM',
  restart: 'KeyR',
  confirm: 'Enter',
};
