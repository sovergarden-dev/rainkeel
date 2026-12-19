import { RAD } from './state.js';

export function frontCoordinates(front, x, n) {
  const h = front.heading * RAD;
  const dx = x - front.x, dn = n - front.n;
  return { along: dx * Math.sin(h) + dn * Math.cos(h), across: dx * Math.cos(h) - dn * Math.sin(h) };
}

export function findBurnCell(fronts, x, n) {
  for (let i = 0; i < fronts.length; i++) {
    const { along, across } = frontCoordinates(fronts[i], x, n);
    if (along >= 0 && along < 72 && Math.abs(across) <= 10) return [i, Math.floor(along / 24)];
  }
  return null;
}

export function frontOut(front) {
  return front.cells.every(litres => litres >= 200 - 1e-7);
}

export function absorbWater(s, parcel) {
  if (!parcel.cell) { s.spilled += parcel.litres; return; }
  const [f, c] = parcel.cell;
  const front = s.fronts[f];
  const wasOut = frontOut(front);
  front.cells[c] += parcel.litres;
  s.credited += parcel.litres;
  if (!wasOut && frontOut(front)) s.out++;
}

export function enoughInFlight(s) {
  const pending = s.fronts.map(f => f.cells.slice());
  for (const p of s.parcels) if (p.cell) pending[p.cell[0]][p.cell[1]] += p.litres;
  return pending.some((cells, i) => !frontOut(s.fronts[i]) && cells.every(l => l >= 200 - 1e-7));
}
