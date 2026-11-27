// The minimap: a GTA-style circular plot in the bottom-left of the HUD.
// The world turns under the plane so her heading is always up; a fixed
// arrow at the centre is the plane, an N rides the rim at true north, the
// rings burn gold as blips (the next one large, numbered and pulsing) and
// home strip lights up once every ring is flown. The terrain is the
// game's own archipelago — the same island, volcano, town, lighthouse and
// bridge numbers worldBuilder.js builds from — painted once onto an
// offscreen chart and then rotated under the plane each frame, so the
// per-frame cost is one image and a handful of dots.

import { PHASE, RING_COURSE, WORLD } from './config.js';
import { MAP_FEATURES } from './worldBuilder.js';

const TAU = Math.PI * 2;
const VIEW_RADIUS = 720; // metres of world from the centre to the rim
const EXTENT = 1500; // the offscreen chart covers ±EXTENT metres
const OFF_SCALE = 0.22; // chart pixels per metre

// The chart palette, lifted from the 3D world's own colours.
const SEA = '#175d7c';
const SEA_DEEP = '#12486a';
const SAND = '#d9b77c';
const GRASS = '#5d8a43';
const DEEP_GRASS = 'rgba(71, 112, 58, 0.55)';
const BASALT = '#4e4038';
const ROCK = '#6b5646';
const EMBER = '#ff5a1e';
const GOLD = '#ffc44d';
const PASSED = '#4fe08a';
const CREAM = '#ffe9c9';

/** Paint the static chart once: sea, isles, landmarks and the strip. */
function paintChart() {
  const size = Math.round(EXTENT * 2 * OFF_SCALE);
  const chart = document.createElement('canvas');
  chart.width = chart.height = size;
  const g = chart.getContext('2d');
  const px = (x) => (x + EXTENT) * OFF_SCALE;
  const pz = (z) => (z + EXTENT) * OFF_SCALE;
  const disc = (x, z, rMeters, fill) => {
    g.beginPath();
    g.arc(px(x), pz(z), rMeters * OFF_SCALE, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };

  g.fillStyle = SEA;
  g.fillRect(0, 0, size, size);

  // The isles: a sand rim, a grass heart, a darker green core.
  for (const isle of MAP_FEATURES.islands) {
    disc(isle.x, isle.z, isle.r, SAND);
    disc(isle.x, isle.z, isle.r * 0.84, GRASS);
    disc(isle.x, isle.z, isle.r * 0.5, DEEP_GRASS);
  }
  // The main island's green shoulder.
  disc(MAP_FEATURES.mainPeak.x, MAP_FEATURES.mainPeak.z, MAP_FEATURES.mainPeak.r * 0.8, 'rgba(71, 112, 58, 0.35)');

  // The volcano: a basalt cone with an ember heart, over its own isle.
  const v = MAP_FEATURES.volcano;
  disc(v.x, v.z, v.r, BASALT);
  disc(v.x, v.z, v.r * 0.55, ROCK);
  g.save();
  g.shadowColor = EMBER;
  g.shadowBlur = 16;
  disc(v.x, v.z, 30, EMBER);
  g.restore();

  // The harbour town: a warm patch of rooftops above the bay.
  const town = MAP_FEATURES.town;
  disc(town.x, town.z, town.r * 0.6, 'rgba(233, 220, 196, 0.45)');
  g.fillStyle = 'rgba(253, 243, 227, 0.85)';
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.4;
    const d = (i % 3) * town.r * 0.2 + 6;
    g.fillRect(px(town.x + Math.cos(a) * d) - 2, pz(town.z + Math.sin(a) * d * 0.8) - 2, 4, 4);
  }

  // The suspension bridge: a pale deck line shore to shore.
  const b = MAP_FEATURES.bridge;
  g.beginPath();
  g.moveTo(px(b.ax), pz(b.az));
  g.lineTo(px(b.bx), pz(b.bz));
  g.strokeStyle = '#d8cfc0';
  g.lineWidth = Math.max(3, 7 * OFF_SCALE);
  g.stroke();

  // The lighthouse: a white lamp in a red ring.
  const lh = MAP_FEATURES.lighthouse;
  g.beginPath();
  g.arc(px(lh.x), pz(lh.z), 6.5, 0, TAU);
  g.fillStyle = '#c8402e';
  g.fill();
  g.beginPath();
  g.arc(px(lh.x), pz(lh.z), 3.6, 0, TAU);
  g.fillStyle = '#fff3da';
  g.fill();

  // The strip: dark asphalt with pale edges, drawn a touch wide so it
  // survives the scale — on the chart it is the way home.
  const rw = WORLD.runway;
  const halfW = Math.max(3.4, (rw.width / 2) * OFF_SCALE);
  g.fillStyle = '#3c4148';
  g.fillRect(px(rw.centreX) - halfW, pz(rw.thresholdZ), halfW * 2, (rw.farEndZ - rw.thresholdZ) * OFF_SCALE);
  g.fillStyle = 'rgba(232, 228, 218, 0.9)';
  g.fillRect(px(rw.centreX) - halfW, pz(rw.thresholdZ), 1.2, (rw.farEndZ - rw.thresholdZ) * OFF_SCALE);
  g.fillRect(px(rw.centreX) + halfW - 1.2, pz(rw.thresholdZ), 1.2, (rw.farEndZ - rw.thresholdZ) * OFF_SCALE);

  return chart;
}

export function createMinimap() {
  const canvas = document.getElementById('minimap');
  if (!canvas) return { update() {} };
  const ctx = canvas.getContext('2d');
  const SIZE = canvas.width;
  const C = SIZE / 2;
  const R = C - 8;
  const scale = R / VIEW_RADIUS; // canvas pixels per metre
  const chart = paintChart();
  const chartK = scale / OFF_SCALE;

  // A soft shade at the rim, made once, for depth.
  const shade = ctx.createRadialGradient(C, C, R * 0.55, C, C, R);
  shade.addColorStop(0, 'rgba(10, 8, 18, 0)');
  shade.addColorStop(1, 'rgba(10, 8, 18, 0.28)');

  let shown = null; // last visibility pushed to the DOM

  /** World point -> minimap canvas point, heading-up. */
  function toScreen(flight, cos, sin, x, z) {
    const dx = x - flight.x;
    const dz = z - flight.z;
    return [C + (dx * cos + dz * sin) * scale, C + (-dx * sin + dz * cos) * scale];
  }

  function draw(flight, game) {
    const t = performance.now() / 1000;
    const h = flight.heading;
    const cos = Math.cos(h);
    const sin = Math.sin(h);
    const collected = game.ringsCollected;
    const landing = collected >= RING_COURSE.length;
    const target = landing
      ? { x: WORLD.runway.centreX, z: (WORLD.runway.thresholdZ + WORLD.runway.farEndZ) / 2 }
      : RING_COURSE[collected];

    ctx.clearRect(0, 0, SIZE, SIZE);

    // The backing disc the chart floats on.
    ctx.beginPath();
    ctx.arc(C, C, R + 4, 0, TAU);
    ctx.fillStyle = 'rgba(8, 11, 22, 0.62)';
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, R, 0, TAU);
    ctx.clip();

    // Deep sea anywhere the chart does not reach.
    ctx.fillStyle = SEA_DEEP;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // The chart itself, turned so the plane's heading is up.
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(-h);
    const ox = (flight.x + EXTENT) * OFF_SCALE;
    const oy = (flight.z + EXTENT) * OFF_SCALE;
    ctx.drawImage(chart, -ox * chartK, -oy * chartK, chart.width * chartK, chart.height * chartK);
    ctx.restore();

    // A quiet range ring at half the plot's reach.
    ctx.beginPath();
    ctx.arc(C, C, R * 0.55, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 240, 214, 0.13)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // On the landing phase the strip itself becomes the blip: a gold
    // line down its length, breathing so the eye finds home.
    if (landing) {
      const rw = WORLD.runway;
      const [ax, ay] = toScreen(flight, cos, sin, rw.centreX, rw.thresholdZ);
      const [bx, by] = toScreen(flight, cos, sin, rw.centreX, rw.farEndZ);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = `rgba(255, 196, 77, ${0.45 + 0.3 * Math.sin(t * 3.2)})`;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Ring blips: flown gates dim to green ghosts, the gates ahead wait
    // in gold, and the next gate is the plot's whole point.
    for (let i = 0; i < RING_COURSE.length; i += 1) {
      const ring = RING_COURSE[i];
      const [sx, sy] = toScreen(flight, cos, sin, ring.x, ring.z);
      const dist = Math.hypot(sx - C, sy - C);
      if (i < collected) {
        if (dist > R + 10) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 7, 0, TAU);
        ctx.fillStyle = 'rgba(79, 224, 138, 0.38)';
        ctx.fill();
      } else if (i === collected) {
        // The pulse runs even when the gate is off the plot — the edge
        // arrow below is drawn from this same point.
        const pulse = (t * 0.9) % 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 17 + pulse * 13, 0, TAU);
        ctx.strokeStyle = `rgba(255, 196, 77, ${0.55 * (1 - pulse)})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, sy, 17, 0, TAU);
        ctx.fillStyle = GOLD;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(24, 16, 4, 0.9)';
        ctx.stroke();
        ctx.fillStyle = '#241a08';
        ctx.font = 'bold 20px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), sx, sy + 1);
      } else {
        if (dist > R + 10) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 8, 0, TAU);
        ctx.fillStyle = 'rgba(255, 196, 77, 0.72)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(24, 16, 4, 0.55)';
        ctx.stroke();
      }
    }

    // Rim shade for depth.
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.restore();

    // The rim: a warm lit edge over a dark seat.
    ctx.beginPath();
    ctx.arc(C, C, R + 1, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 179, 107, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(C, C, R - 2, 0, TAU);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // An edge arrow when the objective is off the plot.
    const [tx, ty] = toScreen(flight, cos, sin, target.x, target.z);
    const tDist = Math.hypot(tx - C, ty - C);
    if (tDist > R - 6) {
      const ang = Math.atan2(ty - C, tx - C);
      const ex = C + Math.cos(ang) * (R - 17);
      const ey = C + Math.sin(ang) * (R - 17);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, 8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fillStyle = GOLD;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(24, 16, 4, 0.85)';
      ctx.stroke();
      ctx.restore();
    }

    // True north rides the rim, wherever the world has turned to.
    const nx = C - sin * (R - 17);
    const ny = C - cos * (R - 17);
    ctx.beginPath();
    ctx.arc(nx, ny, 15, 0, TAU);
    ctx.fillStyle = 'rgba(10, 13, 26, 0.82)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 233, 201, 0.75)';
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 1);

    // The plane: a fixed cream arrow at the centre, always up.
    ctx.beginPath();
    ctx.moveTo(C, C - 16);
    ctx.lineTo(C - 11, C + 11);
    ctx.lineTo(C, C + 5);
    ctx.lineTo(C + 11, C + 11);
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(20, 14, 6, 0.85)';
    ctx.stroke();
  }

  /** Refresh the plot from the flight and game state; fly-phase only. */
  function update(flight, game) {
    const show = game.phase === PHASE.FLYING;
    if (show !== shown) {
      shown = show;
      canvas.classList.toggle('hidden', !show);
    }
    if (show) draw(flight, game);
  }

  return { update };
}
