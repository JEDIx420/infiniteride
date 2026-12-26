import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike, STEP, MAX_SPEED, steeringInput, bendSpeed } from '../web/dynamics.js';
import { createRoads, grade } from '../web/landscape.js';
import { pass } from '../web/mountain.js';

const advance = (b, controls, seconds) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepBike(b, controls, STEP);
  return b;
};

test('thumb input has a quiet centre, continuous partial turns and full lock at either edge', () => {
  assert.equal(steeringInput(.035), 0);
  assert.equal(steeringInput(-.035), 0);
  assert.equal(steeringInput(NaN), 0);
  assert.ok(steeringInput(.35, .5) < steeringInput(.35));
  assert.ok(steeringInput(.35) < steeringInput(.35, 1.5));
  for (const sensitivity of [.4, 1, 1.5]) {
    let previous = 0;
    for (let i = 5; i <= 100; i++) {
      const turn = steeringInput(i / 100, sensitivity);
      assert.ok(turn > previous && turn <= 1);
      assert.equal(steeringInput(-i / 100, sensitivity), -turn);
      previous = turn;
    }
    assert.equal(previous, 1);
    assert.equal(steeringInput(-1.3, sensitivity), -1);
  }
});

// Isolate response from acceleration by pinning speed before each fixed tick.
test('brief steering presses turn into the bend promptly and release without a second turn', () => {
  for (const speed of [3, 6, 12, 20, 34, MAX_SPEED]) {
    for (const sign of [-1, 1]) {
      const b = { ...createBike(), speed, gear: 3, rpm: 6300 };
      for (let tick = 1; tick <= 60; tick++) {
        b.speed = speed;
        stepBike(b, { turn: sign });
        if (tick === 10) assert.ok(sign * b.yaw > 0, 'heading after 83 ms at ' + speed);
        if (tick === 12 && speed >= 6) assert.ok(sign * b.lean > .23, 'visible lean by 100 ms');
        if (tick === 15) assert.ok(sign * b.x < 0, 'lateral movement during a 125 ms tap');
      }
      const released = b.yaw;
      for (let tick = 0; tick < 36; tick++) {
        b.speed = speed;
        stepBike(b, {});
      }
      assert.ok(Math.abs(b.yaw - released) < Math.min(.11, .68 / speed), 'release drift at ' + speed);
      assert.ok(Math.abs(b.lean) < .02 && Math.abs(b.lateral) < .05, 'return to centre');
    }
  }
});

test('assisted throttle reserves turning grip in the wet without steering a straight bike', () => {
  const entry = { ...createBike(), speed: 10, gear: 1, rpm: 6300 };
  const held = { turn: 1, throttle: 1, wetness: 1 };
  const manual = advance({ ...entry }, held, 3);
  const assisted = advance({ ...entry }, { ...held, assist: 1 }, 3);
  assert.ok(assisted.yaw > 1.22 && assisted.yaw > manual.yaw * 1.5);
  assert.ok(assisted.speed > 9 && assisted.speed < 15);
  const straight = { throttle: 1, wetness: .8 };
  assert.deepEqual(advance(createBike(), straight, 15), advance(createBike(), { ...straight, assist: 1 }, 15));
});

test('linked turns reverse once, brake takes priority and cancelled input releases the assist', () => {
  const b = { ...createBike(), speed: 20, gear: 3, rpm: 6300 };
  const steering = { turn: 1, assist: 1, throttle: 1 };
  advance(b, steering, .75);
  assert.ok(b.cornerHold > .9 && b.lean > .5 && b.brake > 0);
  for (let tick = 0; tick < 42; tick++) {
    stepBike(b, { ...steering, turn: -1 });
    if (tick >= 20) assert.ok(b.lean < 0 && b.lateral < 0);
  }
  const release = advance({ ...b }, {}, .35);
  assert.equal(release.cornerHold, 0);
  assert.equal(release.bar, 0);
  assert.ok(Math.abs(release.lean) < .01);
  const pedal = advance({ ...b }, { ...steering, brake: 1 }, .3);
  const brakeOnly = advance({ ...b }, { turn: 1, brake: 1, assist: 1 }, .3);
  assert.deepEqual(pedal, brakeOnly);
  assert.ok(pedal.speed < b.speed - 1.8);
  const unassisted = advance({ ...b }, { turn: 1, brake: 1 }, .3);
  assert.ok(pedal.lateral > unassisted.lateral && pedal.speed > unassisted.speed);
});

test('seed 247 wet bends stay rideable with infrequent directional taps or thumb updates', () => {
  // Pure pursuit over the first two km of the actual road graph. Use the
  // analytical road deck, not a renderer, and update input every 133 ms.
  const roads = createRoads(247, 2);
  for (const analog of [true, false]) {
    let row = 0, edge = roads.edge(0, 0, false), next = roads.edge(0, -1, false);
    function centre(z) {
      const path = z < edge.offset ? next : edge;
      const u = clamp((z - path.offset) * path.scale, 0, path.points.length - 1);
      const n = Math.min(path.points.length - 2, Math.floor(u));
      return path.points[n][0] + (u - n) * (path.points[n + 1][0] - path.points[n][0]);
    }
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const land = {
      surface(x, z) {
        const normal = {
          x: (grade(x - .45, z) - grade(x + .45, z)) / .9, y: 1,
          z: (grade(x, z - .45) - grade(x, z + .45)) / .9,
        };
        return { height: grade(x, z) + .005, normal, asphalt: Math.abs(x - centre(z)) < 3.98 };
      }
    };
    const b = createBike(), controls = { land, wetness: 1, assist: 1 };
    for (let tick = 0; tick < 150 * 120 && b.z > -2000; tick++) {
      if (b.z < edge.offset - 2) {
        edge = next;
        row--;
        next = roads.edge(0, row - 1, false);
      }
      if (tick % 16 === 0) {
        const sn = Math.sin(b.yaw), cs = Math.cos(b.yaw);
        const dz = -10 * Math.max(.28, cs), dx = centre(b.z + dz) - b.x;
        const lateral = 2 * b.speed ** 2 * (dz * sn - dx * cs) / (dx ** 2 + dz ** 2);
        const thumb = lateral / (9.81 * .98 * .69);
        controls.turn = analog ? steeringInput(thumb) : Math.abs(thumb) > .32 ? Math.sign(thumb) : 0;
        controls.throttle = clamp(.115 + .45 * (18 - b.speed) + 1.2 * b.grade, 0, 1);
        controls.brake = clamp(b.speed - 18.6, 0, .2);
      }
      stepBike(b, controls);
      assert.ok(Math.abs(b.x - centre(b.z)) < 2, 'stay inside the road');
      assert.ok(b.frontTraction <= 1 + 1e-9 && b.rearTraction <= 1 + 1e-9);
    }
    assert.ok(b.z <= -2000);
  }
});

test('hairpin advice respects wet grip, has no steering authority and switches off cleanly', () => {
  const bend = { radius: 19, distance: 65 };
  assert.ok(bendSpeed(bend, 1) < bendSpeed(bend, 0));
  assert.equal(bendSpeed(null), Infinity);
  const start = { ...createBike(), speed: 27, gear: 5 };
  const coast = advance({ ...start }, { throttle: 1 }, 1);
  assert.deepEqual(advance({ ...start }, { throttle: 1, bend, assist: 0 }, 1), coast);
  const eased = advance({ ...start }, { throttle: 1, wetness: 1, grade: -.11, bend, assist: 1 }, 1);
  assert.ok(eased.speed < 24 && eased.brake > 0);
  assert.equal(eased.yaw, 0);
  assert.equal(eased.lean, 0);
  stepBike(eased, { throttle: 1, assist: 1 });
  assert.equal(eased.brake, 0);
});

test('full gas up and down a surveyed mountain section holds an adjustable line in dry and wet hairpins', () => {
  const road = pass(grade);
  for (const direction of [1, -1]) for (const wetness of [0, 1]) {
    const start = road.station(4, direction > 0 ? 10 : 990);
    const b = Object.assign(createBike(), road.pose(start));
    if (direction < 0) b.yaw += Math.PI;
    const land = { surface(x, z) {
      const p = road.project(x, z);
      return { height: p.height, asphalt: p.d < 3.8,
        normal: { x: -p.rise * p.x1, y: 1, z: -p.rise * p.z1 } };
    }};
    const controls = { land, wetness, assist: 1, throttle: 1 };
    let progress = 0, turns = 0;
    for (let tick = 0; tick < 90 * 120 && progress < 940; tick++) {
      const p = road.project(b.x, b.z);
      progress = direction * (p.station - road.distance[start]);
      assert.ok(p.d < 1.2, 'stay on the pass at ' + progress);
      if (tick % 9 === 0) controls.bend = road.ahead(b.x, b.z, b.yaw, 160);
      else if (controls.bend) controls.bend.distance = Math.max(0, controls.bend.distance - STEP * b.speed);
      // Only the test driver reads the centreline. Give the rider 133 ms
      // between corrections and the solver only the corner radius and range.
      if (tick % 16 === 0) {
        let i = p.index;
        const lead = Math.min(13, Math.max(6, .56 * b.speed));
        while ((road.distance[i] - p.station) * direction < lead) i += direction;
        const dx = road.points[i][0] - b.x, dz = road.points[i][1] - b.z;
        const demand = 2 * b.speed ** 2 * (dz * Math.sin(b.yaw) - dx * Math.cos(b.yaw)) / (dx ** 2 + dz ** 2);
        controls.turn = steeringInput(demand / Math.min(8, 9.81 * .98 * (1 - .31 * wetness)));
      }
      stepBike(b, controls);
      if (controls.bend?.distance === 0) {
        turns++;
        assert.ok(b.speed < bendSpeed(controls.bend, wetness) + .7 && b.speed > 7);
      }
      assert.ok(b.traction <= 1 + 1e-9);
    }
    assert.ok(progress >= 940 && turns > 1200);
  }
});

test('accelerates through six gears, cuts torque on shifts and obeys the hard speed cap', () => {
  const b = createBike();
  const gears = new Set();
  let cuts = 0, t60, t100;
  for (let i = 0; i < 45 / STEP; i++) {
    const gear = b.gear;
    stepBike(b, { throttle: 1 });
    gears.add(b.gear);
    if (gear !== b.gear && b.shiftTime > 0) cuts++;
    if (t60 === undefined && b.speed * 3.6 >= 60) t60 = (i + 1) * STEP;
    if (t100 === undefined && b.speed * 3.6 >= 100) t100 = (i + 1) * STEP;
    assert.ok(b.speed <= MAX_SPEED && b.rpm >= 1700 && b.rpm <= 10500);
  }
  assert.deepEqual([...gears], [1, 2, 3, 4, 5, 6]);
  assert.equal(cuts, 5);
  assert.ok(t60 > 3 && t60 < 4 && t100 > 6 && t100 < 8);
  assert.equal(b.speed, 160 / 3.6);
  assert.equal(b.x, 0);
  assert.ok(b.z < 0);
  advance(b, { throttle: 1, grade: -0.25 }, 3);
  assert.equal(b.speed, MAX_SPEED);
});

test('holds a stop, brakes before reversing, and only reverses with a walking-speed command', () => {
  const b = createBike();
  advance(b, { grade: -0.35, turn: 1 }, 1);
  assert.equal(b.speed, 0);
  assert.equal(b.yaw, 0);
  assert.equal(b.lean, 0);
  advance(b, { throttle: 1 }, 2);
  stepBike(b, { reverse: true });
  assert.ok(b.speed > 0 && b.acceleration < 0);
  advance(b, { brake: 1, reverse: true }, 4);
  assert.equal(b.speed, 0);
  advance(b, { reverse: true, turn: 1 }, 1.5);
  assert.ok(b.yaw < 0 && b.speed >= -1.45 && b.speed < -1.4);
  advance(b, { brake: 1 }, 1);
  assert.equal(b.speed, 0);
});

test('mirrors left and right arcs, with progressive rather than instant lean', () => {
  const left = advance(createBike(), { throttle: 1 }, 3);
  const right = { ...left };
  stepBike(left, { turn: 1 });
  stepBike(right, { turn: -1 });
  assert.ok(left.lean > 0 && left.lean < 0.01);
  advance(left, { turn: 1 }, 1);
  advance(right, { turn: -1 }, 1);
  assert.ok(left.x < 0 && left.yaw > 0 && left.lean > 0.45);
  for (const key of ['x', 'yaw', 'lean', 'steer']) assert.equal(left[key], -right[key]);
  assert.equal(left.z, right.z);
  advance(left, {}, 1.5);
  assert.ok(Math.abs(left.lean) < 0.001);
});

test('effective steering reduces at speed, steady lean agrees with lateral acceleration', () => {
  const arc = speed => {
    const b = createBike();
    for (let i = 0; i < 240; i++) {
      b.speed = speed;
      stepBike(b, { turn: 0.65 });
    }
    const k = Math.tan(b.steer) / 1.365;
    assert.ok(Math.abs(b.lean - Math.atan(speed * speed * k / 9.81)) < 0.0001);
    return b;
  };
  assert.ok(arc(3).steer > arc(20).steer);
});

test('braking loads the front, reduces lateral grip and stops sooner than coasting', () => {
  const coasting = advance(createBike(), { throttle: 1 }, 5);
  advance(coasting, { turn: 1 }, 1);
  const braking = { ...coasting };
  advance(coasting, { turn: 1 }, 0.3);
  advance(braking, { turn: 1, brake: 1 }, 0.3);
  assert.ok(braking.pitch < coasting.pitch && braking.lateral < coasting.lateral);
  advance(coasting, {}, 3);
  advance(braking, { brake: 1 }, 3);
  assert.equal(braking.speed, 0);
  assert.ok(coasting.speed > 0);
});

test('climbing costs speed, a descent adds speed and dirt slows progressively', () => {
  const flat = advance(createBike(), { throttle: 1 }, 5);
  const up = { ...flat }, down = { ...flat }, dirt = { ...flat };
  stepBike(dirt, { throttle: 1, asphalt: false });
  assert.ok(dirt.speed < flat.speed && dirt.speed > flat.speed - 0.1);
  advance(up, { grade: 0.12, throttle: 1 }, 2);
  advance(down, { grade: -0.12, throttle: 1 }, 2);
  advance(flat, { throttle: 1 }, 2);
  advance(dirt, { asphalt: false, throttle: 1 }, 6);
  assert.ok(up.speed < flat.speed && down.speed > flat.speed);
  assert.ok(up.pitch > 0 && down.pitch < 0);
  assert.ok(dirt.speed < 12 && dirt.speed > 8);
});

test('mixed inputs stay within the combined grip envelope over a long route', () => {
  const b = createBike();
  for (let i = 0; i < 12000; i++) {
    stepBike(b, {
      throttle: 1, brake: i % 780 > 700 ? 1 : 0,
      turn: Math.sin(i / 220), asphalt: i % 1500 > 200, grade: 0.15 * Math.cos(i / 100),
    });
    assert.ok(b.traction >= 0 && b.traction <= 1 + 1e-12);
    assert.ok(Math.abs(b.yaw) <= Math.PI && Math.abs(b.lean) <= 0.7);
    assert.ok(Object.values(b).every(Number.isFinite));
  }
});

test('same 120 Hz simulation under different rendering schedules, including rebased world offsets', () => {
  function simulate(hz, offset = 0) {
    const b = createBike();
    b.x = offset;
    b.z = -offset;
    let tick = 0;
    for (let frame = 1; frame <= 10 * hz; frame++) {
      const target = Math.floor(frame * 120 / hz);
      while (tick < target) {
        stepBike(b, { throttle: 0.75, turn: Math.sin(tick / 120) });
        tick++;
      }
    }
    return b;
  }
  const ref = simulate(120);
  for (const hz of [30, 60, 90, 144]) assert.deepEqual(simulate(hz), ref);
  const far = simulate(30, 45_000_000);
  assert.ok(Math.abs(far.x - 45_000_000 - ref.x) < 0.0001);
  assert.ok(Math.abs(far.z + 45_000_000 - ref.z) < 0.0001);
});

if (process.env.RIDE_ENDURANCE === '1') {
  test('ten simulated days of uninterrupted full throttle on a virtual straight', () => {
    const b = createBike();
    const seconds = 10 * 24 * 3600;
    advance(b, { throttle: 1 }, seconds);
    const maxMetres = seconds * 160 / 3.6;
    assert.equal(b.speed, MAX_SPEED);
    assert.ok(-b.z <= maxMetres && -b.z > maxMetres - 500);
    assert.equal(b.x, 0);
    console.log('Ten-day straight-line distance (km)', -b.z / 1000);
  });
}

test('wet stops, brief countersteer and suspension travel',()=>{
  const b={...createBike(),speed:20,gear:3,rpm:7350}
  const c=advance({...b},{turn:1},5*STEP)
  assert.ok(c.steer<0&&c.lean>0)
  assert.ok(advance(c,{turn:1},.35).steer>0)
  const stops=[0,1,2].map(i=>{
    const input={brake:1,wetness:+(i>0),asphalt:i<2}
    const t=advance({...b},input,.2)
    assert.ok(t.frontLoad>.58&&t.frontTravel>.01&&t.rearTravel<0)
    advance(t,input,9);assert.equal(t.speed,0);assert.ok(Math.abs(t.frontTravel)<.0001)
    return -t.z
  })
  assert.ok(stops[0]<25&&stops[1]>30&&stops[2]>45)
  for(const speed of [-1.45,1])assert.equal(advance({...createBike(),speed},{grade:Math.sign(speed)*-.45,wetness:1,asphalt:false,brake:1},3).speed,0)
})
test('bridge probes retain separate IDs, grip and height',()=>{
  const calls=[],land={surface(x,z,h,id){calls.push(id);return {height:12-.18*z,normal:{x:-.08,y:1,z:.18},asphalt:z<0,surfaceId:z<0?'deck':'verge'}}}
  const b=createBike();stepBike(b,{land});stepBike(b,{land})
  assert.deepEqual(calls.slice(-2),['deck','verge'])
  assert.ok(Math.abs(b.grade-.18)<1e-6&&b.camber===.08&&b.height===12&&b.frontGrip>b.rearGrip)
})
