// The camera work: a slow orbit for the title and end screens, a chase
// camera that trails the plane without fighting it, and the pilot's own
// seat for cockpit view. Modes blend by lerping position every frame, so
// cutting between them never snaps.

import * as THREE from 'three';
import { PHASE } from './config.js';

export const CAMERA_MODE = { CHASE: 'chase', COCKPIT: 'cockpit' };

export function createCameraDirector(camera) {
  const director = {
    mode: CAMERA_MODE.CHASE,
    orbitAngle: 0.6,
    smoothed: new THREE.Vector3(0, 30, 60),
    ready: false,
  };
  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const planeQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  /** The plane's orientation as a quaternion, shared with the renderer. */
  function orient(flight) {
    euler.set(flight.pitch, -flight.heading, -flight.roll, 'YXZ');
    planeQuat.setFromEuler(euler);
    return planeQuat;
  }

  /**
   * Place the camera for this frame.
   * rigs: { planeGroup, cockpitGroup } — the groups visibility follows the
   * mode: cockpit view hides the exterior and shows the interior.
   */
  function update(dt, flight, phase, rigs) {
    const t = performance.now() / 1000;
    if (phase === PHASE.TITLE || phase === PHASE.LANDED || phase === PHASE.CRASHED) {
      // A slow cinematic orbit around the parked or parked-out plane.
      director.orbitAngle += dt * 0.07;
      const r = phase === PHASE.TITLE ? 12.5 : 16;
      desired.set(
        flight.x + Math.sin(director.orbitAngle) * r,
        flight.y + 3.4,
        flight.z + Math.cos(director.orbitAngle) * r,
      );
      snapOrLerp(desired, dt, 2.2);
      target.set(flight.x, flight.y + 0.6, flight.z);
      camera.lookAt(target);
      setRig(rigs, false);
      return;
    }

    if (director.mode === CAMERA_MODE.COCKPIT) {
      // From the pilot's seat: position fixed in the airframe, view along
      // the nose with the airframe's own roll, so the panel stays put and
      // the world moves — the way flying feels.
      const q = orient(flight);
      desired.set(0, 0.85, 0.7).applyQuaternion(q).add(new THREE.Vector3(flight.x, flight.y, flight.z));
      camera.position.copy(desired);
      const ahead = new THREE.Vector3(0, 0.1, -30).applyQuaternion(q);
      target.copy(desired).add(ahead);
      camera.up.set(0, 1, 0).applyQuaternion(q);
      camera.lookAt(target);
      camera.up.set(0, 1, 0);
      director.smoothed.copy(desired);
      director.ready = true;
      setRig(rigs, true);
      return;
    }

    // Chase: behind and above, aligned to the heading (not the roll, so
    // the horizon stays readable), closing up gently with speed. Forward
    // is (sin h, -cos h), so behind is the plane's position minus that.
    const back = 11.5 + flight.speed * 0.03;
    const up = 3.8;
    const reach = back * Math.cos(flight.pitch * 0.5);
    desired.set(
      flight.x - Math.sin(flight.heading) * reach,
      flight.y + up - Math.sin(flight.pitch) * 4,
      flight.z + Math.cos(flight.heading) * reach,
    );
    snapOrLerp(desired, dt, 3.4);
    target.set(
      flight.x + Math.sin(flight.heading) * 14,
      flight.y + 1 + Math.sin(flight.pitch) * 6,
      flight.z - Math.cos(flight.heading) * 14,
    );
    camera.lookAt(target);
    setRig(rigs, false);
  }

  function snapOrLerp(pos, dt, rate) {
    if (!director.ready) {
      director.smoothed.copy(pos);
      director.ready = true;
    } else {
      const k = 1 - Math.exp(-dt * rate);
      director.smoothed.lerp(pos, k);
    }
    camera.position.copy(director.smoothed);
  }

  function setRig(rigs, cockpit) {
    if (!rigs) return;
    // In cockpit view the airframe stays visible around the pilot — wing
    // overhead, struts, the spinning prop ahead — with only the canopy
    // glass hidden; the interior group joins it. Outside views show the
    // airframe alone.
    rigs.cockpitGroup.visible = cockpit;
    rigs.planeGroup.visible = true;
    rigs.planeGroup.traverse((child) => {
      if (child.userData && child.userData.hideInCockpit) {
        child.visible = !cockpit;
      }
    });
  }

  function toggleMode() {
    director.mode = director.mode === CAMERA_MODE.CHASE ? CAMERA_MODE.COCKPIT : CAMERA_MODE.CHASE;
    return director.mode;
  }

  return { update, toggleMode, orient, get mode() { return director.mode; } };
}
