/** Original, unbranded 310-class tourer. Metres, Y up, -Z forward.
 * All assemblies have their own pivots. Batch rigid pieces once at creation
 * so surface details never become independent draws or per-frame allocations.
 */
import * as THREE from './vendor/three.module.js';

const {sin, cos, abs, PI} = Math;
const TAU = PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const point = a => Array.isArray(a) ? V(...a) : a;
const down = V(0, -1, 0);
const sides = [-1, 1];
const axle = .6825;
const red = 0xb00919, wine = 0x740e20, shell = 0x25252d, dark = 0x10141b;
const black = 0x090b10, metal = 0xb1bdcb, gold = 0xe09a37, chalk = 0xf5e8cd;
const leather = 0x302f31, textile = 0x3e3c3b, citrus = 0xf2932a;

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
    fabric: style('Woven textile', .77, .015),
    lacquer: new THREE.MeshPhysicalMaterial({name:'Candy crimson',vertexColors:true,roughness:.26,metalness:.42,clearcoat:.97,clearcoatRoughness:.12,side:THREE.DoubleSide}),
    alloy: style('Brushed alloy', .34, .63),
    visor: style('Tinted lens', .13, .35),
    lamp: style('Tail lamp', .25, .08, {emissive: 0xff1324, emissiveIntensity: .9}),
    headlight: style('Daytime running light', .2, .07, {emissive: 0xffefd7, emissiveIntensity: 1.45})
  };
  mats.fabric.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cloth;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncloth=position;');
    shader.fragmentShader='varying vec3 cloth;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 yarn=vec2(cloth.x+.65*cloth.z,cloth.y-.28*cloth.z)*900.;
      float twill=sin(yarn.x+sin(yarn.y))*sin(yarn.y)*.18*(1.-smoothstep(1.,4.,length(fwidth(yarn))));
      float dye=.085*sin(27.*cloth.y+6.*sin(cloth.z*18.))+.064*cos(47.*cloth.x+24.*cloth.z);
      diffuseColor.rgb*=1.+twill+dye;`);
  };
  const buckets = new Map();
  const palette = new Map();
  function put(parent, geo, tint, finish = 'fabric') {
    if (!buckets.has(parent)) buckets.set(parent, new Map());
    const parts = buckets.get(parent);
    if (!parts.has(finish)) parts.set(finish, {p: [], n: [], c: [], i: []});
    const b = parts.get(finish);
    if (!palette.has(tint)) palette.set(tint, new THREE.Color(tint));
    const col = palette.get(tint);
    const base = b.p.length / 3;
    const {position, normal} = geo.attributes;
    for (let k = 0; k < position.count; ++k) {
      b.p.push(position.getX(k), position.getY(k), position.getZ(k));
      b.n.push(normal.getX(k), normal.getY(k), normal.getZ(k));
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
  return {mats, put, line, pod, panel, rod, ring, ball, bake};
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
  }, true), 0x16181c);
  const radial = (x, a, R) => [x, R * cos(a), R * sin(a)];
  const disc = front ? .15 : .12;
  const plane = front ? -.064 : .079;
  for (const s of sides) {
    ring(g, s * w * .83, 0, 0, .209, .009, shell, 'alloy');
    ring(g, s * w * .937, 0, 0, .211, .002, red, 'lacquer');
    ring(g, s * w * .986, 0, 0, r - .047, .0012, 0x343639);
    for (let k = 0; k < 26; ++k) {
      const a = k * TAU / 26 + (s > 0 ? .08 : 0);
      const row = [radial(s * .14 * w, a, r - .0004), radial(s * .45 * w, a + .055, r - .005),
        radial(s * .8 * w, a + .104, r - .019), radial(s * .97 * w, a + .115, r - .033)];
      // Swept grooves are dark strips rather than a faceted tyre silhouette.
      put(g, grid(2, 5, (u, v) => {
        const [x, y, z] = sample(row, v), b = .016 * (u - .5);
        return V(x, y * cos(b) - z * sin(b), z * cos(b) + y * sin(b));
      }), 0x06090c);
    }
  }
  put(g, new THREE.CylinderGeometry(.208, .208, w * 1.7, 44, 1, true).rotateZ(PI / 2), shell, 'alloy');
  rod(g, [-w, 0, 0], [w, 0, 0], .038, metal, 'alloy', 20);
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
    [-.94,.008,.004,.766],[-.808,.173,.069,.787],[-.669,.214,.106,.814],
    [-.524,.21,.118,.832],[-.443,.187,.093,.816],[-.387,.073,.022,.77]
  ], .77, 32, 3), red, 'lacquer');
  put(frame, loft('z', [
    [-.437,.05,.08,.414],[-.388,.129,.134,.355],[-.21,.18,.19,.37],
    [.092,.149,.151,.36],[.284,.116,.053,.30],[.32,.006,.007,.298]
  ], .58), shell, 'lacquer');
  put(frame, loft('z', [
    [.07,.133,.045,.704],[.246,.155,.094,.723],[.44,.168,.063,.795],
    [.7,.138,.07,.843],[.856,.102,.04,.852],[.938,.017,.01,.868]
  ], .55), red, 'lacquer');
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
    panel(frame, s, [
      [[.044,.823,-.895],[.143,.881,-.792],[.209,.875,-.681]],
      [[.04,.783,-.913],[.132,.814,-.853],[.2,.854,-.738]],
      [[.05,.764,-.901],[.125,.757,-.835],[.189,.81,-.742]]
    ], 0x141f31, 'visor');
    line(frame, [[X(.046),.824,-.895],[X(.104),.837,-.861],
      [X(.162),.893,-.78],[X(.2),.883,-.688]], .007, 0xf8f6ee, 'headlight');
    ball(frame, [X(.102),.792,-.869], [.031,.025,.024], 0xadc5cb, 'headlight');
    // Fairing seams and intake slats break up the broad moulded surfaces.
    line(frame, [[X(.184),.737,-.612],[X(.203),.765,-.548],
      [X(.228),.766,-.415],[X(.216),.799,-.312]], .0026, wine, 'lacquer');
    line(frame, [[X(.19),.79,-.164],[X(.213),.79,-.259],
      [X(.229),.785,-.38],[X(.221),.785,-.445]], .0034, chalk, 'lacquer');
    for (let j=0; j<3; j++) {
      const y = .509 + j*.025;
      line(frame, [[X(.204),y,-.344],[X(.222),y+.024,-.284],
        [X(.216),y+.053,-.227]],.005,0x454b58, 'alloy');
    }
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
    rod(frame, [X(.183),.473,.033], [X(.188),.473,.033], .087, dark, 'alloy', 22);
    for (let i=0; i<8; ++i) {
      rod(frame, [X(.182),.473+sin(i*PI/4)*.097,.033+cos(i*PI/4)*.097],
        [X(.191),.473+sin(i*PI/4)*.097,.033+cos(i*PI/4)*.097], .005, metal, 'alloy', 6);
    }
    rod(frame, [X(.099),.306,axle],[X(.129),.478,.185], .03, 0x394454, 'alloy', 10, .048);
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
    // Tall twin red signatures stay visible between the panniers.
    line(frame, [[X(.012),.821,.923],[X(.085),.842,.892],[X(.125),.877,.857]], .014, 0xff1635, 'lamp');
    line(frame, [[X(.012),.839,.927],[X(.079),.861,.898],[X(.104),.882,.871]], .005, 0xff434d, 'lamp');
    rod(frame, [0,.725,.943],[X(.171),.751,.94], .008, dark);
    ball(frame, [X(.164),.751,.948], [.038,.013,.012], citrus, 'lacquer');
    rod(frame, [X(.122),.727,.436],[X(.245),.759,.789], .013, dark, 'alloy');
    rod(frame, [X(.098),.533,.527],[X(.226),.567,.887], .012, shell, 'alloy');
  }
  // Rear hugger, chain, castellated sprocket and single swept-up silencer.
  rod(frame, [-.096,.306,axle],[-.11,.306,axle], .106, 0x616674, 'alloy', 30);
  line(frame, [[-.114,.415,axle],[-.149,.5,.2],[-.145,.404,.14],[-.114,.198,axle],[-.114,.306,.788]],
    .008, black, 'alloy', 7, true);
  line(frame, [[.13,.318,-.16],[.15,.199,-.01],[.202,.214,.352],[.234,.305,.597]], .03, 0x9e8266, 'alloy');
  rod(frame, [.23,.257,.43],[.236,.394,.855], .047, 0x424655, 'alloy', 14,.081);
  rod(frame, [.236,.394,.855],[.237,.411,.892], .078, metal, 'alloy', 14,.07);
  rod(frame, [.237,.411,.892],[.237,.415,.905], .049, black, 'alloy', 16);
  rod(frame, [0,.787,.783],[0,.642,.983], .022, dark);
  pod(frame, [0,.644,.988],[.094,.052,.009], shell);
  pod(frame, [0,.644,.999],[.084,.042,.004], chalk);
  // Hand-drawn plate glyphs read IR 247 in the chase view.
  const plate = [
    [[0,0],[1,0],[.5,0],[.5,1],[0,1],[1,1]],
    [[0,1],[0,0],[1,0],[1,.5],[0,.5],[.4,.5],[1,1]],
    [[0,0],[1,0],[1,.5],[0,.5],[0,1],[1,1]],
    [[0,0],[0,.6],[1,.6],[1,0],[1,1]],
    [[0,0],[1,0],[.38,1]]
  ];
  plate.forEach((glyph,i) => {
    const p = ([x,y]) => [i*.029-.068 + x*.018, .658-y*.03, 1.004];
    for (let k=1; k<glyph.length; k++) rod(frame, p(glyph[k-1]),p(glyph[k]),.0026,dark,'fabric',5);
  });
}

function luggage(f, frame) {
  const {pod, line, rod, ball} = f;
  // Two soft packs stacked on the pillion. Compression straps continue under
  // the seat so the guitar case remains mechanically separate from the bike.
  pod(frame, [0,1.013,.672], [.199,.108,.202], 0x302d2a, 'fabric', .47, 24);
  pod(frame, [0,1.106,.678], [.184,.061,.19], 0x393634, 'fabric', .47, 24);
  pod(frame, [0,1.156,.676], [.155,.026,.15], 0x4b545b, 'fabric', .53, 18);
  const rim = (x,y,z,w,d) => Array.from({length:16}, (_,i) => {
    const a = i * TAU / 16;
    return [x + w * signedPow(cos(a),.43), y, z + d * signedPow(sin(a),.43)];
  });
  line(frame, rim(0,1.078,.674,.19,.195), .005, dark, 'fabric', 6, true);
  for (const s of sides) {
    const x = s * .116;
    line(frame, [[x,.859,.83],[x,.977,.876],[x,1.112,.861],[x,1.179,.796],
      [x,1.188,.65],[x,1.168,.532],[x,1.068,.478],[x,.896,.47]], .014, 0x9a5d30);
    pod(frame, [x,1.029,.876], [.021,.026,.009], black);
    pod(frame, [x,1.029,.884], [.014,.014,.005], metal, 'alloy');
    for(const y of [1.026,1.124]){
      line(frame,[[-.016,0],[.016,0],[.016,.035],[-.016,.035]].map(([a,b])=>[x+a,y+b,.889-(y>1.1?.027:0)]),.003,0xd29c58,'alloy',6,true);
    }
    if(s>0)line(frame,rim(0,1.116,.677,.186,.192),.0038,0x9c795c,'fabric',6,true);
    for (const z of [.533,.813]) line(frame,[[.297*s,.857,z],[.394*s,.84,z],[.438*s,.718,z],[.431*s,.578,z],[.389*s,.531,z]],.003,0x9b744b);
    line(frame,[[.218*s,.604,.926],[.223*s,.757,.921],[.302*s,.775,.926],[.374*s,.752,.913],[.377*s,.611,.919],[.309*s,.585,.922]],.0034,0x736250,'fabric',6,true);
    const cx = .296 * s;
    pod(frame, [cx,.674,.684], [.121,.169,.236], 0x2c2929, 'fabric', .41, 22);
    pod(frame, [cx,.794,.68], [.127,.069,.231], 0x3a3633, 'fabric', .47);
    line(frame, rim(cx,.778,.68,.124,.231), .006, black, 'fabric', 7, true);
    line(frame, rim(cx,.799,.68,.127,.229), .0033, metal, 'fabric', 6, true);
    pod(frame, [s*.407,.646,.672], [.028,.105,.169], 0x413e3b, 'fabric', .44);
    for (const z of [.54,.822]) {
      line(frame, [[s*.16,.888,z],[s*.36,.859,z],[s*.411,.81,z],[s*.427,.642,z],[s*.392,.529,z],[s*.312,.506,z]],
        .012, black, 'fabric');
      pod(frame, [s*.428,.711,z], [.011,.026,.021], dark);
      pod(frame, [s*.439,.711,z], [.004,.011,.013], metal, 'alloy');
    }
    pod(frame, [cx,.676,.902], [.088,.089,.029], dark, 'fabric', .48);
    pod(frame, [cx,.702,.932], [.072,.014,.004], 0xced8d7);
    pod(frame, [cx,.665,.932], [.025,.013,.004], citrus);
    rod(frame, [s*.374,.804,.864],[s*.389,.754,.891], .005, gold, 'alloy', 6);
    ball(frame, [s*.39,.749,.896], [.008,.017,.006], citrus);
  }
  pod(frame, [0,1.015,.875], [.069,.022,.006], textile);
  pod(frame, [0,1.015,.88], [.048,.005,.003], chalk);
}

function instrument(f, g, packed) {
  const {put, line, pod, rod, ball} = f;
  const edge = packed ? 1 : -1;
  const wood = 0xa54e25;
  const top = packed ? 0x2e2d2d : 0xf6be6c;
  const back = packed ? 0x151b26 : wood;
  const stations = [
    [-.173,.008,.024,0],[-.154,.104,.063,0],[-.103,.166,.072,0],[-.01,.193,.072,0],
    [.071,.166,.072,0],[.155,.116,.07,0],[.228,.142,.069,0],[.295,.137,.068,0],
    [.351,.085,.056,0],[.36,.029,.02,0]
  ];
  put(g, loft('y', stations, .46, 24, 3), back);
  const face = grid(10, 30, (u,v) => {
    const [y, w] = sample(stations, v);
    return V((u*2-1)*w*.956, y, edge*(.065 + .011 * sin(u*PI)));
  });
  put(g, face, top);
  const contour = sides.flatMap(s => stations.map(([y,w]) => [w * s, y, edge*.064]).sort((a,b) => s*(a[1]-b[1])));
  line(g, contour, .005, packed ? 0xc3844b : chalk, 'fabric', 6, true);
  if (packed) {
    put(g, loft('y', [[.25,.064,.056,0],[.36,.067,.055,0],[.698,.052,.052,0],
      [.757,.062,.05,0],[.883,.061,.046,0],[.906,.034,.035,0],[.912,.009,.01,0]], .52), dark);
    line(g, [[-.071,.31,.042],[-.048,.65,.044],[-.048,.887,.043],[0,.91,.04],
      [.049,.878,.04],[.047,.655,.04],[.066,.31,.046]], .0036, 0xbd8863);
    pod(g, [0,-.005,.083],[.139,.093,.019], 0x384450, 'fabric', .56);
    rod(g, [-.132,.038,.1],[.13,.038,.1], .004, dark);
    pod(g, [.079,.018,.103],[.005,.019,.003], gold);
    ball(g, [-.045,-.02,.104], [.034,.034,.004], 0xb94927, 'fabric', 16);
    line(g, [[-.064,-.025,.109],[-.047,-.007,.109],[-.03,-.025,.109]], .003, chalk);
    pod(g, [0,.235,.079],[.042,.018,.004], 0xb57243);
    for (const h of [.4,.65]) pod(g,[0,h,.044],[.057,.013,.014],textile);
  } else {
    const disc = (y,z,r,c) => rod(g,[0,y,z],[0,y,z-.003],r,c,'fabric',28);
    disc(.14,-.075,.061,wood);
    disc(.14,-.078,.054,chalk);
    disc(.14,-.081,.05,black);
    pod(g,[0,-.029,-.075],[.088,.014,.005],dark);
    pod(g,[0,.486,-.048],[.032,.255,.029],wood);
    pod(g,[0,.485,-.079],[.032,.259,.004],dark);
    pod(g,[0,.821,-.053],[.044,.089,.022],wood);
    for (let i=0;i<15;i++) {
      const h = .743 - .647 * (1 - Math.pow(.94387,i));
      rod(g,[-.032,h,-.083],[.032,h,-.083],.0012,metal,'fabric',5);
    }
    for (let i=0;i<6;i++) {
      const x = (i - 2.5)*.01;
      rod(g,[x*1.6,-.03,-.086],[x,.747,-.086],.00085,chalk,'fabric',4);
      const s = i%2 ? -1:1;
      rod(g,[s*.033,.771+.04*Math.floor(i/2),-.05],[s*.062,.771+.04*Math.floor(i/2),-.05],
        .008,metal,'fabric',7);
    }
  }
}

function clothing(f, torso, helmet, harness) {
  const {put, ball, rod, line, panel, pod} = f;
  put(torso, loft('y', [
    [-.082,.069,.063,0],[-.039,.145,.118,0],[.033,.172,.128,0],[.133,.163,.124,0],
    [.205,.153,.119,0],[.333,.187,.135,-.009],[.432,.208,.139,-.012],
    [.497,.195,.11,.001],[.536,.107,.091,0],[.565,.093,.09,0]
  ], .8, 26, 3), 0x302f30);
  put(torso, loft('y', [[.488,.119,.098,0],[.541,.121,.106,0],[.569,.099,.095,0],[.601,.086,.078,0]],.85),dark);
  put(torso, loft('y', [[.017,.175,.134,0],[.052,.177,.134,0],[.063,.176,.133,0]],.75),black);
  pod(torso,[0,.045,-.133],[.035,.022,.007],metal);
  line(torso, [[0,.056,-.139],[0,.227,-.126],[0,.428,-.156],[0,.517,-.099]], .006, dark);
  for (const s of sides) {
    panel(torso, s, [
      [[.017,.493,-.11],[.131,.51,-.081],[.207,.473,-.055]],
      [[.026,.394,-.153],[.122,.369,-.136],[.196,.392,-.051]],
      [[.024,.241,-.136],[.093,.221,-.115],[.147,.252,-.079]]
    ], textile, 'fabric');
    line(torso, [[.035*s,.391,-.156],[s*.117,.379,-.134],[s*.191,.407,-.066]], .008, chalk);
    // Paired webbing shoulder straps over the chest armour.
    line(harness, [[.126*s,.129,.108],[.143*s,.269,.086],[.15*s,.485,.09],
      [.139*s,.514,.012],[.129*s,.501,-.102],[.109*s,.414,-.153],
      [.092*s,.262,-.14],[.14*s,.137,-.095]], .018, 0x171920);
    pod(harness, [.097*s,.273,-.149],[.022,.025,.01],0x5d6469);
    for (let k=0;k<4;k++) {
      const h = .11 + .018*k;
      line(torso, [[s*.119,h,-.094],[s*.163,h+.017,-.031],[s*.153,h+.019,.048]], .005, dark);
    }
  }
  // Sculpted chin bar and a separately curved wraparound visor.
  put(helmet, loft('y', [
    [-.149,.062,.099,-.035],[-.138,.126,.152,-.032],[-.087,.146,.178,-.012],
    [-.011,.153,.173,0],[.06,.145,.162,.006],[.111,.125,.132,.011],
    [.148,.078,.091,.009],[.164,.035,.042,.009],[.167,.002,.002,.009]
  ], .87, 32, 3), 0x27282e, 'lacquer');
  const glass = (u,v) => {
    const a=(u-.5)*3.48;
    return V(.16*sin(a), -.064+.126*v + .018 * sin(a)**2, -.187*cos(a)-.004+.008*v);
  };
  put(helmet, grid(24,8,glass),0x183246,'visor');
  for (const v of [0,1]) line(helmet, Array.from({length:13},(_,i)=>glass(i/12,v)), .006,dark,'lacquer');
  line(helmet, [[-.1,-.091,-.146],[0,-.113,-.193],[.1,-.091,-.146]],.009,black,'lacquer');
  for (const s of sides) {
    rod(helmet,[s*.146,0,.007],[s*.161,0,.007],.032,shell,'alloy',16);
    rod(helmet,[s*.161,0,.007],[s*.164,0,.007],.018,metal,'alloy',14);
    panel(helmet,s,[[[.153,-.042,.042],[.117,-.02,.126],[.045,-.006,.175]],[[.157,-.062,.04],[.116,-.05,.13],[.045,-.012,.176]]],red);
    line(helmet,[[s*.134,.071,-.06],[s*.106,.122,0],[s*.09,.112,.095],[s*.059,.079,.15]],.0035,metal,'alloy');
    for(let i=0;i<3;i++) line(helmet,[[s*.114,-.088+i*.01,-.139],[s*.063,-.107+i*.01,-.181],[s*.019,-.117+i*.01,-.192]],.0028,dark);
    line(helmet, [[s*.142,-.047,.08],[s*.089,-.048,.146],[0,-.066,.168]],.009,red,'lacquer');
    line(helmet, [[s*.075,.097,-.119],[s*.063,.15,-.04],[s*.051,.155,.06],
      [s*.044,.11,.141],[s*.043,.053,.173]],.012,shell,'lacquer');
    line(helmet, [[s*.129,.052,.1],[s*.106,.043,.15],[0,.035,.181]],.009,dark,'lacquer');
  }
  pod(helmet,[0,.001,.174],[.036,.012,.005],black);
}

// Unhelmeted venue pose. The head and helmet share the same neck pivot.
function face(f, head) {
  const {put, ball, line} = f;
  const skin = 0xa9603e, hair = 0x251b1a, beard = 0x392829;
  const skull=loft('y',[
    [-.126,.005,.006,-.07],[-.114,.037,.041,-.058],[-.086,.066,.073,-.026],
    [-.047,.076,.086,-.013],[-.013,.083,.09,-.011],[.037,.084,.095,-.003],
    [.086,.076,.087,.001],[.113,.054,.063,.01],[.13,.008,.01,.01]
  ],.86,84,5)
  const p=skull.attributes.position,shade=[]
  for(let i=0;i<p.count;i++){
    const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
    const g=(a,b,w,h)=>Math.exp(-(((x-a)/w)**2+((y-b)/h)**2))
    const socket=g(.034,.004,.022,.012)
    const relief=.014*g(0,-.005,.01,.03)+.019*g(0,-.026,.015,.014)
      +.01*g(.012,-.031,.009,.007)+.006*g(.046,-.019,.026,.019)
      +.008*g(.031,.021,.026,.009)+.008*g(0,-.06,.029,.015)-.0045*socket
    if(z<-.04)p.setZ(i,z-relief)
    const stubble=THREE.MathUtils.smoothstep(-y+.048*(x/.08)**2,.068,.088)
    shade.push(1-.82*stubble-.37*socket-.14*g(.04,-.047,.017,.023))
  }
  skull.setAttribute('shade',new THREE.Float32BufferAttribute(shade,1))
  skull.computeVertexNormals()
  put(head,skull,skin)
  ball(head,[0,.075,.013],[.099,.071,.114],hair,'fabric',20)
  ball(head,[0,.021,.069],[.084,.091,.056],hair)
  for(const s of sides){
    const arc=(path,r,c)=>line(head,path.map(([x,y,z])=>[s*x,y,z]),r,c)
    ball(head,[s*.081,-.021,.006],[.014,.029,.019],skin)
    ball(head,[s*.09,-.021,.003],[.005,.016,.011],0x75372c)
    ball(head,[s*.033,.004,-.089],[.016,.0058,.005],0xc6ae99)
    ball(head,[s*.032,.004,-.094],[.005,.005,.002],hair)
    ball(head,[s*.032+.001,.006,-.096],[.0012,.001,.001],chalk)
    arc([[.017,.003,-.098],[.033,.009,-.093],[.049,.005,-.087]],.0016,beard)
    arc([[.014,.021,-.104],[.038,.024,-.099],[.056,.018,-.082]],.0037,hair)
    ball(head,[s*.011,-.036,-.112],[.004,.0019,.003],beard)
    arc([[0,-.064,-.108],[.013,-.063,-.106],[.027,-.057,-.097]],.0034,0x7e3932)
    arc([[0,-.054,-.109],[.012,-.052,-.107],[.026,-.055,-.101],[.034,-.064,-.09]],.0053,beard)
    arc([[.078,.014,-.036],[.076,-.03,-.03],[.063,-.065,-.058],[.037,-.085,-.085],[0,-.094,-.093]],.008,beard)
    ball(head,[s*.079,.031,-.012],[.014,.051,.046],hair)
  }
  for (let k=0;k<64;k++) {
    const a=k*2.4, r=.084*Math.sqrt((k+.5)/64);
    ball(head,[r*cos(a),.119-.35*r + .006*sin(5*a),r*sin(a)-.013],
      [.023,.022,.027],k%3===0 ? 0x302122 : hair, 'fabric',10);
  }
}

function limb(f, parent, side, arm) {
  const {put, ball, pod, line} = f;
  const name = (side > 0 ? 'Right ' : 'Left ');
  const upper = group(parent, name + (arm ? 'sleeve':'thigh'));
  const lower = group(parent, name + (arm ? 'forearm':'shin'));
  const end = group(parent, name + (arm ? 'glove':'boot'));
  // Each sleeve has a tapered cuff and a contrasting outside protector.
  const lengths = arm ? [.318,.322] : [.447,.438];
  const wide = arm ? .075 : .089;
  for (const [part,g] of [upper,lower].entries()) {
    const a = part ? wide*.7 : wide*.87;
    const b = part ? wide*.84 : wide;
    put(g, loft('y', [
      [-1.02,a*.64,a*.69,0],[-.932,a,a,0],[-.782,a*1.11,a*1.04,0],
      [-.58,b,b*1.08,0],[-.376,b*1.1,b*1.15,0],[-.154,b,b,0],
      [-.03,b*.9,b*.95,0],[.085,b*.56,b*.63,0],[.135,.004,.004,0]
    ],.91,18), arm ? (part ? textile : shell) : (part ? dark : 0x232327));
  }
  ball(upper,[side*wide*.55,-.154,0],[wide*.73,.219,wide*.95],arm ? 0x424b55 : 0x232934);
  ball(lower,[side*wide*.21,-.067,-.025],[wide*.84,.167,wide*.82],leather);
  if (arm) {
    ball(upper,[side*.038,-.069,0],[.059,.152,.066],textile);
    for (const [y,col] of [[-.29,0xce8a41],[-.37,0xe9e0c6]]) {
      put(upper,loft('y', [[y-.036,.09,.095,0],[y,.09,.095,0]],.89,18,1),col);
    }
    line(lower,[[side*.036,-.782,.029],[side*.067,-.504,.025],[side*.07,-.271,.023]],.006,chalk);
    ball(end,[0,0,0],[.047,.05,.069],dark);
    for (let i=-1;i<=2;i++) ball(end,[(i-.5)*.019,.021,-.018],[.013,.031,.042],leather, 'fabric', 8);
    ball(end,[-side*.043,-.019,.011],[.018,.02,.032],shell);
  } else {
    put(lower,loft('y', [[-1,.059,.063,0],[-.78,.066,.071,.008],[-.47,.074,.085,.009],[-.426,.074,.081,.007]],.75,14),
      leather);
    ball(end,[0,-.012,-.037],[.065,.063,.136],shell);
    pod(end,[0,-.054,-.037],[.065,.019,.137],black,'fabric',.51);
    ball(end,[0,-.002,-.103],[.063,.045,.071],leather);
    for(const y of [-.78,-.67,-.56])line(lower,[[side*.067,y,.034],[side*.057,y+.045,-.049],[side*.017,y+.09,-.083]],.005,0x57555a);
    line(upper,[[.09*side,-.18,.025],[.092*side,-.51,.025],[.088*side,-.77,0]],.004,0x7e756a);
    pod(lower,[side*.047,-.069,-.051],[.041,.165,.043],0x38373c,'fabric',.61);
    pod(end,[0,.008,.062],[.055,.046,.034],dark);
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
  luggage(f,frame);

  const body = group(rider,'Balance');
  const torso = group(body,'Jacket');
  const helmet = group(torso,'Full face helmet',0,.677,-.029);
  const harness = group(torso,'Case ties');
  clothing(f,torso,helmet,harness);
  const head = group(torso,'Traveller at the venue',0,.674,-.023);
  face(f,head);
  const stowed = group(frame,'Helmet on seat',0,.965,.173);
  for (const s of sides) {
    f.line(harness, [[s*.124,.349,.105],[s*.119,.348,.175],[s*.11,.254,.187]], .017, dark);
  }
  const packed = group(torso,'Guitar case',-.145,.126,.191);
  packed.rotation.z = -.61;
  instrument(f,packed,true);
  const guitar = group(body,'Acoustic guitar',.064,1.092,-.261);
  guitar.rotation.set(.057,-.356,1.26);
  instrument(f,guitar,false);
  const desk = group(body,'Café desk');
  cafeDesk(f,desk);
  const arms = sides.map(s => limb(f,body,s,true));
  for (const arm of arms) {
    const hand = group(body, 'Bare hand');
    arm.bare = hand;
    f.ball(hand,[0,0,.004],[.042,.023,.056],0xa9603e);
    for (let i=0; i<4; ++i) {
      const x=(i-1.5)*.018;
      f.rod(hand,[x,0,-.024],[x,-.016,-.091+.005*abs(i-1.5)],.0094,0xa9603e,'fabric',7,.007);
      f.ball(hand,[x,-.017,-.091+.005*abs(i-1.5)],[.007,.009,.008],0xa9603e,'fabric',8);
    }
    f.rod(hand,[-.032*arm.side,0,.009],[-.054*arm.side,-.009,-.031],.013,0xa9603e);
  }
  const legs = sides.map(s => limb(f,body,s,false));
  f.bake();
  // Bare skin and hair use the sculpt's vertex shading. Avoid the
  // jacket's woven microstructure on eyes, cheeks and finger pads.
  const warmSkin=new THREE.MeshStandardMaterial({name:'Skin and hair',vertexColors:true,
    roughness:.65,metalness:0,side:THREE.DoubleSide})
  for(const g of [head,...arms.map(arm=>arm.bare)]){
    g.traverse(m=>{if(m.isMesh&&m.material===f.mats.fabric)m.material=warmSkin})
  }
  // Reuse the same baked helmet buffers for the parked pose.
  for (const mesh of helmet.children) stowed.add(mesh.clone());

  const restingCase = group(body,'Case by stool',-.269,.178,.096);
  restingCase.rotation.z=-.12;
  for (const mesh of packed.children) restingCase.add(mesh.clone());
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
  const lid=desk.getObjectByName('Laptop lid')
  let opened=0,previous = 0, spin = 0, phase = 0;
  function pose({off=null,side=0,step=0,walking = false, speed = 0, steer = 0, lean = 0, stride = 0, time = 0,
                 braking = false, playing = false, working = false, pluck = 0, frontTravel=0, rearTravel=0, bootSide=-1, seated=false, pluckString=2.5, pluckDirection=1, frets=[]} = {}) {
    const dt = THREE.MathUtils.clamp(time-previous,0,.12);
    previous = time;
    const travel = walking ? 0 : speed;
    const atDesk = walking && working;
    const playingNow = walking && playing && !atDesk;
    const offDuty=atDesk||playingNow,sitting=atDesk||playingNow&&seated;
    guitar.position.y=sitting?.791:1.092;
    desk.getObjectByName('Table').visible=atDesk;
    restingCase.visible=offDuty;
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
    body.rotation.x=walking?0:frame.rotation.x;
    if(!walking)body.position.y=frame.position.y;
    const effort = Math.min(abs(speed)/40,1);
    torso.position.set(0,walking ? .957-.024*gait*abs(cos(phase)) : .911,walking ? 0 : .176);
    torso.rotation.set(walking ? -.047 : -.43-.186*effort,.056*gait*sin(phase), walking ? .035*gait*cos(phase) : lean*.082);
    if (sitting) {
      torso.position.set(0,.519,.015);
      torso.rotation.set((playingNow?-.067:-.202) + .012*sin(time*2),0,0);
    }
    if(transfer){
      body.rotation.set(0,0,0);body.position.y=0
      torso.position.set(0,.911+.046*S(.11,.52)-.021*rock-.018*sin(TAU*step)**2-.027*S(.39,.55)*(1-S(.56,.7)),.176*(1-S(.4,.7)))
      torso.rotation.set(-.43+.383*S(.38,.7)-.16*rock,.24*bootSide*rock,-.105*bootSide*rock)
    }
    helmet.rotation.set(-torso.rotation.x*.89,walking ? 0 : .14*steer,walking ? 0 : -.46*lean);
    stand.visible = transfer?off>.08:walking;
    stowed.visible = offDuty;
    helmet.visible = !offDuty;
    head.visible = offDuty;
    head.rotation.set(-.14 + .025*sin(time*1.7),.28 + .07*cos(time*.8),.035);
    if (atDesk) head.rotation.set(-.069, .035*cos(time), .012);
    desk.visible = sitting;
    opened=atDesk?Math.min(1,opened+dt*1.8):0;
    lid.rotation.x=1.52-1.74*THREE.MathUtils.smoothstep(opened,0,1);
    packed.visible = harness.visible = !offDuty;
    guitar.visible = playingNow;
    for (let i=0;i<2;i++) {
      const s = sides[i], arc = s*sin(phase)*gait;
      const hip = torso.position.clone().add(V(.106*s,0,0));
      const shoulder = V((playingNow&&s>0?.218:.197)*s,.436,playingNow&&s>0?-.024:0).applyQuaternion(torso.quaternion).add(torso.position);
      let ankle, hand;
      if (walking) {
        ankle = V(.132*s, .074 + .113*gait*Math.max(0,s*cos(phase)), -.32*arc);
        hand = V(s*.263,.826 + .054*abs(arc), .266*arc - .053);
        if (atDesk) {
          ankle.set(s*.146,.074,-.311);
          hand.set(s*.076 + .012*sin(time*3), .810 + .004*sin(time*13*s), -.543+.013*cos(time*5*s));
        }
        if (playingNow) {
          if(sitting)ankle.set(s*.155,.074,-.31);
          const grip=s<0 ? V(-.04,.709-.031*Math.max(1,...(frets||[])),-.113) : V(.086+(2.5-pluckString)*.012-.036*pluck*pluckDirection,.079,-.149);
          hand = grip.applyQuaternion(guitar.quaternion).add(guitar.position);
        }
      } else {
        ankle = V(s*.219,.405,.306);
        if (s === bootSide || speed < 0) ankle.lerp(V(s*.245,.074,.129),stop);
        hand = V(.302*s,.644,.309).applyQuaternion(fork.quaternion).add(fork.position);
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
        hand=V(.302*s,.644,.309).applyQuaternion(fork.quaternion).add(fork.position).applyQuaternion(frame.quaternion);hand.x-=side
        hand.lerp(V(.263*s,.826,-.053+.106*s*pulse),release);hand.y+=.203*sin(PI*release)
      }
      solve(legs[i],hip,ankle,V(s*(transfer?.48-.433*S(.38,.7):walking?.047:.48),transfer?.1+.65*rock:.1,-1));
      solve(arms[i],shoulder,hand,playingNow&&s>0 ? V(1,sitting?.468:.17,-1) : atDesk ? V(s,.28,.63) : walking ? V(s*.32,-.48,1) : V(s*.42,-1,.267));
      legs[i].end.rotation.x = walking ? -.18*arc : -.14*(1-stop);
      arms[i].end.rotation.x = transfer?-.23-1.01*S(.1,.67):walking ? -1.24 : -.23;
      arms[i].end.visible = !offDuty;
      arms[i].bare.visible = offDuty;
      arms[i].bare.position.copy(hand);
      if (playingNow) {
        arms[i].bare.rotation.set(s < 0 ? 2.06 : -1.85,s < 0 ? .44 : .92,s*.29);
      } else if (atDesk) {
        arms[i].bare.rotation.set(-.226 + .04*sin(time*13*s),s*.053,0);
      }
    }
  }
  pose();
  return {bike,rider,pose,sockets};
}
