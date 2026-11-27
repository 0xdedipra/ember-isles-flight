// Keyboard, mouse and touch input. The flight model reads a plain
// control state (throttle delta, pitch, roll, yaw) once a step; this
// module owns the DOM listeners and turns held keys, mouse drags and
// held on-screen touch buttons into that state. Touch buttons (built
// by touchControls.js, on touch devices only) report through setTouch
// and tap, and land in exactly the fields the keys land in.

export function createInput() {
  const keys = new Set();
  const touchHeld = new Set(); // names: thrUp thrDown pitchUp pitchDown rollLeft rollRight
  const state = {
    throttleDelta: 0, // -1..1 while S/W held
    pitch: 0, // -1 (nose down) .. 1 (nose up)
    roll: 0, // -1 (left) .. 1 (right)
    yaw: 0, // -1 (left rudder) .. 1 (right rudder)
    startPressed: false, // edge-triggered: Enter or a click asking to start
    cameraPressed: false, // edge-triggered: C
    restartPressed: false, // edge-triggered: R
  };
  let mouseSteer = { x: 0, y: 0 };
  let dragging = false;
  let dragStart = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      return;
    }
    keys.add(event.code);
    if (event.code === 'Enter') state.startPressed = true;
    if (event.code === 'KeyC') state.cameraPressed = true;
    if (event.code === 'KeyR') state.restartPressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    touchHeld.clear();
    dragging = false;
    dragStart = null;
    mouseSteer = { x: 0, y: 0 };
  });

  // A press anywhere asks to start, whatever the pointer: a finger tap
  // on a phone fires pointerdown long before (and more reliably than)
  // the compatibility mouse events below, and the title and end
  // screens are tap-to-fly there. For a mouse this sets the same flag
  // mousedown already sets, so desktop behaviour is unchanged.
  window.addEventListener('pointerdown', () => {
    state.startPressed = true;
  });

  window.addEventListener('mousedown', (event) => {
    state.startPressed = true;
    dragging = true;
    dragStart = { x: event.clientX, y: event.clientY };
  });
  window.addEventListener('mousemove', (event) => {
    if (!dragging || !dragStart) return;
    mouseSteer = {
      x: Math.max(-1, Math.min(1, (event.clientX - dragStart.x) / 220)),
      y: Math.max(-1, Math.min(1, (event.clientY - dragStart.y) / 220)),
    };
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
    dragStart = null;
    mouseSteer = { x: 0, y: 0 };
  });

  /** Refresh the held-key axes; call once per frame before stepping. */
  function poll() {
    const held = (code) => (keys.has(code) ? 1 : 0);
    const touch = (name) => (touchHeld.has(name) ? 1 : 0);
    state.throttleDelta = held('KeyW') - held('KeyS')
      + touch('thrUp') - touch('thrDown');
    state.pitch = held('ArrowDown') - held('ArrowUp') + mouseSteer.y
      + touch('pitchUp') - touch('pitchDown');
    state.roll = held('ArrowRight') - held('ArrowLeft') + mouseSteer.x
      + touch('rollRight') - touch('rollLeft');
    state.yaw = held('KeyD') - held('KeyA');
    state.throttleDelta = Math.max(-1, Math.min(1, state.throttleDelta));
    state.pitch = Math.max(-1, Math.min(1, state.pitch));
    state.roll = Math.max(-1, Math.min(1, state.roll));
  }

  /** Consume an edge-triggered flag (start / camera / restart). */
  function take(flag) {
    const value = state[flag];
    state[flag] = false;
    return value;
  }

  /** Hold or release a touch button's axis (thrUp, pitchDown, ...). */
  function setTouch(name, down) {
    if (down) touchHeld.add(name);
    else touchHeld.delete(name);
  }

  /** Fire an edge-triggered flag from a touch button (CAM / RST). */
  function tap(flag) {
    state[flag] = true;
  }

  return { state, poll, take, setTouch, tap };
}
