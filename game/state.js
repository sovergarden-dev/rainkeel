export const DT = 1 / 60;
export const RAD = Math.PI / 180;
export const KNOT = 0.514444;
export const CAPACITY = 3000;
export const RUNWAY = { east: 1400, west: 500, north: -400, width: 48, elevation: 4 };
export const DAM = { x: 0, n: 685, y: 39, radius: 17 };
export const FRONTS = [
  { name: 'Pine reserve', x: 0, n: 900, heading: 0 },
  { name: 'Beacon point', x: 1050, n: 1550, heading: 90 },
  { name: 'Rail crossing', x: 2000, n: 650, heading: 180 }
];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const approach = (v, target, delta) => v + clamp(target - v, -delta, delta);
export const angleError = (target, current) => ((target - current + 540) % 360 + 360) % 360 - 180;
export const toKnots = v => v / KNOT;

export function lakeExtent(x, n) {
  return Math.hypot(x / 350, n / 527);
}

export function coastDistance(x, n) {
  const shore = 1640 + 38 * Math.sin((x - 850) / 150) + 16 * Math.sin(x / 77);
  return Math.min(x - 630, n - shore);
}

export function terrain(x, n) {
  const shore = lakeExtent(x, n);
  const valley = clamp((shore - 0.97) * 15, 0, 1);
  const ridge = Math.max(0, -x - 470, x - 2450, n - 1860, -n - 1090);
  const coast = clamp(1 - (coastDistance(x, n) + 18) / 18, 0, 1);
  return coast * (valley * 4 + Math.min(420, ridge * 0.24) * (0.76 + 0.16 * Math.sin(x * 0.004) + 0.08 * Math.cos(n * 0.012)));
}

export function startFlight(mission = 'FIRE RUN') {
  return {
    mission, running: true, paused: false, tick: 0, time: 0, result: '', won: false,
    x: 0, n: -800, y: 21, heading: 0, bank: 0, pitch: 0, speed: 39, vy: 0, vx: 0, vn: 39,
    throttle: 0.53, power: 0.53, fuel: 96, water: 0, scoops: 0, filled: 0, released: 0,
    wind: mission === 'WATER LIFT' ? { x: 2.8, n: -0.4 } : { x: 0, n: 0 },
    gear: 0, gearDown: false, scoop: 0, scooping: false, dropOpen: false, letGo: false,
    fronts: FRONTS.map(f => ({ ...f, cells: [0, 0, 0] })), out: 0, parcels: [], splashes: [],
    spilled: 0, credited: 0, passedDam: false, lowLoad: false, tip: '', onRunway: false,
    skim: false, stalled: false, stallTime: 0, touchdown: null, wheelTurn: 0, propTurn: 0, camera: 0
  };
}

export function neutralInput() {
  return { roll: 0, nose: 0, throttle: 0, scoop: false, drop: false, brake: false, gear: false, view: false };
}

export function finish(s, message, won = false) {
  s.running = false;
  s.won = won;
  s.result = message;
}
