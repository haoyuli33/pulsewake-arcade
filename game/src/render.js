// PULSEWAKE renderer: one canvas, one logical 1280x720 arena scaled to the window
// with letterboxing. Everything is drawn procedurally — neon walls, dart ship with
// engine flame and dash wake, shard drones, energy cells, particles, popups, and the
// HUD (score top-left, wave top-centre, hull hearts top-right, combo and dash gauges).
// Title, pause and game-over screens are drawn over the live world.

import { CELL, FIELD, HULLS, PALETTE, FONT } from './config.js';
import { KIND_CHASER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function dartPath(ctx, x, y, heading, len, wid) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(heading) * len, y + Math.sin(heading) * len);
  ctx.lineTo(x + Math.cos(heading + 2.5) * wid, y + Math.sin(heading + 2.5) * wid);
  ctx.lineTo(x + Math.cos(heading + Math.PI) * len * 0.55, y + Math.sin(heading + Math.PI) * len * 0.55);
  ctx.lineTo(x + Math.cos(heading - 2.5) * wid, y + Math.sin(heading - 2.5) * wid);
  ctx.closePath();
}

function drawHeart(ctx, x, y, size, color, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-9, -3, -6, -11, 0, -5);
  ctx.bezierCurveTo(6, -11, 9, -3, 0, 5);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0 };

  // A fixed starfield, seeded once so the backdrop never shimmers between frames.
  const stars = [];
  let seed = 1234567;
  for (let i = 0; i < 90; i += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    stars.push({
      x: (seed % 1280) / 1280 * FIELD.width,
      y: ((seed >> 7) % 720) / 720 * FIELD.height,
      r: 0.6 + (seed % 100) / 100 * 1.4,
      a: 0.25 + (seed % 100) / 100 * 0.5,
    });
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view = {
      scale,
      ox: (canvas.width - FIELD.width * scale) / 2,
      oy: (canvas.height - FIELD.height * scale) / 2,
      w: canvas.width,
      h: canvas.height,
    };
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#0a0f26');
    g.addColorStop(0.55, PALETTE.backdrop);
    g.addColorStop(1, '#120a24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const s of stars) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#cfe6ff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    // Arena floor grid.
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;
    for (let x = FIELD.wall + 64; x < FIELD.width - FIELD.wall; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, FIELD.wall);
      ctx.lineTo(x, FIELD.height - FIELD.wall);
      ctx.stroke();
    }
    for (let y = FIELD.wall + 64; y < FIELD.height - FIELD.wall; y += 64) {
      ctx.beginPath();
      ctx.moveTo(FIELD.wall, y);
      ctx.lineTo(FIELD.width - FIELD.wall, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Arena walls: cyan neon, pulsing red at one hull left.
    const lowHull = state.hulls === 1;
    const pulse = lowHull ? 0.55 + 0.45 * Math.sin(state.time * 7) : 1;
    ctx.save();
    ctx.strokeStyle = lowHull ? PALETTE.wallLow : PALETTE.wall;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 3;
    ctx.shadowColor = lowHull ? PALETTE.wallLow : PALETTE.wall;
    ctx.shadowBlur = 18;
    roundRect(ctx, FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2, 18);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = lowHull ? PALETTE.wallLow : PALETTE.wall;
    ctx.globalAlpha = 0.35 * pulse;
    ctx.lineWidth = 8;
    roundRect(ctx, FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2, 18);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawCell(c) {
    const blink = c.life < 2 ? (Math.sin(c.age * 14) > 0 ? 1 : 0.35) : 1;
    const pulse = 1 + 0.12 * Math.sin(c.age * 5);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = blink;
    ctx.shadowColor = PALETTE.cell;
    ctx.shadowBlur = 14;
    ctx.fillStyle = PALETTE.cell;
    const s = CELL.radius * pulse;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.cellCore;
    ctx.fillRect(-s * 0.45, -s * 0.45, s * 0.9, s * 0.9);
    ctx.restore();
  }

  function drawDrone(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    if (d.kind === KIND_CHASER) {
      ctx.rotate(d.heading);
      ctx.shadowColor = PALETTE.chaser;
      ctx.shadowBlur = 16;
      ctx.fillStyle = PALETTE.chaser;
      dartPath(ctx, 0, 0, 0, 20, 13);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.chaserCore;
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.rotate(d.heading + d.phase * 0.15);
      ctx.shadowColor = PALETTE.weaver;
      ctx.shadowBlur = 16;
      ctx.fillStyle = PALETTE.weaver;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 16;
        const py = Math.sin(a) * 16;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.weaverCore;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer(p, time) {
    // Dash wake ribbon.
    if (p.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < p.trail.length; i += 1) {
        const t = p.trail[i];
        const a = (t.life / 0.28) * 0.5;
        ctx.globalAlpha = a;
        ctx.fillStyle = PALETTE.player;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 10 + (1 - t.life / 0.28) * 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    // Engine flame, flickering with time and thrust.
    const flame = 14 + Math.sin(time * 40) * 4 + Math.hypot(p.vx, p.vy) * 0.02;
    ctx.fillStyle = PALETTE.flame;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(-10 - flame, 0);
    ctx.lineTo(-10, -5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 18;
    ctx.fillStyle = PALETTE.player;
    dartPath(ctx, 0, 0, 0, 22, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath();
    ctx.arc(5, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Respawn shield ring.
    if (p.shield > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, p.shield);
      ctx.strokeStyle = PALETTE.player;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = PALETTE.player;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEffects(state) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of state.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.8;
      ctx.strokeStyle = '#eef4ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      ctx.globalAlpha = Math.min(1, pop.life / pop.maxLife * 2);
      ctx.font = `700 ${pop.text === 'HULL BREACH' ? 26 : 20}px ${FONT}`;
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best) {
    ctx.textBaseline = 'alphabetic';
    // Score, top-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('SCORE', 44, 62);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(String(state.score), 44, 100);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, 44, 122);
    // Combo gauge, under the score.
    if (state.combo > 1 || state.comboTimer > 0) {
      ctx.fillStyle = state.combo >= 8 ? PALETTE.gold : PALETTE.player;
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText(`COMBO x${state.combo}`, 44, 156);
      const w = 150;
      ctx.fillStyle = '#1b2447';
      ctx.fillRect(44, 166, w, 8);
      ctx.fillStyle = state.combo >= 8 ? PALETTE.gold : PALETTE.player;
      ctx.fillRect(44, 166, w * Math.max(0, state.comboTimer / 3.6), 8);
    }
    // Wave, top-centre, with the wave progress bar.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('WAVE', FIELD.width / 2, 62);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(String(state.wave), FIELD.width / 2, 100);
    const bw = 180;
    ctx.fillStyle = '#1b2447';
    ctx.fillRect(FIELD.width / 2 - bw / 2, 110, bw, 6);
    ctx.fillStyle = PALETTE.weaver;
    ctx.fillRect(FIELD.width / 2 - bw / 2, 110, bw * (state.waveTime / 24), 6);
    // Hull hearts, top-right.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('HULL', FIELD.width - 44, 62);
    for (let i = 0; i < HULLS; i += 1) {
      drawHeart(ctx, FIELD.width - 52 - i * 34, 92, 30, PALETTE.danger, i < state.hulls);
    }
    // Dash gauge, bottom-centre.
    const p = state.player;
    const ready = p.dashCooldown <= 0;
    const frac = ready ? 1 : 1 - p.dashCooldown / 1.05;
    const dw = 220;
    ctx.textAlign = 'center';
    ctx.fillStyle = ready ? PALETTE.player : PALETTE.muted;
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(ready ? 'PULSE READY — SPACE / CLICK' : 'PULSE CHARGING', FIELD.width / 2, FIELD.height - 52);
    ctx.fillStyle = '#1b2447';
    roundRect(ctx, FIELD.width / 2 - dw / 2, FIELD.height - 44, dw, 10, 5);
    ctx.fill();
    ctx.fillStyle = ready ? PALETTE.player : '#3d6a86';
    if (frac > 0) {
      roundRect(ctx, FIELD.width / 2 - dw / 2, FIELD.height - 44, dw * frac, 10, 5);
      ctx.fill();
    }
  }

  function drawBanner(state) {
    if (state.bannerTime <= 0) return;
    const a = Math.min(1, state.bannerTime / 0.4, (1.6 - state.bannerTime) / 0.2 + 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.textAlign = 'center';
    ctx.font = `800 64px ${FONT}`;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 30;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(state.banner, FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.restore();
  }

  function dimOverlay(alpha) {
    ctx.fillStyle = `rgba(4, 6, 16, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(13, 19, 48, 0.92)';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(state, best) {
    dimOverlay(0.45);
    ctx.textAlign = 'center';
    ctx.font = `800 92px ${FONT}`;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 42;
    ctx.fillStyle = '#eafcff';
    ctx.fillText('PULSEWAKE', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.player;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('DASH THROUGH THE SHARDS  ·  FEED THE COMBO  ·  SURVIVE THE WAVES', FIELD.width / 2, 296);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 19px ${FONT}`;
    ctx.fillText('WASD / arrows or hold the mouse to steer  —  SPACE / click to pulse dash', FIELD.width / 2, 348);
    ctx.fillText('Collect green cells. Dash through drones to shatter them. Graze one for a bonus.', FIELD.width / 2, 378);
    ctx.fillText('Three hulls. Every 24 seconds a harder wave pours in.', FIELD.width / 2, 408);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`BEST  ${best}`, FIELD.width / 2, 452);
    }
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 26px ${FONT}`;
      ctx.fillText('PRESS ENTER OR CLICK TO START', FIELD.width / 2, 520);
    }
  }

  function drawPaused() {
    dimOverlay(0.6);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText('P or Enter to resume', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function drawOver(state, best) {
    dimOverlay(0.55);
    const w = 560;
    const h = 420;
    const x = FIELD.width / 2 - w / 2;
    const y = FIELD.height / 2 - h / 2 - 10;
    panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('GAME OVER', FIELD.width / 2, y + 66);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, y + 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(String(state.score), FIELD.width / 2, y + 172);
    ctx.fillStyle = state.score >= best && state.score > 0 ? PALETTE.gold : PALETTE.muted;
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(state.score >= best && state.score > 0 ? 'NEW BEST!' : `BEST  ${best}`, FIELD.width / 2, y + 206);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 19px ${FONT}`;
    const stats = `WAVE ${state.wave}   ·   CELLS ${state.stats.cells}   ·   SHATTERED ${state.stats.shattered}   ·   GRAZES ${state.stats.grazes}`;
    ctx.fillText(stats, FIELD.width / 2, y + 252);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 17px ${FONT}`;
    ctx.fillText('The arena goes dark. The pulse wakes again.', FIELD.width / 2, y + 292);
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText('PRESS ENTER TO RESTART', FIELD.width / 2, y + 352);
    }
  }

  function draw(state, screen, best) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, view.w, view.h);
    const shakeX = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 14 : 0;
    const shakeY = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 14 : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + shakeX * view.scale, view.oy + shakeY * view.scale);
    drawBackground(state);
    for (const c of state.cells) drawCell(c);
    for (const d of state.drones) drawDrone(d);
    if (screen !== SCREEN_TITLE || state.time > 0) drawPlayer(state.player, state.time);
    drawEffects(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER) drawHud(state, best);
    drawBanner(state);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 46, 77, ${state.flash * 0.28})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, resize };
}
