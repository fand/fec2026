export const DEFAULTS = { approachDuration: 1.8, tunnelDuration: .3, messageDelay: 0.3, cameraSpeed: .45, acceleration: 3.4, brightness: 9, radius: 9.25, twist: 1.2, warp: .65, streak: 1 };
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const p = clamp((x - a) / (b - a)); return p * p * (3 - 2 * p); };
export const totalDuration = p => p.approachDuration + p.tunnelDuration + (p.messageDelay ?? 0) + 1;
export function frameAt(seconds, p) {
  const t = Math.max(0, seconds), flightDuration = p.approachDuration + p.tunnelDuration;
  const progress = clamp(t / flightDuration), approach = clamp(t / p.approachDuration);
  const speed = p.cameraSpeed ?? 1;
  const initialVelocity = p.initialVelocity === undefined ? .26 : p.initialVelocity / speed;
  // Reach the fully spiral population at Z=200, then accelerate through a tube
  // whose length follows its duration. Position and velocity match at the join.
  const entryVelocity = initialVelocity + (200 - initialVelocity * p.approachDuration) * p.acceleration / p.approachDuration;
  const tunnelTime = Math.max(0, Math.min(t - p.approachDuration, p.tunnelDuration));
  const tunnelAcceleration = .9 * entryVelocity / p.tunnelDuration;
  const exitEnd = 200 + entryVelocity * p.tunnelDuration * 1.45;
  const exitStart = 200 + (exitEnd - 200) * .3;
  const distance = t < p.approachDuration
    ? initialVelocity * t + (200 - initialVelocity * p.approachDuration) * approach ** p.acceleration
    : 200 + entryVelocity * tunnelTime + .5 * tunnelAcceleration * tunnelTime ** 2;
  const velocity = t < p.approachDuration
    ? initialVelocity + (200 - initialVelocity * p.approachDuration) * p.acceleration / p.approachDuration * approach ** (p.acceleration - 1)
    : entryVelocity + tunnelAcceleration * tunnelTime;
  const formation = smooth(0, 90, distance);
  const exit = smooth(exitStart, exitEnd, distance);
  const creditStart = flightDuration + (p.messageDelay ?? 0);
  const credit = smooth(creditStart, creditStart + 1, t);
  const message = 1 - smooth(Math.max(0, p.approachDuration - .5), p.approachDuration, t);
  // Scale physical travel, leaving the stage clocks and acceleration shape intact.
  return { time: t, distance: distance * speed, velocity: velocity * speed, formation,
    exitStart: exitStart * speed, exitEnd: exitEnd * speed, exit, credit, message,
    gain: 1 + (p.brightness - 1) * smooth(.18, .88, progress),
    fade: 1 - smooth(exitEnd - 8, exitEnd, distance),
    phase: credit > 0 ? 'TO THE NEXT FRONTEND...' : t >= flightDuration ? 'HOLD / BLACK' : exit > 0 ? 'EXIT' : t >= p.approachDuration ? 'SPIRAL TUNNEL' : distance > 5 ? 'AIRBORNE / SPIRAL EMISSION' : 'SEC3',
  };
}
