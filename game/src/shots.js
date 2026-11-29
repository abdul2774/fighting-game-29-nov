// Ember Fist: the screenshot scenes behind ?shot=clash|special|winner|cpu. Each one plays the
// real rules forward from a fresh world for a fixed script, steered by scripted or CPU inputs,
// and freezes at the dramatic frame — so the picture is what a real fight looks like, and the
// same seed always gives the same frame.
import { GROUND_Y, STAGES } from './config.js';
import { EVENT_HIT, EVENT_KO, cpuInput, blankInput } from './world.js';
import { SCREEN_PLAY } from './render.js';

const INTRO_STEPS = 80;

// Step the world `count` times with the given input functions; return the OR of all events.
function advance(world, count, in1, in2) {
  let events = 0;
  for (let i = 0; i < count; i += 1) {
    events |= world.step(1 / 60, in1(), in2());
  }
  return events;
}

function toward(me, foe) {
  const input = blankInput();
  if (foe.x > me.x) input.right = true;
  else input.left = true;
  return input;
}

function press(key) {
  const input = blankInput();
  input[key] = true;
  return input;
}

// Walk both fighters together until they are `gap` apart, then stop.
function closeDistance(world) {
  const [a, b] = world.state.fighters;
  for (let i = 0; i < 240; i += 1) {
    if (Math.abs(a.x - b.x) <= 130) return;
    world.step(1 / 60, toward(a, b), toward(b, a));
  }
}

function neutral(f) {
  return f.state === 'idle' || f.state === 'walk' || f.state === 'block' || f.state === 'crouch';
}

// Press `key` for fighter `idx` once that fighter is neutral, then step until the hit lands.
// A press on a busy frame is swallowed, so retry a few times. Returns true when a hit landed.
function landHit(world, idx, key) {
  const me = world.state.fighters[idx];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    for (let i = 0; i < 90; i += 1) {
      if (neutral(me)) break;
      world.step(1 / 60, blankInput, blankInput);
    }
    if (!neutral(me)) return false;
    const in1 = idx === 0 ? press(key) : blankInput();
    const in2 = idx === 1 ? press(key) : blankInput();
    world.step(1 / 60, in1, in2);
    for (let i = 0; i < 60; i += 1) {
      const events = world.step(1 / 60, blankInput, blankInput);
      if (events & EVENT_HIT) return true;
    }
  }
  return false;
}

// The cover: a real mid-fight exchange. Both fighters trade under CPU control for a while,
// then Kira walks in and lands her heavy roundhouse — frozen on the hit, sparks flying.
// v2 frames it closer (cover camera 2.4x): the fighters fill the frame and the empty sky
// shrinks to a sliver under the HUD, and the hit is caught a few frames in, with the spark
// burst spread and the roundhouse still extended.
function stageClash(world) {
  advance(world, INTRO_STEPS, blankInput, blankInput);
  const [a, b] = world.state.fighters;
  const rnd = world.state.random;
  for (let i = 0; i < 260; i += 1) {
    if (world.state.phase !== 'fight') break;
    world.step(1 / 60, cpuInput(world, a, b, rnd), cpuInput(world, b, a, rnd));
  }
  if (world.state.phase !== 'fight') {
    world.reset();
    advance(world, INTRO_STEPS, blankInput, blankInput);
  }
  // Stage the cover as a mid-fight exchange: both bars still healthy, no stale popups.
  world.state.fighters[0].health = 82;
  world.state.fighters[1].health = 76;
  world.state.popups = [];
  world.state.particles = [];
  closeDistance(world);
  // Closer cover camera: same fight, fighters ~60% of the frame height.
  world.state.coverZoom = 2.4;
  world.state.coverFocusY = 490;
  if (landHit(world, 0, 'heavy')) {
    // Catch the impact a few frames in: an extra burst at the contact point, then step
    // through the hit-stop so the sparks have spread while the roundhouse is still out.
    const foe = world.state.fighters[1];
    const ix = foe.x;
    const iy = foe.y - foe.def.height * 0.6;
    world.spark(ix, iy, '#ffffff', 10, 520);
    world.spark(ix, iy, '#ffe066', 18, 460);
    for (let i = 0; i < 9; i += 1) world.step(1 / 60, blankInput(), blankInput());
  }
  return { screen: SCREEN_PLAY };
}

// Bram's special: the Boulder Slam launcher, frozen just as Kira leaves the ground.
function stageSpecial(world) {
  advance(world, INTRO_STEPS, blankInput, blankInput);
  closeDistance(world);
  if (!landHit(world, 1, 'special')) {
    // The slam missed: walk back in and try once more.
    closeDistance(world);
    landHit(world, 1, 'special');
  }
  // Let Kira rise into the air for the launch shot.
  for (let i = 0; i < 16; i += 1) {
    world.step(1 / 60, blankInput, blankInput);
    if (world.state.fighters[0].y < GROUND_Y - 110) break;
  }
  return { screen: SCREEN_PLAY };
}

// The round end: Kira leads 1–0 into round 2, Bram is low, and her heavy finishes him —
// frozen on the match-end banner with Bram down and Kira in her win pose.
function stageWinner(world) {
  world.state.wins0 = 1;
  world.state.wins1 = 0;
  world.state.round = 2;
  world.resetRound();
  advance(world, INTRO_STEPS, blankInput, blankInput);
  const [, b] = world.state.fighters;
  b.health = 8;
  closeDistance(world);
  landHit(world, 0, 'heavy');
  // The KO already ended the round; let the banner settle.
  for (let i = 0; i < 90; i += 1) {
    world.step(1 / 60, blankInput, blankInput);
    if (world.state.phase === 'matchEnd' && world.state.phaseTime > 18) break;
  }
  return { screen: SCREEN_PLAY };
}

// The CPU mode on the second stage: night market, Bram driven by the CPU, mid-fight.
function stageCpu(world) {
  const rnd = world.state.random;
  for (const budget of [420, 300, 200]) {
    world.reset();
    world.state.stage = STAGES.market;
    world.state.cpu = true;
    advance(world, INTRO_STEPS, blankInput, blankInput);
    const [a, b] = world.state.fighters;
    let stayed = true;
    for (let i = 0; i < budget; i += 1) {
      if (world.state.phase !== 'fight') {
        stayed = false;
        break;
      }
      world.step(1 / 60, cpuInput(world, a, b, rnd), cpuInput(world, b, a, rnd));
    }
    if (stayed && world.state.phase === 'fight') break;
  }
  return { screen: SCREEN_PLAY };
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  // The closer cover camera belongs to the cover only; never let it leak into another shot.
  world.state.coverZoom = undefined;
  world.state.coverFocusY = undefined;
  if (name === 'special') return stageSpecial(world);
  if (name === 'winner') return stageWinner(world);
  if (name === 'cpu') return stageCpu(world);
  return stageClash(world);
}
