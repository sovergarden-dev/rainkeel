import { DAM, DT, RUNWAY, finish } from './state.js';
import { advanceFlight } from './flight.js';
import { scoopWater, releaseWater } from './water.js';
import { gearContacts, surfaceContact } from './landing.js';
import { frontOut } from './fires.js';

export function objective(s) {
  if (s.onRunway) return { label: 'Brake to taxi speed', x: RUNWAY.west, n: RUNWAY.north };
  if ((s.mission === 'FIRE RUN' && !s.water && !s.parcels.length && s.out < 3) || (s.mission === 'WATER LIFT' && s.water < 2400))
    return { label: s.mission === 'WATER LIFT' ? 'Scoop 2,400 L' : 'Fill the tank', x: 0, n: -120 };
  if (s.mission === 'WATER LIFT' && !s.passedDam) return { label: 'Climb through dam ring', ...DAM };
  const front = s.fronts.find(f => !frontOut(f));
  if (s.mission === 'FIRE RUN' && front) return { label: front.name, ...front };
  return { label: 'Land runway 27', x: RUNWAY.east, n: RUNWAY.north };
}

export function step(s, input) {
  if (!s.running || s.paused) return;
  const previousN = s.n;
  const wheels = s.gear > .9 && !s.onRunway ? gearContacts(s) : null;
  s.tick++; s.time = s.tick * DT;
  advanceFlight(s, input);
  surfaceContact(s, input, wheels);
  if (!s.running) return;
  scoopWater(s, input);
  releaseWater(s, input);
  if (s.mission === 'WATER LIFT') {
    if (s.water < 2400) { s.lowLoad = s.passedDam || s.lowLoad; s.passedDam = false; }
    if (previousN < DAM.n && s.n >= DAM.n && Math.hypot(s.x - DAM.x, s.y + 2 - DAM.y) <= DAM.radius) {
      s.passedDam = s.water >= 2400;
      s.lowLoad = !s.passedDam;
    }
    if (s.water >= 2400) s.lowLoad = false;
  }
  if (s.onRunway && s.speed <= 3) {
    if (s.mission === 'FIRE RUN' && s.out < 3) finish(s, (3 - s.out) + ' fire fronts still burning');
    else if (s.mission === 'WATER LIFT' && !s.passedDam) finish(s, s.water < 2400 ? 'Delivery short by ' + Math.ceil(2400 - s.water) + ' L' : 'Dam ring missed');
    else finish(s, s.mission === 'WATER LIFT' ? 'Water delivered' : s.scoops === 1 ? 'One scoop · all fires out' : 'All fires out', true);
  }
}
