// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and match over. On the title the two fighters
// spar under CPU control behind the menu; in VS CPU mode the second fighter is CPU-driven.
//
// ?seed=N fixes the stage ambience. ?shot=clash|special|winner|cpu (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, cpuInput, EVENT_BLOCK, EVENT_HIT, EVENT_KO, EVENT_MATCH_END, EVENT_ROUND_END } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
if (params.get('debug')) window.__fight = world;
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { cpu: world.state.cpu, selected: 0, muted: audio.muted };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let selected = 0;
  let cpu = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startMatch(vsCpu) {
    cpu = vsCpu;
    world.state.cpu = vsCpu;
    world.reset();
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.round();
    announce(vsCpu ? 'Fighting the CPU. Kira versus Bram.' : 'Two players. Kira versus Bram.');
  }

  function playSounds(events) {
    if (events & EVENT_BLOCK) audio.block();
    else if (events & EVENT_KO) audio.ko();
    else if (events & EVENT_HIT) {
      const stop = world.state.hitStop;
      audio.punch(stop >= 10 ? 'special' : stop >= 7 ? 'heavy' : 'light');
    }
    if (events & EVENT_ROUND_END) audio.round();
    if (events & EVENT_MATCH_END) audio.win();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the fighters spar behind the menu.
      const [a, b] = world.state.fighters;
      const rnd = world.state.random;
      const events = world.step(STEP, cpuInput(world, a, b, rnd), cpuInput(world, b, a, rnd));
      if (world.state.phase === 'matchEnd') world.reset();
      void events;
      return;
    }
    const in1 = input.player1();
    const in2 = cpu ? cpuInput(world, world.state.fighters[1], world.state.fighters[0], world.state.random) : input.player2();
    const events = world.step(STEP, in1, in2);
    playSounds(events);
    if (world.state.phase === 'matchEnd') screen = SCREEN_OVER;
  }

  function handleActions() {
    const { actions, clicked } = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (clicked) {
        // A click on a mode label picks it; anywhere else starts the highlighted mode.
        startMatch(selected === 1);
        return;
      }
      if (actions & ACTION_CONFIRM) {
        startMatch(selected === 1);
        return;
      }
      // Left / right arrows move the mode highlight.
      const in1 = input.player1();
      const in2 = input.player2();
      if (in1.left || in2.left) selected = 0;
      if (in1.right || in2.right) selected = 1;
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      startMatch(cpu);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen === SCREEN_PAUSED) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { cpu, selected, muted: audio.muted });
  }

  // Leaving the tab pauses a running game rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Fist. Choose a mode and press Enter to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
