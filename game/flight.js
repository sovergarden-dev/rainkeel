import { CAPACITY, DT, RAD, approach, clamp } from './state.js';

export function advanceFlight(s, controls) {
  const load = s.water / CAPACITY;
  s.throttle = clamp(s.throttle + controls.throttle * DT * 0.24, 0, 1);
  s.power = approach(s.power, s.fuel > 0 ? s.throttle : 0, DT * 0.52);
  s.fuel = Math.max(0, s.fuel - (s.fuel > 0 ? (0.17 + 0.65 * s.power ** 2) * DT : 0));
  s.propTurn = (s.propTurn + DT * (s.fuel > 0 ? 8 + s.power * 32 : 0.8 + s.power * 30)) % (2 * Math.PI);
  if (controls.gear) s.gearDown = !s.gearDown;
  if (controls.view) s.camera = 1 - s.camera;
  s.gear = approach(s.gear, s.gearDown ? 1 : 0, DT * 0.65);
  if (s.onRunway) return;
  const authority = clamp(s.speed / 34, 0.45, 1);
  s.bank += (controls.roll * 53 - s.bank) * DT * 1.75 * authority / (1 + 0.37 * load);
  s.stallSpeed = (24.8 + 3.5 * load) / Math.sqrt(Math.cos(s.bank * RAD));
  s.stalled = s.speed < s.stallSpeed + 1.4;
  s.stallTime = s.speed < s.stallSpeed ? s.stallTime + DT : 0;
  const sink = s.stallTime > 0.7 ? Math.min(14, (s.stallSpeed - s.speed) * 2 + 3) : 0;
  const targetPitch = controls.nose * 17 - sink;
  s.pitch += (targetPitch - s.pitch) * DT * 1.55 * authority / (1 + 0.4 * load);
  const targetSpeed = 18 + 40 * s.power - 1.3 * load - s.gear * 3.2 - (s.skim ? 1.1 : 0);
  s.speed = clamp(s.speed + DT * ((targetSpeed - s.speed) * 0.25 - 4.4 * Math.sin(s.pitch * RAD)) / (1 + load * 0.32), 13, 78);
  s.heading = (s.heading + 9.81 * Math.tan(s.bank * RAD) / s.speed / RAD * DT + 360) % 360;
  const vertical = s.speed * Math.sin(s.pitch * RAD) - (1 - Math.cos(s.bank * RAD)) * (3.2 + 2 * load) - (s.fuel <= 0 ? 2.7 : 0);
  s.vy += (vertical - s.vy) * DT * 2.3;
  const horiz = s.speed * Math.cos(s.pitch * RAD);
  s.vx = horiz * Math.sin(s.heading * RAD) + s.wind.x;
  s.vn = horiz * Math.cos(s.heading * RAD) + s.wind.n;
  s.x += s.vx * DT;
  s.n += s.vn * DT;
  s.y += s.vy * DT;
}
