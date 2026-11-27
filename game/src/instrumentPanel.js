// The instrument panel: six flight gauges drawn on one canvas that rides
// in the cockpit as a texture — airspeed, attitude, altimeter, heading,
// vertical speed, and a combined engine/fuel gauge. Every needle is driven
// by the live flight state, and the whole panel is backlit warm amber, the
// way a real panel glows at dusk.

import { PLANE } from './config.js';

const PANEL_W = 1400;
const PANEL_H = 400;
const AMBER = '#ffb36b';
const CREAM = '#ffe9c4';
const FACE = '#181c22';
const RIM = '#3d434e';

export function createInstrumentPanel() {
  const canvas = document.createElement('canvas');
  canvas.width = PANEL_W;
  canvas.height = PANEL_H;
  const g = canvas.getContext('2d');

  function drawGauge(cx, cy, r, label, drawFace) {
    // Bezel and backlit face.
    g.save();
    g.beginPath();
    g.arc(cx, cy, r + 7, 0, Math.PI * 2);
    g.fillStyle = RIM;
    g.fill();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    const grad = g.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, '#232830');
    grad.addColorStop(1, FACE);
    g.fillStyle = grad;
    g.fill();
    g.shadowColor = 'rgba(255,170,80,0.55)';
    g.shadowBlur = 16;
    drawFace(cx, cy, r);
    g.shadowBlur = 0;
    g.fillStyle = AMBER;
    g.font = '600 19px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(label, cx, cy + r + 30);
    g.restore();
  }

  function needle(cx, cy, angle, len, color = CREAM, width = 5) {
    g.save();
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.shadowColor = 'rgba(255,190,110,0.8)';
    g.shadowBlur = 7;
    g.beginPath();
    g.moveTo(cx - Math.cos(angle) * len * 0.22, cy - Math.sin(angle) * len * 0.22);
    g.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
    g.stroke();
    g.restore();
    g.beginPath();
    g.arc(cx, cy, 7, 0, Math.PI * 2);
    g.fillStyle = '#0c0e12';
    g.fill();
    g.strokeStyle = AMBER;
    g.lineWidth = 2;
    g.stroke();
  }

  function ticks(cx, cy, r, from, to, count, fmt, majorEvery = 1) {
    g.save();
    g.fillStyle = AMBER;
    g.strokeStyle = AMBER;
    g.font = '600 17px ui-monospace, Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i <= count; i += 1) {
      const a = from + (to - from) * (i / count);
      const inner = r * (i % majorEvery === 0 ? 0.78 : 0.86);
      g.lineWidth = i % majorEvery === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
      g.stroke();
      if (fmt && i % majorEvery === 0) {
        g.fillText(fmt(i / count), cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6);
      }
    }
    g.restore();
  }

  // Arc gauges sweep from 135 degrees to 405 degrees (canvas angles).
  const ARC0 = Math.PI * 0.75;
  const ARC1 = Math.PI * 2.25;
  const arcAngle = (frac) => ARC0 + (ARC1 - ARC0) * frac;

  function drawAirspeed(cx, cy, r, state) {
    const kt = state.speed * 1.944;
    ticks(cx, cy, r, ARC0, ARC1, 12, (f) => String(Math.round(f * 120)), 2);
    // The stall band, in red, where the wing gives up.
    g.save();
    g.strokeStyle = '#ff5340';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, r * 0.88, ARC0, arcAngle((PLANE.stallSpeed * 1.944) / 120));
    g.stroke();
    g.restore();
    needle(cx, cy, arcAngle(Math.min(1, kt / 120)), r * 0.8);
    digital(cx, cy, r, `${Math.round(kt)} kt`);
  }

  function drawAttitude(cx, cy, r, state) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    g.rotate(-state.roll);
    const pitchPx = state.pitch * r * 1.5;
    g.fillStyle = '#3d6f9e';
    g.fillRect(-r, -r + pitchPx, r * 2, r * 2);
    g.fillStyle = '#71522f';
    g.fillRect(-r, pitchPx, r * 2, r * 2);
    g.strokeStyle = 'rgba(255,233,196,0.85)';
    g.lineWidth = 2;
    for (const off of [-0.5, -0.25, 0.25, 0.5]) {
      const y = pitchPx + off * r;
      g.beginPath();
      g.moveTo(-r * 0.28, y);
      g.lineTo(r * 0.28, y);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-r, pitchPx);
    g.lineTo(r, pitchPx);
    g.strokeStyle = CREAM;
    g.lineWidth = 3;
    g.stroke();
    g.restore();
    // The fixed aircraft symbol.
    g.save();
    g.strokeStyle = '#ffc44d';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - r * 0.52, cy);
    g.lineTo(cx - r * 0.14, cy);
    g.lineTo(cx - r * 0.14, cy + r * 0.12);
    g.moveTo(cx + r * 0.52, cy);
    g.lineTo(cx + r * 0.14, cy);
    g.lineTo(cx + r * 0.14, cy + r * 0.12);
    g.stroke();
    g.restore();
  }

  function drawAltimeter(cx, cy, r, state) {
    const ft = Math.max(0, state.y * 3.281);
    ticks(cx, cy, r, -Math.PI / 2, Math.PI * 1.5, 10, (f) => String(Math.round(f * 10) % 10), 1);
    needle(cx, cy, -Math.PI / 2 + (ft % 1000) / 1000 * Math.PI * 2, r * 0.82);
    needle(cx, cy, -Math.PI / 2 + (ft % 10000) / 10000 * Math.PI * 2, r * 0.55, AMBER, 4);
    digital(cx, cy, r, `${Math.round(ft)} ft`);
  }

  function drawHeading(cx, cy, r, state) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    g.rotate(-state.heading);
    g.fillStyle = AMBER;
    g.font = '700 24px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cardinals = ['N', 'E', 'S', 'W'];
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      g.save();
      g.rotate(a);
      if (i % 3 === 0) g.fillText(cardinals[i / 3], 0, -r * 0.66);
      else {
        g.fillRect(-1.5, -r * 0.8, 3, r * 0.16);
      }
      g.restore();
    }
    g.restore();
    // Lubber line and a little aeroplane at the top.
    g.save();
    g.fillStyle = '#ffc44d';
    g.beginPath();
    g.moveTo(cx, cy - r * 0.97);
    g.lineTo(cx - 8, cy - r * 0.78);
    g.lineTo(cx + 8, cy - r * 0.78);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawVerticalSpeed(cx, cy, r, state) {
    const fpm = state.verticalSpeed * 196.85;
    ticks(cx, cy, r, ARC0, ARC1, 8, (f) => String(Math.round((f - 0.5) * 4)), 2);
    needle(cx, cy, arcAngle(Math.max(0, Math.min(1, 0.5 + fpm / 4000))), r * 0.8);
    digital(cx, cy, r, `${fpm >= 0 ? '+' : ''}${Math.round(fpm / 10) * 10}`);
  }

  function drawEngine(cx, cy, r, state) {
    const rpm = 620 + state.throttle * 1980;
    ticks(cx, cy, r, ARC0, ARC1, 6, (f) => String(Math.round(f * 3)), 1);
    needle(cx, cy, arcAngle(Math.min(1, rpm / 3000)), r * 0.78);
    // Fuel as a lit bar under the needle's hub.
    g.save();
    const w = r * 1.25;
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(cx - w / 2, cy + r * 0.42, w, 13);
    g.fillStyle = state.fuel < 20 ? '#ff5340' : '#ffb36b';
    g.fillRect(cx - w / 2, cy + r * 0.42, w * (state.fuel / 100), 13);
    g.fillStyle = AMBER;
    g.font = '600 15px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('FUEL', cx, cy + r * 0.42 + 30);
    g.restore();
    digital(cx, cy, r, `${Math.round(rpm)} rpm`);
  }

  function digital(cx, cy, r, text) {
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.55)';
    const w = g.measureText(text).width + 34;
    g.fillRect(cx - w / 2, cy + r * 0.52, w, 25);
    g.fillStyle = CREAM;
    g.font = '600 17px ui-monospace, Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, cx, cy + r * 0.52 + 13);
    g.restore();
  }

  /** Redraw every gauge from the flight state. Call when the panel shows. */
  function draw(state) {
    g.clearRect(0, 0, PANEL_W, PANEL_H);
    const grad = g.createLinearGradient(0, 0, 0, PANEL_H);
    grad.addColorStop(0, '#262b33');
    grad.addColorStop(1, '#14171c');
    g.fillStyle = grad;
    g.fillRect(0, 0, PANEL_W, PANEL_H);
    g.strokeStyle = 'rgba(255,179,107,0.35)';
    g.lineWidth = 3;
    g.strokeRect(4, 4, PANEL_W - 8, PANEL_H - 8);
    const cy = 168;
    const r = 118;
    drawGauge(135, cy, r, 'AIRSPEED', (x, y, rr) => drawAirspeed(x, y, rr, state));
    drawGauge(368, cy, r, 'ATTITUDE', (x, y, rr) => drawAttitude(x, y, rr, state));
    drawGauge(601, cy, r, 'ALTIMETER', (x, y, rr) => drawAltimeter(x, y, rr, state));
    drawGauge(834, cy, r, 'HEADING', (x, y, rr) => drawHeading(x, y, rr, state));
    drawGauge(1067, cy, r, 'VERT SPEED', (x, y, rr) => drawVerticalSpeed(x, y, rr, state));
    drawGauge(1300 - 33, cy, r, 'ENGINE', (x, y, rr) => drawEngine(x, y, rr, state));
    // A maker plate in the corner, the way real panels carry one.
    g.fillStyle = 'rgba(255,179,107,0.75)';
    g.font = '600 16px Georgia, serif';
    g.textAlign = 'right';
    g.fillText('ALAP-ALAP · EMBER ISLES', PANEL_W - 22, PANEL_H - 18);
  }

  return { canvas, draw };
}
