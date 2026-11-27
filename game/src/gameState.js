// The sortie itself: phases, the ring-by-ring progress, landing judgement
// and scoring. Owns the flight state and steps the flight model on the
// fixed step; rendering and sound hang off the events it returns.

import { PHASE, RING_COURSE, SCORE, WORLD } from './config.js';
import { createFlightState, headingDeg, stepFlight } from './flightModel.js';
import { terrainHeight } from './worldBuilder.js';

export function createGame(course) {
  const game = {
    phase: PHASE.TITLE,
    flight: createFlightState(),
    ringsCollected: 0,
    precisionSum: 0,
    score: 0,
    time: 0,
    started: false,
    result: null,
    lastRingSide: null, // signed distance from the next ring's plane, last step
    events: [],
  };

  function reset() {
    game.phase = PHASE.TITLE;
    game.flight = createFlightState();
    game.ringsCollected = 0;
    game.precisionSum = 0;
    game.score = 0;
    game.time = 0;
    game.started = false;
    game.result = null;
    game.lastRingSide = null;
    course.setProgress(0);
  }

  /** Begin the sortie from the title screen. */
  function start() {
    if (game.phase !== PHASE.TITLE) return;
    game.phase = PHASE.FLYING;
    game.started = true;
    game.events.push({ type: 'started' });
  }

  /** The objective line for the HUD, given where the sortie stands. */
  function objective() {
    const f = game.flight;
    if (game.phase === PHASE.TITLE) return 'Press ENTER to fly';
    if (game.ringsCollected < RING_COURSE.length) {
      const ring = RING_COURSE[game.ringsCollected];
      if (f.onGround && game.ringsCollected === 0) return 'Take off — then fly to Ring 1 · Harbour Gate';
      return `Ring ${game.ringsCollected + 1} · ${ring.label}`;
    }
    return 'All rings flown — return and land on the strip, heading south';
  }

  function step(dt, controls) {
    if (game.phase !== PHASE.FLYING) return;
    game.time += dt;
    const f = game.flight;
    const touch = {};
    const groundY = terrainHeight(f.x, f.z);
    const events = stepFlight(f, controls, dt, groundY, touch);

    if (events.tookOff) game.events.push({ type: 'tookOff' });
    if (f.crashed) return finishCrash('She broke up — too hard an arrival, or a wing in the dirt.');
    checkRingPass();
    if (events.touchedDown) judgeTouchdown(touch);
    // Rolling to a stop on the strip after a judged touchdown ends it.
    if (game.phase === PHASE.FLYING && f.onGround && game.result && f.speed < 0.4) {
      game.phase = PHASE.LANDED;
    }
    // A plane that stops on the ground without ever landing properly
    // (rolled out into the grass, say) ends the sortie where it sits.
    if (game.phase === PHASE.FLYING && f.onGround && !game.result && game.time > 4 && f.speed < 0.4 && f.y <= terrainHeight(f.x, f.z) + 2) {
      if (Math.abs(f.x) > 60) finishCrash('Down off the strip, in the rough.');
    }
  }

  /** Ring passing: the plane crosses the next ring's plane inside its hoop. */
  function checkRingPass() {
    if (game.ringsCollected >= RING_COURSE.length) return;
    const ring = course.rings[game.ringsCollected];
    const f = game.flight;
    const side = course.signedDistance(ring, f.x, f.z);
    if (game.lastRingSide !== null && Math.sign(side) !== Math.sign(game.lastRingSide)) {
      const dx = f.x - ring.x;
      const dz = f.z - ring.z;
      const dy = f.y - ring.y;
      const lateral = Math.sqrt(dx * dx + dz * dz - (side * side)) ;
      const offset = Math.sqrt(Math.max(0, lateral * lateral) + dy * dy);
      if (offset < 26) {
        const precision = Math.max(0, 1 - offset / 26);
        game.precisionSum += precision;
        game.ringsCollected += 1;
        const gained = SCORE.ringBase + Math.round(SCORE.ringCentreBonus * precision);
        game.score += gained;
        course.setProgress(game.ringsCollected);
        game.events.push({ type: 'ring', index: game.ringsCollected, gained, precision });
        // The next gate starts with a clean slate: its plane is elsewhere.
        game.lastRingSide = null;
        return;
      }
    }
    game.lastRingSide = side;
  }

  /** Grade a touchdown: on the strip, upright and gentle scores; else down. */
  function judgeTouchdown(touch) {
    const f = game.flight;
    const rw = WORLD.runway;
    const onStrip = Math.abs(f.x - rw.centreX) <= rw.width / 2 + 5
      && f.z >= rw.thresholdZ - 24 && f.z <= rw.farEndZ + 16;
    if (!onStrip) {
      if (game.ringsCollected > 0 || f.y > rw.surfaceY + 4) {
        return finishCrash('Down off the strip — the archipelago is unforgiving.');
      }
      return; // the takeoff roll's first bounce is not a landing
    }
    if (game.result) return; // a bounce after judgement keeps the first grade
    const sink = touch.sinkRate ?? 0;
    let landingPoints;
    let landingLabel;
    if (sink <= 2.2) { landingPoints = SCORE.landing.smooth; landingLabel = 'Silky'; }
    else if (sink <= 4.2) { landingPoints = SCORE.landing.firm; landingLabel = 'Firm'; }
    else if (sink <= 7.5) { landingPoints = SCORE.landing.rough; landingLabel = 'Rough'; }
    else { landingPoints = 0; landingLabel = 'Heavy'; }
    const centreOffset = Math.abs(f.x - rw.centreX);
    if (centreOffset > 5) {
      landingPoints = Math.round(landingPoints * 0.7);
      landingLabel += ', off-centre';
    }
    game.score += landingPoints;
    game.result = buildResult(false, landingPoints, landingLabel, sink);
    game.events.push({ type: 'touchdown', sink, landingLabel });
  }

  function finishCrash(note) {
    game.flight.crashed = true;
    game.result = buildResult(true, 0, '—', 0, note);
    game.phase = PHASE.CRASHED;
    game.events.push({ type: 'crashed' });
  }

  function buildResult(crashed, landingPoints, landingLabel, sink, note = '') {
    const ringPoints = game.ringsCollected * SCORE.ringBase;
    const precisionPoints = Math.round(SCORE.ringCentreBonus * game.precisionSum);
    const timePoints = crashed ? 0 : Math.max(0, Math.round(SCORE.timeBonusMax * (1 - game.time / SCORE.timeBonusSpan)));
    const fuelPoints = crashed ? 0 : Math.round(game.flight.fuel * SCORE.fuelBonusPerUnit);
    const total = game.score + (crashed ? 0 : timePoints + fuelPoints);
    if (!crashed) game.score = total;
    const maxScore = RING_COURSE.length * (SCORE.ringBase + SCORE.ringCentreBonus)
      + SCORE.landing.smooth + SCORE.timeBonusMax + 100 * SCORE.fuelBonusPerUnit;
    const frac = total / maxScore;
    const grade = crashed ? '—' : frac >= 0.82 ? 'S' : frac >= 0.68 ? 'A' : frac >= 0.52 ? 'B' : frac >= 0.36 ? 'C' : 'D';
    return {
      crashed,
      rings: game.ringsCollected,
      ringPoints,
      precisionPoints,
      timePoints,
      fuelPoints,
      landingPoints,
      landingLabel,
      sink,
      total,
      grade,
      note: note || (crashed ? '' : landingNote(sink)),
    };
  }

  function landingNote(sink) {
    if (sink <= 2.2) return 'Grease it on like that every time and the strip crew will cheer.';
    if (sink <= 4.2) return 'A firm arrival — the gear took it and so did the score.';
    return 'She is down, but the engineers will be underneath her all evening.';
  }

  /** Drain the event queue (the loop turns these into toasts and sounds). */
  function drainEvents() {
    const out = game.events;
    game.events = [];
    return out;
  }

  return Object.assign(game, { reset, start, step, objective, drainEvents });
}
