import { CAPACITY, DT, RAD, approach, terrain, toKnots } from './state.js';
import { absorbWater, enoughInFlight, findBurnCell, forecastFronts } from './fires.js';

export function intakeSpeedBand(knots) {
  return knots < 68 ? 'low' : knots > 84 ? 'high' : 'inside';
}

export function bellyDoor(s) {
  const rear = 0.8, height = 0.65;
  const h = s.heading * RAD, p = s.pitch * RAD, b = s.bank * RAD;
  const longitudinal = -rear * Math.cos(p) - height * Math.cos(b) * Math.sin(p);
  const lateral = height * Math.sin(b);
  return { x: s.x + longitudinal * Math.sin(h) + lateral * Math.cos(h), n: s.n + longitudinal * Math.cos(h) - lateral * Math.sin(h), y: s.y - rear * Math.sin(p) + height * Math.cos(b) * Math.cos(p) };
}

export function parcelPosition(p, t) {
  return { x: p.x + p.vx * t, n: p.n + p.vn * t, y: p.y + p.vy * t - 4.905 * t * t };
}

export function predictImpact(s, ground = terrain) {
  const p = { ...bellyDoor(s), vx: (s.vx - s.wind.x) * 0.75 + s.wind.x, vn: (s.vn - s.wind.n) * 0.75 + s.wind.n, vy: s.vy - 8 };
  let lo = 0, hi = 0;
  const clear = t => { const q = parcelPosition(p, t); return q.y - ground(q.x, q.n); };
  while (hi < 60 && clear(hi) > 0) { lo = hi; hi += 0.125; }
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (clear(mid) > 0) lo = mid; else hi = mid; }
  return { ...p, life: hi, impact: parcelPosition(p, hi) };
}

export function scoopWater(s, input) {
  s.scoop = approach(s.scoop, input.scoop ? 1 : 0, DT * 3);
  const lane = Math.abs(s.x) <= 33 && s.n >= -196 && s.n <= 196;
  const band = intakeSpeedBand(toKnots(s.speed));
  const conditions = !lane ? 'FIND BUOY LANE' : !input.scoop || s.scoop < 0.85 ? 'LOWER SCOOP' :
    s.gear > 0.05 ? 'RETRACT GEAR' : Math.abs(s.bank) > 6 ? 'LEVEL WINGS' :
    band === 'high' ? 'SLOW DOWN' : band === 'low' ? 'ADD POWER' : s.y > 1.2 ? 'DESCEND TO LAKE' : s.vy < -2 ? 'EASE DESCENT' : '';
  s.scoopHint = conditions;
  if (conditions) { s.scooping = false; return; }
  const litres = Math.min(750 * DT, CAPACITY - s.water);
  if (litres <= 0) return;
  if (!s.scooping) s.scoops++;
  s.scooping = true;
  s.water += litres;
  s.filled += litres;
}

export function releaseWater(s, input) {
  s.dropOpen = Boolean(input.drop && s.water > 0 && !s.onRunway);
  s.prediction = predictImpact(s);
  for (let i = s.parcels.length - 1; i >= 0; i--) {
    const p = s.parcels[i];
    p.age += DT;
    if (p.age < p.life) continue;
    absorbWater(s, p);
    s.splashes.push({ ...p.impact, tick: s.tick, hit: !!p.cell });
    s.parcels.splice(i, 1);
  }
  s.splashes = s.splashes.filter(v => s.tick - v.tick < 42);
  const target = findBurnCell(s.fronts, s.prediction.impact.x, s.prediction.impact.n);
  if (s.dropOpen) {
    const litres = Math.min(s.water, 400 * DT);
    const p = s.prediction;
    s.water -= litres;
    s.released += litres;
    s.parcels.push({ ...p, age: 0, tick: s.tick, litres, cell: target });
  }
  s.forecasts = forecastFronts(s.fronts, s.parcels);
  s.letGo = s.dropOpen && enoughInFlight(s, s.forecasts);
  s.impactFront = target?.[0] ?? -1;
}
