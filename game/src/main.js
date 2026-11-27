// Alap-Alap over the Ember Isles — the game's entry point. Builds the
// world, the plane and the panel, then runs the loop: fixed-step physics
// through gameState, cameras through the director, sound and HUD off the
// events the state machine emits. With ?shot=1..4 it stages a screenshot
// scene instead of starting at the title.

import * as THREE from 'three';
import { PHASE, STEP, WORLD } from './config.js';
import { createWorld } from './worldBuilder.js';
import { buildBushPlane, buildCockpit } from './aircraftBuilder.js';
import { buildRingCourse } from './ringCourse.js';
import { createInstrumentPanel } from './instrumentPanel.js';
import { createGame } from './gameState.js';
import { createInput } from './input.js';
import { createTouchControls } from './touchControls.js';
import { createHud } from './hudRenderer.js';
import { createMinimap } from './minimap.js';
import { createCameraDirector, CAMERA_MODE } from './cameraDirector.js';
import { createSound } from './soundSynth.js';
import { shotNumber, stageShot } from './shotDirector.js';

// A small error trap the headless play-test reads back.
window.__gameErrors = [];
window.addEventListener('error', (event) => {
  window.__gameErrors.push(String(event.message ?? event.error ?? 'unknown'));
});

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 9000);
camera.position.set(14, 16, 140);

const world = createWorld(scene);
const course = buildRingCourse(scene);
const panel = createInstrumentPanel();
const panelTexture = new THREE.CanvasTexture(panel.canvas);
panelTexture.colorSpace = THREE.SRGBColorSpace;
const planeRig = buildBushPlane();
scene.add(planeRig.group);
const cockpitGroup = buildCockpit(panelTexture);
cockpitGroup.visible = false;
scene.add(cockpitGroup);

const game = createGame(course);
const input = createInput();
const touchUi = createTouchControls(input); // a no-op layer on desktop
const hud = createHud();
const minimap = createMinimap();
const director = createCameraDirector(camera);
const sound = createSound();

window.__game = { game, scene, camera };

const shot = shotNumber();
let fixedCamera = null;
if (shot) {
  fixedCamera = stageShot(shot, {
    game,
    course,
    hud,
    setCameraMode: (mode) => {
      if (mode === 'cockpit') director.toggleMode();
    },
  });
  hud.update(game.flight, game);
} else {
  hud.showPhase(PHASE.TITLE);
  hud.setObjective('Press ENTER to fly');
}

/** PAPI logic: how many of the four units burn white on this glide. */
function updatePapi() {
  const rw = WORLD.runway;
  const f = game.flight;
  const distToThreshold = rw.thresholdZ - f.z; // positive while north of it, on a southbound final
  if (game.phase !== PHASE.FLYING || distToThreshold < 20 || distToThreshold > 900 || f.y < rw.surfaceY) {
    world.setPapi(2);
    return;
  }
  const glideDeg = Math.atan2(f.y - rw.surfaceY, distToThreshold) * 180 / Math.PI;
  const whites = glideDeg > 3.9 ? 4 : glideDeg > 3.3 ? 3 : glideDeg > 2.7 ? 2 : glideDeg > 2.1 ? 1 : 0;
  world.setPapi(whites);
}

/** Turn state-machine events into toasts and sounds. */
function presentEvents() {
  for (const event of game.drainEvents()) {
    if (event.type === 'ring') {
      hud.toast(`Ring ${event.index} · +${event.gained}`);
      sound.chime();
    } else if (event.type === 'tookOff') {
      hud.toast('Wheels up');
    } else if (event.type === 'touchdown') {
      hud.toast(`${event.landingLabel} touchdown`);
      sound.thud(1);
    } else if (event.type === 'crashed') {
      hud.fillEndScreen(game.result);
      hud.showPhase(PHASE.CRASHED);
      sound.thud(1.6);
    }
  }
}

let last = performance.now();
let accumulator = 0;
let panelTick = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  input.poll();
  if (!shot) {
    if (input.take('startPressed')) {
      sound.start();
      if (game.phase === PHASE.TITLE) {
        game.start();
        hud.showPhase(PHASE.FLYING); // title card away, HUD up
      }
      else if (game.phase === PHASE.LANDED || game.phase === PHASE.CRASHED) {
        game.reset();
        hud.showPhase(PHASE.TITLE);
      }
    }
    if (input.take('restartPressed') && game.phase !== PHASE.TITLE) {
      game.reset();
      hud.showPhase(PHASE.TITLE);
    }
    if (input.take('cameraPressed') && game.phase === PHASE.FLYING) {
      director.toggleMode();
    }

    accumulator += dt;
    while (accumulator >= STEP) {
      game.step(STEP, input.state);
      accumulator -= STEP;
    }
    presentEvents();
    if (game.phase === PHASE.LANDED && game.result) {
      hud.fillEndScreen(game.result);
      hud.showPhase(PHASE.LANDED);
    }
    hud.setObjective(game.objective());
    touchUi.setPhase(game.phase);
  }

  // The plane and cockpit ride on the flight state every frame. In a
  // staged shot the simulation is frozen but the prop still turns over.
  const f = game.flight;
  if (shot) f.propSpin += dt * 9;
  planeRig.group.position.set(f.x, f.y, f.z);
  planeRig.group.quaternion.copy(director.orient(f));
  planeRig.prop.rotation.z = f.propSpin;
  cockpitGroup.position.copy(planeRig.group.position);
  cockpitGroup.quaternion.copy(planeRig.group.quaternion);

  world.update(dt, t);
  course.update(t);
  updatePapi();

  if (fixedCamera) {
    camera.position.set(fixedCamera.cameraPos.x, fixedCamera.cameraPos.y, fixedCamera.cameraPos.z);
    camera.lookAt(fixedCamera.lookAt.x, fixedCamera.lookAt.y, fixedCamera.lookAt.z);
    planeRig.group.visible = true;
    cockpitGroup.visible = false;
  } else {
    director.update(dt, f, game.phase, { planeGroup: planeRig.group, cockpitGroup });
  }

  // The panel is only drawn while it can be seen (cockpit view, or the
  // staged cockpit shot), and at half rate — needles move smoothly anyway.
  const panelVisible = cockpitGroup.visible;
  panelTick += 1;
  if (panelVisible && panelTick % 2 === 0) {
    panel.draw(f);
    panelTexture.needsUpdate = true;
  }

  hud.update(f, game);
  minimap.update(f, game);
  sound.update(f, dt);
  renderer.render(scene, camera);

  if (shot && !window.__shotReady) {
    // A few dozen frames let the smoke, glow sprites and panel settle.
    shotFrames += 1;
    if (shotFrames > 40) window.__shotReady = true;
  }
}
let shotFrames = 0;
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
