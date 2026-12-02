// Screenshot scenes behind ?shot=cover|play|wave2|gameover. Each one plays the real
// rules forward from a fresh world for as long as it takes, steered by an autopilot
// (chase the nearest cell, flee the nearest drone, dash through a drone lined up
// ahead), so the frame is what a real game looks like and the same seed always gives
// the same frame. The game-over scene uses a reckless pilot that never dodges, so it
// is caught out the way a hurried player is.

import { STEP } from './config.js';
import {
  EVENT_GRAZE, EVENT_OVER, KIND_CHASER, KIND_WEAVER,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const LIMIT_SECONDS = 300;

/** Steer toward the nearest cell, away from any drone closer than 150, dash when a
 * drone is lined up ahead inside dash range. Slows near the cell so the ship settles
 * onto it instead of orbiting past it. Returns { sx, sy, dash }. */
function goodPilot(state) {
  const p = state.player;
  let tx = 0;
  let ty = 0;
  let nearestCell = null;
  let nearestCellDist = Infinity;
  for (const c of state.cells) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < nearestCellDist) {
      nearestCellDist = d;
      nearestCell = c;
    }
  }
  if (nearestCell) {
    const mag = Math.max(0.25, Math.min(1, nearestCellDist / 160));
    tx += ((nearestCell.x - p.x) / Math.max(1, nearestCellDist)) * mag;
    ty += ((nearestCell.y - p.y) / Math.max(1, nearestCellDist)) * mag;
  }
  let nearestDrone = null;
  let nearestDroneDist = Infinity;
  for (const d of state.drones) {
    const dist = Math.hypot(d.x - p.x, d.y - p.y);
    if (dist < nearestDroneDist) {
      nearestDroneDist = dist;
      nearestDrone = d;
    }
  }
  if (nearestDrone && nearestDroneDist < 170) {
    const w = (170 - nearestDroneDist) / 50;
    tx -= ((nearestDrone.x - p.x) / Math.max(1, nearestDroneDist)) * w;
    ty -= ((nearestDrone.y - p.y) / Math.max(1, nearestDroneDist)) * w;
  }
  const len = Math.hypot(tx, ty);
  if (len > 1) {
    tx /= len;
    ty /= len;
  }
  let dash = false;
  if (nearestDrone && nearestDroneDist < 120 && p.dashCooldown <= 0) {
    const dx = (nearestDrone.x - p.x) / Math.max(1, nearestDroneDist);
    const dy = (nearestDrone.y - p.y) / Math.max(1, nearestDroneDist);
    const ahead = dx * Math.cos(p.heading) + dy * Math.sin(p.heading);
    if (ahead > 0.55 || nearestDroneDist < 55) {
      dash = true;
      tx = dx;
      ty = dy;
    }
  }
  return { sx: tx, sy: ty, dash };
}

/** Reckless pilot: drifts after cells at half pace and slows to a crawl on top of
 * one, never dashes, never flees — the drones close in while it lingers. */
function recklessPilot(state) {
  const p = state.player;
  let nearest = null;
  let nearestDist = Infinity;
  for (const c of state.cells) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = c;
    }
  }
  if (!nearest) return { sx: 0, sy: 0, dash: false };
  const mag = Math.max(0.15, Math.min(1, nearestDist / 120)) * 0.55;
  return {
    sx: ((nearest.x - p.x) / Math.max(1, nearestDist)) * mag,
    sy: ((nearest.y - p.y) / Math.max(1, nearestDist)) * mag,
    dash: false,
  };
}

function stepWorld(world, pilot) {
  return world.step(SAMPLE, pilot(world.state), false);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. cover: wave 2 with the combo at x7. play: a mid-wave-1 frame with
 * the full HUD. wave2: freeze the instant a graze lands in wave 2, so the popup is
 * on screen. gameover: the reckless pilot's run, ended.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    for (let t = 0; t < 13; t += SAMPLE) stepWorld(world, goodPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'cover') {
    for (let t = 0; t < LIMIT_SECONDS; t += SAMPLE) {
      stepWorld(world, goodPilot);
      if (world.state.wave >= 2 && world.state.combo >= 7) break;
      if (world.state.over) world.reset();
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave2') {
    for (let t = 0; t < LIMIT_SECONDS; t += SAMPLE) {
      const events = stepWorld(world, goodPilot);
      if (world.state.wave >= 2 && (events & EVENT_GRAZE)) break;
      if (world.state.over) world.reset();
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'gameover') {
    for (let t = 0; t < LIMIT_SECONDS; t += SAMPLE) {
      const events = stepWorld(world, recklessPilot);
      if (events & EVENT_OVER) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  for (let t = 0; t < 5; t += SAMPLE) world.step(SAMPLE, { sx: 0, sy: 0, dash: false }, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

export { KIND_CHASER, KIND_WEAVER };
