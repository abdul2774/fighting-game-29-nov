// Ember Fist: the fight itself. Two fighters, fixed-step physics, hitboxes with heights,
// hit-stop, launch juggles, best-of-3 rounds and a 60-second timer. No rendering here.
import { ARENA, FIGHTERS, GROUND_Y, HEIGHT_HIGH, HEIGHT_LOW, ROUND_TIME, ROUNDS_TO_WIN, STAGES, STEP } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND_END = 8;
export const EVENT_MATCH_END = 16;

const GRAVITY = 2600;
const HITSTUN = { light: 11, heavy: 17, special: 22 };
const BLOCK_CHIP = 1;
const INTRO_FRAMES = 75;
const KO_FRAMES = 55;
const ROUND_END_FRAMES = 110;
const WIN_POSE_FRAMES = 200;

function blankInput() {
  return { left: false, right: false, up: false, down: false, light: false, heavy: false, special: false };
}

function makeFighter(def, x, facing) {
  return {
    def,
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing,
    health: def.health,
    state: 'idle',
    stateTime: 0,
    attack: null,
    attackId: 0,
    attackLanded: false,
    blocking: false,
    wins: 0,
    prev: blankInput(),
    walkCycle: 0,
  };
}

function bodyBox(f) {
  const crouched = f.state === 'crouch' || (f.state === 'block' && f.crouchBlock);
  const height = crouched ? f.def.crouchHeight : f.def.height;
  const airborne = f.y < GROUND_Y;
  return {
    x: f.x - f.def.width / 2,
    y: f.y - height,
    width: f.def.width,
    height,
    top: f.y - height,
    bottom: f.y,
    crouched,
    airborne,
  };
}

// An attack's box: in front of the attacker, in the band its height names.
function attackBox(f) {
  const move = f.attack.move;
  const front = f.x + (f.facing * f.def.width) / 2;
  const x = f.facing === 1 ? front : front - move.reach;
  const top = f.y - f.def.height;
  const bottom = f.y;
  let y0;
  let y1;
  if (move.height === HEIGHT_HIGH) {
    y0 = top;
    y1 = top + (bottom - top) * 0.55;
  } else if (move.height === HEIGHT_LOW) {
    y0 = top + (bottom - top) * 0.55;
    y1 = bottom;
  } else {
    y0 = top + (bottom - top) * 0.2;
    y1 = top + (bottom - top) * 0.8;
  }
  return { x, y: y0, width: move.reach, height: y1 - y0, top: y0, bottom: y1 };
}

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random, stageId = 'rooftop') {
  const state = {
    random,
    stage: STAGES[stageId],
    fighters: [
      makeFighter(FIGHTERS.kira, 420, 1),
      makeFighter(FIGHTERS.bram, 860, -1),
    ],
    round: 1,
    phase: 'intro',
    phaseTime: 0,
    timer: ROUND_TIME,
    timerAcc: 0,
    hitStop: 0,
    shake: 0,
    particles: [],
    popups: [],
    winner: null,
    matchWinner: null,
    banner: '',
    cpu: false,
  };

  function resetRound() {
    state.fighters[0] = makeFighter(FIGHTERS.kira, 420, 1);
    state.fighters[1] = makeFighter(FIGHTERS.bram, 860, -1);
    state.fighters[0].wins = state.wins0 ?? 0;
    state.fighters[1].wins = state.wins1 ?? 0;
    state.phase = 'intro';
    state.phaseTime = 0;
    state.timer = ROUND_TIME;
    state.timerAcc = 0;
    state.hitStop = 0;
    state.shake = 0;
    state.particles = [];
    state.popups = [];
    state.winner = null;
    state.banner = `ROUND ${state.round}`;
  }

  function keepWins() {
    state.wins0 = state.fighters[0].wins;
    state.wins1 = state.fighters[1].wins;
  }

  function spark(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.next() * Math.PI * 2;
      const v = speed * (0.4 + random.next() * 0.8);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 60,
        life: 14 + Math.floor(random.next() * 10),
        maxLife: 24,
        colour,
        size: 2 + random.next() * 3,
        kind: 'spark',
      });
    }
  }

  function dust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x: x + random.range(-14, 14),
        y: y - random.range(0, 6),
        vx: random.range(-70, 70),
        vy: random.range(-90, -10),
        life: 18 + Math.floor(random.next() * 8),
        maxLife: 26,
        colour: '#c9b8a3',
        size: 3 + random.next() * 4,
        kind: 'dust',
      });
    }
  }

  function popup(x, y, text, colour) {
    state.popups.push({ x, y, text, colour, life: 40, maxLife: 40 });
  }

  function startAttack(f, key) {
    const move = f.def.moves[key];
    f.attack = { key, move, phase: 'startup', t: 0 };
    f.attackId += 1;
    f.attackLanded = false;
    f.state = 'attack';
    f.stateTime = 0;
  }

  function resolveHit(att, def, move) {
    const box = attackBox(att);
    const body = bodyBox(def);
    if (!overlaps(box, body)) return false;
    // A high attack sails over a croucher; a low attack sails under a jumper.
    if (move.height === HEIGHT_HIGH && body.crouched) return false;
    if (move.height === HEIGHT_LOW && body.airborne) return false;
    return true;
  }

  function applyHit(att, def, move) {
    const midX = def.x;
    const midY = def.y - def.def.height * 0.6;
    if (def.blocking && def.state === 'block' && def.y >= GROUND_Y) {
      def.health = Math.max(0, def.health - BLOCK_CHIP);
      def.vx = att.facing * 140;
      spark(midX, midY, '#7fd4ff', 8, 260);
      popup(midX, midY - 50, 'BLOCK', '#7fd4ff');
      state.hitStop = Math.max(state.hitStop, 3);
      return EVENT_BLOCK;
    }
    def.health = Math.max(0, def.health - move.damage);
    def.vx = att.facing * move.knockback;
    def.state = 'hit';
    def.stateTime = 0;
    def.hitstun = HITSTUN[att.attack.key];
    def.attack = null;
    if (move.launch) {
      def.vy = -720;
      def.y -= 2;
      def.state = 'launched';
      popup(midX, midY - 95, 'LAUNCH!', att.def.accent);
    }
    spark(midX, midY, '#ffe066', att.attack.key === 'special' ? 22 : 14, att.attack.key === 'special' ? 520 : 380);
    popup(midX, midY - 40, `-${move.damage}`, '#ffffff');
    state.hitStop = Math.max(state.hitStop, move.hitStop);
    state.shake = Math.max(state.shake, att.attack.key === 'light' ? 4 : att.attack.key === 'heavy' ? 8 : 12);
    if (def.health <= 0) return EVENT_HIT | EVENT_KO;
    return EVENT_HIT;
  }

  function updateFighter(f, foe, input) {
    const prev = f.prev;
    const pressed = {
      light: input.light && !prev.light,
      heavy: input.heavy && !prev.heavy,
      special: input.special && !prev.special,
      up: input.up && !prev.up,
    };
    f.prev = { ...input };
    f.stateTime += 1;
    const onGround = f.y >= GROUND_Y;

    if (f.state === 'hit' || f.state === 'launched') {
      f.stateTime += 0;
      if (f.state === 'hit' && f.stateTime >= (f.hitstun ?? 10)) {
        f.state = 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'down') {
      if (f.stateTime >= 34) {
        f.state = 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'attack') {
      const a = f.attack;
      a.t += 1;
      if (a.phase === 'startup' && a.t >= a.move.startup) {
        a.phase = 'active';
        a.t = 0;
      } else if (a.phase === 'active' && a.t >= a.move.active) {
        a.phase = 'recovery';
        a.t = 0;
      } else if (a.phase === 'recovery' && a.t >= a.move.recovery) {
        f.attack = null;
        f.state = 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'ko' || f.state === 'win') {
      // Poses hold until the round resets.
    } else {
      // Neutral: face the foe, walk, jump, crouch, block, or start an attack.
      // Holding away blocks only when the foe is close or attacking; otherwise you walk back.
      f.facing = foe.x >= f.x ? 1 : -1;
      const away = f.facing === 1 ? input.left : input.right;
      const toward = f.facing === 1 ? input.right : input.left;
      const retreat = f.facing === 1 ? input.left : input.right;
      const foeClose = Math.abs(foe.x - f.x) < 230;
      const foeAttacking = foe.state === 'attack';
      const wantBlock = away && onGround && (foeClose || foeAttacking);
      if (pressed.light) startAttack(f, 'light');
      else if (pressed.heavy) startAttack(f, 'heavy');
      else if (pressed.special) startAttack(f, 'special');
      else if (pressed.up && onGround) {
        f.vy = -f.def.jumpSpeed;
        f.y -= 2;
        f.state = 'jump';
        f.stateTime = 0;
        dust(f.x, GROUND_Y, 6);
      } else if (input.down && onGround) {
        f.state = wantBlock ? 'block' : 'crouch';
        f.stateTime = 0;
      } else if (wantBlock) {
        f.state = 'block';
        f.stateTime = 0;
      } else if (toward || retreat) {
        const dir = toward ? f.facing : -f.facing;
        f.vx = dir * f.def.speed;
        f.state = 'walk';
        f.walkCycle += 1;
      } else {
        f.state = 'idle';
      }
      f.blocking = f.state === 'block';
      f.crouchBlock = f.state === 'block' && input.down;
      if (!onGround) f.state = 'jump';
    }

    // Gravity and ground.
    if (f.y < GROUND_Y || f.vy !== 0) {
      f.vy += GRAVITY * STEP;
      f.y += f.vy * STEP;
      if (f.y >= GROUND_Y) {
        const wasLaunched = f.state === 'launched';
        f.y = GROUND_Y;
        f.vy = 0;
        if (wasLaunched) {
          f.state = 'down';
          f.stateTime = 0;
          dust(f.x, GROUND_Y, 10);
        } else if (f.state === 'jump') {
          f.state = 'idle';
          f.stateTime = 0;
          dust(f.x, GROUND_Y, 5);
        }
      }
    }

    // Horizontal drift from knockback, then friction.
    if (f.state !== 'walk') f.vx *= 0.82;
    f.x += f.vx * STEP;
    if (f.state === 'walk') f.vx = 0;
    f.x = Math.max(ARENA.left, Math.min(ARENA.right, f.x));

    // Fighters never pass through each other.
    const push = (f.def.width + foe.def.width) / 2 - 14;
    if (Math.abs(f.x - foe.x) < push && Math.abs(f.y - foe.y) < 120) {
      const dir = f.x < foe.x ? -1 : 1;
      f.x = foe.x + dir * push;
      f.x = Math.max(ARENA.left, Math.min(ARENA.right, f.x));
    }
  }

  function endRound(winnerIndex, reason) {
    keepWins();
    state.winner = winnerIndex;
    state.phase = 'ko';
    state.phaseTime = 0;
    state.banner = reason === 'TIME' ? 'TIME UP' : 'K.O.';
    const loser = state.fighters[1 - winnerIndex];
    const winner = state.fighters[winnerIndex];
    loser.state = 'ko';
    loser.stateTime = 0;
    loser.attack = null;
    winner.state = 'win';
    winner.stateTime = 0;
    winner.attack = null;
    spark(loser.x, loser.y - 100, '#ffffff', 26, 600);
    state.shake = 16;
    return EVENT_KO;
  }

  function step(dt, in1, in2) {
    let events = 0;
    // Hit-stop freezes the fighters, never the banners.
    if (state.hitStop > 0) {
      state.hitStop -= 1;
      return 0;
    }
    state.phaseTime += 1;
    if (state.shake > 0) state.shake *= 0.88;
    updateParticles();

    if (state.phase === 'intro') {
      if (state.phaseTime >= INTRO_FRAMES) {
        state.phase = 'fight';
        state.phaseTime = 0;
        state.banner = 'FIGHT!';
        popup(640, 300, 'FIGHT!', '#ffd166');
      }
      return 0;
    }
    if (state.phase === 'ko') {
      if (state.phaseTime >= KO_FRAMES) {
        state.phase = 'roundEnd';
        state.phaseTime = 0;
        const w = state.fighters[state.winner];
        w.wins += 1;
        keepWins();
        if (w.wins >= ROUNDS_TO_WIN) {
          state.phase = 'matchEnd';
          state.matchWinner = state.winner;
          state.banner = `${w.def.name} WINS`;
          events |= EVENT_MATCH_END;
        } else {
          state.banner = `${w.def.name} TAKES ROUND ${state.round}`;
          events |= EVENT_ROUND_END;
        }
      }
      return events;
    }
    if (state.phase === 'roundEnd') {
      if (state.phaseTime >= ROUND_END_FRAMES) {
        state.round += 1;
        resetRound();
      }
      return events;
    }
    if (state.phase === 'matchEnd') {
      return events;
    }

    // Fight phase: the timer and the two fighters.
    state.timerAcc += dt;
    if (state.timerAcc >= 1) {
      state.timerAcc -= 1;
      state.timer -= 1;
      if (state.timer <= 0) {
        state.timer = 0;
        const [a, b] = state.fighters;
        if (a.health === b.health) {
          state.round += 1;
          resetRound();
          return events;
        }
        events |= endRound(a.health > b.health ? 0 : 1, 'TIME');
        return events;
      }
    }

    const [f1, f2] = state.fighters;
    updateFighter(f1, f2, in1);
    updateFighter(f2, f1, in2);

    // Active attacks land once each.
    for (const [att, def] of [[f1, f2], [f2, f1]]) {
      if (att.attack && att.attack.phase === 'active' && !att.attackLanded) {
        if (resolveHit(att, def, att.attack.move)) {
          att.attackLanded = true;
          events |= applyHit(att, def, att.attack.move);
          if (events & EVENT_KO) {
            events |= endRound(att === f1 ? 0 : 1, 'KO');
            return events;
          }
        }
      }
    }
    return events;
  }

  function updateParticles() {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * STEP;
      p.y += p.vy * STEP;
      p.vy += (p.kind === 'dust' ? -40 : 500) * STEP;
      p.life -= 1;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i];
      p.y -= 0.7;
      p.life -= 1;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
  }

  function reset() {
    state.wins0 = 0;
    state.wins1 = 0;
    state.round = 1;
    state.matchWinner = null;
    resetRound();
  }

  reset();
  return { state, step, reset, resetRound, spark, dust, popup };
}

// A simple CPU opponent: walk in, strike in range, block sometimes, jump now and then.
export function cpuInput(world, me, foe, random) {
  const input = blankInput();
  if (me.state === 'hit' || me.state === 'launched' || me.state === 'down' || me.state === 'ko') return input;
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 'right' : 'left';
  const away = foe.x > me.x ? 'left' : 'right';
  const foeAttacking = foe.state === 'attack' && foe.attack && foe.attack.phase !== 'recovery';
  if (foeAttacking && dist < 190 && random.next() < 0.45) {
    input[away] = true;
    return input;
  }
  if (dist > 130) {
    input[toward] = true;
    if (random.next() < 0.004) input.up = true;
  } else {
    const roll = random.next();
    if (roll < 0.30) input.light = true;
    else if (roll < 0.45) input.heavy = true;
    else if (roll < 0.52) input.special = true;
    else if (roll < 0.60) input[away] = true;
    else if (roll < 0.64) input.up = true;
  }
  if (me.health < 30 && random.next() < 0.25) input[away] = true;
  return input;
}

export { blankInput };
