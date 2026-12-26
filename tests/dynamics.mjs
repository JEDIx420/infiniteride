import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike, STEP, MAX_SPEED } from '../web/dynamics.js';

const advance = (b, controls, seconds) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepBike(b, controls, STEP);
  return b;
};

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
