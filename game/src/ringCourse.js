// The ring course: ten numbered gates hung over the archipelago. Each ring
// is a fat torus the pilot threads, with its number floating above it. The
// next ring burns bright gold with a light pillar under it; passed rings
// turn green, the rest wait in dim bronze.

import * as THREE from 'three';
import { RING_COURSE, RING_RADIUS } from './config.js';

const COLOR_NEXT = 0xffc44d;
const COLOR_WAITING = 0xa87c3e;
const COLOR_PASSED = 0x4fe08a;

/** A canvas sprite texture carrying the ring's number. */
function numberSprite(n) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.fillStyle = 'rgba(20,18,30,0.72)';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#ffc44d';
  g.stroke();
  g.fillStyle = '#ffe9b8';
  g.font = 'bold 64px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(17, 17, 1);
  return sprite;
}

/**
 * Build the course into the scene. Returns an object with the ring world
 * positions/normals for the pass check, and setProgress(collected) to
 * recolour the gates: [0, collected) passed, collected is next.
 */
export function buildRingCourse(scene) {
  const rings = [];
  const group = new THREE.Group();
  const count = RING_COURSE.length;

  for (let i = 0; i < count; i += 1) {
    const def = RING_COURSE[i];
    // Face each ring along the course: from the previous gate (or the
    // runway for the first) toward the next one (or home for the last).
    const prev = i === 0 ? { x: 0, z: 130 } : RING_COURSE[i - 1];
    const next = i === count - 1 ? { x: 0, z: -120 } : RING_COURSE[i + 1];
    const dirX = next.x - prev.x;
    const dirZ = next.z - prev.z;
    const yaw = Math.atan2(dirX, dirZ);

    const material = new THREE.MeshBasicMaterial({ color: COLOR_WAITING });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 1.15, 10, 40), material);
    torus.position.set(def.x, def.alt, def.z);
    torus.rotation.y = yaw;
    group.add(torus);

    const number = numberSprite(i + 1);
    number.position.set(def.x, def.alt + RING_RADIUS + 9, def.z);
    group.add(number);

    // A soft pillar of light under the ring so it reads from far away.
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 3.4, def.alt, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: COLOR_NEXT, transparent: true, opacity: 0.0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    pillar.position.set(def.x, def.alt / 2, def.z);
    group.add(pillar);

    rings.push({
      index: i,
      x: def.x,
      y: def.alt,
      z: def.z,
      label: def.label,
      // Unit normal of the ring's plane, for the crossing check.
      nx: Math.sin(yaw),
      nz: Math.cos(yaw),
      material,
      pillar: pillar.material,
      torus,
    });
  }
  scene.add(group);

  function setProgress(collected) {
    for (const ring of rings) {
      if (ring.index < collected) {
        ring.material.color.setHex(COLOR_PASSED);
        ring.pillar.opacity = 0;
      } else if (ring.index === collected) {
        ring.material.color.setHex(COLOR_NEXT);
        ring.pillar.opacity = 0.16;
      } else {
        ring.material.color.setHex(COLOR_WAITING);
        ring.pillar.opacity = 0;
      }
    }
  }
  setProgress(0);

  /** Signed distance of a point from a ring's plane (along its normal). */
  function signedDistance(ring, x, z) {
    return (x - ring.x) * ring.nx + (z - ring.z) * ring.nz;
  }

  let nextIndex = 0;
  const baseSetProgress = setProgress;
  setProgress = function setProgressPulse(collected) {
    nextIndex = collected;
    baseSetProgress(collected);
  };

  /** Breathe the next gate: a slow pulse so the eye finds it at range. */
  function update(t) {
    for (const ring of rings) {
      const s = ring.index === nextIndex ? 1 + Math.sin(t * 2.4) * 0.035 : 1;
      ring.torus.scale.set(s, s, s);
      if (ring.index === nextIndex) ring.pillar.opacity = 0.13 + Math.sin(t * 2.4) * 0.05;
    }
  }

  return { rings, setProgress, signedDistance, update };
}
