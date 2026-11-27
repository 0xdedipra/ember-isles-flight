// The flight model: a small arcade-leaning simulation of a bush plane.
// Pure maths on a plain state object — no rendering imports — so the shot
// director and the game loop step exactly the same aeroplane.
//
// Conventions: x east, z south, y up. heading 0 faces north (-z) and grows
// clockwise (compass-style). pitch is nose-up positive, roll is right-wing-
// down positive. Speeds in m/s, angles in radians unless named Deg.

import { PLANE, WORLD } from './config.js';

const DEG = 180 / Math.PI;

export function createFlightState() {
  const rw = WORLD.runway;
  return {
    // Position of the airframe origin (roughly the cockpit floor).
    x: rw.centreX,
    y: rw.surfaceY + PLANE.gearHeight,
    z: rw.farEndZ - 12, // parked near the southern end, facing north
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0, // forward airspeed along the nose
    verticalSpeed: 0,
    throttle: 0,
    fuel: PLANE.fuelStart,
    onGround: true,
    stalled: false,
    crashed: false,
    propSpin: 0, // accumulated propeller angle for the renderer
  };
}

/** Compass heading in degrees, 0..360. */
export function headingDeg(state) {
  const deg = state.heading * DEG;
  return ((deg % 360) + 360) % 360;
}

/** How much of the wing's lift the current airspeed buys, 0..1. */
export function liftFactor(state) {
  return Math.min(1, state.speed / PLANE.stallSpeed);
}

/**
 * Advance the simulation one fixed step.
 * controls: { throttleDelta, pitch, roll, yaw } each in -1..1.
 * groundY: the surface height under the plane (runway or terrain).
 * Returns events: { tookOff, touchedDown } with touchdown sink/offset filled
 * by the caller through the state it passes in `touch` (an object the model
 * writes { sinkRate } into when the wheels meet the ground).
 */
export function stepFlight(state, controls, dt, groundY, touch) {
  const events = { tookOff: false, touchedDown: false };
  if (state.crashed) return events;

  // Throttle lever and fuel.
  state.throttle = clamp(state.throttle + controls.throttleDelta * dt * 0.7, 0, 1);
  const engineOut = state.fuel <= 0;
  const burn = (PLANE.fuelBurnIdle + (PLANE.fuelBurnFull - PLANE.fuelBurnIdle) * state.throttle) * dt;
  state.fuel = Math.max(0, state.fuel - burn);
  const power = engineOut ? 0 : state.throttle;

  // Control authority fades with airspeed; on the ground only the rudder and
  // elevator at speed do anything.
  const authority = state.onGround
    ? clamp(state.speed / PLANE.rotateSpeed, 0, 1)
    : clamp(0.35 + state.speed / PLANE.maxSpeed, 0, 1);

  state.roll = approach(state.roll, controls.roll * 1.05, PLANE.rollRate * dt * (0.4 + authority));
  const pitchInput = controls.pitch * PLANE.pitchRate * authority;
  state.pitch = clamp(state.pitch + pitchInput * dt, -0.62, 0.55);

  // Stall: too slow and the nose drops away no matter what the stick says.
  state.stalled = !state.onGround && state.speed < PLANE.stallSpeed;
  if (state.stalled) {
    state.pitch = approach(state.pitch, -0.34, dt * 0.9);
    state.roll = approach(state.roll, 0, dt * 0.4);
  }

  // Turning: bank does most of it, rudder helps, all of it needs airflow.
  const turnRate = (Math.sin(state.roll) * PLANE.turnFromBank + controls.yaw * PLANE.yawRate * 0.4)
    * clamp(state.speed / PLANE.cruiseSpeed, 0, 1.15);
  state.heading += turnRate * dt;

  // Longitudinal: thrust against drag, gravity trading speed on a climb.
  const thrust = power * PLANE.maxThrust;
  const drag = PLANE.dragK * state.speed * state.speed + PLANE.idleDrag;
  const slope = Math.sin(state.pitch) * 9.4;
  let accel = thrust - drag - slope;
  if (state.onGround) accel -= PLANE.groundRollFriction * (state.throttle < 0.05 ? 1.6 : 0.6);
  state.speed = Math.max(0, state.speed + accel * dt);
  if (engineOut) state.speed = Math.max(0, state.speed - 1.4 * dt);

  // Vertical: the flight path follows the nose, but a slow wing cannot hold
  // the plane up — the shortfall becomes sink. Banked flight spills lift
  // too, so a steep turn costs height unless the pilot pulls.
  const pathClimb = Math.sin(state.pitch) * state.speed;
  const liftShortfall = (1 - liftFactor(state)) * PLANE.gravitySink;
  const bankSpill = (1 - Math.cos(state.roll)) * 6.5;
  let vy = state.onGround ? 0 : pathClimb - liftShortfall * (state.speed > 2 ? 1 : 0) - bankSpill;
  if (state.stalled) vy -= 5.5;

  // Integrate position along the heading.
  const forwardX = Math.sin(state.heading);
  const forwardZ = -Math.cos(state.heading);
  state.x += forwardX * state.speed * Math.cos(state.pitch) * dt;
  state.z += forwardZ * state.speed * Math.cos(state.pitch) * dt;
  state.y += vy * dt;
  state.verticalSpeed = vy;

  // Ground contact.
  const floorY = groundY + PLANE.gearHeight;
  if (state.y <= floorY) {
    if (!state.onGround) {
      events.touchedDown = true;
      if (touch) {
        touch.sinkRate = -vy;
        touch.speed = state.speed;
      }
      // A heavy arrival or a wing dropped into the dirt ends the sortie.
      if (-vy > 7.5 || Math.abs(state.roll) > 0.55 || state.speed > 78) {
        state.crashed = true;
      }
    }
    state.y = floorY;
    state.onGround = true;
    if (state.speed < PLANE.rotateSpeed) {
      state.pitch = approach(state.pitch, 0, dt * 3);
      state.verticalSpeed = 0;
    }
  } else if (state.onGround && state.y > floorY + 0.05) {
    state.onGround = false;
    events.tookOff = true;
  }
  if (state.onGround && state.speed >= PLANE.rotateSpeed && state.pitch > 0.06) {
    // Rotation: enough speed and a raised nose lifts her off.
    state.onGround = false;
    state.y = floorY + 0.4;
    events.tookOff = true;
  }

  state.propSpin += dt * (2 + power * 46) * (state.speed > 1 || state.throttle > 0.03 ? 1 : 0.25);
  return events;
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function approach(value, target, maxDelta) {
  if (value < target) return Math.min(target, value + maxDelta);
  return Math.max(target, value - maxDelta);
}
