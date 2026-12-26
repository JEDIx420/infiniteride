// Assisted single-track model. Metres, seconds, radians. See docs/dynamics.md.
export const STEP = 1 / 120;
export const MAX_SPEED = 160 / 3.6;

const G = 9.81;
const WHEELBASE = 1.365;
const MASS = 174 + 76 + 15; // Bike, geared rider and luggage including instrument
const STATIC_FRONT = .47;
const CG_HEIGHT = .57;
const IDLE = 1700;
const REAR_RADIUS = 0.304;
const REVERSE_SPEED = 1.45; // foot-powered
const REDUCTIONS = [20.8, 15.2, 11.8, 9.6, 8.0, 7.0];
const LOCK = Math.tan(0.53) / WHEELBASE;
const TORQUE = [[0, 12], [1700, 16], [3400, 21], [5400, 25],
  [7900, 29], [9800, 27.2], [10500, 20], [11000, 0]];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const damp = (x, target, rate, dt) => x + (target - x) * -Math.expm1(-rate * dt);

// Map signed thumb displacement or a stick to controls.turn. Keep full lock
// available even with gentle sensitivity. Replays already contain mapped input.
export function steeringInput(value, sensitivity = 1) {
  if (!Number.isFinite(value) || Math.abs(value) <= .04) return 0;
  const travel = (Math.min(1, Math.abs(value)) - .04) / .96;
  const gain = Number.isFinite(sensitivity) ? clamp(sensitivity, .4, 1.5) : 1;
  return Math.sign(value) * travel / (travel + (1 - travel) / gain);
}

// Reserve grip for the rider to tighten their line through a hairpin. Distances
// and radius refer to the next curve on the mountain road, in metres.
export function bendSpeed(bend, wetness = 0) {
  if (!bend || !Number.isFinite(bend.radius) || bend.radius <= 0 ||
      !Number.isFinite(bend.distance) || bend.distance < 0) return Infinity;
  return Math.sqrt(bend.radius * (5.1 - 1.1 * clamp(wetness, 0, 1)));
}

export function createBike() {
  return {
    x: 0, z: 0, yaw: 0, speed: 0, lean: 0, steer: 0, rpm: IDLE, gear: 1,
    pitch: 0, pitchRate: 0, rollRate: 0, throttle: 0, bar: 0, shiftTime: 0, cornerHold: 0,
    acceleration: 0, lateral: 0, traction: 0, yawRate: 0, brake: 0,
    torque: 0, load: 0, slip: 0, grade: 0, camber: 0, wetness: 0, asphalt: 1,
    frontLoad: STATIC_FRONT, frontGrip: 0, rearGrip: 0, frontTraction: 0, rearTraction: 0,
    frontTravel: 0, rearTravel: 0, frontVelocity: 0, rearVelocity: 0,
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
  b.torque = torque(b.rpm) * b.throttle * clutch;
  b.load = b.torque / 29;
  const thrust = b.torque * ratio * .91 / REAR_RADIUS;
  const overrun = Math.max(0, b.rpm - IDLE) * 0.032 * (1 - b.throttle);
  return thrust - overrun;
}

// Project axle spacing horizontally. Keep each wheel on its own deck at crossings.
export function sampleWheels(b, land) {
  const sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
  const half = WHEELBASE * .5 / Math.sqrt(1 + b.grade * b.grade);
  function contact(distance, hint, id) {
    const x = b.x - sn * distance, z = b.z - cs * distance;
    if (land.surface) return land.surface(x, z, hint ?? b.height, id ?? b.surfaceId);
    const asphalt = land.roadDistance(x, z) < 4.2;
    return { height: land.ground(x, z), asphalt, grip: asphalt ? .98 : .56 };
  }
  const front = contact(half, b.frontHeight, b.frontSurfaceId);
  const rear = contact(-half, b.rearHeight, b.rearSurfaceId);
  const bank = n => n ? (sn * n.z - cs * n.x) / Math.max(.1, n.y) : 0;
  return {front, rear, grade: (front.height - rear.height) / (2 * half),
    height: (front.height + rear.height) / 2,
    camber: .5 * (bank(front.normal) + bank(rear.normal))};
}

function grip(previous, mu, asphalt, wet, dt) {
  const target = (mu ?? (asphalt ? .98 : .56)) * (1 - wet * (asphalt ? .31 : .36));
  return previous ? damp(previous, target, target < previous ? 45 : 24, dt) : target;
}

function corner(b, turn, speed, side, bank, dt) {
  // Ease into pressure, follow a change of direction faster, and let go
  // promptly. A single filter here handles both taps and analogue pressure.
  const easing = Math.abs(turn) < Math.abs(b.bar) || turn * b.bar < 0;
  b.bar = damp(b.bar, turn, easing ? 56 : 30, dt);
  if (!turn && Math.abs(b.bar) < .0001) b.bar = 0;
  const v2 = speed * speed, divisor = Math.max(v2, .001);
  const limit = Math.min(LOCK * v2, 8.05);
  const lo = Math.max(-limit, bank - side), hi = Math.min(limit, bank + side);
  const demand = b.bar * (b.bar < 0 ? -lo : hi);
  const targetLean = Math.atan(demand / G);
  b.rollRate += (560 * (targetLean - b.lean) - 39 * b.rollRate) * dt;
  b.rollRate = clamp(b.rollRate, -4.6, 4.6);
  b.lean = clamp(b.lean + b.rollRate * dt, -.70, .70);
  // The short opposite push starts roll. As the rider picks the bike up,
  // follow the bars back towards centre instead of adding another yaw impulse.
  const entering = demand * b.lean >= 0 && Math.abs(targetLean) > Math.abs(b.lean);
  // Tie the push to rising input, so crossing upright during a linked S-bend
  // cannot trigger a second kick halfway through the change of direction.
  const push = clamp((Math.abs(turn) - Math.abs(b.bar)) * 3.6, 0, 1);
  const counter = entering ? (targetLean - b.lean) * 3.4 * push * clamp((speed - 5) / 5, 0, 1) : 0;
  const weight = clamp((speed - 3) / 4, 0, 1);
  const rollForce = G * Math.tan(b.lean);
  const returning = demand * b.lean < 0 ? 0 : demand;
  const target = entering ? rollForce - counter : returning + .20 * (rollForce - returning);
  b.lateral = clamp(demand + weight * (target - demand), lo, hi);
  const curve = b.lateral / divisor;
  b.steer = speed < .05 ? b.bar * .53 : Math.atan(WHEELBASE * curve);
  return curve;
}

function suspension(b, incline, transfer, frontBump, rearBump, dt) {
  const front = clamp(.155 * transfer, -.035, .065);
  const rear = clamp(-.108 * transfer, -.035, .052);
  b.frontVelocity += (490 * (front - b.frontTravel) - 32 * b.frontVelocity) * dt + frontBump;
  b.rearVelocity += (385 * (rear - b.rearTravel) - 28 * b.rearVelocity) * dt + rearBump;
  b.frontTravel = clamp(b.frontTravel + b.frontVelocity * dt, -.035, .065);
  b.rearTravel = clamp(b.rearTravel + b.rearVelocity * dt, -.035, .052);
  const pitch = incline + Math.atan((b.rearTravel - b.frontTravel) / WHEELBASE);
  b.pitchRate = (pitch - b.pitch) / dt;
  b.pitch = pitch;
}

/**
 * Advance one fixed physics tick. Positive turn and lean mean left.
 * Grade is rise / horizontal run looking forward. Positive speed faces -Z
 * at yaw zero. Positions stay in world metres even when rendering rebases.
 * controls.assist (0–1) eases drive and entry speed in sustained turns.
 * It never chooses a heading. Omit for manual speed control.
 */
export function stepBike(b, controls, dt = STEP) {
  const { land, reverse = false } = controls;
  const wheels = land && sampleWheels(b, land);
  const front = wheels?.front, rear = wheels?.rear;
  const asphalt = rear?.asphalt ?? controls.asphalt ?? true;
  const frontPaved = front?.asphalt ?? asphalt;
  const grade = clamp(wheels?.grade ?? controls.grade ?? 0, -.45, .45);
  let frontBump = 0, rearBump = 0;
  if (wheels) {
    if (b.frontHeight !== undefined) {
      const rise = b.speed * dt * Math.sin(Math.atan(b.grade));
      frontBump = clamp(front.height - b.frontHeight - rise, -.024, .024) * 14;
      rearBump = clamp(rear.height - b.rearHeight - rise, -.024, .024) * 14;
    }
    b.height = wheels.height;
    b.frontHeight = front.height;
    b.rearHeight = rear.height;
    b.frontSurfaceId = front.surfaceId;
    b.rearSurfaceId = rear.surfaceId;
    b.surfaceId = b.speed < 0 ? rear.surfaceId : front.surfaceId;
  }
  b.grade = grade;
  b.camber = clamp(wheels?.camber ?? controls.camber ?? 0, -.18, .18);
  b.asphalt = +asphalt;
  b.wetness = clamp(controls.wetness ?? 0, 0, 1);
  b.frontGrip = grip(b.frontGrip, front?.grip, frontPaved, b.wetness, dt);
  b.rearGrip = grip(b.rearGrip, rear?.grip, asphalt, b.wetness, dt);
  const turn = Number.isFinite(controls.turn) ? clamp(controls.turn, -1, 1) : 0;
  const assist = Number.isFinite(controls.assist) ? clamp(controls.assist, 0, 1) : 0;
  const brake = clamp(controls.brake ?? 0, 0, 1);
  const gas = brake || reverse ? 0 : clamp(controls.throttle ?? 0, 0, 1);
  const incline = Math.atan(grade);
  const gravity = G * Math.sin(incline);
  const normal = G * Math.cos(incline) / Math.sqrt(1 + b.camber * b.camber);
  const bank = normal * b.camber;
  b.brake = brake || (reverse && b.speed > 0 ? .61 : 0);
  const v = b.speed;
  const speed = Math.abs(v);
  // A quick correction must not cause a brake jab. Read sustained pressure,
  // then roll off the throttle approaching a tight bend. Full straight-line
  // performance and deliberate rider braking remain independent of this aid.
  const pressure = assist * clamp((Math.abs(turn) - .22) / .78, 0, 1);
  b.cornerHold = pressure && v > 0 && !brake && !reverse
    ? damp(b.cornerHold, pressure, pressure > b.cornerHold ? 6 : 20, dt) : 0;
  const tightness = clamp((b.cornerHold - .32) / .68, 0, 1);
  const entrySpeed = 10.5 + 43.5 * (1 - tightness) ** 2;
  // Allow a short reserve before turn-in. A braking-distance envelope keeps
  // the pedal useful on the approach and opens the throttle again at exit.
  const target = assist && asphalt && v > 0 && !reverse ? bendSpeed(controls.bend, b.wetness) : Infinity;
  const limit = target === Infinity ? Infinity :
    Math.sqrt(target ** 2 + 7 * Math.max(0, controls.bend.distance - .75 * speed - 3));
  const coast = Math.max(b.cornerHold * clamp((speed - entrySpeed + 3) / 3, 0, 1),
    assist * clamp((speed - limit + .65) / .65, 0, 1));
  const drive = driveForce(b, gas * (1 - coast), dt) / MASS;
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

  // Proportion braking by tyre capacity. Torque reaches only the rear wheel.
  const transfer = clamp(-(b.acceleration + gravity) * CG_HEIGHT / (normal * WHEELBASE), -.31, .40);
  b.frontLoad = damp(b.frontLoad, STATIC_FRONT + transfer, 22, dt);
  const f = b.frontGrip * normal * b.frontLoad;
  const r = b.rearGrip * normal * (1 - b.frontLoad);
  if (speed > entrySpeed && b.cornerHold > 0) {
    const trail = Math.min((speed - entrySpeed) * .72, (f + r) * .37) * b.cornerHold;
    requested = Math.min(requested, -trail);
    b.brake = trail / 8.2;
  }
  if (speed > limit) {
    const approach = clamp(2.6 * (speed - limit) - gravity, 0, (f + r) * .73) * assist;
    requested = Math.min(requested, -approach);
    b.brake = Math.max(b.brake, approach / 8.2);
  }
  const driving = requested > 0 && !pushing;
  // Reserve a portion of the rear contact patch for cornering, especially
  // when a thumb is holding full throttle through a low-grip bend.
  const reserve = pressure * Math.abs(b.bar) * clamp((speed - 2) / 4, 0, 1);
  // Preserve lateral control under a hard brake while banked. A straight
  // stop and unassisted riding retain the full braking envelope.
  const braking = .90 - .14 * reserve;
  const longitudinal = clamp(requested, -braking * (f + r), driving ? (.99 - .59 * reserve) * r : .9 * (f + r));
  const fx = driving ? 0 : longitudinal * f / (f + r);
  const rx = longitudinal - fx;
  const fy = Math.sqrt(Math.max(0, f * f - fx * fx));
  const ry = Math.sqrt(Math.max(0, r * r - rx * rx));
  const side = fy + ry;
  const curve = corner(b, turn, speed, side, clamp(bank, -side, side), dt);
  const share = (b.lateral - clamp(bank, -side, side)) / Math.max(.0001, side);
  b.frontTraction = Math.hypot(fx, fy * share) / f;
  b.rearTraction = Math.hypot(rx, ry * share) / r;
  b.traction = Math.max(b.frontTraction, b.rearTraction);
  b.slip = damp(b.slip, speed < .1 ? 0 : clamp(Math.abs(requested - longitudinal) / G, 0, 1), 15, dt);
  const resistance = pushing ? 0 : rolling + aero;
  const accel = longitudinal - gravity - resistance;
  // The rider can brace at walking pace even on a slope beyond wet tyre grip.
  const assisted = pushing && (!reverse || brake) ? Math.max(accel, .75) :
    !pushing && (brake || reverse) ? Math.min(accel, -.8 * (brake || .6)) : accel;
  const next = v + assisted * dt;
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

  suspension(b, incline, b.frontLoad - STATIC_FRONT, frontBump, rearBump, dt);
  return b;
}
