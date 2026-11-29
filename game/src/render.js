// Ember Fist: everything the eye sees, drawn in code. Two stages, two fighters with distinct
// silhouettes and poses, health bars with ghost damage, hit sparks, banners and screens.
import { GROUND_Y, ROUNDS_TO_WIN, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

// Deterministic skyline: a fixed seed per layer, so the stage looks the same every run.
function skylineSeed(layer) {
  let s = layer === 'far' ? 1234567 : 7654321;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  let ghost1 = 100;
  let ghost2 = 100;

  function drawStage(state) {
    const s = state.stage;
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, s.skyTop);
    sky.addColorStop(0.55, s.skyMid);
    sky.addColorStop(1, s.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, GROUND_Y + 120);

    // Sun / moon.
    ctx.fillStyle = s.sun;
    ctx.beginPath();
    ctx.arc(s.sunX, s.sunY, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
    ctx.beginPath();
    ctx.arc(s.sunX, s.sunY, 78, 0, Math.PI * 2);
    ctx.fill();

    // Far skyline, then near skyline.
    for (const [colour, base, minH, maxH, layer] of [
      [s.far, GROUND_Y - 40, 90, 260, 'far'],
      [s.near, GROUND_Y - 10, 60, 180, 'near'],
    ]) {
      const rnd = skylineSeed(layer);
      ctx.fillStyle = colour;
      let x = -20;
      while (x < VIEW.width + 20) {
        const w = 50 + rnd() * 90;
        const h = minH + rnd() * (maxH - minH);
        ctx.fillRect(x, base - h, w, h + 60);
        if (rnd() > 0.6) {
          ctx.fillRect(x + w * 0.3, base - h - 18, w * 0.25, 18);
        }
        x += w + 8 + rnd() * 30;
      }
    }

    // Rooftop platform.
    ctx.fillStyle = s.roofTop;
    ctx.fillRect(0, GROUND_Y, VIEW.width, 16);
    ctx.fillStyle = s.roof;
    ctx.fillRect(0, GROUND_Y + 16, VIEW.width, VIEW.height - GROUND_Y - 16);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < VIEW.width; x += 64) ctx.fillRect(x, GROUND_Y + 16, 2, 92);
    // Edge lights.
    ctx.fillStyle = s.accent;
    for (let x = 40; x < VIEW.width; x += 160) {
      ctx.beginPath();
      ctx.arc(x, GROUND_Y + 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function limb(x0, y0, x1, y1, width, colour) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function drawFighter(f) {
    const d = f.def;
    const crouched = f.state === 'crouch' || (f.state === 'block' && f.crouchBlock);
    const height = crouched ? d.crouchHeight : d.height;
    const down = f.state === 'down' || f.state === 'ko';
    ctx.save();
    ctx.translate(f.x, f.y);
    if (down) {
      // Lying flat on the rooftop.
      ctx.rotate(f.facing * Math.PI * 0.5 * 0.9);
      ctx.translate(0, -10);
    }
    ctx.scale(f.facing, 1);
    const t = f.stateTime;
    const bob = f.state === 'idle' ? Math.sin(t * 0.12) * 2 : 0;
    const walkSwing = f.state === 'walk' ? Math.sin(f.walkCycle * 0.35) * 10 : 0;
    const lean = f.state === 'hit' ? -12 : f.state === 'launched' ? -18 : 0;
    const hipY = -height * 0.52 + bob;
    const shoulderY = -height * 0.82 + bob + lean * 0.3;
    const headY = -height * 0.92 + bob + lean * 0.4;

    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 4, d.width * 0.62, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs.
    const legLen = height * 0.48;
    const hipX = 0;
    if (crouched) {
      limb(hipX - 6, hipY + 6, -16 - walkSwing * 0.3, -6, 13, '#26221f');
      limb(hipX + 6, hipY + 6, 18 + walkSwing * 0.3, -6, 13, '#26221f');
    } else if (f.state === 'jump' || f.state === 'launched') {
      limb(hipX - 6, hipY + 6, -20, -legLen * 0.55, 13, '#26221f');
      limb(hipX + 6, hipY + 6, 16, -legLen * 0.4, 13, '#26221f');
    } else {
      limb(hipX - 6, hipY + 6, -10 - walkSwing, -legLen, 13, '#26221f');
      limb(hipX + 6, hipY + 6, 12 + walkSwing, -legLen, 13, '#26221f');
    }

    // Torso.
    ctx.fillStyle = d.cloth;
    ctx.beginPath();
    const torsoW = d.width * 0.62;
    ctx.moveTo(-torsoW / 2, hipY + 8);
    ctx.lineTo(torsoW / 2, hipY + 8);
    ctx.lineTo(torsoW / 2 - 4, shoulderY);
    ctx.lineTo(-torsoW / 2 + 4, shoulderY);
    ctx.closePath();
    ctx.fill();
    // Belt / sash.
    ctx.fillStyle = d.accent;
    ctx.fillRect(-torsoW / 2, hipY - 2, torsoW, 7);
    // Chest emblem.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(0, shoulderY + 16, 6, 0, Math.PI * 2);
    ctx.fill();

    // Head.
    ctx.fillStyle = d.skin;
    ctx.beginPath();
    ctx.arc(4, headY, 15, 0, Math.PI * 2);
    ctx.fill();
    // Hair.
    ctx.fillStyle = d.id === 'kira' ? '#2b1a12' : '#20242c';
    if (d.id === 'kira') {
      ctx.beginPath();
      ctx.arc(0, headY - 5, 15, Math.PI, Math.PI * 2);
      ctx.fill();
      // Ponytail.
      ctx.beginPath();
      ctx.moveTo(-10, headY - 10);
      ctx.quadraticCurveTo(-34, headY - 26 - Math.sin(t * 0.1) * 4, -30, headY + 6);
      ctx.lineTo(-20, headY + 2);
      ctx.closePath();
      ctx.fill();
      // Headband with trailing ties.
      ctx.fillStyle = d.accent;
      ctx.fillRect(-12, headY - 12, 28, 5);
      ctx.beginPath();
      ctx.moveTo(-12, headY - 10);
      ctx.lineTo(-34, headY - 2 + Math.sin(t * 0.15) * 5);
      ctx.lineTo(-30, headY + 4);
      ctx.closePath();
      ctx.fill();
    } else {
      // Mohawk.
      ctx.beginPath();
      ctx.moveTo(-8, headY - 10);
      ctx.lineTo(0, headY - 30);
      ctx.lineTo(10, headY - 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = d.accent;
      ctx.fillRect(-12, headY - 12, 28, 5);
    }
    // Eye.
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(10, headY - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Arms — pose by state.
    const armY = shoulderY + 6;
    const skinArm = d.skin;
    const a = f.attack;
    if (f.state === 'win') {
      limb(-6, armY, -26, armY + 26, 11, skinArm);
      limb(6, armY, 22, armY - 46, 11, skinArm);
    } else if (f.state === 'block') {
      limb(-6, armY, 26, armY - 6, 12, skinArm);
      limb(6, armY, 24, armY + 18, 12, skinArm);
    } else if (f.state === 'hit' || f.state === 'launched') {
      limb(-6, armY, -30, armY - 20, 11, skinArm);
      limb(6, armY, 28, armY - 30, 11, skinArm);
    } else if (a) {
      const phase = a.phase;
      const ext = phase === 'active' ? 1 : phase === 'startup' ? 0.35 : 0.5;
      if (a.key === 'light') {
        limb(6, armY, 6 + 52 * ext, armY - 2, 12, skinArm);
        limb(-6, armY, -22, armY + 20, 11, skinArm);
        ctx.fillStyle = d.skin;
        ctx.beginPath();
        ctx.arc(6 + 52 * ext, armY - 2, 9, 0, Math.PI * 2);
        ctx.fill();
      } else if (a.key === 'heavy' && d.id === 'kira') {
        // Roundhouse: the leg extends, body leans back.
        limb(6, hipY + 6, 6 + 78 * ext, hipY - 18, 14, '#26221f');
        limb(-6, armY, -24, armY + 22, 11, skinArm);
        limb(6, armY, 20, armY - 26, 11, skinArm);
      } else if (a.key === 'heavy') {
        // Low sweep.
        limb(6, hipY + 6, 6 + 84 * ext, -8, 15, '#26221f');
        limb(-6, armY, -24, armY + 22, 11, skinArm);
        limb(6, armY, 22, armY - 24, 11, skinArm);
      } else {
        // Special: uppercut / slam, arm drives up.
        limb(6, armY, 18 + 10 * ext, armY - 58 * ext, 13, skinArm);
        limb(-6, armY, -24, armY + 20, 11, skinArm);
        ctx.fillStyle = d.skin;
        ctx.beginPath();
        ctx.arc(18 + 10 * ext, armY - 58 * ext, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      // Motion arc while the strike is live.
      if (phase === 'active') {
        ctx.strokeStyle = d.accent;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(10, armY - 6, a.move.reach * 0.85, -0.7, 0.7);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else if (crouched) {
      limb(-6, armY, -20, armY + 24, 11, skinArm);
      limb(6, armY, 20, armY + 24, 11, skinArm);
    } else {
      // Idle / walk guard.
      const guard = Math.sin(t * 0.12) * 3;
      limb(-6, armY, -20, armY + 22, 11, skinArm);
      limb(6, armY, 22, armY + 8 + guard, 12, skinArm);
      ctx.fillStyle = d.skin;
      ctx.beginPath();
      ctx.arc(22, armY + 8 + guard, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.colour;
        ctx.lineWidth = p.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.colour;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups(state) {
    ctx.textAlign = 'center';
    for (const p of state.popups) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 26px sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function healthBar(x, y, w, health, ghost, flip, colour) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 3, y - 3, w + 6, 26);
    const frac = Math.max(0, health / 100);
    const gfrac = Math.max(0, ghost / 100);
    const gx = flip ? x + w * (1 - gfrac) : x;
    ctx.fillStyle = '#ffb3a7';
    ctx.fillRect(gx, y, w * gfrac, 20);
    const fx = flip ? x + w * (1 - frac) : x;
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, colour);
    grad.addColorStop(1, '#ffd166');
    ctx.fillStyle = grad;
    ctx.fillRect(fx, y, w * frac, 20);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 20);
  }

  function drawHUD(state, ui) {
    const [f1, f2] = state.fighters;
    ghost1 += (f1.health - ghost1) * 0.06;
    ghost2 += (f2.health - ghost2) * 0.06;
    // HUD text sits over the world — a bright sun or skyline behind it can wash out the
    // small accent titles, so every HUD label gets a dark outline first. (The closer
    // cover camera puts the rooftop sun right behind Bram's title.)
    function hudText(text, x, y) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
    // Names and health.
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    hudText(f1.def.name, 30, 44);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = f1.def.accent;
    hudText(f1.def.title, 30, 64);
    healthBar(30, 72, 480, f1.health, ghost1, false, f1.def.colour);
    ctx.textAlign = 'right';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    hudText(f2.def.name, 1250, 44);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = f2.def.accent;
    hudText(f2.def.title, 1250, 64);
    healthBar(770, 72, 480, f2.health, ghost2, true, f2.def.colour);
    // Round pips.
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = i < f1.wins ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(44 + i * 26, 112, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < f2.wins ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(1236 - i * 26, 112, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Timer.
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(640, 62, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.timer <= 10 ? '#ff5d5d' : '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(0, Math.ceil(state.timer))), 640, 72);
    // Mode tag and stage name.
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    hudText(ui.cpu ? 'VS CPU' : '2 PLAYERS', 640, 116);
    ctx.fillStyle = state.stage.accent;
    hudText(state.stage.name, 640, 136);
  }

  function banner(text, sub, scale, colour) {
    ctx.save();
    ctx.translate(640, 300);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = 'bold 92px sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = colour;
    ctx.fillText(text, 0, 0);
    if (sub) {
      ctx.font = 'bold 26px sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(sub, 0, 48);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sub, 0, 48);
    }
    ctx.restore();
  }

  // The world through the fight camera: zoomed onto the midpoint between the fighters so
  // they fill the frame, never a small strip under an empty sky. Live play uses 1.7x; the
  // cover shot sets state.coverZoom / state.coverFocusY for a closer frame of the same
  // fight, and every other screen keeps the 1.7x play camera exactly.
  function drawWorld(state) {
    const [f1, f2] = state.fighters;
    const scale = state.coverZoom ?? 1.7;
    const halfW = VIEW.width / 2 / scale;
    const halfH = VIEW.height / 2 / scale;
    let cx = (f1.x + f2.x) / 2;
    cx = Math.max(halfW, Math.min(VIEW.width - halfW, cx));
    let cy = state.coverFocusY ?? 490;
    cy = Math.max(halfH, Math.min(VIEW.height - halfH, cy));
    if (state.shake > 0.5) {
      cx += (state.random.next() - 0.5) * state.shake;
      cy += (state.random.next() - 0.5) * state.shake;
    }
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    drawStage(state);
    for (const f of state.fighters) drawFighter(f);
    drawParticles(state);
    drawPopups(state);
    ctx.restore();
  }

  function drawTitle(state, ui) {
    drawWorld(state);
    ctx.fillStyle = 'rgba(10,8,24,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.font = 'bold 110px sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText('EMBER FIST', 640, 190);
    const grad = ctx.createLinearGradient(0, 110, 0, 190);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(1, '#e8442e');
    ctx.fillStyle = grad;
    ctx.fillText('EMBER FIST', 640, 190);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('A TWO-PLAYER FIGHTING GAME', 640, 232);
    // Fighter cards.
    for (const [i, f] of state.fighters.entries()) {
      const x = 330 + i * 620;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 190, 280, 380, 220);
      ctx.strokeStyle = f.def.colour;
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 190, 280, 380, 220);
      ctx.fillStyle = f.def.colour;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(f.def.name, x, 330);
      ctx.fillStyle = '#ffffff';
      ctx.font = '16px sans-serif';
      ctx.fillText(f.def.title, x, 358);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('Light  •  Heavy  •  Special (launcher)', x, 392);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(i === 0 ? 'A/D move · W jump · S crouch' : 'Arrows move · Up jump · Down crouch', x, 420);
      ctx.fillText(i === 0 ? 'F light · G heavy · H special' : 'K light · L heavy · ; special', x, 446);
      ctx.fillStyle = f.def.accent;
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(i === 0 ? 'PLAYER 1' : ui.cpu ? 'CPU' : 'PLAYER 2', x, 478);
    }
    // Mode select.
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = ui.selected === 0 ? '#ffd166' : '#ffffff';
    ctx.fillText(ui.selected === 0 ? '▶  2 PLAYERS' : '2 PLAYERS', 470, 560);
    ctx.fillStyle = ui.selected === 1 ? '#ffd166' : '#ffffff';
    ctx.fillText(ui.selected === 1 ? '▶  VS CPU' : 'VS CPU', 810, 560);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Left / Right to choose · Enter or click to fight · P pause · M mute', 640, 606);
  }

  function draw(state, screen, ui) {
    if (screen === SCREEN_TITLE) {
      drawTitle(state, ui);
      return;
    }
    drawWorld(state);
    drawHUD(state, ui);
    if (state.phase === 'intro') {
      const s = Math.min(1, state.phaseTime / 12);
      banner(state.banner, state.stage.name, 0.6 + 0.4 * s, '#ffffff');
    } else if (state.phase === 'fight' && state.phaseTime < 40 && state.banner === 'FIGHT!') {
      banner('FIGHT!', '', 1, '#ffd166');
    } else if (state.phase === 'ko') {
      const s = Math.min(1, state.phaseTime / 8);
      banner(state.banner, '', 0.7 + 0.3 * s, '#ff3b30');
    } else if (state.phase === 'roundEnd') {
      banner(state.banner, `First to ${ROUNDS_TO_WIN} round wins`, 1, '#ffd166');
    } else if (state.phase === 'matchEnd') {
      banner(state.banner, 'Press R to rematch', 1, '#ffd166');
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-20, -20, VIEW.width + 40, VIEW.height + 40);
      ctx.textAlign = 'center';
      ctx.font = 'bold 64px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('PAUSED', 640, 350);
      ctx.font = '22px sans-serif';
      ctx.fillText('P to resume', 640, 396);
    }
  }

  return { draw };
}
