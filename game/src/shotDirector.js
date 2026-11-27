// The shot director: ?shot=1..4 poses the REAL game in four scenes for the
// maker's screenshots — the same world, plane, panel and rules, staged at
// deterministic states and frozen (the propeller, smoke and clouds still
// breathe). Nothing here draws anything the game itself cannot show.

import { PHASE, RING_COURSE, WORLD } from './config.js';

/** Read the shot number from the page URL; 0 means a normal game. */
export function shotNumber() {
  const raw = new URLSearchParams(window.location.search).get('shot');
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 0;
}

function placeFlight(game, values) {
  Object.assign(game.flight, values);
}

/**
 * Stage shot n. `rig` carries the pieces main.js wires together:
 * { game, course, cameraDirector, hud, setCameraMode }.
 * Returns a fixed camera placement for shots that frame their own view,
 * or null to use the camera director's normal work.
 */
export function stageShot(n, rig) {
  const { game, course, hud } = rig;
  const rw = WORLD.runway;
  game.reset();

  if (n === 1) {
    // The cover: title screen, Alap-Alap mid-strip at golden hour, the
    // first rings and the volcano ahead of her nose.
    game.phase = PHASE.TITLE;
    placeFlight(game, { x: 0, y: rw.surfaceY + 1.6, z: 36, heading: 0, throttle: 0.12 });
    hud.showPhase(PHASE.TITLE);
    return {
      cameraPos: { x: 14, y: rw.surfaceY + 3.5, z: 54 },
      lookAt: { x: -8, y: rw.surfaceY + 2.5, z: -160 },
    };
  }

  if (n === 2) {
    // Mid-flight, chase view: six rings flown, lining up on the Bridge
    // Span gate with the suspension bridge below, the islet ahead and the
    // sunset sea all around.
    game.phase = PHASE.FLYING;
    game.started = true;
    game.ringsCollected = 6;
    game.precisionSum = 4.9;
    game.score = 6 * 1000 + Math.round(500 * 4.9);
    game.time = 168;
    course.setProgress(6);
    placeFlight(game, {
      x: 648, y: 86, z: -175,
      heading: Math.atan2(700 - 648, -(50 - -175)),
      pitch: -0.02, roll: 0.1, speed: 54, throttle: 0.8, fuel: 57, onGround: false,
    });
    hud.showPhase(PHASE.FLYING);
    hud.setObjective(`Ring 7 · ${RING_COURSE[6].label}`);
    return null; // the chase camera frames it
  }

  if (n === 3) {
    // Cockpit on final: every ring flown, the strip and its PAPI lights
    // ahead, the six gauges lit and alive.
    game.phase = PHASE.FLYING;
    game.started = true;
    game.ringsCollected = RING_COURSE.length;
    game.precisionSum = 7.4;
    game.score = 10 * 1000 + Math.round(500 * 7.4);
    game.time = 236;
    course.setProgress(RING_COURSE.length);
    placeFlight(game, {
      x: 3, y: 24, z: -190,
      heading: Math.PI, pitch: -0.06, roll: 0.01, speed: 33, throttle: 0.34, fuel: 38,
      onGround: false, verticalSpeed: -3.4,
    });
    hud.showPhase(PHASE.FLYING);
    hud.setObjective('FINAL · Runway 18 ahead — land on the numbers');
    rig.setCameraMode('cockpit');
    return null; // the cockpit camera frames it
  }

  // Shot 4: the end screen — down and stopped on the strip, grade panel up.
  game.phase = PHASE.LANDED;
  game.started = true;
  game.ringsCollected = RING_COURSE.length;
  game.precisionSum = 7.4;
  game.score = 10 * 1000 + Math.round(500 * 7.4);
  game.time = 251;
  placeFlight(game, {
    x: 1.5, y: rw.surfaceY + 1.6, z: 42,
    heading: Math.PI, pitch: 0, roll: 0, speed: 0, throttle: 0, fuel: 34, onGround: true,
  });
  // A silky 1.3 m/s arrival, scored through the game's own result builder
  // by replaying its numbers here for the panel.
  const result = {
    crashed: false,
    rings: RING_COURSE.length,
    ringPoints: RING_COURSE.length * 1000,
    precisionPoints: Math.round(500 * 7.4),
    timePoints: 1028,
    fuelPoints: Math.round(34 * 18),
    landingPoints: 2000,
    landingLabel: 'Silky',
    sink: 1.3,
    total: RING_COURSE.length * 1000 + Math.round(500 * 7.4) + 1028 + Math.round(34 * 18) + 2000,
    grade: 'A',
    note: 'Grease it on like that every time and the strip crew will cheer.',
  };
  game.result = result;
  hud.fillEndScreen(result);
  hud.showPhase(PHASE.LANDED);
  return {
    cameraPos: { x: 13, y: rw.surfaceY + 5.2, z: 78 },
    lookAt: { x: 0, y: rw.surfaceY + 2, z: 30 },
  };
}
