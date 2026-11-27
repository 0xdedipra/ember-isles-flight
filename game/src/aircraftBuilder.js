// The aeroplane: Alap-Alap, a coral-and-cream high-wing bush plane built
// from three.js primitives, plus the cockpit interior the pilot sits in.
// The exterior is what the chase camera and the screenshots show; the
// cockpit group carries the dashboard whose panel is a live canvas texture
// drawn by instrumentPanel.js.

import * as THREE from 'three';

const CORAL = 0xe8503a;
const CORAL_DARK = 0xc23a26;
const CREAM = 0xf6e3c0;
const DARK = 0x2a2d33;

function mat(color, roughness = 0.55) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
}

function box(w, h, d, color, x, y, z, roughness) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, roughness));
  m.position.set(x, y, z);
  return m;
}

function cylinderBetween(a, b, radius, color) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat(color, 0.6));
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/**
 * Build the exterior. Returns { group, prop } — the caller spins prop
 * around its z axis by the flight state's propSpin angle. The group's
 * origin is the cockpit floor; the nose points at -z.
 */
export function buildBushPlane() {
  const group = new THREE.Group();
  const coral = mat(CORAL);
  const cream = mat(CREAM);

  // Fuselage: a tapered body from nose to tail. The whole shell hides in
  // cockpit view — the pilot sits inside it, and at eye height its curved
  // top would fill the windshield; the interior group's own cowl reads as
  // the nose instead. Gear and prop stay: they sit below and ahead.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 4.4, 12), coral);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.15, 0.4);
  body.userData.hideInCockpit = true;
  group.add(body);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.15, 2.8, 10), coral);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 0.32, 3.9);
  tailCone.userData.hideInCockpit = true;
  group.add(tailCone);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.66, 12, 10), mat(CORAL_DARK));
  nose.scale.set(1, 0.92, 1.1);
  nose.position.set(0, 0.12, -1.85);
  nose.userData.hideInCockpit = true;
  group.add(nose);
  // Cream cheatline down each side.
  for (const sx of [-1, 1]) {
    const stripe = box(0.04, 0.3, 4.6, CREAM, sx * 0.72, 0.28, 0.6);
    stripe.userData.hideInCockpit = true;
    group.add(stripe);
  }

  // Cabin glass: a tinted canopy the sunset catches. It hides in cockpit
  // view, where the pilot sits behind it and the interior frame takes over.
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.62, 1.5),
    new THREE.MeshPhongMaterial({ color: 0x9fd4e8, shininess: 120, specular: 0xffe0b0 }),
  );
  glass.position.set(0, 0.78, -0.55);
  glass.userData.hideInCockpit = true;
  group.add(glass);

  // High wing with coral tips, on struts. Wing, struts and tail hide in
  // cockpit view too — from the seat the wing's dark underside would cap
  // the windshield, and the tail is behind the pilot regardless.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.15, 1.55), cream);
  wing.position.set(0, 1.18, -0.45);
  wing.userData.hideInCockpit = true;
  group.add(wing);
  for (const sx of [-1, 1]) {
    const tip = box(0.9, 0.17, 1.55, CORAL, sx * 4.15, 1.18, -0.45);
    tip.userData.hideInCockpit = true;
    group.add(tip);
    const strut = cylinderBetween(
      new THREE.Vector3(sx * 0.6, -0.35, -0.9),
      new THREE.Vector3(sx * 2.5, 1.1, -0.55),
      0.045, DARK,
    );
    strut.userData.hideInCockpit = true;
    group.add(strut);
    // Aileron hinge line: a thin dark inset on each wing half.
    const inset = box(3.4, 0.04, 0.2, CORAL_DARK, sx * 2.2, 1.2, 0.28);
    inset.userData.hideInCockpit = true;
    group.add(inset);
  }

  // Tail feathers.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.11, 0.95), cream);
  stab.position.set(0, 0.5, 5.05);
  stab.userData.hideInCockpit = true;
  group.add(stab);
  const fin = box(0.11, 1.25, 1.05, CORAL, 0, 1.05, 5.0);
  fin.userData.hideInCockpit = true;
  group.add(fin);
  const rudder = box(0.09, 1.05, 0.6, CREAM, 0, 0.95, 5.55);
  rudder.userData.hideInCockpit = true;
  group.add(rudder);

  // Fixed gear: two sprung legs, fat tundra tyres and a tail wheel.
  const tyreMat = mat(0x1d1d20, 0.9);
  for (const sx of [-1, 1]) {
    group.add(cylinderBetween(
      new THREE.Vector3(sx * 0.35, -0.3, -0.7),
      new THREE.Vector3(sx * 0.85, -1.25, -0.7),
      0.07, DARK,
    ));
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 14), tyreMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(sx * 0.88, -1.42, -0.7);
    group.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.32, 10), mat(CREAM, 0.4));
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(wheel.position);
    group.add(hub);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10), tyreMat);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.28, 5.2);
  group.add(tailWheel);

  // The propeller: one blade pair through the hub, cream tips, a spinner.
  const prop = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.17, 2.35, 0.05), mat(0x33261a, 0.5));
  prop.add(blade);
  prop.add(box(0.19, 0.3, 0.06, CREAM, 0, 1.05, 0));
  prop.add(box(0.19, 0.3, 0.06, CREAM, 0, -1.05, 0));
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 10), mat(CORAL_DARK, 0.35));
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.18;
  prop.add(spinner);
  prop.position.set(0, 0.12, -2.62);
  group.add(prop);

  return { group, prop };
}

/**
 * Build the cockpit interior shown in cockpit view: dashboard with the
 * instrument panel texture, glareshield, yokes, windshield frame and the
 * top of the coral cowl ahead. panelTexture is a THREE.CanvasTexture the
 * instrument panel module redraws.
 */
export function buildCockpit(panelTexture) {
  const group = new THREE.Group();
  const dashMat = mat(0x22262e, 0.85);

  // Dashboard slab and the panel itself, tilted up toward the pilot. The
  // stack sits low and compact — a real panel top is well below the
  // pilot's eye line, so the strip stays visible over it on final.
  const dash = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.66, 0.3), dashMat);
  dash.position.set(0, 0.35, -0.78);
  dash.rotation.x = -0.16;
  group.add(dash);
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.95, 0.56),
    new THREE.MeshBasicMaterial({ map: panelTexture }),
  );
  // On the pilot's face of the dash slab (whose front sits at z ≈ -0.63),
  // never inside it.
  panel.position.set(0, 0.38, -0.612);
  panel.rotation.x = -0.16;
  group.add(panel);
  // Glareshield brow over the panel.
  const brow = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.09, 0.5), dashMat);
  brow.position.set(0, 0.74, -0.82);
  brow.rotation.x = -0.16;
  group.add(brow);

  // Windshield frame: two raked posts and a header, glass between them.
  const frameMat = mat(CORAL_DARK, 0.5);
  for (const sx of [-1, 1]) {
    const post = box(0.09, 1.15, 0.09, 0, sx * 1.02, 1.15, -0.95);
    post.rotation.x = 0.42;
    post.material = frameMat;
    group.add(post);
    const side = box(0.07, 1.0, 0.07, 0, sx * 1.08, 1.05, 0.15);
    group.add(side);
  }
  // The header lies along the windshield's top edge, raked with the glass —
  // a slim frame bar at the very top of the view, never a floating beam.
  const header = box(2.2, 0.055, 0.07, 0, 0, 1.70, -1.30);
  header.rotation.x = 0.42;
  header.material = frameMat;
  group.add(header);
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0xcfe8ef, transparent: true, opacity: 0.13, shininess: 160, specular: 0xffdfae, depthWrite: false,
  });
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.12), glassMat);
  shield.position.set(0, 1.18, -1.06);
  shield.rotation.x = 0.42;
  group.add(shield);

  // Two yokes on columns, low in front of the panel.
  for (const sx of [-1, 1]) {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), dashMat);
    column.rotation.x = 1.1;
    column.position.set(sx * 0.52, 0.1, -0.62);
    group.add(column);
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 18, Math.PI * 1.35), dashMat);
    yoke.position.set(sx * 0.52, 0.3, -0.5);
    yoke.rotation.z = Math.PI * 0.82;
    group.add(yoke);
  }

  // The cowl top ahead of the windshield, and the prop arc beyond it.
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.34, 1.7), mat(CORAL, 0.45));
  cowl.position.set(0, 0.28, -1.95);
  group.add(cowl);

  // Seat backs and cabin sides close the frame at the edges.
  for (const sx of [-1, 1]) {
    const sidePanel = box(0.08, 0.8, 2.6, 0, sx * 1.12, 0.25, 0.5);
    sidePanel.material = mat(0x3a3f47, 0.9);
    group.add(sidePanel);
  }
  return group;
}
