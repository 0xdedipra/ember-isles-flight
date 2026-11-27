// Deterministic randomness: a mulberry32 generator plus a seeded value-noise
// field. The archipelago is built from these, so every load — and every
// screenshot — shows exactly the same islands.

/** A small fast seeded PRNG; the same seed always gives the same stream. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash a lattice point to a stable pseudo-random value in [0, 1). */
function latticeValue(ix, iz, seed) {
  let h = ix * 374761393 + iz * 668265263 + seed * 974634211;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Bilinear value noise over the plane, in [0, 1); cellSize in metres. */
export function valueNoise(x, z, cellSize, seed) {
  const fx = x / cellSize;
  const fz = z / cellSize;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = smooth(fx - ix);
  const tz = smooth(fz - iz);
  const a = latticeValue(ix, iz, seed);
  const b = latticeValue(ix + 1, iz, seed);
  const c = latticeValue(ix, iz + 1, seed);
  const d = latticeValue(ix + 1, iz + 1, seed);
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

/** Fractal noise: a few octaves of value noise summed, roughly in [0, 1). */
export function fbmNoise(x, z, baseCell, octaves, seed) {
  let sum = 0;
  let weight = 0.5;
  let total = 0;
  let cell = baseCell;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x, z, cell, seed + i * 101) * weight;
    total += weight;
    weight *= 0.5;
    cell *= 0.5;
  }
  return sum / total;
}
