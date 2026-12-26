// Assisted single-track model. Metres, seconds, radians. See docs/dynamics.md.
export const STEP = 1 / 120;
export const MAX_SPEED = 160 / 3.6;

const G = 9.81;
const WHEELBASE = 1.365;
const MASS = 265;
const IDLE = 1700;
const REAR_RADIUS = 0.304;
const REVERSE_SPEED = 1.45; // foot-powered
const REDUCTIONS = [20.8, 15.2, 11.8, 9.6, 8.0, 7.0];
const LOCK = Math.tan(0.53) / WHEELBASE;
const TORQUE = [[0, 12], [1700, 16], [3400, 21], [5400, 25],
  [7900, 29], [9800, 27.2], [10500, 20], [11000, 0]];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const damp = (x, target, rate, dt) => x + (target - x) * -Math.expm1(-rate * dt);

export function createBike() {
  return {
    x: 0, z: 0, yaw: 0, speed: 0, lean: 0, steer: 0, rpm: IDLE, gear: 1,
    pitch: 0, pitchRate: 0, rollRate: 0, throttle: 0, bar: 0, shiftTime: 0,
    acceleration: 0, lateral: 0, traction: 0, yawRate: 0,
  };
}

function torque(rpm) {
  for (let i = 1; i < TORQUE.length; i++) {
    const [to, end] = TORQUE[i];
    if (rpm > to) continue;
    const [from, start] = TORQUE[i - 1];
    return start + (end - start) * ((rpm - from) / (to - from));
  }
  return 0;
}

// Wheel speed sets the geared RPM. Slip at launch lets the engine leave idle.
// Shift hysteresis and a short torque cut prevent chatter around a gear change.
function driveForce(b, gas, dt) {
  b.throttle = damp(b.throttle, gas, gas > b.throttle ? 9 : 18, dt);
  b.shiftTime = Math.max(0, b.shiftTime - dt);
  const wheelRpm = Math.max(0, b.speed) * 30 / (Math.PI * REAR_RADIUS);
  const rpm = wheelRpm * REDUCTIONS[b.gear - 1];
  if (b.speed < 2) {
    b.gear = 1;
    b.shiftTime = 0;
  } else if (b.shiftTime === 0) {
    const before = b.gear;
    if (rpm > 6400 + 3400 * b.throttle && b.gear < 6) b.gear++;
    else if (rpm < 3350 + 1850 * b.throttle && b.gear > 1) b.gear--;
    if (before !== b.gear) b.shiftTime = 0.135;
  }
  const ratio = REDUCTIONS[b.gear - 1];
  const revs = Math.max(IDLE + 1700 * b.throttle, wheelRpm * ratio);
  b.rpm = damp(b.rpm, Math.min(10500, revs), 18, dt);
  const clutch = clamp(1 - b.shiftTime / 0.135, 0, 1);
  const thrust = torque(b.rpm) * ratio * 0.91 * b.throttle * clutch / REAR_RADIUS;
  const overrun = Math.max(0, b.rpm - IDLE) * 0.032 * (1 - b.throttle);
  return thrust - overrun;
}

// Source of steering intent changes smoothly from mechanical lock to lean.
// At speed the actual turn builds with the rider's roll, not instantly on keydown.
function corner(b, turn, speed, grip, longitudinal, dt) {
  b.bar = damp(b.bar, turn, 15, dt);
  const v2 = speed * speed;
  const sideBudget = Math.sqrt(Math.max(0, grip * grip - longitudinal * longitudinal));
  const maxSide = Math.min(8.05, sideBudget);
  const targetCurve = b.bar * Math.min(LOCK, maxSide / Math.max(v2, 0.001));
  const targetLean = Math.atan(targetCurve * v2 / G);
  b.rollRate += (175 * (targetLean - b.lean) - 25 * b.rollRate) * dt;
  b.rollRate = clamp(b.rollRate, -2.45, 2.45);
  b.lean = clamp(b.lean + b.rollRate * dt, -0.70, 0.70);

  const rollCurve = G * Math.tan(b.lean) / Math.max(v2, 0.001);
  const weight = clamp((speed - 2) / 4, 0, 1);
  const curveLimit = Math.min(LOCK, maxSide / Math.max(v2, 0.001));
  const curve = clamp(targetCurve + weight * (rollCurve - targetCurve), -curveLimit, curveLimit);
  b.steer = Math.atan(WHEELBASE * curve);
  b.lateral = v2 * curve;
  return curve;
}

/**
 * Advance one fixed physics tick. Positive turn and lean mean left.
 * Grade is rise / horizontal run looking forward. Positive speed faces -Z
 * at yaw zero. Positions stay in world metres even when rendering rebases.
 */
export function stepBike(b, controls, dt = STEP) {
  const { asphalt = true, reverse = false } = controls;
  const grade = clamp(controls.grade ?? 0, -0.45, 0.45);
  const turn = clamp(controls.turn ?? 0, -1, 1);
  const brake = clamp(controls.brake ?? 0, 0, 1);
  const gas = brake || reverse ? 0 : clamp(controls.throttle ?? 0, 0, 1);
  const incline = Math.atan(grade);
  const gravity = G * Math.sin(incline);
  const grip = (asphalt ? 0.98 : 0.56) * G * Math.cos(incline);
  const v = b.speed;
  const speed = Math.abs(v);
  const drive = driveForce(b, gas, dt) / MASS;
  const rolling = (asphalt ? 0.015 : 0.070) * G;
  const aero = 0.5 * 1.225 * 0.425 * speed * speed / MASS;
  const pushing = v < 0 || (reverse && v === 0);
  let requested;
  if (pushing) {
    // The rider can paddle the bike backwards, even on a modest slope.
    const target = reverse && !brake ? -REVERSE_SPEED : 0;
    requested = gravity + clamp((target - v) * 5, -1.5, 2.5 + brake * 5);
  } else if (brake || reverse) {
    requested = -(reverse && !brake ? 5 : 8.2 * brake);
  } else {
    // Off asphalt, progressively cut power and scrub excess speed.
    const dirtLimit = Math.max(-3.8, (12 - speed) * 0.9);
    requested = asphalt ? drive : Math.min(drive, dirtLimit);
  }

  const longitudinal = clamp(requested, -0.90 * grip, 0.84 * grip);
  const curve = corner(b, turn, speed, grip, longitudinal, dt);
  b.traction = Math.hypot(longitudinal, b.lateral) / grip;
  const resistance = pushing ? 0 : rolling + aero;
  const accel = longitudinal - gravity - resistance;
  const next = v + accel * dt;
  // Hold a stopped bike on grades and never switch direction in one tick.
  if (pushing) {
    b.speed = clamp(next, -REVERSE_SPEED, 0);
    if ((!reverse || brake) && b.speed > -0.02) b.speed = 0;
  } else if (v === 0 && !gas) {
    b.speed = 0;
  } else {
    b.speed = clamp(next, 0, MAX_SPEED);
  }
  b.acceleration = (b.speed - v) / dt;

  // Integrate the midpoint heading. Only the horizontal component advances
  // map coordinates, keeping on-slope distance within the speed limit too.
  const velocity = (v + b.speed) * 0.5;
  const ds = velocity * dt * Math.cos(incline);
  b.yawRate = velocity * curve;
  const delta = b.yawRate * dt;
  b.x -= Math.sin(b.yaw + delta * 0.5) * ds;
  b.z -= Math.cos(b.yaw + delta * 0.5) * ds;
  b.yaw += delta;
  if (Math.abs(b.yaw) > Math.PI) b.yaw = Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw));

  // Damped pitch cue. Compression and rebound are visual, not contact forces.
  const pitch = incline + clamp(b.acceleration * 0.006, -0.055, 0.04);
  b.pitchRate += (230 * (pitch - b.pitch) - 23 * b.pitchRate) * dt;
  b.pitch += b.pitchRate * dt;
  return b;
}
