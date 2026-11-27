// The DOM HUD: the lit readouts a chase-view pilot flies by — altitude,
// speed, heading and vertical speed on the left; score, rings, time and the
// fuel bar on the right; the objective banner up top and toasts in the
// middle. Also owns the title and end screens' show/hide and the end
// screen's score table.

import { PHASE, RING_COURSE } from './config.js';
import { headingDeg } from './flightModel.js';

export function createHud() {
  const el = (id) => document.getElementById(id);
  const hud = el('hud');
  const title = el('title-screen');
  const end = el('end-screen');
  const fields = {
    alt: el('hud-alt'),
    spd: el('hud-spd'),
    hdg: el('hud-hdg'),
    vs: el('hud-vs'),
    score: el('hud-score'),
    rings: el('hud-rings'),
    time: el('hud-time'),
    fuel: el('hud-fuel'),
    objective: el('hud-objective'),
    warn: el('hud-warn'),
    toast: el('hud-toast'),
  };
  const cache = new Map();
  let toastUntil = 0;

  function set(key, element, value) {
    if (cache.get(key) === value) return;
    cache.set(key, value);
    element.textContent = value;
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /** Refresh every readout from the flight and game state. */
  function update(flight, game) {
    set('alt', fields.alt, String(Math.max(0, Math.round(flight.y * 3.281))));
    set('spd', fields.spd, String(Math.round(flight.speed * 1.944)));
    set('hdg', fields.hdg, String(Math.round(headingDeg(flight))).padStart(3, '0'));
    const fpm = Math.round(flight.verticalSpeed * 196.85 / 10) * 10;
    set('vs', fields.vs, `${fpm >= 0 ? '+' : ''}${fpm}`);
    set('score', fields.score, String(Math.round(game.score)));
    set('rings', fields.rings, `${game.ringsCollected}/${RING_COURSE.length}`);
    set('time', fields.time, formatTime(game.time));
    const fuelPct = `${Math.max(0, Math.round(flight.fuel))}%`;
    if (cache.get('fuel') !== fuelPct) {
      cache.set('fuel', fuelPct);
      fields.fuel.style.width = fuelPct;
    }
    // The warning slot serves the stall first, then a low-fuel caution.
    if (flight.stalled) {
      fields.warn.textContent = 'STALL';
      fields.warn.classList.remove('hidden');
    } else if (flight.fuel > 0 && flight.fuel < 18 && !flight.onGround) {
      fields.warn.textContent = 'LOW FUEL';
      fields.warn.classList.remove('hidden');
    } else {
      fields.warn.classList.add('hidden');
    }
    if (performance.now() > toastUntil) fields.toast.classList.add('hidden');
  }

  function setObjective(text) {
    set('objective', fields.objective, text);
  }

  /** Flash a centre-screen message (ring passed, wheels up, and so on). */
  function toast(text, seconds = 2.2) {
    fields.toast.textContent = text;
    fields.toast.classList.remove('hidden');
    toastUntil = performance.now() + seconds * 1000;
  }

  /** Show exactly the overlays a phase wants. */
  function showPhase(phase) {
    title.classList.toggle('hidden', phase !== PHASE.TITLE);
    end.classList.toggle('hidden', !(phase === PHASE.LANDED || phase === PHASE.CRASHED));
    hud.classList.toggle('hidden', phase === PHASE.TITLE);
  }

  /** Fill the end screen from a finished sortie's result. */
  function fillEndScreen(result) {
    el('end-kicker').textContent = result.crashed ? 'Sortie ended early' : 'Sortie complete';
    el('end-title').textContent = result.crashed ? 'Down' : 'Touchdown';
    el('end-grade').textContent = result.grade;
    el('end-rings').textContent = `${result.rings} rings · ${result.ringPoints}`;
    el('end-precision').textContent = String(result.precisionPoints);
    el('end-time').textContent = String(result.timePoints);
    el('end-fuel').textContent = String(result.fuelPoints);
    el('end-landing').textContent = result.crashed ? '—' : `${result.landingLabel} · ${result.landingPoints}`;
    el('end-total').textContent = String(result.total);
    el('end-note').textContent = result.note;
  }

  return { update, setObjective, toast, showPhase, fillEndScreen };
}
