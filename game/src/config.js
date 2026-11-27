// Shared numbers for Alap-Alap over the Ember Isles: the world layout, the
// flight model's limits and the scoring table. Everything else reads its
// constants from here so the game tunes in one place.

// World layout (metres, x east, z south, y up; heading 0 = north = -z).
export const WORLD = {
  seaLevel: 0,
  mapRadius: 3400,
  sunDirection: { x: -0.55, y: 0.30, z: -0.78 }, // low in the north-west: golden hour
  runway: {
    // The strip runs north-south on the main island; you land toward the
    // south (+z), touching down past the northern threshold.
    centreX: 0,
    thresholdZ: -120,
    farEndZ: 130,
    width: 16,
    surfaceY: 8,
    headingDeg: 180,
  },
};

// The ring course: ten gates threaded around the archipelago, in order.
// alt is the height of the ring centre above the sea.
export const RING_COURSE = [
  { x: 0, z: -430, alt: 120, label: 'Harbour Gate' },
  { x: -330, z: -700, alt: 140, label: 'Lighthouse Turn' },
  { x: -500, z: -1020, alt: 185, label: 'Volcano Shoulder' },
  { x: -420, z: -1180, alt: 130, label: 'North Reach' },
  { x: 260, z: -920, alt: 120, label: 'Palm Islet' },
  { x: 640, z: -420, alt: 110, label: 'East Channel' },
  { x: 700, z: 50, alt: 78, label: 'Bridge Span' },
  { x: 520, z: 430, alt: 105, label: 'Coral Bay' },
  { x: 170, z: 210, alt: 85, label: 'Town Flypast' },
  { x: 0, z: -260, alt: 75, label: 'Final Gate' },
];
export const RING_RADIUS = 26;

// The bush plane's envelope (arcade-leaning, but stall and energy are real).
export const PLANE = {
  maxThrust: 14.5, // m/s^2 at full throttle
  dragK: 0.0016,
  idleDrag: 0.35,
  stallSpeed: 24, // m/s, below this the wing gives up
  cruiseSpeed: 48,
  maxSpeed: 92,
  pitchRate: 0.85, // rad/s at full stick
  rollRate: 1.9,
  yawRate: 0.35,
  turnFromBank: 0.55, // heading rate per radian of bank at cruise
  gravitySink: 9.2,
  groundRollFriction: 1.1,
  gearHeight: 1.6,
  fuelStart: 100,
  fuelBurnIdle: 0.16, // per second
  fuelBurnFull: 0.62,
  rotateSpeed: 27,
};

// Scoring.
export const SCORE = {
  ringBase: 1000,
  ringCentreBonus: 500, // scaled by how close to the middle you pass
  timeBonusMax: 2500, // decays over TIME_BONUS_SPAN seconds
  timeBonusSpan: 420,
  fuelBonusPerUnit: 18,
  landing: { smooth: 2000, firm: 1200, rough: 500, crash: 0 },
};

// Game phases.
export const PHASE = {
  TITLE: 'title',
  FLYING: 'flying',
  LANDED: 'landed',
  CRASHED: 'crashed',
};

// Fixed physics step (seconds) — the simulation never runs on raw frame time.
export const STEP = 1 / 60;
