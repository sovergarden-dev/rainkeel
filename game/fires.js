import { RAD } from './state.js';

export const STRIP_LITRES = 200;
const saturated = litres => litres >= STRIP_LITRES - 1e-7;

export function forecastFronts(fronts, parcels) {
  const forecasts = fronts.map(front => ({
    cells: front.cells.map(landed => ({ landed, falling: 0 })),
    falling: 0, enough: false
  }));
  for (const parcel of parcels) {
    if (!parcel.cell) continue;
    const [front, cell] = parcel.cell;
    forecasts[front].cells[cell].falling += parcel.litres;
    forecasts[front].falling += parcel.litres;
  }
  for (const forecast of forecasts) {
    for (const cell of forecast.cells) {
      cell.complete = saturated(cell.landed);
      cell.covered = saturated(cell.landed + cell.falling);
      cell.wet = Math.min(cell.landed, STRIP_LITRES) / STRIP_LITRES;
      cell.incoming = Math.min(1 - cell.wet, cell.falling / STRIP_LITRES);
    }
    forecast.enough = forecast.cells.every(cell => cell.covered) && forecast.cells.some(cell => !cell.complete);
  }
  return forecasts;
}

export function enoughInFlight(s, forecasts = forecastFronts(s.fronts, s.parcels)) {
  return forecasts.some(front => front.enough);
}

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
  return front.cells.every(saturated);
}

export function absorbWater(s, parcel) {
  if (!parcel.cell) { s.spilled += parcel.litres; return; }
  const [f, c] = parcel.cell;
  const front = s.fronts[f];
  const wasOut = frontOut(front);
  front.cells[c] += parcel.litres;
  s.credited += parcel.litres;
  if (!wasOut && frontOut(front)) {
    s.out++;
    s.lastExtinguished = { front: f, tick: s.tick };
  }
}
