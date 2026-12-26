/** Original, unbranded 310-class tourer. Metres, Y up, -Z forward.
 * All assemblies have their own pivots. Batch rigid pieces once at creation
 * so surface details never become independent draws or per-frame allocations.
 */
import * as THREE from './vendor/three.module.js';
import {portrait,dress} from './rider/gear.js'

const {sin, cos, abs, PI} = Math;
const TAU = PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const point = a => Array.isArray(a) ? V(...a) : a;
const down = V(0, -1, 0);
const sides = [-1, 1];
const axle = .6825;
const red = 0xb7061c, wine = 0x64091b, shell = 0x25252d, dark = 0x10141b;
const black = 0x090b10, metal = 0xb1bdcb, gold = 0xe09a37, chalk = 0xf5e8cd;
const leather = 0x322f2e, textile = 0x464346, citrus = 0xf2932a;
const gunmetal = 0x47494d, thread = 0x837568, brass = 0xb8864e, tan = 0x885132;
const ease = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;

function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

function grid(cols, rows, fn, closed = false) {
  const p = [], ix = [];
  const count = closed ? cols : cols + 1;
  for (let j = 0; j <= rows; ++j) {
    for (let i = 0; i < count; ++i) {
      const v = fn(i / cols, j / rows);
      p.push(v.x, v.y, v.z);
      if (j && i < cols) {
        const a = (j - 1) * count + i;
        const b = (j - 1) * count + ((i + 1) % count);
        ix.push(a, b, a + count, b, b + count, a + count);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(ix);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.computeVertexNormals();
  return geo;
}

function signedPow(n, power) {
  return Math.sign(n) * Math.pow(abs(n), power);
}

// Cubic interpolation across measured stations, with subdued tangents.
function sample(rows, t) {
  const x = t * (rows.length - 1);
  const i = Math.min(rows.length - 2, Math.floor(x)), f = x - i;
  const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1];
  const d = rows[Math.min(i + 2, rows.length - 1)];
  const smooth = f * f * (3 - 2 * f);
  return b.map((v, k) => v + (c[k] - v) * smooth +
    .38 * f * (1 - f) * ((c[k] - a[k]) * (1 - f) - (d[k] - v) * f));
}

// Stations [axis position, half width, half depth, offset depth, offset X].
function loft(axis, stations, shape = 1, n = 20, steps = 2) {
  let prev, s;
  return grid(n, (stations.length - 1) * steps, (u, v) => {
    if (prev !== v) { s = sample(stations, v); prev = v; }
    const x = (s[4] || 0) + Math.max(.0001, s[1]) * signedPow(cos(TAU * u), shape);
    const d = (s[3] || 0) + Math.max(.0001, s[2]) * signedPow(sin(TAU * u), shape);
    return axis === 'y' ? V(x, s[0], d) : V(x, d, s[0]);
  }, true);
}

function factory() {
  const style = (name, roughness, metalness, extras) => new THREE.MeshStandardMaterial({
    name, vertexColors: true, roughness, metalness, side: THREE.DoubleSide, ...extras
  });
  const mats = {
    fabric: style('Woven textile', .71, .02),
    face: style('Portrait',.68,0),
    hair: new THREE.MeshPhysicalMaterial({name:'Brushed hair',roughness:.91,metalness:0,
      specularIntensity:.18,vertexColors:true,side:THREE.DoubleSide}),
    leather: style('Oiled calfskin', .46, .04),
    spruce: style('French polish', .33, 0),
    lacquer: new THREE.MeshPhysicalMaterial({name:'Candy crimson',vertexColors:true,roughness:.26,metalness:.42,clearcoat:.97,clearcoatRoughness:.12,side:THREE.DoubleSide}),
    alloy: style('Brushed alloy', .34, .63),
    visor: style('Tinted lens', .085, .51),
    lamp: style('Tail lamp', .25, .08, {emissive: 0xff1324, emissiveIntensity: .9}),
    headlight: style('Daytime running light', .2, .07, {emissive: 0xffefd7, emissiveIntensity: 1.45})
  };
  mats.fabric.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cloth;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncloth=position;');
    shader.fragmentShader='varying vec3 cloth;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 yarn=vec2(cloth.x+.65*cloth.z,cloth.y-.28*cloth.z)*826.;
      float twill=sin(yarn.x+sin(yarn.y))*sin(yarn.y)*.26*(1.-smoothstep(1.,4.,length(fwidth(yarn))));
      float dye=.085*sin(27.*cloth.y+6.*sin(cloth.z*18.))+.064*cos(47.*cloth.x+24.*cloth.z);
      diffuseColor.rgb*=1.+twill+dye;`);
  };
  mats.spruce.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 timber;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntimber=position;');
    shader.fragmentShader='varying vec3 timber;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float x=abs(timber.x), growth=230.*x+1.8*sin(56.*x+timber.y*1.9)+.5*sin(377.*x);
      float latewood=pow(.5+.5*cos(7.5*growth),4.)*(1.-smoothstep(1.,4.,fwidth(growth*7.5)));
      float stain=smoothstep(.10,.205,length(vec2(x,timber.y-.01)));
      diffuseColor.rgb*=vec3(1.,.98,.95)*(.97+.065*cos(growth)-.3*latewood)-stain*vec3(.13,.26,.32);`);
  };
  const buckets = new Map();
  const palette = new Map();
  function put(parent, geo, tint, finish = 'fabric') {
    if (!buckets.has(parent)) buckets.set(parent, new Map());
    const parts = buckets.get(parent);
    if (!parts.has(finish)) parts.set(finish, {p: [], n: [], c: [], i: [], uv:[]});
    const b = parts.get(finish);
    if (!palette.has(tint)) palette.set(tint, new THREE.Color(tint));
    const col = palette.get(tint);
    const base = b.p.length / 3;
    const {position, normal} = geo.attributes;
    for (let k = 0; k < position.count; ++k) {
      b.p.push(position.getX(k), position.getY(k), position.getZ(k));
      b.n.push(normal.getX(k), normal.getY(k), normal.getZ(k));
      if(finish==='face')b.uv.push(geo.attributes.uv.getX(k),geo.attributes.uv.getY(k))
      const w=geo.attributes.shade?.getX(k)??1
      b.c.push(col.r*w,col.g*w,col.b*w);
    }
    if (geo.index) {
      for (const k of geo.index.array) b.i.push(base + k);
    } else {
      for (let k = 0; k < position.count; ++k) b.i.push(base + k);
    }
    geo.dispose();
  }
  function bake() {
    for (const [parent, parts] of buckets) {
      for (const [finish, b] of parts) {
        const geometry = new THREE.BufferGeometry();
        geometry.setIndex(b.i);
        if(b.uv.length)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2))
        for (const [name, entries] of [['position', b.p], ['normal', b.n], ['color', b.c]]) {
          geometry.setAttribute(name, new THREE.Float32BufferAttribute(entries, 3));
        }
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, mats[finish]);
        mesh.name = parent.name + ' / ' + mats[finish].name;
        mesh.receiveShadow = true;
        mesh.castShadow = finish !== 'lamp' && finish !== 'headlight';
        parent.add(mesh);
      }
    }
    buckets.clear();
  }
  function ball(g, p, r, col, finish, n = 12) {
    put(g, new THREE.SphereGeometry(1, n, Math.ceil(n * .66)).scale(...r).translate(...p), col, finish);
  }
  function rod(g, start, end, r, col, finish, n = 10, r2 = r) {
    const a = point(start), b = point(end), dir = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r2, r, dir.length(), n);
    const mid = a.clone().lerp(b, .5);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1), dir.normalize()));
    put(g, geo.translate(mid.x, mid.y, mid.z), col, finish);
  }
  function line(g, points, radius, col, finish, resolution = 6, closed = false) {
    const path = new THREE.CatmullRomCurve3(points.map(point), closed);
    put(g, new THREE.TubeGeometry(path, points.length * 2, radius, resolution, closed), col, finish);
  }
  function pod(g, p, extents, col, finish, power = .35, n = 16) {
    const geo = grid(n, 10, (u, v) => {
      const a = u * TAU, b = (v - .5) * PI, k = signedPow(cos(b), power);
      return V(p[0] + extents[0] * signedPow(cos(a), power) * k,
        p[1] + extents[1] * signedPow(sin(b), power),
        p[2] + extents[2] * signedPow(sin(a), power) * k);
    }, true);
    put(g, geo, col, finish);
  }
  function ring(g, x, y, z, r, thickness, col, finish, n = 44) {
    const geo = new THREE.TorusGeometry(r, thickness, 6, n).rotateY(PI / 2).translate(x, y, z);
    put(g, geo, col, finish);
  }
  // Through-rails on each side of the fairing. The control cage is mirrored.
  function panel(g, s, rails, col, finish = 'lacquer', n = 8) {
    const geo = grid(n, (rails.length - 1) * 2, (u, v) => {
      const p = sample(rails.map(row => sample(row, u)), v);
      return V(p[0] * s, p[1], p[2]);
    });
    put(g, geo, col, finish);
  }
  // Flat woven straps use their own edge stitches. The width axis stays
  // aligned to the buckle while the centre follows the bulge of the bag.
  function strap(g, points, width, direction, tint=dark, seam=thread) {
    const curve=new THREE.CatmullRomCurve3(points.map(point));
    const axis=V(...direction).normalize().multiplyScalar(width*.5);
    const at=(u,t)=>curve.getPoint(t).addScaledVector(axis,2*u-1);
    put(g,grid(2,points.length*3,at),tint);
    for(const u of [.08,.92])line(g,points.map((_,i)=>at(u,i/(points.length-1))),.00125,seam,'fabric',4);
  }
  return {mats, put, line, pod, panel, rod, ring, ball, bake, strap};
}

function wheel(f, mounting, front) {
  const {rod, ring, put, line} = f;
  const r = front ? .293 : .306, w = front ? .055 : .075;
  const g = group(mounting, front ? 'Front wheel' : 'Rear wheel');
  // Crown, shoulder and bead are different radii. The central tread is round.
  const tyre = [[-w * .7, .211], [-w * .96, .228], [-w, r - .038],
    [-w * .8, r - .019], [-w * .45, r - .005], [0, r],
    [w * .45, r - .005], [w * .8, r - .019], [w, r - .038], [w * .96, .228], [w * .7, .211]];
  put(g, grid(56, 20, (u, v) => {
    const [x, radius] = sample(tyre, v);
    return V(x, cos(u * TAU) * radius, sin(u * TAU) * radius);
  }, true), 0x222428);
  const radial = (x, a, R) => [x, R * cos(a), R * sin(a)];
  const disc = front ? .15 : .12;
  const plane = front ? -.064 : .079;
  for (const s of sides) {
    ring(g, s * w * .83, 0, 0, .209, .009, shell, 'alloy');
    ring(g, s * w * .937, 0, 0, .211, .002, red, 'lacquer');
    ring(g, s * w * .986, 0, 0, r - .047, .0012, 0x343639);
    for (let k = 0; k < 26; ++k) {
      const a = k * TAU / 26 + (s > 0 ? .08 : 0);
      const row = [radial(s * .14 * w, a, r + .0001), radial(s * .45 * w, a + .055, r - .0042),
        radial(s * .8 * w, a + .104, r - .0182), radial(s * .97 * w, a + .115, r - .032)];
      // Swept grooves are dark strips rather than a faceted tyre silhouette.
      put(g, grid(2, 5, (u, v) => {
        const [x, y, z] = sample(row, v), b = .022 * (u - .5);
        return V(x, y * cos(b) - z * sin(b), z * cos(b) + y * sin(b));
      }), 0x06090c);
    }
  }
  put(g, new THREE.CylinderGeometry(.208, .208, w * 1.7, 44, 1, true).rotateZ(PI / 2), shell, 'alloy');
  rod(g, [-w, 0, 0], [w, 0, 0], .038, metal, 'alloy', 20);
  if(!front){
    rod(g,[-.079,0,0],[-.117,0,0],.046,0x535157,'alloy',18)
    put(g,new THREE.RingGeometry(.082,.105,48).rotateY(PI/2).translate(-.112,0,0),0xa48760,'alloy')
    ring(g,-.113,0,0,.103,.004,0x665649,'alloy')
    for(let i=0;i<8;i++){
      const a=i*PI/4
      rod(g,radial(-.113,a,.033),radial(-.113,a+.18,.091),.011,0x807871,'alloy',6,.008)
      rod(g,radial(-.123,a,.033),radial(-.125,a,.033),.006,metal,'alloy',6)
    }
  }
  for (let i = 0; i < 5; ++i) {
    const a = i * TAU / 5;
    const stem = radial(0, a, .075);
    rod(g, [0, 0, 0], stem, .022, shell, 'alloy', 8, .015);
    for (const s of sides) {
      rod(g, stem, radial(s * w * .42, a + s * .34 + .11, .206), .014, 0x343c4a, 'alloy', 8, .009);
    }
    rod(g, radial(plane, a, .022), radial(plane, a + .16, disc - .016),
      .012, 0x746143, 'alloy', 7);
  }
  put(g, new THREE.RingGeometry(disc - .034, disc, 48).rotateY(PI / 2).translate(plane, 0, 0), metal, 'alloy');
  for (let i = 0; i < 30; ++i) {
    const a = i * TAU / 30;
    const hole = disc - (i % 2 ? .012 : .023);
    rod(g, radial(plane - .001, a, hole), radial(plane + .001, a, hole), .0036, dark, 'alloy', 6);
  }
  rod(mounting, [plane, -.009, disc - .008], [plane, .079, disc - .021], .022, gold, 'alloy');
  rod(mounting, [-w - .038, 0, 0], [w + .038, 0, 0], .017, metal, 'alloy');
  put(mounting, grid(9, 26, (u, v) => {
    const a = (v - .58) * (front ? 1.84 : 1.34);
    const b = (u - .5) * 2;
    const R = r + .04 - .033 * b * b;
    return V(b * (w + .026), R * cos(a), R * sin(a));
  }), front ? red : shell, 'lacquer');
  if (front) for (const s of sides) {
    line(mounting, [[s * .076, .18, -.031], [s * .079, .288, -.08], [s * .078, .253, -.17]],
      .009, red, 'lacquer');
  }
  return g;
}

function chassis(f, frame, fork) {
  const {put, rod, ball, line, panel, pod} = f;
  // One continuous tank, with separate shrouds, belly pan and tail cowl.
  put(frame, loft('z', [
    [-.489,.04,.025,.804],[-.418,.156,.097,.819],[-.29,.209,.118,.839],
    [-.138,.183,.127,.833],[-.024,.135,.082,.796],[.075,.095,.039,.777],[.1,.01,.005,.77]
  ], .77, 32, 3), red, 'lacquer');
  put(frame, loft('z', [
    [-.902,.012,.006,.765],[-.828,.124,.049,.785],[-.697,.185,.088,.812],
    [-.524,.192,.118,.824],[-.443,.187,.093,.816],[-.387,.073,.022,.77]
  ], .66, 32, 3), 0x232631, 'lacquer');
  put(frame, loft('z', [
    [-.437,.05,.08,.414],[-.388,.129,.134,.355],[-.21,.18,.19,.37],
    [.092,.149,.151,.36],[.284,.116,.053,.30],[.32,.006,.007,.298]
  ], .58), shell, 'lacquer');
  put(frame, loft('z', [
    [.07,.133,.045,.704],[.246,.155,.094,.723],[.44,.168,.063,.795],
    [.7,.138,.066,.843],[.856,.107,.038,.852],[.922,.017,.009,.847]
  ], .55), red, 'lacquer');
  put(frame,loft('z',[[.541,.076,.068,.748],[.747,.126,.054,.781],
    [.872,.108,.049,.806],[.927,.079,.038,.818],[.948,.016,.013,.823]],.49),0x232630,'alloy')
  put(frame,loft('z',[[.152,.135,.077,.558],[.277,.141,.109,.582],
    [.402,.125,.072,.662],[.66,.124,.059,.686],[.701,.084,.027,.725]],.72),0x393d44,'alloy')
  put(frame, loft('z', [
    [-.022,.07,.023,.783],[.054,.128,.04,.772],[.19,.144,.041,.772],
    [.311,.147,.039,.806],[.395,.141,.056,.837],[.523,.15,.041,.87],
    [.768,.136,.031,.9],[.857,.018,.009,.898]
  ], .49), 0x242933);
  // Smoked windscreen with rolled edges and a central crease.
  const shield = (u, v) => {
    const k = 2 * u - 1;
    return V(k * (.112 + v * .043), .851 + .284 * v - .048 * k * k, -.802 + v * .346 + k * k * .097);
  };
  put(frame, grid(20, 9, shield), 0x263445, 'visor');
  line(frame, Array.from({length: 8}, (_, i) => shield(i/7, 1)), .004, 0x64748b, 'alloy');
  for(const u of [0,1]){
    line(frame,[0,.25,.55,.8,1].map(v=>shield(u,v)),.0035,gunmetal,'alloy')
    for(const v of [.21,.4])ball(frame,shield(u,v).toArray(),[.007,.007,.007],metal,'alloy',7)
  }
  rod(frame, [0,.95,-.225], [0,.963,-.225], .064, metal, 'alloy', 28);
  rod(frame, [0,.962,-.225], [0,.966,-.225], .046, shell, 'alloy', 22);
  pod(frame, [0,.933,-.465], [.106,.057,.043], black, 'fabric');
  pod(frame, [0,.947,-.429], [.09,.039,.012], 0x39505d, 'visor');
  rod(frame, [0,.45,.19], [0,.724,-.335], .092, shell, 'alloy', 14);
  ball(frame, [0,.473,-.017], [.172,.21,.234], 0x353944, 'alloy');
  for (const s of sides) {
    const X = x => s*x;
    // A layered vent with an asymmetric leading edge and a separate painted fin.
    panel(frame, s, [
      [[.143,.793,-.76],[.212,.852,-.525],[.2,.825,-.29],[.178,.824,-.165]],
      [[.185,.739,-.613],[.228,.762,-.422],[.219,.776,-.288],[.178,.794,-.11]],
      [[.164,.674,-.474],[.222,.651,-.331],[.206,.692,-.225],[.191,.758,-.138]],
      [[.139,.534,-.333],[.21,.503,-.266],[.198,.527,-.208],[.168,.697,-.15]]
    ], red, 'lacquer', 14);
    panel(frame, s, [
      [[.15,.67,-.49],[.207,.604,-.3],[.196,.718,-.159]],
      [[.159,.516,-.38],[.217,.485,-.26],[.189,.596,-.107]],
      [[.13,.38,-.345],[.167,.383,-.204],[.157,.388,.075]]
    ], dark, 'alloy');
    panel(frame, s, [
      [[.143,.617,-.467],[.198,.484,-.326],[.221,.514,-.213],[.196,.643,-.12]],
      [[.153,.389,-.385],[.213,.399,-.277],[.205,.451,-.153],[.17,.511,.029]],
      [[.143,.286,-.336],[.192,.309,-.244],[.201,.364,-.103],[.164,.378,.137]],
      [[.107,.205,-.306],[.155,.236,-.216],[.174,.273,-.021],[.142,.276,.185]]
    ], red, 'lacquer', 14);
    panel(frame, s, [
      [[.192,.312,-.234],[.212,.39,-.127],[.188,.458,-.025],[.172,.494,.015]],
      [[.193,.307,-.234],[.214,.361,-.127],[.192,.405,-.025],[.172,.494,.015]]
    ], chalk);
    panel(frame, s, [
      [[.18,.284,-.233],[.215,.331,-.127],[.187,.375,-.003],[.17,.412,.081]],
      [[.18,.284,-.233],[.214,.316,-.127],[.185,.358,-.003],[.17,.399,.081]]
    ], wine);
    // Razor brow and two inset projector banks. The nose panels meet
    // along a folded central spine, descending into the radiator aperture.
    panel(frame,s,[
      [[0,.796,-.915],[.051,.838,-.876],[.127,.904,-.752],[.162,.93,-.626]],
      [[.028,.789,-.916],[.084,.842,-.872],[.17,.891,-.785],[.219,.891,-.644]],
      [[.057,.787,-.902],[.106,.812,-.877],[.177,.857,-.792],[.222,.859,-.597]]
    ],red,'lacquer',12)
    panel(frame,s,[
      [[.039,.797,-.915],[.102,.834,-.878],[.17,.878,-.794],[.218,.879,-.647]],
      [[.032,.761,-.909],[.113,.786,-.872],[.175,.834,-.8],[.215,.857,-.667]],
      [[.045,.739,-.9],[.119,.747,-.859],[.187,.785,-.749],[.211,.849,-.643]]
    ],0x0c1520,'visor',12)
    panel(frame,s,[
      [[0,.79,-.917],[.041,.736,-.901],[.095,.742,-.875],[.184,.777,-.784],[.217,.858,-.65]],
      [[.003,.75,-.894],[.047,.713,-.882],[.108,.704,-.843],[.202,.754,-.728],[.223,.841,-.549]],
      [[.008,.72,-.854],[.069,.697,-.801],[.163,.683,-.706],[.196,.723,-.601],[.225,.796,-.465]]
    ],red,'lacquer',14)
    panel(frame,s,[
      [[.039,.715,-.869],[.139,.688,-.771],[.189,.714,-.6],[.221,.766,-.452]],
      [[.012,.701,-.821],[.121,.644,-.707],[.177,.638,-.508],[.213,.725,-.415]]
    ],0x191c23,'alloy')
    line(frame,[[X(.046),.782,-.914],[X(.06),.803,-.908],[X(.117),.837,-.87],
      [X(.172),.867,-.797],[X(.207),.871,-.702]],.0044,0xddefff,'headlight')
    for(const j of [0,1]){
      const x=X(.093+.042*j),y=.778+.018*j,z=-.887+.033*j
      rod(frame,[x,y,z+.012],[x,y,z],.024,gunmetal,'alloy',14)
      ball(frame,[x,y,z],[.018,.016,.009],0xb7d4de,j?'visor':'headlight')
    }
    panel(frame,s,[
      [[.224,.726,-.455],[.234,.693,-.35],[.222,.727,-.216],[.197,.778,-.142]],
      [[.212,.694,-.44],[.229,.592,-.327],[.221,.616,-.247],[.201,.728,-.159]],
      [[.188,.586,-.383],[.215,.484,-.296],[.223,.546,-.194],[.18,.654,-.097]]
    ],0x323943,'alloy')
    panel(frame,s,[
      [[.212,.639,-.432],[.244,.608,-.348],[.239,.647,-.255],[.205,.717,-.193]],
      [[.195,.544,-.395],[.234,.535,-.328],[.235,.57,-.243],[.205,.717,-.193]]
    ],red)
    for(let j=0;j<4;j++){
      const y=.527+.023*j
      line(frame,[[X(.217),y,-.367],[X(.239),y+.013,-.301],[X(.229),y+.043,-.221]],.0056,0x60666d,'alloy',6)
    }
    line(frame,[[X(.209),.747,-.541],[X(.235),.724,-.418],
      [X(.236),.717,-.342],[X(.226),.746,-.247],[X(.199),.779,-.148]],.003,0xc57f56,'lacquer')
    for(const [x,y,z] of [[.218,.542,-.353],[.231,.69,-.362],[.193,.726,-.169],[.203,.394,-.179]]){
      rod(frame,[X(x),y,z],[X(x+.008),y,z],.0055,0xc2b39f,'alloy',6)
    }
    // Fairing seams and intake slats break up the broad moulded surfaces.
    line(frame, [[X(.184),.737,-.612],[X(.203),.765,-.548],
      [X(.228),.766,-.415],[X(.216),.799,-.312]], .0026, wine, 'lacquer');
    line(frame, [[X(.19),.79,-.164],[X(.213),.79,-.259],
      [X(.229),.785,-.38],[X(.221),.785,-.445]], .0034, chalk, 'lacquer');
    line(frame, [[X(.146),.901,-.602],[X(.243),.959,-.605],[X(.323),1,-.579]], .013, black);
    ball(frame, [X(.34),1.006,-.582], [.074,.042,.041], shell, 'lacquer');
    ball(frame, [X(.34),1.006,-.561], [.064,.035,.026], 0x869aa5, 'alloy');
    line(frame, [[X(.171),.829,-.059],[X(.162),.846,-.029],[X(.124),.813,.041]], .004, wine, 'lacquer');
    // Trellis, engine covers, rearsets, swingarm, brake levers and mirrors.
    const trellis = [[-.26,.69],[.149,.643],[-.026,.766],[.21,.624],[.385,.73],[.153,.686],[.174,.43]];
    for (let i=1; i<trellis.length; ++i) {
      const node = j => [X(.147),trellis[j][1],trellis[j][0]];
      rod(frame, node(i-1), node(i), .014, wine, 'lacquer');
    }
    rod(frame, [X(.151),.473,.033], [X(.183),.473,.033], .107, 0x525866, 'alloy', 22);
    rod(frame, [X(.183),.473,.033], [X(.188),.473,.033], .087, 0x36353a, 'alloy', 22);
    f.ring(frame,X(.189),.473,.033,.065,.004,0x877256,'alloy',32)
    rod(frame,[X(.188),.473,.033],[X(.194),.473,.033],.039,0x575154,'alloy',18)
    for(let j=0;j<7;j++){
      const y=.539+j*.021
      rod(frame,[X(.119),y,.051],[X(.179),y,.047],.066,gunmetal,'alloy',12)
      line(frame,[[X(.16),y,.245],[X(.168),y+.002,.181],[X(.181),y-.003,.118],
        [X(.184),y,.022],[X(.172),y,-.093]],.0046,j%2?0x736a5d:0x8c8d8f,'alloy')
    }
    line(frame,[[X(.174),.349,.059],[X(.169),.455,.152],[X(.158),.49,.237],
      [X(.157),.572,.286],[X(.151),.606,.336]],.012,0x484a51,'alloy')
    for(const z of [.206,.267,.32]){
      const h=.425+.262*(z-.208)
      rod(frame,[X(.132),h,z],[X(.142),h,z],.011,brass,'alloy',6)
    }
    rod(frame,[X(.175),.37,.212],[X(.178),.492,.174],.021,0x6d6c6b,'alloy',8)
    rod(frame,[X(.17),.478,.182],[X(.193),.478,.182],.016,metal,'alloy',8)
    for (let i=0; i<8; ++i) {
      rod(frame, [X(.182),.473+sin(i*PI/4)*.097,.033+cos(i*PI/4)*.097],
        [X(.191),.473+sin(i*PI/4)*.097,.033+cos(i*PI/4)*.097], .005, metal, 'alloy', 6);
    }
    rod(frame, [X(.099),.306,axle],[X(.129),.478,.185], .03, 0x494c52, 'alloy', 10, .048);
    line(frame,[[X(.127),.315,.662],[X(.142),.371,.49],[X(.165),.438,.278]],.004,0x7f7d74,'alloy')
    rod(frame,[X(.109),.306,axle],[X(.128),.306,axle],.026,gunmetal,'alloy',16)
    rod(frame,[X(.127),.306,axle],[X(.134),.306,axle],.012,metal,'alloy',6)
    rod(frame, [X(.107),.316,axle],[X(.125),.361,.229], .018, shell, 'alloy');
    rod(frame, [X(.131),.465,.162],[X(.193),.329,.281], .017, metal, 'alloy');
    rod(frame, [X(.139),.338,.266],[X(.266),.338,.266], .014, 0x525668, 'alloy');
    rod(frame, [X(.136),.557,.245],[X(.198),.653,.535], .013, metal, 'alloy');
    rod(fork, [X(.078),0,0], [X(.103),.414,.157], .02, metal, 'alloy');
    rod(fork, [X(.096),.317,.119], [X(.113),.635,.24], .029, gold, 'alloy');
    for (const t of [.32,.53,.618]) rod(fork, [X(.096+t*.023),t,.377*t],
      [X(.096+t*.023),t+.018,.377*t+.0068], .034, shell, 'alloy');
    rod(fork, [X(.108),.624,.235],[X(.296),.644,.308], .015, shell, 'alloy');
    rod(fork, [X(.24),.644,.294],[X(.355),.644,.33], .02, black);
    line(fork, [[X(.21),.643,.273],[X(.265),.654,.233],[X(.355),.645,.244]], .006, metal, 'alloy');
    rod(fork, [0,.538,.207],[X(.114),.538,.207], .026, shell, 'alloy');
    // Split tail over the dark undertail diffuser, with two hairpin LEDs
    // and a set of independent fins separating the lamp elements.
    panel(frame,s,[
      [[.021,.829,.942],[.062,.842,.939],[.115,.86,.915],[.15,.889,.82]],
      [[.009,.812,.947],[.081,.827,.941],[.133,.845,.909],[.153,.861,.821]],
      [[.006,.783,.939],[.067,.789,.933],[.107,.812,.904],[.143,.849,.814]]
    ],0x460d19,'visor')
    panel(frame,s,[
      [[.015,.838,.933],[.076,.856,.918],[.144,.885,.88],[.158,.872,.788]],
      [[.009,.832,.941],[.067,.844,.937],[.127,.867,.91],[.144,.861,.763]]
    ],red)
    line(frame,[[X(.018),.809,.949],[X(.068),.827,.947],[X(.127),.853,.926],
      [X(.147),.873,.883],[X(.151),.88,.84]],.0065,0xff1529,'lamp')
    line(frame,[[X(.02),.793,.947],[X(.075),.809,.94],[X(.122),.836,.919]],.0034,0xff3840,'lamp')
    for(let k=0;k<5;k++){
      const a=.028+k*.019
      rod(frame,[X(a),.799+k*.008,.945-k*.005],[X(a+.008),.807+k*.008,.947-k*.005],.0026,0xd61b28,'lamp',5)
    }
    rod(frame,[X(.08),.767,.897],[X(.039),.717,.957],.012,shell,'alloy')
    rod(frame, [0,.725,.943],[X(.171),.751,.94], .008, dark);
    panel(frame,s,[
      [[.109,.752,.941],[.15,.764,.955],[.197,.773,.937]],
      [[.111,.727,.941],[.158,.739,.957],[.197,.767,.936]]
    ],dark,'alloy')
    line(frame,[[X(.132),.747,.958],[X(.159),.754,.96],[X(.189),.765,.943]],.006,citrus,'lacquer')
    rod(frame, [X(.122),.727,.436],[X(.245),.759,.789], .013, dark, 'alloy');
    rod(frame, [X(.098),.533,.527],[X(.226),.567,.887], .012, shell, 'alloy');
  }
  // Rear hugger, chain, castellated sprocket and single swept-up silencer.
  const chain=[[-.115,.415,axle],[-.123,.459,.41],[-.141,.488,.188],[-.142,.404,.14],
    [-.124,.275,.46],[-.115,.199,axle],[-.115,.239,.765],[-.115,.325,.788],[-.115,.394,.745]]
  line(frame,chain,.008,0x27282e,'alloy',6,true)
  const curve=new THREE.CatmullRomCurve3(chain.map(point),true)
  for(let i=0;i<72;i++){
    const {x,y,z}=curve.getPointAt(i/72)
    rod(frame,[x-.006,y,z],[x-.011,y,z],.0033,i%2?brass:metal,'alloy',5)
  }
  line(frame,[[-.121,.489,.327],[-.123,.457,.59],[-.111,.445,.731]],.014,gunmetal,'alloy')
  for(let j=0;j<10;j++)
    rod(frame,[-.093,.522+j*.017,.316+j*.012],[.093,.522+j*.017,.316+j*.012],.007,j%2?shell:0x9f2829,'alloy',7)
  line(frame, [[.13,.318,-.16],[.15,.199,-.01],[.202,.214,.352],[.234,.305,.597]], .03, 0x9e8266, 'alloy');
  put(frame,loft('z',[[.393,.046,.038,.251,.212],[.473,.066,.055,.275,.217],
    [.751,.076,.065,.358,.231],[.864,.069,.062,.391,.231],
    [.895,.061,.049,.399,.231],[.909,.042,.037,.398,.231]],.67),0x434852,'alloy')
  for(const z of [.491,.77,.868]){
    const x=.218+.04*(z-.48),y=.274+.3*(z-.47)
    rod(frame,[x,y,z],[x,y+.003,z+.011],z>.8?.067:.076,metal,'alloy',16)
  }
  for(const x of [.206,.257]){
    rod(frame,[x,.39,.89],[x,.402,.921],.025,0x928477,'alloy',14)
    rod(frame,[x,.403,.921],[x,.404,.926],.02,black,'alloy',14)
  }
  panel(frame,1,[
    [[.266,.331,.446],[.298,.382,.629],[.284,.434,.809]],
    [[.265,.262,.505],[.313,.322,.67],[.301,.383,.842]]
  ],0x777977,'alloy')
  rod(frame, [0,.787,.783],[0,.642,.983], .022, dark);
  rod(frame,[-.041,.7,.981],[.041,.7,.981],.009,0x791925,'lacquer')
}

function rearPlate(f,frame){
  const {rod,pod,line}=f
  const mount=group(frame,'Rear plate',0,.641,.992)
  mount.rotation.x=-.309
  pod(mount,[0,0,0],[.096,.037,.008],shell,'fabric',.19,24)
  pod(mount,[0,0,.008],[.09,.032,.0035],0xeae8dc,'fabric',.18,24)
  for(const s of sides){
    rod(mount,[s*.079,.018,.009],[s*.079,.018,.014],.004,gunmetal,'alloy',7)
    rod(mount,[s*.047,.013,-.007],[s*.041,.017,-.038],.008,gunmetal,'alloy')
  }
  line(mount,[[-.09,.022,.012],[-.082,.033,.012],[0,.033,.012],[.082,.033,.012],[.09,.022,.012]],.0016,metal,'alloy')
  // Hand-drawn plate glyphs read IR 247 in the chase view.
  const plate = [
    [[0,0],[1,0],[.5,0],[.5,1],[0,1],[1,1]],
    [[0,1],[0,0],[1,0],[1,.5],[0,.5],[.4,.5],[1,1]],
    [[0,0],[1,0],[1,.5],[0,.5],[0,1],[1,1]],
    [[0,0],[0,.6],[1,.6],[1,0],[1,1]],
    [[0,0],[1,0],[.38,1]]
  ];
  plate.forEach((glyph,i) => {
    const p = ([x,y]) => [i*.024+(i>1?.009:0)-.06+x*.015, .0155-y*.031, .012];
    for (let k=1; k<glyph.length; k++) rod(mount, p(glyph[k-1]),p(glyph[k]),.0022,dark,'fabric',6);
  });
}

function luggage(f, frame) {
  const {put, line, rod, panel, pod, strap} = f;
  const graphite=0x393b3c, canvas=0x44413e, trim=0x63554a
  // Bridge the narrow sport tail with a slotted luggage rack. Leave the
  // underside clear for wheel travel and the lamp below the cross-tube.
  pod(frame,[0,.885,.68],[.156,.016,.18],0x25272c,'alloy',.34,22)
  for(const s of sides){
    line(frame,[[s*.072,.787,.387],[s*.097,.841,.514],[s*.134,.87,.669],
      [s*.134,.872,.84],[s*.072,.872,.87],[0,.872,.87]],.012,0x474749,'alloy')
    line(frame,[[s*.101,.805,.552],[s*.135,.8,.562],[s*.186,.795,.616],
      [s*.191,.73,.73],[s*.152,.688,.806],[s*.117,.779,.736]],.011,0x464648,'alloy')
    line(frame,[[s*.17,.76,.506],[s*.17,.603,.58],[s*.17,.572,.81],
      [s*.17,.755,.872],[s*.14,.82,.775]],.011,0x43454a,'alloy')
    rod(frame,[s*.137,.814,.69],[s*.178,.814,.69],.016,black,'alloy',8)
    rod(frame,[s*.177,.814,.69],[s*.182,.814,.69],.01,metal,'alloy',6)
  }
  // A soft-shell pack follows the compression belts. The seam is sampled
  // at a station of the actual mould so it never floats above the surface.
  function shellBag(rows,color,strain=0) {
    const surface=loft('y',rows,.52,32)
    const p=surface.attributes.position
    if(strain)for(let j=0;j<p.count;j++){
      const x=p.getX(j),z=p.getZ(j)-.682
      const t=(p.getY(j)-rows[0][0])/(rows.at(-1)[0]-rows[0][0])
      const pinch=Math.exp(-(((abs(x)-.106)/.028)**2))
      const fold=.0035*sin(115*x+5*t)*sin(PI*t)
      p.setY(j,p.getY(j)-strain*pinch*t*t+fold)
      p.setZ(j,.682+z*(1-.051*pinch)+fold)
    }
    surface.computeVertexNormals()
    const welt=(i,r,tint)=>{
      const loop=Array.from({length:32},(_,j)=>V().fromBufferAttribute(p,64*i+j))
      line(frame,loop,r,tint,'fabric',4,true)
    }
    welt(2,.003,trim)
    welt(rows.length-3,.005,black)
    put(frame,surface,color)
  }
  function buckle(at){
    const shape=[[-.021,.017],[0,.018],[.021,.017],[.023,0],[.021,-.017],[0,-.018],[-.021,-.017],[-.023,0]]
    line(frame,shape.map(([a,b])=>at(a,b)),.0032,brass,'alloy',5,true)
    rod(frame,at(-.022,0),at(.022,0),.0034,brass,'alloy',6)
    rod(frame,at(.001,0),at(.001,-.016),.0022,brass,'alloy',5)
  }
  // Two independent waterproof bags with separate zipper tracks.
  for(let i=0;i<2;i++){
    const y=.898+.137*i,w=.192-.013*i,d=.183-.013*i
    shellBag([[0,.65,.67],[.008,.86,.82],[.023,.97,.96],[.064,1,1],
      [.101,.99,.987],[.121,.94,.95],[.138,.78,.83],[.147,.04,.04]]
      .map(([v,a,b])=>[v+y,a*w,b*d,.682]),i?canvas:graphite,.012)
    line(frame,[[-.057,y+.066,.688+d],[-.038,y+.059,.704+d],[.038,y+.059,.704+d],[.057,y+.066,.688+d]],.007,dark)
    for(const side of sides){
      const x=.056*side
      rod(frame,[x,y+.044,.682+d],[x,y+.089,.682+d],.009,leather,'leather',6)
      rod(frame,[x,y+.091,.689+d],[x,y+.091,.693+d],.0045,metal,'alloy',6)
    }
  }
  for(const s of sides){
    const x=s*.106
    strap(frame,[[x,.852,.783],[x,.914,.846],[x,.969,.86],[x,1.04,.849],
      [x,1.108,.85],[x,1.15,.839],[x,1.172,.793],[x,1.176,.672],[x,1.17,.553],
      [x,1.13,.522],[x,1.065,.518],[x,.971,.507],[x,.87,.52]],.03,[1,0,0],0x543525,0xa17a56)
    buckle((a,b)=>[x+a,1.09+b,.854])
    line(frame,[[s*.135,.794,.555],[s*.244,.803,.577],[s*.266,.795,.737],[s*.143,.791,.806]],.014,shell,'alloy')
    // Tapered pannier clears the silencer, with separate lid and side gusset.
    shellBag([[.492,.064,.14,.685],[.509,.089,.176,.693],[.538,.11,.202,.692],
      [.607,.121,.217,.687],[.74,.123,.225,.677],[.761,.122,.224,.681],
      [.789,.113,.212,.684],[.81,.054,.166,.688]].map(r=>[...r,s*.287]),graphite)
    shellBag([[.752,.106,.211,.682],[.766,.124,.229,.682],[.781,.125,.23,.682],
      [.805,.119,.218,.684],[.824,.106,.197,.686],[.835,.079,.164,.687],[.843,.028,.043,.679]]
      .map(r=>[...r,s*.287]),0x4e4a44)
    const edge=[[.404,.715,.542],[.412,.736,.674],[.401,.714,.828],[.408,.632,.832],
      [.394,.553,.802],[.404,.543,.664],[.393,.562,.533],[.408,.654,.526]]
    pod(frame,[s*.402,.636,.684],[.022,.097,.156],canvas,'fabric',.56,16)
    line(frame,edge.map(([a,b,c])=>[s*(a+.012),b,c]),.0038,trim,'leather',5,true)
    strap(frame,[[s*.427,.668,.573],[s*.429,.691,.674],[s*.424,.687,.776]],.011,[0,1,0],black,thread)
    rod(frame,[s*.431,.677,.603],[s*.433,.632,.614],.005,brass,'alloy',6)
    for(const z of [.55,.81]){
      strap(frame,[[.172*s,.773,z],[.218*s,.824,z],[.296*s,.839,z],[.376*s,.821,z],
        [.408*s,.776,z],[.422*s,.696,z],[.423*s,.619,z],[.411*s,.557,z],
        [.372*s,.509,z],[.266*s,.486,z]],.031,[0,0,1],dark,trim)
      buckle((a,b)=>[s*.426,.709+b,z+a])
    }
    strap(frame,[[s*.277,.835,.589],[s*.284,.859,.62],[s*.284,.861,.75],[s*.277,.833,.777]],.025,[1,0,0],leather)
    const panelEdge=(h,z)=>[[.195,h-.018,z-.014],[.261,h,z+.008],[.325,h,z+.008],[.387,h+.025,z-.015]]
    panel(frame,s,[panelEdge(.733,.905),panelEdge(.656,.907),panelEdge(.573,.9)],leather,'leather')
    panel(frame,s,[panelEdge(.71,.909),panelEdge(.697,.91)],0xb4b6a9,'fabric')
    panel(frame,s,[panelEdge(.649,.91),panelEdge(.624,.91)],wine,'lacquer')
    line(frame,[[s*.211,.58,.874],[s*.271,.566,.897],[s*.345,.583,.892],[s*.385,.63,.865]],.004,trim)
    rod(frame,[s*.316,.764,.915],[s*.343,.722,.915],.0044,brass,'alloy',7)
  }
}

// Shared body mould for the musical instrument and its fitted luggage.
// Along local +Y, from tail block to tuning keys. The soundboard faces -Z.
const bouts=[
  [-.173,.003],[-.161,.078],[-.129,.146],[-.084,.18],[-.023,.19],
  [.045,.177],[.099,.144],[.152,.118],[.189,.12],[.243,.143],
  [.285,.137],[.325,.103],[.35,.06],[.355,.035]
]
function outline(rows, margin=0){
  const n=(rows.length-1)*3
  const rail=Array.from({length:n+1},(_,i)=>{
    const [y,w]=sample(rows,i/n)
    return [w+margin,y]
  })
  return rail.concat(rail.slice().reverse().map(([x,y])=>[-x,y]))
}

function plate(f,g,loop,z,color,finish='fabric',hole=0){
  const shape=new THREE.Shape(loop.map(([x,y])=>new THREE.Vector2(x,y)))
  if(hole){
    const cut=new THREE.Path()
    cut.absarc(0,.139,hole,0,TAU,true)
    shape.holes.push(cut)
  }
  f.put(g,new THREE.ShapeGeometry(shape,24).translate(0,0,z),color,finish)
}
function binding(f,g,loop,z,width,tint,finish='fabric'){
  f.line(g,loop.map(([x,y])=>[x,y,z]),width,tint,finish,4,true)
}

function fittedCase(f, bag) {
  const {put,line,pod,rod,strap}=f
  const cover=group(bag,'Case hinge',.199,0,.068)
  const flap=group(cover,'Quilted cover',-.199,0,-.068)
  const loop=outline([[-.186,.01],...bouts,[.381,.036],[.686,.031],
    [.747,.051],[.861,.053],[.895,.034],[.902,.004]],.012)
  const edge=loop.length
  // Rounded ballistic nylon sidewall and a contrasting padded inner lining.
  put(bag,grid(edge,8,(u,v)=>{
    const [x,y]=loop[Math.round(u*edge)]
    return V(x*(.92+.082*sin(PI*v)),y,-.092+.162*v)
  },true),0x292727)
  plate(f,bag,loop,-.091,dark)
  plate(f,bag,loop,-.078,0x653727)
  for(const y of [.015,.268,.566,.792]){
    pod(bag,[0,y,-.069],[y<.31?.123:.034,.028,.013],0x774434,'fabric',.54,10)
  }
  binding(f,bag,loop,-.086,.004,leather)
  binding(f,bag,loop,.059,.004,black)
  plate(f,flap,loop,.068,0x302e2e)
  binding(f,flap,loop,.069,.0052,0xb88352)
  binding(f,flap,loop.map(([x,y])=>[x*.936,y*.971+.006]),.07,.0018,thread)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.014
    line(flap,[[x,.38,.07],[x,.58,.071],[x,.804,.071]],.0015,0x4f4943)
  }
  const pocket=outline([[-.138,.007],[-.118,.086],[-.083,.131],[-.021,.146],[.071,.117],[.107,.074],[.112,.01]])
  plate(f,flap,pocket,.091,0x393635)
  binding(f,flap,pocket,.09,.004,0x201f20)
  pod(flap,[0,-.017,.078],[.135,.102,.012],0x322f2e,'fabric',.76)
  line(flap,[[-.126,.044,.094],[-.07,.057,.096],[.07,.057,.096],[.125,.044,.094]],.0035,black)
  rod(flap,[.084,.056,.098],[.069,.012,.102],.004,brass,'alloy',6)
  line(flap,[[.079,.049,.099],[.067,.021,.103],[.071,.01,.104],[.081,.022,.103],[.086,.044,.1]],.0018,0xcca976,'alloy',5,true)
  const piping=pocket.map(([x,y])=>[x*.944,y*.927-.001,.092])
  line(flap,piping,.00135,0x7f6a56,'fabric',4,true)
  for(const s of sides)line(flap,[[s*.076,.116,.074],[s*.069,.155,.072],
    [s*.055,.187,.072],[s*.057,.223,.072]],.0022,0x6c5a49)
  for(const s of sides){
    const x=s*.121
    line(flap,[[x,.19,.071],[s*.125,.25,.078],[s*.094,.309,.074]],.003,0x88715f)
    strap(flap,[[s*.049,.64,.069],[s*.038,.8,.073],[s*.047,.846,.067]],.011,[1,0,0],0x231f1e,0x66574c)
    rod(flap,[s*.038,.385,.066],[s*.039,.386,.074],.005,brass,'alloy',8)
    line(bag,[[s*.136,.246,-.041],[s*.149,.256,.003],[s*.145,.264,.036]],.009,0x45332b,'leather')
  }
  // Embossed leather maker's tab with an original mountain insignia.
  pod(flap,[0,.267,.075],[.044,.024,.006],tan,'leather',.36,12)
  line(flap,[[-.029,.259,.083],[-.011,.274,.083],[.003,.263,.083],[.014,.271,.083],[.031,.258,.083]],.002,0xe4c293)
  line(bag,[[-.134,.221,0],[-.185,.246,0],[-.204,.341,0],[-.107,.395,0],[-.056,.402,0]],.009,leather,'leather')
  return cover
}

const scaleLength=.748
const fretAt=i=>.728-scaleLength*(1-2**(-i/12))
function instrument(f,g){
  const {put,rod,line,pod,ball}=f
  const sound=outline(bouts), walnut=0x54261b, bone=0xe7d5b4, ebony=0x291914
  const top=-.069
  plate(f,g,sound,top,0xf4bf77,'spruce',.048)
  plate(f,g,sound,.046,walnut,'leather')
  plate(f,g,sound,.044,0x241814)
  put(g,grid(sound.length,4,(u,v)=>{
    const [x,y]=sound[Math.round(u*sound.length)]
    return V(x,y,mix(top,.046,v))
  },true),0x783820,'leather')
  for(const z of [top,.045])binding(f,g,sound,z,.003,bone)
  binding(f,g,sound,top+.007,.0013,ebony)
  put(g,new THREE.CylinderGeometry(.048,.048,.028,44,1,true).rotateX(PI/2).translate(0,.139,top+.014),walnut)
  for (const [r,w,c] of [[.049,.0022,ebony],[.053,.001,bone],[.057,.003,walnut],[.061,.001,ebony]]){
    put(g,new THREE.RingGeometry(r-w,r+w,56).translate(0,.139,top-.001),c)
  }
  for(let i=0;i<36;i++){
    const a=TAU*i/36
    put(g,new THREE.RingGeometry(.055,.059,3,1,a,.079).translate(0,.139,top-.0016),i%2?bone:0x90aa93)
  }
  const guard=new THREE.Shape()
  guard.moveTo(-.036,.213)
  guard.bezierCurveTo(-.141,.147,-.115,.045,-.055,.027)
  guard.bezierCurveTo(-.027,.023,-.036,.073,-.056,.109)
  guard.bezierCurveTo(-.078,.156,-.037,.176,-.036,.213)
  put(g,new THREE.ShapeGeometry(guard).translate(0,0,top-.002),0x4f271c,'leather')
  // Through neck, curved heel, bone nut and individually crowned frets.
  put(g,loft('y',[[.259,.031,.043,-.02],[.341,.032,.05,-.015],[.387,.028,.021,-.047],
    [.646,.022,.015,-.051],[.731,.023,.016,-.051]],.63,16),walnut,'leather')
  put(g,loft('y',[[.259,.033,.005,-.074],[.347,.032,.005,-.074],[.727,.024,.005,-.074]],.23,14),ebony)
  put(g,loft('y',[[.727,.024,.012,-.057],[.755,.037,.011,-.051],[.846,.041,.011,-.035],
    [.863,.046,.01,-.031],[.881,.033,.009,-.028],[.885,.005,.003,-.028]],.32,16),walnut,'leather')
  for(let i=1;i<=19;i++){
    const y=fretAt(i),w=.024+.008*(.728-y)/.469
    rod(g,[-w,y,-.08],[w,y,-.08],.00086,0xbbbdad,'alloy',5)
    if([3,5,7,9,12,15,17].includes(i))for(const x of i===12?[-.009,.009]:[0]){
      ball(g,[x,(fretAt(i-1)+y)*.5,-.079],[.0035,.0035,.0015],0xe7eed7,'fabric',8)
    }
  }
  pod(g,[0,.728,-.077],[.025,.003,.007],bone)
  pod(g,[0,-.027,-.075],[.085,.017,.006],ebony,'leather',.49)
  rod(g,[-.034,-.022,-.082],[.034,-.019,-.082],.002,bone)
  for(let i=0;i<6;i++){
    const x=(2.5-i)*.008,s=Math.sign(x),peg=.759+.041*(i<3?i:5-i),z=-.072+(peg-.735)*.19
    ball(g,[x*1.37,-.034,-.083],[.0033,.0033,.0033],bone,'fabric',8)
    line(g,[[x*1.37,-.034,-.084],[x*1.36,-.022,-.085],[x,.728,-.084],[s*.024,peg,z]],.00068-i*.000074,bone,'fabric',4)
    rod(g,[s*.025,peg,z-.006],[s*.025,peg,z+.033],.0045,brass,'alloy')
    rod(g,[s*.025,peg,z+.016],[s*.052,peg,z+.016],.0038,metal,'alloy')
    ball(g,[s*.054,peg,z+.016],[.006,.012,.01],bone,'alloy',10)
  }
}

function clothing(f, torso, helmet, harness) {
  const {put, ball, rod, line, panel, pod} = f;
  put(torso, loft('y', [
    [-.082,.069,.063,0],[-.039,.145,.118,0],[.033,.172,.128,0],[.133,.163,.124,0],
    [.205,.153,.119,0],[.333,.187,.135,-.009],[.432,.208,.139,-.012],
    [.497,.195,.11,.001],[.536,.107,.091,0],[.565,.093,.09,0]
  ], .8, 26, 3), 0x302f30);
  put(torso,loft('y',[[.488,.118,.098,0],[.519,.124,.108,0],[.536,.119,.104,0],
    [.564,.103,.099,.003],[.588,.092,.084,.005],[.594,.09,.083,.005],
    [.597,.086,.08,.005],[.592,.079,.076,.005],[.562,.071,.072,.005]],.88,34,3),0x232329);
  put(torso, loft('y', [[.017,.175,.134,0],[.052,.177,.134,0],[.063,.176,.133,0]],.75),black);
  pod(torso,[0,.045,-.133],[.035,.022,.007],metal);
  line(torso, [[0,.056,-.139],[0,.227,-.126],[0,.428,-.156],[0,.517,-.099]], .006, dark);
  const fastener=[[0,.392,-.157],[0,.449,-.151],[0,.49,-.122],[0,.523,-.111],[0,.559,-.103]]
  f.strap(torso,fastener,.027,[1,0,0],0x1a181b,0x6f675c)
  line(torso,fastener.map(([x,y,z])=>[x,y,z-.002]),.0028,0x81776c,'fabric',5)
  pod(torso,[0,.55,-.11],[.007,.009,.004],0x837968,'alloy',.48,10)
  line(torso,[[-.003,.548,-.114],[-.008,.519,-.121],[.004,.518,-.12],[.003,.547,-.115]],.0019,brass,'alloy',5)
  line(torso,Array.from({length:24},(_,i)=>[.09*cos(i*TAU/24),.591,.005+.083*sin(i*TAU/24)]),
    .003,0x3a3433,'leather',5,true)
  for (const s of sides) {
    line(torso,[[.009*s,.558,-.1],[.053*s,.556,-.089],[.091*s,.557,-.053],
      [.108*s,.556,.005],[.089*s,.557,.065],[.05*s,.557,.095],[0,.557,.101]],.0038,black,'leather',5)
    line(torso,[[.012*s,.562,-.1],[.053*s,.564,-.088],[.092*s,.564,-.051],[.105*s,.563,.008]],
      .0013,thread,'fabric',4)
    line(torso,[[s*.04,.495,-.119],[s*.092,.489,-.11],[s*.157,.465,-.098],[s*.195,.437,-.063]],.0036,0x292829,'leather')
    line(torso,[[s*.04,.49,-.122],[s*.092,.483,-.114],[s*.157,.46,-.101],[s*.195,.432,-.067]],.0015,thread)
    line(torso,[[s*.027,.397,-.155],[s*.029,.452,-.15],[s*.021,.484,-.127]],.0022,0x252426)
    panel(torso, s, [
      [[.017,.493,-.11],[.131,.51,-.081],[.207,.473,-.055]],
      [[.026,.394,-.153],[.122,.369,-.136],[.196,.392,-.051]],
      [[.024,.241,-.136],[.093,.221,-.115],[.147,.252,-.079]]
    ], textile, 'fabric');
    line(torso, [[.035*s,.391,-.156],[s*.117,.379,-.134],[s*.191,.407,-.066]], .008, chalk);
    line(torso, [[.027*s,.348,-.158],[s*.098,.345,-.148],[s*.165,.359,-.104]], .0038, black);
    rod(torso,[.057*s,.343,-.158],[.051*s,.308,-.158],.004,brass,'alloy',6)
    panel(torso,s,[
      [[.019,.501,.111],[.109,.499,.098],[.171,.472,.083]],
      [[.011,.427,.145],[.106,.398,.12],[.193,.426,.058]],
      [[.019,.251,.135],[.091,.271,.113],[.143,.295,.071]],
      [[.029,.089,.139],[.095,.098,.114],[.151,.114,.068]]
    ],0x3c3b3b,'leather')
    for(let j=0;j<4;j++)line(torso,[[s*.023,.112+j*.037,.143],[s*.081,.133+j*.037,.124],
      [s*.145,.176+j*.035,.071]],.0023,0x211f20)
    line(torso,[[s*.014,.433,.149],[s*.085,.428,.133],[s*.178,.441,.077]],.005,0xddd4bf)
    // Paired webbing shoulder straps over the chest armour.
    f.strap(harness, [[.126*s,.129,.108],[.143*s,.269,.086],[.15*s,.485,.09],
      [.139*s,.523,.012],[.129*s,.511,-.102],[.109*s,.414,-.154],
      [.092*s,.262,-.144],[.14*s,.137,-.095]],.043,[1,0,0],0x171920,0x524b46);
    pod(harness, [.097*s,.273,-.149],[.022,.025,.01],0x5d6469);
    for (let k=0;k<4;k++) {
      const h = .11 + .018*k;
      line(torso, [[s*.119,h,-.094],[s*.163,h+.017,-.031],[s*.153,h+.019,.048]], .005, dark);
    }
  }
  // Sculpted chin bar and a separately curved wraparound visor.
  put(helmet, loft('y', [
    [-.149,.062,.099,-.035],[-.137,.111,.155,-.049],[-.094,.138,.183,-.023],
    [-.011,.151,.172,0],[.06,.145,.162,.006],[.111,.125,.132,.011],
    [.148,.078,.091,.009],[.164,.035,.042,.009],[.167,.002,.002,.009]
  ], .87, 32, 3), 0x27282e, 'lacquer');
  const glass = (u,v) => {
    const a=(u-.5)*3.35,edge=sin(a)**2
    return V((.158-.004*v)*sin(a), -.073+.13*v + (.065-.084*v)*edge,
      -(.202-.032*v)*cos(a)-.003+.012*v);
  };
  put(helmet, grid(36,8,glass),0x162738,'visor');
  for (const v of [0,1]) line(helmet, Array.from({length:17},(_,i)=>glass(i/16,v)), .004,dark,'lacquer');
  line(helmet, [[-.092,-.111,-.159],[0,-.123,-.211],[.092,-.111,-.159]],.009,black,'lacquer');
  line(helmet,[[-.119,-.127,-.095],[-.073,-.137,-.175],[0,-.143,-.204],[.073,-.137,-.175],[.119,-.127,-.095]],.004,gunmetal,'alloy')
  for (const s of sides) {
    rod(helmet,[s*.146,0,.007],[s*.161,0,.007],.029,dark,'alloy',16);
    rod(helmet,[s*.161,0,.007],[s*.164,0,.007],.018,gunmetal,'alloy',14);
    rod(helmet,[s*.164,0,.007],[s*.165,0,.007],.007,0x96948e,'alloy',6);
    panel(helmet,s,[
      [[.111,.071,.092],[.086,.093,.127],[.046,.109,.146],[0,.115,.135]],
      [[.118,.066,.11],[.089,.066,.163],[.049,.073,.191],[0,.078,.195]],
      [[.134,.037,.097],[.084,.042,.154],[.043,.048,.178],[0,.055,.183]]
    ],0x262b34)
    line(helmet,[[s*.116,.066,.11],[s*.089,.066,.163],[s*.049,.073,.191],[0,.078,.195]],.0025,0x968f87,'alloy')
    panel(helmet,s,[
      [[.021,-.084,-.204],[.078,-.074,-.179],[.119,-.057,-.127],[.151,-.03,-.057]],
      [[.017,-.116,-.212],[.064,-.104,-.195],[.109,-.085,-.161],[.15,-.049,-.077]],
      [[.026,-.127,-.203],[.082,-.116,-.173],[.117,-.094,-.139],[.137,-.064,-.097]]
    ],0x343640)
    line(helmet,[[s*.139,-.038,-.062],[s*.124,-.068,-.126],[s*.105,-.074,-.154],[s*.069,-.094,-.193]],.004,0x9c1322,'lacquer')
    panel(helmet,s,[[[.153,-.042,.042],[.117,-.02,.126],[.045,-.006,.175]],[[.157,-.062,.04],[.116,-.05,.13],[.045,-.012,.176]]],red);
    line(helmet,[[s*.134,.071,-.06],[s*.106,.122,0],[s*.09,.112,.095],[s*.059,.079,.15]],.0035,metal,'alloy');
    for(let i=0;i<2;i++) line(helmet,[[s*.068,-.104+i*.01,-.194],[s*.043,-.108+i*.01,-.205],[s*.012,-.115+i*.01,-.214]],.0029,black);
    line(helmet, [[s*.142,-.047,.08],[s*.089,-.048,.146],[0,-.066,.168]],.009,red,'lacquer');
    line(helmet, [[s*.075,.097,-.119],[s*.063,.15,-.04],[s*.051,.155,.06],
      [s*.044,.11,.141],[s*.043,.053,.173]],.012,shell,'lacquer');
    line(helmet, [[s*.119,.041,.111],[s*.085,.043,.157],[0,.035,.181]],.008,dark,'lacquer');
    line(helmet, [[s*.148,-.016,.065],[s*.09,-.022,.15],[s*.034,-.05,.174]],.0029,0xcab397,'lacquer');
  }
  pod(helmet,[0,.001,.174],[.037,.015,.005],black);
  line(helmet,[[-.024,-.006,.18],[-.01,.007,.18],[0,-.003,.18],[.011,.006,.18],[.022,-.006,.18]],.0024,metal,'alloy')
}

// Unhelmeted venue pose. The head and helmet share the same neck pivot.
function face(f,head){
  const {put,ball,line}=f
  put(head,portrait(),0xaf6948,'face')
  const hair=0x201716
  // The original facial island stops at the lid margins. Place the eyeballs
  // at the measured orbital pivots, with a corneal glint in front of the iris.
  for(const s of sides){
    ball(head,[s*.032,.0046,-.0802],[.0146,.0141,.0145],0xb59a84,'fabric',16)
    ball(head,[s*.0308,.004,-.0938],[.0058,.0057,.0015],0x513224,'fabric',14)
    ball(head,[s*.0308,.0041,-.095],[.0035,.0036,.0008],0x160e0c,'fabric',10)
    ball(head,[s*.0308+.0018,.006,-.0956],[.0011,.001,.0006],0xffe4c5,'fabric',8)
  }
  ball(head,[0,-.064,-.096],[.027,.007,.009],0x391817,'fabric',10)

  // A shaped hairline dips around each temple and follows the occiput.
  // Combed locks are curved ribbons with narrow, pointed ends.
  const edge=[[0,.061,-.102],[.025,.064,-.101],[.046,.055,-.094],
    [.061,.049,-.079],[.067,.022,-.067],[.073,-.014,-.054],
    [.076,.009,-.032],[.076,.018,-.012],[.077,.011,.017],
    [.075,-.013,.032],[.068,-.047,.044],[.052,-.059,.065],[0,-.063,.083]]
  const scalp=(u,v,out=0)=>{
    const a=u>.5?2-2*u:u*2,s=u>.5?-1:1
    const [x,y,z]=sample(edge,a)
    const w=sin(v*PI/2),lift=sin(PI*v)
    const front=1-ease(a,.18,.68)
    const sweep=.015*front*lift
    const shape=cos(v*PI/2)
    const wave=.0019*sin(41*u+7*v)+.0007*sin(182*u+5*v)+.00047*sin(364*u+7*v)
    return V(s*x*(shape+.144*lift)+sweep+.002*w,
      mix(y+.006*s*front*sin(PI*a)+wave,.135,w)+.009*front*lift+out*w,
      z*(shape+(.184+.485*ease(a,.57,.9))*lift)+.008*w-.006*front*lift).addScaledVector(
        V(s*x,0,z).normalize(),out*shape)
  }
  put(head,grid(134,12,(u,v)=>scalp(u,v),true),hair,'hair')
  const tints=[0x281e1a,0x191312,0x211817,0x30231c,0x211714]
  for(let i=0;i<68;i++){
    const u=(i+.5+.38*sin(9.18*i))/68
    const a=Math.min(u,1-u)
    const amount=.77+.16*sin(14.15*i)
    const lift=.0015+.002*abs(sin(8.61*i))+.004*(1-ease(a,.05,.31))
    put(head,grid(4,8,(across,t)=>{
      const v=t*amount,width=(.012+.005*sin(i*4.13))*(.17+.83*sin(PI*t)**.51)
      const q=u+width*(2*across-1)+t*.055+.012*sin(t*6+i)
      return scalp((q+1)%1,v,lift*sin(PI*across)*sin(PI*t)+.0004)
    }),tints[i%tints.length],'hair')
  }
  for(let k=0;k<43;k++){
    const u=.884+k*.0057
    put(head,grid(1,7,(side,t)=>{
      const q=u+.063*t+.007*sin(t*6+k)+side*.0013*sin(PI*t)
      return scalp((q+1)%1,(t-.022)*(.76+.156*sin(k)),.002+.005*sin(t*PI))
    }),tints[k%5],'hair')
  }
}

function ridingGlove(f,g,s) {
  const {put,line,ball,rod}=f
  put(g,loft('z',[[-.047,.021,.01,.021],[-.031,.046,.017,.023],
    [.006,.051,.026,.017],[.042,.042,.029,.009],[.076,.037,.027,.003],
    [.089,.027,.023,0]],.76,18),0x211f22,'leather')
  for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.021
    const reach=[.037,.04,.038,.033][i]
    const y=.013-.003*i
    // Proximal and distal pads wrap around the 40 mm grip.
    line(g,[[x,y+.01,-.009],[x,y,-reach],[x,-.015,-reach+.005],
      [x,-.031,-.014],[x,-.03,.005]],.0108,0x2d2927,'leather',7)
    ball(g,[x,.038-.002*i,-.009],[.011,.008,.014],gunmetal,'alloy',8)
    rod(g,[x,.009,-reach],[x,-.002,-reach],.0113,black,'leather',7)
    line(g,[[x,.039,.011],[x*.93,.039,.02],[x*.72,.034,.041]],.0016,thread,'fabric',4)
  }
  line(g,[[-s*.029,.009,.045],[-s*.05,-.002,.025],[-s*.043,-.026,.011],[-s*.026,-.03,-.006]],
    .013,0x302d2f,'leather',7)
  put(g,loft('z',[[.05,.044,.037,.007],[.057,.049,.041,.008],
    [.073,.049,.043,.008],[.079,.048,.042,.008]],.77,14,1),black,'leather')
  line(g,[[s*.035,.034,.06],[s*.013,.049,.061],[-s*.027,.044,.061]],.0027,0xb6976b)
}

function touringBoot(f,shin,g,s) {
  const {put,panel,line,rod}=f
  put(shin,loft('y',[[-1,.052,.064,0],[-.943,.059,.071,0],[-.85,.058,.062,0],
    [-.71,.059,.067,.005],[-.525,.07,.078,.009],[-.472,.072,.079,.009],
    [-.446,.074,.082,.009],[-.422,.071,.08,.009]],.75,16),0x252427,'leather')
  panel(shin,s,[
    [[.001,-.479,-.077],[.036,-.47,-.069],[.065,-.502,-.043]],
    [[.001,-.623,-.074],[.04,-.617,-.066],[.064,-.595,-.029]],
    [[.005,-.806,-.064],[.035,-.784,-.057],[.056,-.701,-.041]]
  ],0x484749,'leather')
  for(const y of [-.762,-.675,-.566]){
    line(shin,[[s*.064,y,.038],[s*.07,y-.01,-.012],[s*.051,y+.031,-.057],[s*.012,y+.054,-.078]],.005,black,'leather',5)
    rod(shin,[s*.067,y-.014,.004],[s*.067,y-.014,-.024],.007,0x6e6e6e,'alloy',6)
  }
  // Toe box, arch and ankle rolled into a last. The tread is recessed
  // slightly at both ends to preserve the planted heel and ball of foot.
  const edge=[[-.178,.006,.015],[-.169,.046,.006],[-.131,.062,0],[-.082,.063,0],
    [-.031,.056,.009],[.006,.053,.011],[.038,.054,0],[.076,.051,0],[.089,.031,.009],[.093,.004,.012]]
  put(g,loft('z',edge.map(([z,x,h])=>[z,x,.01,-.064+h]),.45,14,2),black)
  put(g,loft('z',[[-.175,.017,.007,-.032],[-.16,.052,.021,-.03],[-.11,.061,.029,-.025],
    [-.071,.06,.037,-.016],[-.026,.057,.057,.006],[.021,.056,.068,.018],
    [.061,.05,.055,0],[.083,.043,.037,-.017],[.089,.016,.014,-.029]],.7,16),0x282627,'leather')
  for(const j of sides){
    line(g,edge.map(([z,x,h])=>[j*x,-.054+h,z]),.0022,0x76675c,'leather',4)
    line(g,[[j*.056,-.041,.051],[j*.057,.01,.037],[j*.054,.04,.022]],.004,black)
  }
  for(const z of [-.104,-.093,-.081,-.069]){
    const h=(z+.11)*.46
    line(g,[[-.056,-.016+h,z],[0,.007+h,z-.003],[.056,-.016+h,z]],.0042,0x393639,'leather',5)
  }
  rod(g,[s*.052,.012,.009],[s*.062,.012,.009],.021,gunmetal,'alloy',12)
  rod(g,[s*.062,.012,.009],[s*.064,.012,.009],.014,black,'leather',12)
  line(g,[[s*.052,-.011,.057],[s*.036,.006,.078],[0,.006,.086],[-s*.04,.004,.073]],.003,0xbdb4a7)
}

function limb(f, parent, side, arm) {
  const {put, panel, line} = f;
  const name = (side > 0 ? 'Right ' : 'Left ');
  const upper = group(parent, name + (arm ? 'sleeve':'thigh'));
  const lower = group(parent, name + (arm ? 'forearm':'shin'));
  const end = group(parent, name + (arm ? 'glove':'boot'));
  const lengths = arm ? [.318,.322] : [.447,.438];
  for (const [part,g] of [upper,lower].entries()) {
    const a=arm?(part?.039:.057):(part?.055:.066)
    const b=arm?(part?.058:.075):(part?.069:.092)
    const cloth=loft('y', [
      [-1.048,a*.72,a*.69,0],[-.966,a,a,0],[-.858,a*1.04,a*1.04,0],[-.733,a*1.06,a*1.13,0],
      [-.58,b*.94,b*.98,0],[-.378,b*1.04,b*1.11,0],[-.194,b,b*1.04,0],
      [-.083,b*.95,b,0],[.032,b*.89,b*.9,0],[.131,b*.56,b*.63,0],[.161,.001,.001,0]
    ],.88,18)
    const p=cloth.attributes.position
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
      const fold=1+.062*sin(y*41+22*x+18*z)*Math.exp(-(((y+(part?.18:.8))/.255)**2))
      p.setXYZ(k,x*fold,y,z*fold)
    }
    cloth.computeVertexNormals()
    put(g,cloth,arm?(part?0x343437:0x2c2b2e):(part?dark:0x24272c))
  }
  const s=side
  if(arm){
    const outer=(u,v)=>{
      const a=(u-.5)*3.033,b=.155-.442*v+.057*abs(sin(a))*v
      const r=sample([[.034,.041],[.069,.078],[.086,.089],[.089,.09],[.086,.088]],v)
      return V(s*(r[0]*cos(a)+.005),b,r[1]*sin(a))
    }
    put(upper,grid(17,10,outer),0x414144,'leather')
    for(const k of [.34,.5,.66])line(upper,[.15,.37,.59,.81].map(t=>outer(k,t)),.0024,0x242328,'leather',4)
    line(upper,[0,.2,.4,.6,.8,1].map(t=>outer(t,1)),.0035,0x141518,'leather',5)
    for(const [y,col,h] of [[-.379,0xa56838,.024],[-.442,0xe2d5ba,.019]]){
      put(upper,loft('y',[[y-h,.08,.086,0],[y,.08,.086,0]],.84,20,1),col)
    }
    line(upper,[[s*.056,-.303,-.056],[s*.084,-.216,-.026],[s*.092,-.08,-.011],[s*.05,.103,-.023]],.0028,thread)
    put(lower,loft('y',[[-.302,.058,.059,.01],[-.134,.066,.073,.01],
      [-.023,.064,.065,.01],[.094,.054,.051,.014],[.151,.013,.014,.012]],.8,14),0x26252a,'leather')
    line(lower,[[s*.04,-.843,.017],[s*.059,-.53,.014],[s*.066,-.266,.023],[s*.067,-.137,.015]],.003,0xc8baa7)
    line(lower,[[s*.033,-.852,-.03],[s*.057,-.535,-.024],[s*.064,-.271,-.012]],.003,black)
    put(lower,loft('y',[[-1,.043,.045,0],[-.94,.045,.047,0],[-.853,.046,.047,0]],.82,14),leather,'leather')
    ridingGlove(f,end,s)
  }else{
    panel(upper,s,[
      [[.074,-.117,-.054],[.095,-.089,.018],[.072,-.162,.063]],
      [[.081,-.44,-.053],[.101,-.421,.013],[.085,-.415,.057]],
      [[.062,-.771,-.03],[.077,-.67,.012],[.056,-.645,.054]]
    ],0x32343a,'fabric')
    line(upper,[[.078*s,-.154,-.051],[.091*s,-.446,-.041],[.07*s,-.717,-.026]],.0026,thread)
    line(upper,[[s*.082,-.205,.054],[s*.1,-.224,.005],[s*.083,-.253,-.051]],.004,black)
    for(const y of [-.82,-.76,-.7]){
      line(upper,[[-.056,y,-.048],[0,y-.047,-.084],[.056,y,-.048]],.0047,0x3c393a,'fabric',5)
    }
    put(lower,loft('y',[[-.34,.056,.04,-.015],[-.248,.068,.065,-.013],
      [-.078,.078,.078,-.008],[.045,.076,.074,-.012],[.143,.044,.055,-.011],[.18,.002,.002,-.01]],.85,18),0x212126,'leather')
    for(const j of sides){
      panel(lower,j,[
        [[.001,.122,-.077],[.026,.118,-.072],[.056,.067,-.053]],
        [[.001,-.021,-.102],[.045,-.049,-.087],[.079,-.076,-.037]],
        [[.001,-.207,-.093],[.035,-.205,-.081],[.063,-.184,-.054]],
        [[.001,-.267,-.077],[.03,-.237,-.073],[.054,-.218,-.052]]
      ],0x424147,'leather')
      line(lower,[[j*.028,-.199,-.087],[j*.048,-.107,-.086],[j*.056,-.019,-.078]],.003,black,'leather',4)
    }
    touringBoot(f,lower,end,s)
  }
  return {upper,lower,end,side,lengths};
}

// A small outdoor café table and a 14-inch laptop. The display is modelled
// locally. It shows coloured lines of fictional work, never a live web page.
function cafeDesk(f, stand) {
  const desk = group(stand,'Table',0,0,-.095);
  const {rod, line, pod, put, ball} = f;
  const teak = 0x9d5232;
  for (const [z,y,r] of [[.018,.428,.168],[-.53,.736,.351]]) {
    const support = z > 0 ? stand : desk;
    rod(support,[0,y-.042,z],[0,y,z],r,teak,'fabric',32);
    rod(support,[0,y-.049,z],[0,y-.039,z],r*.95,0x532d28,'fabric',32);
    rod(support,[0,.014,z],[0,y-.04,z],.03,shell,'alloy');
    rod(support,[0,0,z],[0,.027,z],r*.7,shell,'alloy',20);
  }
  // Metal deck, keyboard islands, trackpad and tilted lid.
  pod(desk,[0,.746,-.482],[.175,.009,.118],metal,'alloy',.19,22);
  pod(desk,[0,.755,-.52],[.157,.003,.058],black,'fabric',.22);
  for (let i=0;i<14;i++) {
    for (let j=0;j<5;j++) {
      put(desk,new THREE.BoxGeometry(.019,.002,.017).translate((i-6.5)*.022,.759,-.564+.021*j),
        i===13 && j===4 ? 0x4b637e : 0x2f3542);
    }
  }
  pod(desk,[0,.754,-.411],[.059,.002,.036],0x8f9fb0,'alloy',.3);
  const lid = group(desk,'Laptop lid',0,.752,-.596);
  lid.rotation.x=-.22;
  pod(lid,[0,.108,0],[.175,.109,.005],0x596475,'alloy',.15,24);
  pod(lid,[0,.108,.005],[.17,.106,.002],black,'fabric',.16,24);
  pod(lid,[0,.11,.008],[.163,.095,.001],0x203849,'fabric',.16,22);
  const bar = (x,y,w,h,c) => put(lid,new THREE.BoxGeometry(w,h,.001).translate(x+w*.5,y,.01),c);
  bar(-.155,.194,.31,.009,0x6588a3);
  bar(-.155,.104,.075,.15,0x152437);
  for (let i=0;i<6;i++) bar(-.146,.167-i*.017,.036+.019*sin(2.2*i),.005,0x9eb9b7);
  for (let i=0;i<13;i++) {
    bar(-.066+.012*(i%3),.173-i*.011,.097+.058*sin(3.76*i),.004,
      [0x96d8e3,0xafd4af,0xe8e3c6,citrus][i%4]);
  }
  // Porcelain cup and saucer.
  rod(desk,[.237,.734,-.584],[.237,.743,-.584],.069,chalk,'fabric',24);
  rod(desk,[.237,.741,-.584],[.237,.823,-.584],.031,chalk,'fabric',20,.044);
  rod(desk,[.237,.821,-.584],[.237,.824,-.584],.039,0x592b1a,'fabric',20);
  line(desk,[[.27,.81,-.584],[.3,.802,-.584],[.293,.778,-.584],[.266,.765,-.584]],.006,chalk);
  ball(desk,[.234,.824,-.581],[.026,.001,.023],0xc89960);
}

// Analytic two-bone IK keeps gloves on moving bars and boots on footpegs.
function solve(chain, a, b, bend) {
  const {upper, lower, end, lengths:[L,R]} = chain;
  const direction = b.clone().sub(a);
  const d = Math.max(.001, direction.length());
  direction.normalize();
  const along = (L*L - R*R + d*d)/(2*d);
  const h = Math.sqrt(Math.max(0,L*L - along*along));
  bend.addScaledVector(direction,-bend.dot(direction)).normalize();
  const joint = a.clone().addScaledVector(direction,along).addScaledVector(bend,h);
  function aim(g,p,q) {
    const delta = q.clone().sub(p);
    g.position.copy(p);
    g.scale.y = delta.length();
    g.quaternion.setFromUnitVectors(down,delta.normalize());
  }
  aim(upper,a,joint);
  aim(lower,joint,b);
  end.position.copy(b);
}

function musiciansHand(f,arm,body) {
  const s=arm.side,skin=0xab6446,palm=group(body,s<0?'Fretting hand':'Picking hand')
  arm.bare=palm
  arm.digits=[]
  f.put(palm,loft('z',[[-.039,.035,.014,0],[-.023,.04,.017,.002],[.013,.036,.02,0],[.053,.027,.02,-.002]],.67,16),skin)
  f.ball(palm,[-.026*s,-.007,.013],[.018,.017,.029],skin,'fabric',10)
  f.line(palm,[[-.024*s,0,.02],[-.042*s,-.009,-.004],[-.045*s,-.021,-.031],[-.028*s,-.028,-.055]],.012,skin)
  f.ball(palm,[-.028*s,-.028,-.055],[.012,.011,.012],skin,'fabric',9)
  f.ball(palm,[-.035*s,-.023,-.052],[.006,.006,.01],0xc88268,'fabric',8)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*s*.018,l=[.071,.078,.073,.061][i]
    const digit=group(palm,'Finger '+(i+1),x,0,-.027)
    arm.digits.push(digit)
    f.line(digit,[[0,0,.003],[0,.002,-.36*l],[0,-.003,-.72*l],[0,-.013,-l]],.0081,skin)
    f.ball(digit,[0,-.013,-l],[.0078,.008,.008],skin,'fabric',8)
    f.ball(digit,[0,.001,-.4*l],[.0089,.0086,.012],skin,'fabric',8)
    f.line(digit,[[-.005,.007,-.37*l],[0,.009,-.388*l],[.005,.007,-.411*l]],.00067,0x733b2e,'fabric',4)
    f.line(digit,[[-.004,.002,-.688*l],[0,.004,-.708*l],[.004,.002,-.726*l]],.00057,0x773f30,'fabric',4)
    f.ball(digit,[0,-.004,-l+.004],[.0058,.002,.006],0xd3967e,'fabric',8)
    f.line(palm,[[x,.014,-.038],[x,.019,-.022],[x*.65,.016,.016]],.0019,0xb87555,'fabric',4)
  }
}

// The same reversible choreography works for the stage and free practice.
// Equipment stays on stable parents, even when swapping the level of detail.
function prepareSet(u,seated,torso,helmet,packed,flap,guitar,time) {
  const t=(a,b)=>ease(u,a,b)
  const crouch=t(.145,.278)-t(.287,.39),reach=t(.434,.576)-t(.677,.825)
  const sit=seated?t(.702,.979):0
  const lift=t(.068,.136),lower=t(.144,.28),peel=t(.315,.477),set=t(.464,.56)
  const extract=t(.621,.728),sweep=t(.678,.873),play=t(.809,1)
  const open=t(.526,.632)-t(.765,.922)
  torso.position.set(-.079*reach+.056*crouch,.957-.378*crouch-.301*reach-.438*sit,.089*crouch+.082*reach+.015*sit)
  torso.rotation.set(-.047-.844*crouch-.68*reach-.02*sit+.012*sin(time*2)*play,
    -.23*crouch+.41*reach+.16*sin(PI*peel),-.086*crouch+.103*reach)
  helmet.position.set(0,.677,-.029).applyQuaternion(torso.quaternion).add(torso.position)
  helmet.position.lerp(V(0,1.864,-.214),lift).lerp(V(.405,.152,-.361),lower)
  helmet.position.z-=.19*sin(PI*lower)
  helmet.rotation.set(-.005-.31*(lift-lower),-.76*lower,0)
  packed.position.set(-.125,.147,.222).applyQuaternion(torso.quaternion).add(torso.position)
  packed.position.lerp(V(-.492,.781,-.172),peel).lerp(V(-.389,.196,-.408),set)
  packed.position.x-=.262*sin(PI*peel)
  packed.position.y+=.085*sin(PI*peel)
  packed.rotation.set(0,0,-.566)
  packed.quaternion.premultiply(torso.quaternion)
  packed.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.03,-2.98,.051)),peel)
  flap.rotation.y=2.48*open
  // Clear the soft rim, turn the soundboard out, then settle at the hip.
  guitar.position.copy(packed.position)
  guitar.position.add(V(0,0,-.023*(1-extract)).applyQuaternion(packed.quaternion))
  guitar.position.z-=.142*extract
  guitar.position.x+=.234*extract**2
  guitar.position.y+=.224*extract
  guitar.position.lerp(V(.154,seated?.812:1.067,-.294),sweep)
  guitar.position.lerp(V(.097,seated?.754:1.071,-.211),play)
  guitar.quaternion.copy(packed.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0,1),PI))
  guitar.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.057,-.223-.097*play,1.26)),sweep)
  // The unloaded case tips onto its padded back, clear of the fret hand.
  const rest=t(.705,.863),tilt=rest*1.54
  packed.position.x-=.234*rest
  // Ride over the rounded case binding during the last few degrees.
  packed.position.y+=.196*(cos(tilt)-1)+.091*sin(tilt)+.009*Math.exp(-(((rest-.913)/.074)**2))
  packed.position.z+=.24*rest
  packed.rotation.x+=tilt
  packed.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(PI/2,-PI,0)),ease(rest,.89,1))
  return {sit,play,reach}
}

function setHand(side,u,shoulder,helmet,bag,guitar,target) {
  const t=(a,b)=>ease(u,a,b),left=side<0
  const on=(o,x,y,z)=>V(x,y,z).applyQuaternion(o.quaternion).add(o.position)
  const hand=V(.263*side,.826,-.053)
  // Curved reaches keep the wrist in front of the shoulder, avoiding
  // the singularity when a straight reach crosses the elbow pole.
  const reach=t(0,.075),off=left?t(.209,.339):t(.275,.374)
  hand.lerp(on(helmet,.163*side,.005,.015),reach)
  hand.z-=.271*sin(PI*reach)
  hand.x+=.061*side*sin(PI*reach)
  hand.lerp(left?V(-.292,1.161,-.306):V(.292,1.16,-.22),off)
  hand.z-=.203*sin(PI*off)
  hand.x+=side*.114*sin(PI*off)
  hand.lerp(on(bag,0,left?.401:.171,.094),left?t(.32,.408):t(.368,.481))
  if(left)hand.lerp(on(bag,.205,.496,.072),t(.492,.563))
  const pickup=left?on(guitar,-.055,.451,-.113):on(guitar,.137,.209,-.061)
  hand.lerp(pickup,t(.561,.65))
  hand.lerp(target,t(.808,.966))
  // Pause just before lock so elbows keep their bend.
  return hand.sub(shoulder).clampLength(.17,.639).add(shoulder)
}

export function createTourer() {
  const f = factory();
  const bike = group(null,'Scarlet tourer'), rider = group(null,'Traveller');
  const frame = group(bike,'Frame');
  const fork = group(frame,'Steering',0,.293,-axle);
  const stand = group(frame,'Side stand');
  f.rod(stand,[-.127,.32,.217],[-.256,.029,.354],.011,metal,'alloy');
  f.pod(stand,[-.256,.031,.354],[.031,.006,.024],shell);
  const rear = group(frame,'Rear axle',0,.306,axle);
  const frontWheel = wheel(f,fork,true), rearWheel = wheel(f,rear,false);
  chassis(f,frame,fork);
  rearPlate(f,frame)
  const cargo=group(frame,'Luggage')
  luggage(f,cargo)

  const body = group(rider,'Balance');
  const torso = group(body,'Jacket');
  const helmet = group(body,'Full face helmet');
  const harness = group(torso,'Case ties');
  clothing(f,torso,helmet,harness);
  const head = group(torso,'Traveller at the venue',0,.674,-.023);
  face(f,head);
  const stowed = group(frame,'Helmet on seat',0,.965,.173);
  for (const s of sides) {
    f.line(harness, [[s*.124,.349,.105],[s*.119,.348,.175],[s*.11,.254,.187]], .017, dark);
  }
  const packed = group(body,'Guitar case');
  const flap=fittedCase(f,packed)
  const guitar = group(body,'Acoustic guitar',.064,1.092,-.261);
  guitar.rotation.set(.057,-.356,1.26);
  instrument(f,guitar);
  const desk = group(body,'Café desk');
  cafeDesk(f,desk);
  const arms = sides.map(s => limb(f,body,s,true));
  for(const arm of arms)musiciansHand(f,arm,body)
  const legs = sides.map(s => limb(f,body,s,false));
  f.bake();
  // Bare skin and hair use the sculpt's vertex shading. Avoid the
  // jacket's woven microstructure on eyes, cheeks and finger pads.
  const warmSkin=new THREE.MeshStandardMaterial({name:'Skin and hair',vertexColors:true,
    roughness:.65,metalness:0,side:THREE.DoubleSide})
  for(const g of [head,...arms.map(arm=>arm.bare)]){
    g.traverse(m=>{if(m.isMesh&&m.material===f.mats.fabric)m.material=warmSkin})
  }
  const expression=dress(rider,cargo,f.mats.face,f.mats.fabric,f.mats.leather)
  // Reuse the same baked helmet buffers for the parked pose.
  for (const mesh of helmet.children) stowed.add(mesh.clone());

  const sockets={}
  function socket(parent,name,...offset){sockets[name]=group(parent,'Socket '+name,...offset)}
  socket(fork,'frontAxle');socket(rear,'rearAxle');socket(frame,'saddle',0,.81,.137)
  socket(frame,'pillion',0,.897,.668);socket(frame,'stand',-.256,.031,.354)
  socket(frame,'helmetSeat',0,.965,.173);socket(frame,'camera',-.305,.722,.611)
  socket(frame,'laptopSleeve',.305,.722,.611)
  socket(helmet,'visor',0,0,-.169);socket(packed,'strap',0,.38,.023)
  socket(guitar,'soundboard',0,.139,-.113);socket(guitar,'fretboard',0,.62,-.098)
  socket(desk.getObjectByName('Table'),'keyboard',0,.758,-.52)
  for(const s of sides){
    const name=s<0?'left':'right'
    socket(fork,name+'Grip',.302*s,.644,.309)
    socket(frame,name+'Peg',s*.219,.405,.306)
    socket(frame,name+'Pannier',s*.296,.674,.684)
  }
  // The rider and imported upper fork share a steering head, independent
  // of suspension movement at the axle. Express its shift in fork space.
  const headOffset=V()
  const lid=desk.getObjectByName('Laptop lid')
  let opened=0,previous = 0, spin = 0, phase = 0;
  function articulate({off=null,side=0,step=0,unpack=1,walking = false, speed = 0, steer = 0, lean = 0, stride = 0, time = 0,
                 braking = false, playing = false, working = false, pluck = 0, frontTravel=0, rearTravel=0, bootSide=-1, seated=false, pluckString=2.5, pluckDirection=1, frets=[]} = {}) {
    const dt = THREE.MathUtils.clamp(time-previous,0,.12);
    previous = time;
    expression(time)
    const travel = walking ? 0 : speed;
    const atDesk = walking && working;
    const playingNow = walking && playing && !atDesk;
    const offDuty=atDesk||playingNow,sitting=atDesk||playingNow&&seated;
    const u=playingNow?THREE.MathUtils.clamp(unpack,0,1):0
    desk.getObjectByName('Table').visible=atDesk;
    spin = (spin + travel * dt) % (TAU * 89.658);
    phase = (phase + dt * stride * 3.68) % TAU;
    const gait = offDuty ? 0 : Math.min(1,abs(stride)/1.9);
    const stop = 1-THREE.MathUtils.smoothstep(abs(travel),.3,2.5);
    const transfer=off!=null,S=(a,b)=>THREE.MathUtils.smoothstep(off,a,b)
    const rock=transfer?sin(PI*S(.06,.71)):0
    frame.rotation.z = transfer?.091*S(.04,.4):walking ? .091 : lean;
    // Loaded rear tyre has a broader crown than the front. Match both
    // contact patches to the local pavement plane through the lean range.
    const upright = Math.max(.7,cos(frame.rotation.z));
    frame.position.y = .061 * (1-upright);
    rear.position.y = .306 + .042 * (1-upright) / upright;
    fork.rotation.y = transfer?.19*S(.08,.45):walking ? .19 : .53*steer;
    frontWheel.rotation.x = -spin/.293;
    rearWheel.rotation.x = -spin/.306;
    f.mats.lamp.emissiveIntensity = braking && !walking ? 3.4 : .84;
    f.mats.headlight.emissiveIntensity = walking ? .05 : 1.45;

    body.rotation.z = walking ? 0 : lean;
    body.position.y = walking ? 0 : frame.position.y;
    const ft=walking?0:frontTravel,rt=walking?0:rearTravel;
    frame.position.y-=(ft+rt)*.5*upright;
    frame.rotation.x=Math.atan((rt-ft)*upright/1.365);
    frame.position.y+=.3*upright*(1-cos(frame.rotation.x));
    const axisY=cos(frame.rotation.x)*sin(frame.rotation.z)*cos(fork.rotation.y)+sin(frame.rotation.x)*sin(fork.rotation.y);
    fork.position.y=.293+ft+.232*(Math.sqrt(Math.max(0,1-axisY*axisY))/(upright*cos(frame.rotation.x))-1);
    rear.position.y+=rt;
    if(updateBike){
      const rake=.268
      headOffset.set(-rake*sin(fork.rotation.y),.293-fork.position.y,rake*(cos(fork.rotation.y)-1))
    }else headOffset.set(0,0,0)
    for(const s of sides)sockets[s<0?'leftGrip':'rightGrip'].position.set(.302*s,.644,.309).add(headOffset)
    body.rotation.x=walking?0:frame.rotation.x;
    if(!walking)body.position.y=frame.position.y;
    const effort = Math.min(abs(speed)/40,1);
    torso.position.set(0,walking ? .957-.024*gait*abs(cos(phase)) : .911,walking ? 0 : .176);
    torso.rotation.set(walking ? -.047 : -.43-.186*effort,.056*gait*sin(phase), walking ? .035*gait*cos(phase) : lean*.082);
    if (atDesk) {
      torso.position.set(0,.519,.015);
      torso.rotation.set((playingNow?-.067:-.202) + .012*sin(time*2),0,0);
    }
    if(transfer){
      body.rotation.set(0,0,0);body.position.y=0
      torso.position.set(0,.911+.046*S(.11,.52)-.021*rock-.018*sin(TAU*step)**2-.027*S(.39,.55)*(1-S(.56,.7)),.176*(1-S(.4,.7)))
      torso.rotation.set(-.43+.383*S(.38,.7)-.16*rock,.24*bootSide*rock,-.105*bootSide*rock)
    }
    const stage=playingNow?prepareSet(u,seated,torso,helmet,packed,flap,guitar,time):null
    if(!playingNow){
      helmet.position.set(0,.677,-.029).applyQuaternion(torso.quaternion).add(torso.position)
      helmet.rotation.set(-torso.rotation.x*.89,walking ? 0 : .14*steer,walking ? 0 : -.46*lean);
      helmet.quaternion.premultiply(torso.quaternion)
      packed.position.set(-.125,.147,.222).applyQuaternion(torso.quaternion).add(torso.position)
      packed.rotation.set(0,0,-.566)
      packed.quaternion.premultiply(torso.quaternion)
      flap.rotation.y=0
      if(atDesk){
        packed.position.set(-.405,.193,.125)
        packed.rotation.set(-.01,.31,-.101)
      }
    }
    stand.visible = transfer?off>.08:walking;
    stowed.visible = atDesk;
    helmet.visible = !atDesk;
    head.visible = atDesk||u>.068;
    head.rotation.set(-.11+.025*sin(time*1.7)-.15*(stage?.reach||0),.22+.11*cos(time*.8),.035);
    if (atDesk) head.rotation.set(-.069, .035*cos(time), .012);
    desk.visible = sitting;
    opened=atDesk?Math.min(1,opened+dt*1.8):0;
    lid.rotation.x=1.52-1.74*THREE.MathUtils.smoothstep(opened,0,1);
    harness.visible=!atDesk&&u<.387
    harness.scale.x=1+.43*ease(u,.325,.394)
    guitar.visible = playingNow&&u>.5;
    for (let i=0;i<2;i++) {
      const s = sides[i], arc = s*sin(phase)*gait;
      const hip = torso.position.clone().add(V(.106*s,0,0));
      const play=stage?.play||0
      const shoulder = V((.197+(s>0?.021*play:0))*s,.436,s>0?-.024*play:0).applyQuaternion(torso.quaternion).add(torso.position);
      let ankle, hand;
      if (walking) {
        ankle = V(.132*s, .074 + .113*gait*Math.max(0,s*cos(phase)), -.32*arc);
        hand = V(s*.263,.826 + .054*abs(arc), .266*arc - .053);
        if (atDesk) {
          ankle.set(s*.146,.074,-.311);
          hand.set(s*.076 + .012*sin(time*3), .810 + .004*sin(time*13*s), -.543+.013*cos(time*5*s));
        }
        if (playingNow) {
          ankle.set(s*(.132+.023*stage.sit),.074,-.31*stage.sit)
          const notes=frets.filter(x=>x>0)
          const near=Math.min(...notes,20),far=Math.max(...notes,0)
          const y=notes.length?(fretAt(near)+fretAt(far))*.5+.008:.608
          const grip=s<0 ? V(-.068,y,-.121) : V(.078+(2.5-pluckString)*.011-.036*pluck*pluckDirection,.089,-.136);
          hand=setHand(s,u,shoulder,helmet,packed,guitar,grip.applyQuaternion(guitar.quaternion).add(guitar.position))
        }
      } else {
        ankle = V(s*.219,.405,.306);
        if (s === bootSide || speed < 0) ankle.lerp(V(s*.245,.074,.129),stop);
        hand = sockets[s<0?'leftGrip':'rightGrip'].position.clone().applyQuaternion(fork.quaternion).add(fork.position);
      }
      if(transfer){
        // Hold the planted boot, release the outside grip, sweep over
        // the saddle and then step clear. Same trajectory in reverse.
        const plant=s===bootSide,q=S(.1,.58),pulse=sin(TAU*step),release=plant?S(.33,.64):S(.08,.37)
        ankle=plant?V(s*.245-side,.074,.129).lerp(V(.132*s,.074,0),S(.46,.65)):V(.219*s,.405,.306).lerp(V(.132*s,.074,0),q)
        if(!plant){
          ankle.y+=(.58+.33*q)*S(.065,.245)*(1-S(.436,.618))
          ankle.x+=s*.153*sin(TAU*q)
          ankle.z=.306*(1-S(.4,.61))+.024*sin(PI*q)
        }
        ankle.x+=.132*bootSide*pulse;ankle.y+=.104*Math.max(0,(plant?1:-1)*pulse)
        hand=sockets[s<0?'leftGrip':'rightGrip'].position.clone().applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(frame.quaternion);hand.x-=side
        hand.lerp(V(.263*s,.826,-.053+.106*s*pulse),release);hand.y+=.203*sin(PI*release)
      }
      solve(legs[i],hip,ankle,V(s*(transfer?.48-.433*S(.38,.7):walking?.047:.48),transfer?.1+.65*rock:.1,-1));
      const bend=atDesk?V(s,.28,.63):walking?V(s*.32,-.48,1):V(s*.42,-1,.267)
      if(playingNow)bend.lerp(V(s,-.48,.26),ease(u,0,.066)).lerp(s>0?V(1,sitting?.468:.17,-1):V(-.32,-1,.7),ease(u,.707,.893))
      if(playingNow&&s<0)bend.lerp(V(-.24,-1,.07),ease(u,.314,.353)-ease(u,.381,.426))
      solve(arms[i],shoulder,hand,bend)
      legs[i].end.rotation.x = walking ? -.18*arc : -.14*(1-stop);
      arms[i].end.rotation.x = transfer?-.23-1.01*S(.1,.67):walking ? -1.24 : -.23;
      arms[i].end.visible = !atDesk;
      arms[i].bare.visible = atDesk || u>.279;
      arms[i].bare.position.copy(hand);
      if (playingNow) {
        const grasp=ease(u,s<0?.54:.689,s<0?.66:.874)
        if(u>.239){
          const release=ease(u,.239,.327)
          arms[i].end.position.lerp(V(.391+s*.061,.044,-.128),release)
          arms[i].end.rotation.x=mix(-1.24,0,release)
        }
        arms[i].bare.rotation.set(mix(-.43,-1.85,grasp),.92*grasp,s*.29)
        if(s<0){
          const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0,1),V(0,0,-1),V(-1)))
          arms[i].bare.rotation.set(-.45,0,-.32)
          arms[i].bare.quaternion.slerp(q.premultiply(guitar.quaternion),grasp)
        }
        const notes=frets.map((fret,index)=>({fret,index})).filter(n=>n.fret>0).sort((a,b)=>a.fret-b.fret)
        for(let j=0;j<4;j++){
          const finger=arms[i].digits[j]
          finger.rotation.set(mix(-.44,s<0?-.32:-.18-.075*j+.22*pluck,grasp),s*(1.5-j)*.052,0)
          finger.scale.setScalar(1)
          const note=notes[j]
          if(s<0&&note){
            // The distal pad comes down just behind the selected fret.
            const q=arms[i].bare.quaternion.clone().invert(),weight=ease(u,.868,.987)
            const d=V(.008*(2.5-note.index),fretAt(note.fret)+.008,-.091)
              .applyQuaternion(guitar.quaternion).add(guitar.position).sub(hand).applyQuaternion(q).sub(finger.position)
            const rest=V(0,-.013,-[.071,.078,.073,.061][j])
            finger.scale.z=mix(1,THREE.MathUtils.clamp(d.length()/rest.length(),.8,1.12),weight)
            finger.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(rest.normalize(),d.normalize()),weight)
          }
        }
      } else if (atDesk) {
        arms[i].bare.rotation.set(-.226 + .04*sin(time*13*s),s*.053,0);
        for(let j=0;j<4;j++){
          arms[i].digits[j].rotation.set(-.09+.13*sin(time*17*s+j*1.86),0,0)
          arms[i].digits[j].scale.setScalar(1)
        }
      }
    }
  }
  // Keep the axles, contact geometry and rider sockets intact when an
  // alternate motorcycle arrives. Cargo and stowed gear have their own roots.
  const mounts={frame,fork,rear,frontWheel,rearWheel,stand,luggage:cargo,stowed,headOffset}
  const stock=[frame,fork,rear,frontWheel,rearWheel,stand]
    .flatMap(g=>g.children.filter(child=>child.isMesh))
  let lastPose={},updateBike=null
  function setMotorcycle(update=null){
    updateBike=update
    for(const mesh of stock)mesh.visible=!update
    updateBike?.(lastPose,mounts)
  }
  function pose(options={}){
    lastPose=options
    articulate(options)
    updateBike?.(options,mounts)
  }
  pose();
  return {bike,rider,pose,sockets,mounts,setMotorcycle,fallback:new Set(stock)};
}
