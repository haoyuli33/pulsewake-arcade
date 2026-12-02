// PULSEWAKE simulation: one fixed-step world. The player darts around a walled arena,
// shard drones pour in from the edges in escalating 24-second waves, green energy cells
// drift in to collect, and the pulse dash is the only weapon — dash through a drone to
// shatter it, graze one for a near-miss bonus, keep the combo alive by collecting cells.
//
// step() takes a plain steering object { sx, sy, dash } and returns an event bitmask
// the boot code turns into sounds and announcements. `attract` runs the title-screen
// backdrop: drones wander, cells drift, nothing can hurt the parked ship.

import { CELL, COMBO, DRONE, FIELD, HULLS, PLAYER, POOL, WAVE } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_CELL = 8;
export const EVENT_SHATTER = 16;
export const EVENT_GRAZE = 32;
export const EVENT_DASH = 64;

export const KIND_CHASER = 'chaser';
export const KIND_WEAVER = 'weaver';

function waveCap(wave) {
  return Math.min(DRONE.maxCap, DRONE.fieldCap + DRONE.capPerWave * (wave - 1));
}

function waveInterval(wave) {
  return Math.max(DRONE.minInterval, DRONE.spawnInterval * Math.pow(DRONE.spawnScale, wave - 1));
}

function waveSpeed(kind, wave) {
  const spec = DRONE[kind];
  return spec.speed + spec.speedPerWave * (wave - 1);
}

function turnToward(heading, target, maxTurn) {
  let diff = target - heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
  return heading + turn;
}

export function createWorld(random) {
  const state = {
    time: 0,
    wave: 1,
    waveTime: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    comboProgress: 0,
    hulls: HULLS,
    player: {
      x: FIELD.width / 2, y: FIELD.height / 2,
      vx: 0, vy: 0, heading: -Math.PI / 2,
      radius: PLAYER.radius,
      shield: 0, dashTime: 0, dashCooldown: 0,
      trail: [],
    },
    drones: [],
    cells: [],
    particles: [],
    popups: [],
    rings: [],
    shake: 0,
    flash: 0,
    banner: '',
    bannerTime: 0,
    spawnTimer: 1.2,
    cellTimer: 0.4,
    stats: { cells: 0, shattered: 0, grazes: 0 },
    over: false,
  };

  function spawnDrone() {
    const wave = state.wave;
    const kind = wave >= 2 && random.next() < 0.35 ? KIND_WEAVER : KIND_CHASER;
    const side = random.int(0, 3);
    const m = FIELD.wall + 30;
    let x = m;
    let y = m;
    if (side === 0) { x = random.range(m, FIELD.width - m); y = m; }
    else if (side === 1) { x = random.range(m, FIELD.width - m); y = FIELD.height - m; }
    else if (side === 2) { x = m; y = random.range(m, FIELD.height - m); }
    else { x = FIELD.width - m; y = random.range(m, FIELD.height - m); }
    const heading = Math.atan2(state.player.y - y, state.player.x - x) + random.range(-0.4, 0.4);
    state.drones.push({
      kind, x, y, heading,
      speed: waveSpeed(kind, wave),
      radius: DRONE[kind].radius,
      phase: random.range(0, Math.PI * 2),
      grazed: false,
    });
  }

  function spawnCell() {
    const m = FIELD.wall + 50;
    state.cells.push({
      x: random.range(m, FIELD.width - m),
      y: random.range(m, FIELD.height - m),
      age: 0,
      life: CELL.lifetime,
    });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= POOL.particles) return;
      const angle = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: random.range(0.35, 0.8), maxLife: 0.8,
        size: random.range(2, 5), color,
      });
    }
  }

  function popup(x, y, text, color) {
    if (state.popups.length >= POOL.popups) state.popups.shift();
    state.popups.push({ x, y, text, life: 0.9, maxLife: 0.9, color });
  }

  function ring(x, y, color) {
    if (state.rings.length >= POOL.rings) state.rings.shift();
    state.rings.push({ x, y, r: 8, vr: 420, life: 0.45, maxLife: 0.45, color });
  }

  function addScore(base, x, y, label) {
    const gained = base * state.combo;
    state.score += gained;
    if (label) popup(x, y, `${label} +${gained}`, '#eef4ff');
    return gained;
  }

  function collectCell(cell) {
    addScore(CELL.points, cell.x, cell.y - 14, '');
    state.stats.cells += 1;
    state.comboProgress += 1;
    if (state.comboProgress >= COMBO.cellsPerStep) {
      state.comboProgress = 0;
      if (state.combo < COMBO.max) state.combo += 1;
    }
    state.comboTimer = COMBO.bleedSeconds;
    burst(cell.x, cell.y, '#39ff88', 8, 160);
  }

  function destroyDrone(index, scored) {
    const drone = state.drones[index];
    const color = drone.kind === KIND_CHASER ? '#ff2ec4' : '#ff9a1f';
    burst(drone.x, drone.y, color, 16, 260);
    ring(drone.x, drone.y, color);
    if (scored) {
      addScore(DRONE.shatterPoints, drone.x, drone.y - 16, 'SHATTER');
      state.stats.shattered += 1;
    }
    state.drones.splice(index, 1);
  }

  function hullHit(drone) {
    state.hulls -= 1;
    state.flash = 1;
    state.shake = 1;
    state.combo = 1;
    state.comboProgress = 0;
    state.comboTimer = 0;
    const p = state.player;
    burst(p.x, p.y, '#ff2e4d', 26, 380);
    burst(p.x, p.y, '#37f6ff', 14, 240);
    ring(p.x, p.y, '#ff2e4d');
    popup(p.x, p.y - 30, 'HULL BREACH', '#ff2e4d');
    if (state.hulls <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    p.x = FIELD.width / 2;
    p.y = FIELD.height / 2;
    p.vx = 0;
    p.vy = 0;
    p.shield = PLAYER.shield;
    p.trail.length = 0;
    // Nearby drones are blown clear of the respawn point; they are marked here and
    // swept after the drone loop, so the loop's indices stay valid.
    for (let i = state.drones.length - 1; i >= 0; i -= 1) {
      const d = state.drones[i];
      if (Math.hypot(d.x - p.x, d.y - p.y) < 230) {
        burst(d.x, d.y, '#ff2ec4', 8, 200);
        d.blown = true;
      }
    }
    return EVENT_HIT;
  }

  function reset() {
    state.time = 0;
    state.wave = 1;
    state.waveTime = 0;
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.comboProgress = 0;
    state.hulls = HULLS;
    state.player.x = FIELD.width / 2;
    state.player.y = FIELD.height / 2;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.heading = -Math.PI / 2;
    state.player.shield = 0;
    state.player.dashTime = 0;
    state.player.dashCooldown = 0;
    state.player.trail.length = 0;
    state.drones.length = 0;
    state.cells.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    state.rings.length = 0;
    state.shake = 0;
    state.flash = 0;
    state.banner = 'WAVE 1';
    state.bannerTime = 1.6;
    state.spawnTimer = 1.2;
    state.cellTimer = 0.4;
    state.stats.cells = 0;
    state.stats.shattered = 0;
    state.stats.grazes = 0;
    state.over = false;
    spawnCell();
    spawnCell();
    spawnCell();
    spawnDrone();
    spawnDrone();
  }

  function step(dt, steer, attract) {
    let events = 0;
    const p = state.player;
    state.time += dt;

    // Wave clock and banner.
    if (!attract) {
      state.waveTime += dt;
      if (state.waveTime >= WAVE.seconds) {
        state.wave += 1;
        state.waveTime = 0;
        state.banner = `WAVE ${state.wave}`;
        state.bannerTime = 1.6;
        events |= EVENT_WAVE;
      }
    }
    if (state.bannerTime > 0) state.bannerTime -= dt;

    // Spawning.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = waveInterval(state.wave) * random.range(0.75, 1.25);
      if (state.drones.length < waveCap(state.wave)) spawnDrone();
    }
    state.cellTimer -= dt;
    if (state.cellTimer <= 0) {
      state.cellTimer = CELL.interval * random.range(0.8, 1.2);
      if (state.cells.length < CELL.maxOnField) spawnCell();
    }

    // Player movement: velocity-damped thrust, heading follows travel.
    if (!attract) {
      const sx = steer.sx || 0;
      const sy = steer.sy || 0;
      p.vx += sx * PLAYER.accel * dt;
      p.vy += sy * PLAYER.accel * dt;
      const damp = Math.exp(-PLAYER.damping * dt);
      p.vx *= damp;
      p.vy *= damp;
      if (p.dashTime <= 0) {
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > PLAYER.maxSpeed) {
          p.vx *= PLAYER.maxSpeed / speed;
          p.vy *= PLAYER.maxSpeed / speed;
        }
      }
      if (Math.hypot(p.vx, p.vy) > 24) p.heading = Math.atan2(p.vy, p.vx);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const m = FIELD.wall + p.radius;
      if (p.x < m) { p.x = m; p.vx = Math.max(0, p.vx); }
      if (p.x > FIELD.width - m) { p.x = FIELD.width - m; p.vx = Math.min(0, p.vx); }
      if (p.y < m) { p.y = m; p.vy = Math.max(0, p.vy); }
      if (p.y > FIELD.height - m) { p.y = FIELD.height - m; p.vy = Math.min(0, p.vy); }

      // Pulse dash: a burst along the heading, the only way to shatter a drone.
      if (p.dashCooldown > 0) p.dashCooldown -= dt;
      if (steer.dash && p.dashCooldown <= 0 && p.dashTime <= 0) {
        p.dashTime = PLAYER.dashTime;
        p.dashCooldown = PLAYER.dashCooldown;
        p.vx = Math.cos(p.heading) * PLAYER.dashSpeed;
        p.vy = Math.sin(p.heading) * PLAYER.dashSpeed;
        ring(p.x, p.y, '#37f6ff');
        events |= EVENT_DASH;
      }
      if (p.dashTime > 0) {
        p.dashTime -= dt;
        p.trail.push({ x: p.x, y: p.y, life: 0.28 });
        if (p.trail.length > POOL.trail) p.trail.shift();
      }
      for (let i = p.trail.length - 1; i >= 0; i -= 1) {
        p.trail[i].life -= dt;
        if (p.trail[i].life <= 0) p.trail.splice(i, 1);
      }
      if (p.shield > 0) p.shield -= dt;
    } else {
      p.x = FIELD.width / 2;
      p.y = FIELD.height / 2 + Math.sin(state.time * 1.4) * 8;
      p.heading = -Math.PI / 2 + Math.sin(state.time * 0.6) * 0.2;
    }

    // Drones.
    const dashing = p.dashTime > 0;
    for (let i = state.drones.length - 1; i >= 0; i -= 1) {
      const d = state.drones[i];
      if (!d || d.blown) continue;
      if (attract) {
        d.heading += random.range(-0.6, 0.6) * dt;
        d.phase += dt * 2;
      } else if (d.kind === KIND_CHASER) {
        const target = Math.atan2(p.y - d.y, p.x - d.x);
        d.heading = turnToward(d.heading, target, DRONE.chaser.turnRate * dt);
      } else {
        const target = Math.atan2(p.y - d.y, p.x - d.x);
        d.heading = turnToward(d.heading, target, DRONE.weaver.turnRate * dt);
        d.phase += DRONE.weaver.wobble * dt;
      }
      let vx = Math.cos(d.heading) * d.speed;
      let vy = Math.sin(d.heading) * d.speed;
      if (d.kind === KIND_WEAVER && !attract) {
        const wob = Math.sin(d.phase) * DRONE.weaver.wobbleAmp;
        vx += -Math.sin(d.heading) * wob;
        vy += Math.cos(d.heading) * wob;
      }
      d.x += vx * dt;
      d.y += vy * dt;
      const m = FIELD.wall + d.radius;
      if (d.x < m) { d.x = m; d.heading = Math.PI - d.heading; }
      if (d.x > FIELD.width - m) { d.x = FIELD.width - m; d.heading = Math.PI - d.heading; }
      if (d.y < m) { d.y = m; d.heading = -d.heading; }
      if (d.y > FIELD.height - m) { d.y = FIELD.height - m; d.heading = -d.heading; }

      if (attract) continue;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dashing && dist < p.radius + d.radius + 10) {
        destroyDrone(i, true);
        events |= EVENT_SHATTER;
        continue;
      }
      if (!dashing && p.shield <= 0) {
        if (dist < p.radius + d.radius - 2) {
          events |= hullHit(d);
          if (state.over) break;
          continue;
        }
        if (!d.grazed && dist < DRONE.grazeRadius) {
          d.grazed = true;
          addScore(DRONE.grazePoints, d.x, d.y - 16, 'GRAZE');
          state.stats.grazes += 1;
          events |= EVENT_GRAZE;
        } else if (d.grazed && dist > 130) {
          d.grazed = false;
        }
      }
    }

    // Sweep drones blown clear by a respawn.
    if (state.drones.some((d) => d.blown)) {
      state.drones = state.drones.filter((d) => !d.blown);
    }

    // Cells: drift, age out, collect.
    for (let i = state.cells.length - 1; i >= 0; i -= 1) {
      const c = state.cells[i];
      c.age += dt;
      c.life -= dt;
      if (c.life <= 0) {
        state.cells.splice(i, 1);
        continue;
      }
      if (!attract && Math.hypot(c.x - p.x, c.y - p.y) < p.radius + CELL.radius + 8) {
        collectCell(c);
        state.cells.splice(i, 1);
        events |= EVENT_CELL;
      }
    }

    // Combo bleeds one step after 3.6 s without a cell.
    if (!attract && state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        if (state.combo > 1) {
          state.combo -= 1;
          state.comboTimer = COMBO.bleedSeconds;
        } else {
          state.comboTimer = 0;
        }
      }
    }

    // Particles, popups, rings, shake, flash.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-2.4 * dt);
      pt.vy *= Math.exp(-2.4 * dt);
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const pop = state.popups[i];
      pop.y -= 42 * dt;
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i];
      r.r += r.vr * dt;
      r.life -= dt;
      if (r.life <= 0) state.rings.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.8);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);

    return events;
  }

  reset();
  return { state, reset, step };
}
