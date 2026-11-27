// Keyboard and mouse input. The flight model reads a plain control state
// (throttle delta, pitch, roll, yaw) once a step; this module owns the DOM
// listeners and turns held keys and mouse drags into that state.

export function createInput() {
  const keys = new Set();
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
    dragging = false;
    dragStart = null;
    mouseSteer = { x: 0, y: 0 };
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
    state.throttleDelta = held('KeyW') - held('KeyS');
    state.pitch = held('ArrowDown') - held('ArrowUp') + mouseSteer.y;
    state.roll = held('ArrowRight') - held('ArrowLeft') + mouseSteer.x;
    state.yaw = held('KeyD') - held('KeyA');
    state.pitch = Math.max(-1, Math.min(1, state.pitch));
    state.roll = Math.max(-1, Math.min(1, state.roll));
  }

  /** Consume an edge-triggered flag (start / camera / restart). */
  function take(flag) {
    const value = state[flag];
    state[flag] = false;
    return value;
  }

  return { state, poll, take };
}
