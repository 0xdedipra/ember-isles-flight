// Touch controls: an on-screen button layer for phones and tablets.
// It exists only when the device reports a coarse pointer or touch —
// on desktop nothing is built, nothing is restyled, and the staged
// ?shot= screenshots render exactly as before. The buttons feed the
// very same input state the keyboard feeds (see input.js): hold a
// button and the axis stays applied, let go and it centres. CAM and
// RST tap the same edge-triggered flags the C and R keys set.

import { PHASE } from './config.js';

/** True when this device wants touch controls. */
function wantsTouch() {
  const coarse = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: coarse)').matches;
  return coarse || 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
}

export function createTouchControls(input) {
  if (!wantsTouch()) return { enabled: false, setPhase() {} };

  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.className = 'hidden';
  root.innerHTML = `
    <div class="tc-cluster tc-left">
      <button type="button" class="tc-btn" data-tc="thrUp" aria-label="Throttle up">▲<small>THR</small></button>
      <button type="button" class="tc-btn" data-tc="thrDown" aria-label="Throttle down">▼<small>THR</small></button>
    </div>
    <div class="tc-cluster tc-top">
      <button type="button" class="tc-btn tc-small" data-tap="cameraPressed">CAM</button>
      <button type="button" class="tc-btn tc-small" data-tap="restartPressed">RST</button>
    </div>
    <div class="tc-cluster tc-right">
      <button type="button" class="tc-btn tc-pos-up" data-tc="pitchUp" aria-label="Nose up">▲</button>
      <button type="button" class="tc-btn tc-pos-left" data-tc="rollLeft" aria-label="Roll left">◀</button>
      <button type="button" class="tc-btn tc-pos-down" data-tc="pitchDown" aria-label="Nose down">▼</button>
      <button type="button" class="tc-btn tc-pos-right" data-tc="rollRight" aria-label="Roll right">▶</button>
    </div>`;
  document.getElementById('app').appendChild(root);

  // Hold-to-press: track every pointer on each button, so two thumbs
  // can hold throttle and pitch at once and one finger lifting early
  // does not centre an axis the other still holds.
  const heldPointers = new Map();
  function bindHold(el, name) {
    const apply = (pointerId, down) => {
      let set = heldPointers.get(name);
      if (!set) {
        set = new Set();
        heldPointers.set(name, set);
      }
      if (down) set.add(pointerId);
      else set.delete(pointerId);
      input.setTouch(name, set.size > 0);
      el.classList.toggle('active', set.size > 0);
    };
    el.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      try { el.setPointerCapture(event.pointerId); } catch { /* older engines */ }
      apply(event.pointerId, true);
    });
    const release = (event) => apply(event.pointerId, false);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  root.querySelectorAll('[data-tc]').forEach((el) => bindHold(el, el.dataset.tc));

  // One-shot buttons ride the keyboard's edge-triggered flags.
  root.querySelectorAll('[data-tap]').forEach((el) => {
    el.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      input.tap(el.dataset.tap);
      el.classList.add('active');
    });
    const off = () => el.classList.remove('active');
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('contextmenu', (event) => event.preventDefault());
  });

  // The printed hints speak touch now, not keys.
  const keys = document.querySelector('.hud-keys');
  if (keys) keys.textContent = 'Hold the buttons to fly · CAM switches view · rudder stays on the keyboard (A/D)';
  const titleGo = document.querySelector('#title-screen .title-go');
  if (titleGo) titleGo.textContent = 'Tap anywhere to fly';
  const titleControls = document.querySelector('.title-controls');
  if (titleControls) {
    titleControls.innerHTML = '<span><b>THR ▲▼</b> throttle</span><span><b>▲ ▼</b> pitch</span>'
      + '<span><b>◀ ▶</b> roll &amp; turn</span><span><b>CAM</b> cockpit / chase</span><span><b>RST</b> restart</span>';
  }
  const endGo = document.querySelector('#end-screen .title-go');
  if (endGo) endGo.textContent = 'Tap anywhere to fly again';

  let shown = false;
  /** The button layer is up only while a sortie is being flown. */
  function setPhase(phase) {
    const show = phase === PHASE.FLYING;
    if (show === shown) return;
    shown = show;
    root.classList.toggle('hidden', !show);
  }

  return { enabled: true, setPhase };
}
