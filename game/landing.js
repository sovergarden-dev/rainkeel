import { DT, RAD, RUNWAY, angleError, clamp, coastDistance, finish, lakeExtent, terrain, toKnots } from './state.js';

export function onStrip(x, n) {
  return x <= RUNWAY.east && x >= RUNWAY.west && Math.abs(n - RUNWAY.north) <= RUNWAY.width / 2;
}

export function gearContacts(s) {
  const b = s.bank * RAD, p = s.pitch * RAD, h = s.heading * RAD;
  return [[-2.8, -1.6], [2.8, -1.6], [0, 4.3]].map(([side, fore]) => ({
    x: s.x + side * Math.cos(h) + fore * Math.sin(h),
    n: s.n - side * Math.sin(h) + fore * Math.cos(h),
    y: s.y - s.gear * 1.2 + fore * Math.sin(p) - side * Math.sin(b)
  }));
}

export function surfaceContact(s, input, previousWheels) {
  if (s.onRunway) {
    s.speed = Math.max(0, s.speed - DT * ((input.brake ? 3.7 : 1.2) - 0.8 * s.power));
    s.heading += input.roll * DT * 6 * clamp(s.speed / 15, 0, 1);
    s.x += Math.sin(s.heading * RAD) * s.speed * DT;
    s.n += Math.cos(s.heading * RAD) * s.speed * DT;
    s.wheelTurn += s.speed * DT / 0.53;
    if (!onStrip(s.x, s.n)) finish(s, 'Runway excursion');
    return;
  }
  const ground = terrain(s.x, s.n);
  const agl = s.y - ground;
  const water = lakeExtent(s.x, s.n) < 0.97 || coastDistance(s.x, s.n) >= 0;
  const wheels = gearContacts(s);
  const wheelHit = s.gear > 0.95 && wheels.some(w => w.y <= terrain(w.x, w.n));
  const wingHeight = agl + 1.8 - 12.7 * Math.abs(Math.sin(s.bank * RAD));
  s.skim = water && agl < 0.45;
  if (wingHeight <= 0) { finish(s, 'Wingtip strike · ' + Math.round(Math.abs(s.bank)) + '° bank'); return; }
  if (water && (agl <= 0.2 || wheelHit)) {
    if (s.gear > 0.15 || s.vy < -2.8 || s.pitch < -8 || Math.abs(s.bank) > 8) finish(s, 'Hard water contact · ' + (-s.vy).toFixed(1) + ' m/s');
    else { s.y = Math.max(0.2, s.y); s.vy = Math.max(0, s.vy); }
    return;
  }
  if (water || (!wheelHit && agl > 0)) return;
  if (!onStrip(s.x, s.n)) { finish(s, 'Terrain contact'); return; }
  if (s.gear < 0.95) { finish(s, 'Gear-up landing'); return; }
  if (!wheels.every(w => onStrip(w.x, w.n)) || Math.abs(angleError(270, s.heading)) > 12) { finish(s, 'Missed runway alignment'); return; }
  const knots = toKnots(s.speed);
  const descent = previousWheels ? Math.min(...wheels.flatMap((w,i)=>w.y<=terrain(w.x,w.n)?[(w.y-previousWheels[i].y)/DT]:[])) : s.vy;
  if (Math.abs(s.bank) > 8 || descent < -3 || knots > 94 || knots < 51 + s.water / 450) {
    finish(s, 'Hard landing · ' + Math.round(knots) + ' kt / ' + (-descent).toFixed(1) + ' m/s'); return;
  }
  s.touchdown = { tick: s.tick, speed: knots, descent, x: s.x, n: s.n };
  s.onRunway = true;
  s.bank = 0; s.pitch = 0; s.y = ground + 1.12; s.vy = 0;
}
