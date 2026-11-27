// The Ember Isles themselves: sky, sea, terrain, runway, town, lighthouse,
// bridge and the smoking volcano. One seeded layout, built once; the same
// height function that shapes the terrain mesh also answers ground height
// for the flight model, so what you see is exactly what you can hit.

import * as THREE from 'three';
import { WORLD } from './config.js';
import { fbmNoise, mulberry32 } from './random.js';

// Island blobs: centre, radius, height. The volcano isle also gets a cone.
const ISLANDS = [
  { x: 0, z: 60, r: 730, h: 62 },
  { x: -820, z: -880, r: 440, h: 118 },
  { x: 300, z: -820, r: 215, h: 26 },
  { x: 920, z: 60, r: 205, h: 30 },
  { x: -450, z: -370, r: 155, h: 30 },
  { x: 560, z: 500, r: 165, h: 15 },
];
const VOLCANO = { x: -820, z: -880, r: 300, h: 268 };
const MAIN_PEAK = { x: 265, z: -170, h: 34, r: 260 };
const TOWN = { x: 175, z: 215, r: 95, flatY: 11 };
const LIGHTHOUSE = { x: -450, z: -370 };
const BRIDGE = { ax: 655, az: 30, bx: 745, bz: 78 };

// The layout as data, for the minimap: it paints the same archipelago the
// builders below raise, from these very numbers.
export const MAP_FEATURES = {
  islands: ISLANDS,
  volcano: VOLCANO,
  mainPeak: MAIN_PEAK,
  town: TOWN,
  lighthouse: LIGHTHOUSE,
  bridge: BRIDGE,
};

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Ground height above the sea at (x, z), in metres. */
export function terrainHeight(x, z) {
  let h = -12;
  for (const isle of ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z);
    if (d < isle.r) {
      const t = 1 - d / isle.r;
      h = Math.max(h, isle.h * Math.pow(t, 1.35) - 4);
    }
  }
  // The main island's green shoulder, kept clear of the strip.
  const pd = Math.hypot(x - MAIN_PEAK.x, z - MAIN_PEAK.z);
  if (pd < MAIN_PEAK.r) h += MAIN_PEAK.h * Math.pow(1 - pd / MAIN_PEAK.r, 2);
  // Rolling detail, only where land is already up.
  if (h > 1) h += (fbmNoise(x, z, 210, 3, 77) - 0.5) * 15 * Math.min(1, h / 22);
  // The runway shelf: blend to a flat strip at surface height.
  const rw = WORLD.runway;
  const inX = smoothstep(34, 16, Math.abs(x - rw.centreX));
  const inZ = smoothstep(rw.farEndZ + 55, rw.farEndZ + 10, z) * smoothstep(rw.thresholdZ - 55, rw.thresholdZ - 10, z);
  const strip = Math.min(inX, inZ);
  if (strip > 0) h = h * (1 - strip) + rw.surfaceY * strip;
  // The town shelf above the harbour.
  const td = Math.hypot(x - TOWN.x, z - TOWN.z);
  if (td < TOWN.r) {
    const t = smoothstep(TOWN.r, TOWN.r * 0.55, td);
    h = h * (1 - t) + TOWN.flatY * t;
  }
  return h;
}

/** A soft radial-gradient sprite texture, for sun glow, lamp glow and smoke. */
function glowTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Canvas texture for the runway: asphalt, centreline, thresholds, numbers. */
function runwayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#33373c';
  g.fillRect(0, 0, 128, 2048);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  const speckle = mulberry32(31);
  for (let i = 0; i < 500; i += 1) g.fillRect(speckle() * 128, speckle() * 2048, 2, 2);
  g.fillStyle = '#e8e4da';
  g.fillRect(4, 0, 3, 2048);
  g.fillRect(121, 0, 3, 2048);
  // Threshold bars at both ends.
  for (const y0 of [26, 2048 - 26 - 150]) {
    for (let i = 0; i < 4; i += 1) g.fillRect(14 + i * 27, y0, 15, 150);
  }
  // Centreline dashes.
  for (let y = 260; y < 2048 - 260; y += 128) g.fillRect(60, y, 8, 74);
  // The landing numbers, drawn big at the near threshold.
  g.save();
  g.translate(64, 420);
  g.rotate(Math.PI);
  g.font = 'bold 92px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('18', 0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Canvas texture for the town's houses: plaster walls, lit windows. */
function houseTexture(roofColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e9dcc4';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = roofColor;
  g.fillRect(0, 0, 128, 26);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const lit = (row * 3 + col) % 3 !== 2;
      g.fillStyle = lit ? '#ffca7a' : '#4a4238';
      g.fillRect(16 + col * 38, 44 + row * 28, 20, 18);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(scene) {
  const world = { updateFns: [], papiUnits: [] };
  const sunDir = new THREE.Vector3(WORLD.sunDirection.x, WORLD.sunDirection.y, WORLD.sunDirection.z).normalize();

  // Light: a low warm sun and a sky/ground bounce.
  const sun = new THREE.DirectionalLight(0xffb469, 2.7);
  sun.position.copy(sunDir).multiplyScalar(1600);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2c4a5e, 0.85));
  scene.fog = new THREE.Fog(0xf0a56b, 1000, 5400);

  // Sky dome: a gradient shader with the sun's disc and halo baked in.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(6200, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sunDir: { value: sunDir } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 sunDir;
        void main() {
          float h = clamp(vDir.y, -0.08, 1.0);
          vec3 zenith = vec3(0.16, 0.24, 0.45);
          vec3 horizon = vec3(1.0, 0.58, 0.30);
          vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.55));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.0, 0.62, 0.30) * pow(s, 18.0) * 0.35;
          col += vec3(1.0, 0.78, 0.45) * pow(s, 220.0) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  scene.add(sky);

  // Sea.
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD.mapRadius + 2400, 48),
    new THREE.MeshPhongMaterial({ color: 0x175d7c, specular: 0xffc98f, shininess: 110 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);

  // Terrain: one heightfield over the whole archipelago, coloured by
  // height and slope — sand, grass, rock, dark basalt near the volcano.
  const SIZE = 3200;
  const SEG = 150;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xd9b77c);
  const grass = new THREE.Color(0x699a4b);
  const deepGrass = new THREE.Color(0x47703a);
  const rock = new THREE.Color(0x8a7a68);
  const basalt = new THREE.Color(0x4e4038);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = Math.abs(terrainHeight(x + 14, z) - h) + Math.abs(terrainHeight(x, z + 14) - h);
    const nearVolcano = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 90;
    if (h < 3.5) tmp.copy(sand);
    else if (nearVolcano) tmp.copy(basalt).lerp(rock, Math.min(1, h / 160));
    else if (slope > 7 || h > 74) tmp.copy(rock);
    else tmp.copy(deepGrass).lerp(grass, Math.min(1, h / 40));
    if (h < 1.2) tmp.copy(sand);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  scene.add(terrain);

  buildRunway(scene, world);
  buildVolcano(scene, world);
  buildLighthouse(scene);
  buildTown(scene);
  buildBridge(scene);
  buildPalms(scene);
  buildClouds(scene, world);

  world.update = (dt, t) => {
    for (const fn of world.updateFns) fn(dt, t);
  };
  // PAPI: four units beside the threshold; onGlide 0..1 drives how many
  // burn white (on the slope) versus red (below it).
  world.setPapi = (whites) => {
    for (let i = 0; i < world.papiUnits.length; i += 1) {
      const mat = world.papiUnits[i];
      const white = i < whites;
      mat.color.setHex(white ? 0xfff4d6 : 0xff2a1a);
      mat.emissive.setHex(white ? 0xffedb8 : 0xd40f04);
    }
  };
  return world;
}

function buildRunway(scene, world) {
  const rw = WORLD.runway;
  const length = rw.farEndZ - rw.thresholdZ;
  const centreZ = (rw.thresholdZ + rw.farEndZ) / 2;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(rw.width, length),
    new THREE.MeshStandardMaterial({ map: runwayTexture(), roughness: 0.94 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.rotation.z = Math.PI; // numbers read correctly on a southbound final
  strip.position.set(rw.centreX, rw.surfaceY + 0.06, centreZ);
  scene.add(strip);

  // Grass apron under the strip so its edges sit in the field.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(rw.width + 26, length + 44),
    new THREE.MeshStandardMaterial({ color: 0x7a9a52, roughness: 1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(rw.centreX, rw.surfaceY + 0.02, centreZ);
  scene.add(apron);

  // Edge lights: small warm lamps down both sides.
  const lampGeo = new THREE.SphereGeometry(0.24, 8, 6);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb85e, emissiveIntensity: 1.25 });
  for (let z = rw.thresholdZ; z <= rw.farEndZ; z += 25) {
    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(rw.centreX + sx * (rw.width / 2 + 1.6), rw.surfaceY + 0.35, z);
      scene.add(lamp);
    }
  }

  // PAPI units: four boxes on the left of the threshold, lit per-glide.
  for (let i = 0; i < 4; i += 1) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffedb8, emissiveIntensity: 2.2 });
    const unit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), mat);
    unit.position.set(rw.centreX - rw.width / 2 - 4.5, rw.surfaceY + 0.45, rw.thresholdZ + 6 + i * 2.2);
    scene.add(unit);
    world.papiUnits.push(mat);
  }

  // A windsock by the apron.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.6 }),
  );
  pole.position.set(rw.centreX + 16, rw.surfaceY + 3, rw.thresholdZ + 18);
  scene.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 2.6, 8, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xff7a33, roughness: 0.8, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2.3;
  sock.position.set(rw.centreX + 17.2, rw.surfaceY + 5.8, rw.thresholdZ + 18);
  scene.add(sock);
}

function buildVolcano(scene, world) {
  // A truncated cone with a crater bowl and a lake of ember light inside.
  const coneGeo = new THREE.CylinderGeometry(46, VOLCANO.r, VOLCANO.h, 40, 6);
  const pos = coneGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const jitter = (fbmNoise(pos.getX(i) * 0.4 + 9, pos.getZ(i) * 0.4, 60, 2, 5) - 0.5) * 14 * (1 - (y + VOLCANO.h / 2) / VOLCANO.h);
    pos.setX(i, pos.getX(i) + jitter);
    pos.setZ(i, pos.getZ(i) + jitter);
  }
  coneGeo.computeVertexNormals();
  const cone = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0x584439, roughness: 1 }));
  // The cone's skirt starts low, buried in the island's own rise, so no
  // edge ever floats above the terrain.
  cone.position.set(VOLCANO.x, VOLCANO.h / 2 + 26, VOLCANO.z);
  scene.add(cone);

  const lava = new THREE.Mesh(
    new THREE.CircleGeometry(34, 24),
    new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0xff4400, emissiveIntensity: 2.4 }),
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(VOLCANO.x, VOLCANO.h + 24, VOLCANO.z);
  scene.add(lava);

  // Smoke: a column of soft sprites that rise, swell and drift, forever.
  const smokeTex = glowTexture('rgba(235,228,222,0.55)', 'rgba(235,228,222,0)');
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.5 });
  const puffs = [];
  for (let i = 0; i < 22; i += 1) {
    const s = new THREE.Sprite(smokeMat.clone());
    s.userData.phase = i / 22;
    scene.add(s);
    puffs.push(s);
  }
  world.updateFns.push((dt, t) => {
    for (const s of puffs) {
      const p = (s.userData.phase + t * 0.016) % 1;
      const rise = p * 300;
      s.position.set(
        VOLCANO.x + Math.sin(p * 9 + s.userData.phase * 20) * 16 + p * 130,
        VOLCANO.h + 30 + rise,
        VOLCANO.z + Math.cos(p * 7) * 12 + p * 40,
      );
      const scale = 40 + p * 190;
      s.scale.set(scale, scale, 1);
      s.material.opacity = 0.42 * (1 - p) * Math.min(1, p * 6);
    }
  });
}

function buildLighthouse(scene) {
  const x = LIGHTHOUSE.x;
  const z = LIGHTHOUSE.z;
  const baseY = terrainHeight(x, z);
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8402e, roughness: 0.7 });
  for (let i = 0; i < 4; i += 1) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.4 - i * 0.35, 3.7 - i * 0.35, 5.4, 14), i % 2 ? red : white);
    band.position.y = 2.7 + i * 5.4;
    group.add(band);
  }
  const lampRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.1, 3.4, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffc46b, emissiveIntensity: 2.6 }),
  );
  lampRoom.position.y = 23.4;
  group.add(lampRoom);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.4, 10), red);
  cap.position.y = 26.4;
  group.add(cap);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,205,120,0.85)', 'rgba(255,205,120,0)'),
    transparent: true, depthWrite: false,
  }));
  glow.scale.set(46, 46, 1);
  glow.position.y = 23.4;
  group.add(glow);
  group.position.set(x, baseY - 1, z);
  scene.add(group);
}

function buildTown(scene) {
  const rng = mulberry32(4242);
  const roofColors = ['#b5502f', '#8a5a34', '#a03d2a', '#c46a35'];
  const textures = roofColors.map((c) => houseTexture(c));
  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 42; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = 12 + rng() * TOWN.r * 0.82;
    const x = TOWN.x + Math.cos(angle) * dist;
    const z = TOWN.z + Math.sin(angle) * dist * 0.8;
    const w = 7 + rng() * 7;
    const d = 7 + rng() * 6;
    const hgt = 5 + rng() * 6;
    const mat = new THREE.MeshStandardMaterial({ map: textures[i % textures.length], roughness: 0.9 });
    const house = new THREE.Mesh(wallGeo, mat);
    house.scale.set(w, hgt, d);
    house.position.set(x, terrainHeight(x, z) + hgt / 2 - 0.4, z);
    house.rotation.y = rng() * Math.PI;
    scene.add(house);
  }
  // The harbour: a pier reaching into the bay and three simple boats.
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 1 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 64), pierMat);
  pier.position.set(TOWN.x + 40, 1.1, TOWN.z + 105);
  scene.add(pier);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.7 });
  const hull2Mat = new THREE.MeshStandardMaterial({ color: 0xc8503a, roughness: 0.7 });
  [[52, 128, hullMat], [30, 142, hull2Mat], [66, 150, hullMat]].forEach(([ox, oz, m], i) => {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.7, 8.5, 6), m);
    hull.rotation.z = Math.PI / 2;
    hull.rotation.y = Math.PI / 2;
    hull.scale.set(1, 1, 0.62);
    boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 5), pierMat);
    mast.position.y = 3.4;
    boat.add(mast);
    boat.position.set(TOWN.x + ox, 0.7, TOWN.z + oz);
    boat.rotation.y = i * 0.7;
    scene.add(boat);
  });
}

function buildBridge(scene) {
  // A suspension bridge from the main island's east shore to the islet:
  // two towers, a deck, and catenary cables slung between them.
  const a = new THREE.Vector3(BRIDGE.ax, 0, BRIDGE.az);
  const b = new THREE.Vector3(BRIDGE.bx, 0, BRIDGE.bz);
  a.y = terrainHeight(a.x, a.z) + 2;
  b.y = terrainHeight(b.x, b.z) + 2;
  const deckY = Math.max(a.y, b.y) + 9;
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.65 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x8a4a38, roughness: 0.55 });
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mid = a.clone().add(b).multiplyScalar(0.5);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, len + 26), mat);
  deck.position.set(mid.x, deckY, mid.z);
  deck.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(deck);

  const towerGeo = new THREE.BoxGeometry(1.4, 30, 1.4);
  const towerTops = [];
  for (const t of [0.22, 0.78]) {
    const p = a.clone().lerp(b, t);
    for (const side of [-3.1, 3.1]) {
      const tower = new THREE.Mesh(towerGeo, mat);
      const off = new THREE.Vector3(dir.z, 0, -dir.x).normalize().multiplyScalar(side);
      tower.position.set(p.x + off.x, deckY + 12, p.z + off.z);
      scene.add(tower);
    }
    towerTops.push(new THREE.Vector3(p.x, deckY + 27, p.z));
  }
  // Main cables: catenary tubes dipping to the deck between the towers.
  const anchorA = new THREE.Vector3(a.x, deckY + 1, a.z);
  const anchorB = new THREE.Vector3(b.x, deckY + 1, b.z);
  const curve = new THREE.CatmullRomCurve3([
    anchorA,
    towerTops[0],
    new THREE.Vector3(mid.x, deckY + 3.5, mid.z),
    towerTops[1],
    anchorB,
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.32, 5), cableMat);
  scene.add(cable);
  // Hangers.
  for (let i = 1; i < 12; i += 1) {
    const p = curve.getPoint(i / 12);
    if (p.y - deckY < 1.4) continue;
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, p.y - deckY, 4), cableMat);
    hanger.position.set(p.x, (p.y + deckY) / 2, p.z);
    scene.add(hanger);
  }
}

function buildPalms(scene) {
  // Instanced palms scattered on the low ground of every island.
  const rng = mulberry32(90210);
  const spots = [];
  for (let i = 0; i < 260 && spots.length < 130; i += 1) {
    const isle = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const x = isle.x + (rng() - 0.5) * isle.r * 1.5;
    const z = isle.z + (rng() - 0.5) * isle.r * 1.5;
    const h = terrainHeight(x, z);
    if (h > 4 && h < 30 && Math.abs(x) > 30) spots.push({ x, z, h, s: 0.8 + rng() * 0.7, lean: rng() * 0.24 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 6.4, 5);
  trunkGeo.translate(0, 3.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 });
  const frondGeo = new THREE.ConeGeometry(2.9, 1.1, 7);
  frondGeo.translate(0, 6.6, 0);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3f7a36, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  spots.forEach((s, i) => {
    e.set(s.lean, rng() * Math.PI, s.lean * 0.6);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(s.x, s.h - 0.3, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
    trunks.setMatrixAt(i, m);
    fronds.setMatrixAt(i, m);
  });
  scene.add(trunks);
  scene.add(fronds);
}

function buildClouds(scene, world) {
  // A few high, soft cloud sprites drifting slowly across the sunset.
  const tex = glowTexture('rgba(255,214,180,0.5)', 'rgba(255,214,180,0)');
  const clouds = [];
  const rng = mulberry32(1357);
  for (let i = 0; i < 14; i += 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.32 }));
    s.position.set((rng() - 0.5) * 4200, 330 + rng() * 190, (rng() - 0.5) * 4200);
    const w = 420 + rng() * 520;
    s.scale.set(w, w * 0.32, 1);
    s.userData.speed = 1.1 + rng() * 1.6;
    scene.add(s);
    clouds.push(s);
  }
  world.updateFns.push((dt) => {
    for (const s of clouds) {
      s.position.x += s.userData.speed * dt;
      if (s.position.x > 2400) s.position.x = -2400;
    }
  });
}
