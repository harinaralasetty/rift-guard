import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const $ = (s) => document.querySelector(s),
  PI = Math.PI,
  tau = PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  V = (...a) => new T.Vector3(...a);
const scene = new T.Scene(),
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true }),
  canvas = renderer.domElement;
$("#view").append(canvas);
const camera = new T.OrthographicCamera(-17, 17, 10, -10, 0.1, 150);
let zoom = 1,
  yaw = 0,
  focus = V(0, 0, 0.6);
function resize() {
  let a = innerWidth / innerHeight,
    w = Math.max(34, 19.8 * a) / zoom;
  camera.left = -w / 2;
  camera.right = w / 2;
  camera.top = w / (2 * a);
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  camera.position.copy(focus).add(V(40 * sin(yaw), 43, 40 * cos(yaw)));
  camera.lookAt(focus);
  camera.updateMatrixWorld();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 2100 / innerWidth));
  renderer.setSize(innerWidth, innerHeight);
}
onresize = resize;
resize();
let seed = 72;
function rnd(n = 1) {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * n;
}
const pick = (a) => a[Math.floor(rnd(a.length))];
function group(p, x = 0, y = 0, z = 0) {
  let g = new T.Group();
  p.add(g);
  g.position.set(x, y, z);
  return g;
}
const geo = {},
  mats = {},
  cube = new T.BoxGeometry(),
  gem = new T.OctahedronGeometry(),
  rock = new T.DodecahedronGeometry(),
  ball = new T.IcosahedronGeometry(1, 1);
function cyl(n = 10, t = 1) {
  let key = n + ":" + t;
  return (geo[key] ??= new T.CylinderGeometry(t, 1, 1, n));
}
function mesh(p, g, col, x, y, z, w, h = w, d = w) {
  let m = (mats[col] ??=
    typeof col === "string" && col[0] === "!"
      ? new T.MeshBasicMaterial({ color: col.slice(1) })
      : new T.MeshStandardMaterial({
          color: col,
          roughness: 0.81,
          flatShading: true,
        }));
  let o = new T.Mesh(g, m);
  p.add(o);
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  return o;
}
const box = (p, col, ...a) => mesh(p, cube, col, ...a),
  orb = (p, col, ...a) => mesh(p, rock, col, ...a),
  cone = (p, col, ...a) => mesh(p, cyl(8, 0), col, ...a);
function bar(p, col, a, b, r, t = 1, n = 7) {
  let v = V(...b).sub(V(...a)),
    m = V(...a).addScaledVector(v, 0.5),
    o = mesh(p, cyl(n, t), col, ...m.toArray(), r, v.length(), r);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
  return o;
}
function hoop(p, col, x, y, z, r, t = 0.035) {
  let o = mesh(
    p,
    (geo["r" + t / r] ??= new T.TorusGeometry(1, t / r, 5, 40)),
    col,
    x,
    y,
    z,
    r,
  );
  o.rotation.x = PI / 2;
  return o;
}
const fused = [
  new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  new T.MeshBasicMaterial({ vertexColors: true }),
];
function bake(g) {
  g.updateWorldMatrix(true, true);
  let inv = g.matrixWorld.clone().invert(),
    lists = [[], []];
  g.traverse((o) => {
    if (!o.isMesh) return;
    let a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    a.deleteAttribute("uv");
    let color = new Float32Array(a.attributes.position.count * 3);
    for (let i = 0; i < color.length; i += 3)
      o.material.color.toArray(color, i);
    a.setAttribute("color", new T.BufferAttribute(color, 3));
    lists[o.material.isMeshBasicMaterial ? 1 : 0].push(a);
  });
  g.clear();
  lists.forEach((list, i) => {
    if (!list.length) return;
    let o = new T.Mesh(mergeGeometries(list), fused[i]);
    o.castShadow = o.receiveShadow = !i;
    g.add(o);
  });
  return g;
}
// World-space grain works across adjoining rock faces and armor seams.
function grain(material, mode) {
  let data = new Uint8Array(256 * 256);
  for (let i = 0; i < data.length; i++) data[i] = rnd(256);
  let tex = new T.DataTexture(data, 256, 256, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  material.customProgramCacheKey = () => mode;
  material.onBeforeCompile = (s) => {
    s.uniforms.grit = { value: tex };
    s.vertexShader =
      "varying vec3 surfacePoint;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nsurfacePoint=position;",
      );
    s.fragmentShader =
      "uniform sampler2D grit; varying vec3 surfacePoint;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          (mode === "stone"
            ? `
vec2 uvw = surfacePoint.xz + surfacePoint.y*vec2(.52,.97);
float n = texture2D(grit,uvw*.009).r*.35 + texture2D(grit,uvw*.036).r*.26 + texture2D(grit,uvw*.12).r*.22 + texture2D(grit,uvw*.39).r*.17;
diffuseColor.rgb *= .25+n*1.25;
diffuseColor.rgb *= 1.0-.38*smoothstep(.52,.75,n);
`
            : `
vec2 uvw = surfacePoint.xy+surfacePoint.z*vec2(.59,.83);
float n=texture2D(grit,uvw*2.6).r;
float patchy=texture2D(grit,uvw*.103).r;
float scratch=smoothstep(.87,.99,texture2D(grit,vec2(uvw.x*.26+uvw.y*.34,uvw.y*9.0)).r);
diffuseColor.rgb*=.68+n*.28+patchy*.22;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45),scratch*.39);
`),
      );
    if (mode === "metal")
      s.fragmentShader = s.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor+=n*.14-patchy*.1;",
      );
  };
}
grain(fused[0], "stone");

const dark = 0x20282d,
  wood = 0x42392c,
  red = 0x925033,
  brass = 0xac7f41,
  ivory = 0xc2b8a2,
  light = "!#ffd39a",
  slate = 0x4b5558;
function lighting(s) {
  s.add(new T.HemisphereLight(0xc8dcff, 0x858486, 1.18));
  let sun = new T.DirectionalLight(0xffdfae, 2.82);
  sun.position.set(-17, 22, -8);
  s.add(sun);
  return sun;
}
let sun = lighting(scene);
sun.castShadow = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
Object.assign(sun.shadow.camera, {
  left: -22,
  right: 22,
  top: 20,
  bottom: -20,
  near: 0.5,
  far: 65,
});
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.028;
sun.shadow.bias = -0.00022;
scene.fog = new T.Fog(0x758c9e, 63, 82);
const ground = group(scene),
  river = group(scene);
const knots = [
  [-14, 2.4],
  [-10.6, 2.4],
  [-9.3, 0.7],
  [-9.2, -3.6],
  [-7.5, -4.8],
  [-4.9, -4.6],
  [-3.4, -3],
  [-3.6, 2],
  [-2.4, 4.2],
  [2.6, 4.2],
  [4, 2.6],
  [4.1, -2.6],
  [5.6, -4.1],
  [8.9, -4.1],
  [10.4, -2.5],
  [10.4, 1.4],
  [11.8, 2.4],
  [14, 2.4],
];
let curve = new T.CatmullRomCurve3(knots.map(([x, z]) => V(x, 0.18, z)));
curve.arcLengthDivisions = 900;
const path = curve.getSpacedPoints(1200),
  length = curve.getLength(),
  at = (d) =>
    path[Math.min(1200, Math.max(0, Math.round((d / length) * 1200)))];
let pads = [
  [-12, 0.15],
  [-7, 1.55],
  [-6.35, -2.05],
  [-11.5, -4.9],
  [-2.5, -6.15],
  [-5.6, 4.9],
  [-1.85, 0.05],
  [2, 1.05],
  [6.7, 3.85],
  [6.85, -1.25],
  [9, 0.95],
  [12.75, -2.25],
].map(([x, z]) => V(x, 0.18, z));
function island(x, w) {
  for (let i = 0; i < 24; i++) {
    let u = x - w / 2 + ((i + 0.5) * w) / 24,
      h = 7 + rnd(1.4),
      depth = 9 + rnd(1);
    for (let [y, ww, col] of [
      [-3, 2.1, pick([0x414448, 0x555655, 0x45464b])],
      [-0.53, 1.75, 0x594e39],
      [-0.23, 1.61, pick([0x687354, 0x727957, 0x646f50])],
    ]) {
      box(
        ground,
        col,
        u,
        y + i * 0.00045,
        -0.4,
        ww,
        y === -3 ? 5 : y === -0.53 ? 0.6 : 0.48,
        h * 2,
      ).rotation.y = (rnd() - 0.5) * 0.1;
    }
    for (let z of [-h, h - 0.65]) {
      let size = 0.5 + rnd(0.73);
      orb(ground, 0x515457, u, -1.8, z, size, 1.6, size);
      orb(ground, pick([0x5e6747, 0x71754c]), u, -0.29, z, size, 0.38, size);
      cone(ground, 0x464749, u, -4.1, z, size, 3 + rnd(4), size).rotation.x =
        PI;
    }
  }
}
island(-8.45, 13.1);
island(8.45, 13.1);
for (let side of [-1, 1])
  for (let i = 0; i < 22; i++) {
    let z = -7 + i * 0.65;
    orb(ground, 0x464948, side * 1.7, -1.7, z, 0.85, 1.45, 0.8);
    orb(ground, 0x626b4f, side * 1.64, -0.26, z, 0.67, 0.33, 0.65);
  }
box(ground, 0x155064, 0, -0.55, -1.4, 3.1, 0.36, 16.6);
for (let i = 0; i < 22; i++) {
  let x = i * 0.122 - 1.25;
  box(
    ground,
    pick([0x488796, 0x92b9bc, 0x3a727f]),
    x,
    -4.5,
    6.6 + rnd(0.3),
    0.2,
    8.35,
    0.34,
  );
  orb(ground, 0xbed0d1, x, -0.42, 6.66, 0.23, 0.17, 0.28);
}
for (let i = 0; i < 76; i++)
  box(
    river,
    "!#79bbce",
    rnd(2.2) - 1.1,
    -0.35,
    rnd(14) - 8,
    0.025,
    0.015,
    0.1 + rnd(0.55),
  );
for (let i = 0; i < 100; i++) {
  let x = rnd(50) - 25,
    z = rnd(40) - 24,
    y = -9 - rnd(6);
  orb(
    ground,
    pick([0x687d87, 0x8e989e, 0x65727e]),
    x,
    y,
    z,
    2 + rnd(4),
    1 + rnd(2),
    3 + rnd(3),
  );
}
for (let i = 0; i < 48; i++) {
  let x = rnd(54) - 27,
    z = -12 - rnd(9);
  let h = 3 + rnd(10);
  mesh(
    ground,
    cyl(7, 0.47),
    pick([0x505760, 0x5a6672, 0x384656]),
    x,
    -10 + h / 2,
    z,
    1 + rnd(3),
    h,
    2,
  );
}
function lantern(x, z) {
  mesh(ground, cyl(6), slate, x, 0.25, z, 0.16, 0.5);
  box(ground, light, x, 0.68, z, 0.33, 0.43, 0.33);
  cone(ground, dark, x, 1, z, 0.39, 0.31);
  orb(ground, brass, x, 1.2, z, 0.085);
}
for (let i = 0; i < length; i += 0.49) {
  let v = at(i),
    d = at(i + 0.25)
      .clone()
      .sub(at(i - 0.25))
      .normalize(),
    g = group(ground, v.x, 0.065, v.z);
  g.rotation.y = Math.atan2(d.x, d.z);
  if (Math.abs(v.x) < 1.95) {
    box(g, wood, 0, -0.14, 0, 2.22, 0.24, 0.57);
    box(g, 0x72624c, 0, 0.04 + i * 0.00025, 0, 2.32, 0.16, 0.46);
    for (let s of [-1, 1]) {
      box(g, red, s * 1.08, 0.47, 0, 0.09, 0.09, 0.58);
      box(g, wood, s * 1.08, 0.2, 0, 0.11, 0.68, 0.11);
      orb(g, brass, s * 1.08, 0.58, 0, 0.083);
    }
  } else {
    box(g, 0x504537, 0, -0.025 + i * 0.00032, 0, 2, 0.12, 0.69);
    for (let j = -1; j <= 1; j++)
      box(
        g,
        pick([0xb7a991, 0xbfb49e, 0xb9a98e, 0xab9c89]),
        j * 0.6,
        0.05 + rnd(0.018),
        0,
        0.59,
        0.11,
        0.498,
      ).rotation.y = rnd(0.045);
    for (let s of [-1, 1])
      box(g, 0xd2c4ae, s * 0.98, 0.08 + i * 0.00031, 0, 0.15, 0.17, 0.5);
  }
}
function tree(x, z, s) {
  let g = group(ground, x, 0, z);
  g.scale.setScalar(s);
  bar(g, 0x312b24, [0, 0, 0], [0, 3.4, 0], 0.116, 0.11);
  for (let i = 0; i < 9; i++) {
    let r = 1.13 - i * 0.11,
      y = 0.65 + i * 0.33;
    cone(
      g,
      pick([0x243b35, 0x354d3e, 0x385345]),
      0,
      y + 0.35,
      0,
      r * 0.84,
      1.22,
    );
    for (let j = 0; j < 8; j++) {
      let a = i * 1.875 + j * 0.785,
        h = y + rnd(0.17),
        len = r * (0.72 + rnd(0.46));
      bar(
        g,
        pick([0x1d332d, 0x344638, 0x374e3e, 0x526143]),
        [0, h + 0.27, 0],
        [sin(a) * len, h - 0.16, cos(a) * len],
        0.26 * r,
        0.025,
        5,
      );
    }
  }
}
function temple(x, z, n, s) {
  let g = group(ground, x, 0, z);
  g.scale.setScalar(s);
  for (let j = -1; j <= 1; j++) {
    let h = 1.4 + rnd(1.9) + (j === 0 ? 1.56 : 0),
      w = 0.76 + rnd(0.29);
    box(g, slate, j * 0.99, h / 2, 0, w, h, 1.5);
    for (let a of [-1, 1])
      box(g, dark, j * 0.99 + a * w * 0.42, h / 2, 0.813, 0.11, h, 0.18);
    for (let i = 0; i < h - 0.6; i += 0.25)
      box(
        g,
        i % 1 === 0 ? light : 0x17202a,
        j * 0.99,
        i + 0.4,
        0.764,
        w * 0.5,
        0.038,
        0.061,
      );
    box(g, 0x30363d, j * 0.99, h, 0, w + 0.12, 0.16, 1.68);
    if (!j) {
      bar(g, slate, [0, h, 0], [0, h + 1.61, 0], 0.043);
      orb(g, "!#ff6449", 0, h + 1.61, 0, 0.062);
    }
  }
}

for (let a of [
  [-14, -5, 3, 1.04],
  [13.7, -6.4, 3, 1],
  [2.9, -7.4, 2, 0.74],
  [-17.5, 6, 2, 1.3],
  [17.4, 7, 3, 1.4],
  [-4, -15, 4, 1.35],
  [8, -14, 3, 1.5],
])
  temple(...a);
for (let a of [
  [-15, -1, 1],
  [-12, -7, 1.25],
  [-8, -7, 0.86],
  [-4, -7.6, 1.1],
  [-14.8, 5.8, 0.95],
  [-9, 7.65, 0.95],
  [-7.5, 7, 0.8],
  [5.7, -7.2, 0.95],
  [11, -6.8, 1.2],
  [15.4, -2, 1.1],
  [12, 7.6, 1.04],
  [9.8, 7, 0.82],
  [4.2, 7, 0.74],
  [-3, 7, 0.67],
  [16, 6.8, 0.9],
])
  tree(...a);
for (let i = 0; i < 680; i++) {
  let x = rnd(29) - 14.5,
    z = rnd(14) - 7,
    v = V(x, 0.18, z);
  if (
    Math.abs(x) < 1.5 ||
    pads.some((p) => p.distanceTo(v) < 1.13) ||
    path.some((p, j) => j % 8 === 0 && p.distanceTo(v) < 1.19)
  )
    continue;
  let r = 0.08 + rnd(0.29);
  if (i % 3 === 0)
    orb(
      ground,
      pick([0x37412b, 0x444e37, 0x626c39, 0x545f3c]),
      x,
      0.11,
      z,
      r,
      0.8 * r,
      r,
    );
  else if (i % 5 === 0) orb(ground, slate, x, 0.06, z, r, 0.65 * r, r);
  else
    for (let j = 0; j < 3; j++)
      cone(
        ground,
        pick([0x918350, 0x988c53, 0x656733]),
        x + rnd(0.24),
        0.12,
        z + rnd(0.24),
        0.055,
        r,
      );
}
for (let a of [
  [-10, 3.7],
  [-8, -3],
  [-4, -1.3],
  [-2.13, 5.42],
  [2.22, 5.48],
  [5.45, 1.5],
  [9, -2.5],
  [11.7, 3.74],
  [-12.3, 3.7],
])
  lantern(...a);
function gate(x, z) {
  let g = group(ground, x, 0, z);
  for (let a of [-1, 1]) {
    box(g, red, a * 1.24, 1.7, 0, 0.28, 3.4, 0.31);
    box(g, dark, a * 1.24, 0.41, 0, 0.41, 0.82, 0.43);
    box(g, brass, a * 1.24, 0.85, 0, 0.39, 0.13, 0.42);
    bar(g, dark, [a * 1.48, 3.45, 0], [a * 2.14, 3.66, 0], 0.23, 0.6);
  }
  box(g, red, 0, 2.8, 0, 3.6, 0.18, 0.3);
  box(g, dark, 0, 3.39, 0, 3.97, 0.26, 0.61);
  box(g, brass, 0, 3.22, 0, 3.84, 0.1, 0.55);
  box(g, wood, 0, 2.99, 0.2, 0.48, 0.65, 0.16);
}
gate(-14, 1.89);
gate(0, -4.8);
for (let p of pads) {
  let g = group(ground, p.x, 0, p.z);
  for (let [y, r, h, col] of [
    [0.08, 1.08, 0.19, slate],
    [0.2, 0.99, 0.12, brass],
    [0.28, 0.93, 0.12, dark],
  ])
    mesh(g, cyl(8), col, 0, y, 0, r, h);
  hoop(g, "!#ffbd72", 0, 0.353, 0, 0.79, 0.021);
}
for (let j = 0; j < 950; j++) {
  let x = rnd(32) - 16,
    z = rnd(16) - 8;
  if (Math.abs(x) < 1.59 || (Math.abs(z) < 6 && Math.abs(x) < 14.5)) continue;
  let r = rnd(0.52) + 0.08;
  orb(
    ground,
    pick([0x5f605a, 0x46484a, 0x717369]),
    x,
    -0.1,
    z,
    r,
    0.83 * r,
    r * 0.76,
  ).rotation.y = j;
}
bake(ground);
bake(river);
const portal = group(scene, -14, 1.49, 2.4),
  core = group(scene, 14, 1.64, 2.4);
for (let i = 0; i < 5; i++) {
  let r = 1.11 - i * 0.195;
  orb(
    portal,
    ["!#ff557d", "!#a32771", "!#371646", "!#801854", "!#260e43"][i],
    0,
    0,
    i * 0.09,
    r,
    r,
    0.12,
  );
}
for (let i = 0; i < 13; i++)
  mesh(
    portal,
    gem,
    "!#ffb0ac",
    sin(i * 2.42) * 0.92,
    cos(i * 2.42) * 0.92,
    0.19,
    0.05,
    0.12,
    0.08,
  ).rotation.z = -i * 2.42;
for (let i = 0; i < 3; i++) {
  mesh(
    ground.parent,
    cyl(8),
    [dark, brass, slate][i],
    14,
    0.14 + i * 0.21,
    2.4,
    1.23 - 0.14 * i,
    0.24,
  );
}
mesh(core, gem, 0x24e6ff, 0, 0, 0, 0.68, 1.26, 0.68);
hoop(core, light, 0, 0, 0, 0.95).rotation.x = 0.5;
for (let j = 0; j < 5; j++)
  mesh(
    core,
    gem,
    "!#75faff",
    sin((j * tau) / 5) * 0.9,
    -0.54,
    cos((j * tau) / 5) * 0.9,
    0.12,
    0.35,
    0.12,
  );

const roster = [
  ["Goro", "Quake slam", "#ff7349", 65, 4.3, 1.36, 36],
  ["Yuki", "Ice bloom", "#60eaff", 55, 4.25, 1.14, 18],
  ["Raijin", "Chain storm", "#ffce4a", 85, 4.6, 0.99, 22],
  ["Kage", "Rift dash", "#cb8aff", 95, 5.7, 1.54, 66],
];
roster.push(
  ["Enji", "Flame ring", "#ff6739", 70, 4.35, 1.4, 23],
  ["Nami", "Tidal push", "#41bcff", 60, 4.15, 1.46, 20],
  ["Mori", "Vine snare", "#a5ed71", 65, 4.3, 1.4, 18],
  ["Tetsu", "Shield bash", "#b8d9ff", 80, 3.9, 1.33, 27],
  ["Kazan", "Caldera", "#ff502b", 115, 4.55, 1.52, 42],
  ["Arashi", "Storm surge", "#84aaff", 125, 4.6, 1.29, 36],
  ["Fuyu", "Whiteout", "#b3fcff", 105, 4.5, 1.56, 32],
  ["Bara", "Briar wall", "#94df65", 125, 4, 1.47, 32],
  ["Yoru", "Execution", "#c575ff", 145, 5.4, 1.4, 55],
  ["Kiri", "Scald", "#ffd6bd", 110, 4.8, 1.33, 29],
  ["Hikari", "Polar arc", "#a3cbff", 135, 4.6, 1.35, 37],
  ["Gin", "Silver tide", "#bbcdfc", 120, 4.35, 1.33, 39],
  ["Kuro", "Ember wall", "#ff7977", 170, 4.45, 1.45, 53],
  ["Ame", "Storm bind", "#77f794", 175, 4.65, 1.46, 51],
  ["Akane", "Fire spread", "#ff9e33", 135, 4.5, 1.47, 41],
  ["Rei", "Frost guard", "#f3aaff", 185, 4.4, 1.68, 53],
  ["Rook", "Shield legion", "#ffcb65", 145, 4.96, 4.36, 47],
  ["Yuna", "Mirror cut", "#acb6ff", 135, 4.9, 1.36, 41],
  ["Ren", "Plasma lance", "#ff6891", 140, 5.3, 1.48, 47],
  ["Sol", "Twin orbit", "#ffc182", 230, 5.05, 1.82, 69],
);
const elements = [
  "Earth",
  "Ice",
  "Thunder",
  "Shadow",
  "Fire",
  "Water",
  "Grove",
  "Steel",
  "Magma",
  "Tempest",
  "Blizzard",
  "Thorns",
  "Eclipse",
  "Steam",
  "Aurora",
  "Quicksilver",
  "Obsidian",
  "Monsoon",
  "Wildfire",
  "Prism",
  "Legion",
  "Black Ice",
  "Plasma",
  "Equinox",
];
const recipes = [
  [0, 4],
  [2, 5],
  [1, 5],
  [6, 7],
  [2, 3],
  [4, 5],
  [1, 2],
  [5, 7],
  [8, 3],
  [9, 6],
  [6, 4],
  [14, 7],
  [0, 7],
  [1, 3],
  [4, 2],
  [14, 17],
];
const shields = [7, 11, 16, 19],
  guard = (k) => shields.includes(k);
const talents = [
  "Sends a ground shockwave from his pad. Chilled enemies take 65% extra damage.",
  "Ice spikes slow groups for 2.25 seconds.",
  "Lightning jumps between four foes.",
  "Dashes up close, throws shuriken at long range and mixes both in between. Both pierce armor.",
  "Palm jets ignite the ground. Flames burn for three seconds.",
  "A tidal wave pushes enemies back and drenches them. Thunder hits wet foes harder.",
  "Roots stop enemies in place. Kings break free sooner.",
  "Shield bash. Blocks 2 crystal damage each wave and protects nearby allies from roars.",
  "Lava erupts under enemies and burns through armor.",
  "Calls down lightning across a drenched area.",
  "Freezes enemies solid, then leaves them chilled.",
  "Grows a breakable thorn wall ahead of enemies. Blocks 3 crystal damage per wave.",
  "Dark lightning executes foes below 25% health, except kings.",
  "Scalding mist drenches enemies and strips armor for 4 seconds.",
  "Polar lightning chills a crowd and amplifies the next thunder strike.",
  "Liquid steel slices through armor and knocks enemies back.",
  "Raises a breakable obsidian wall and burns foes. Blocks 4 crystal damage per wave.",
  "Storm vines bind, drench and electrocute a wide area.",
  "Flames spread from each burning target to its neighbors.",
  "Crystal shield freezes and shocks foes. Blocks 5 crystal damage each wave.",
  "Splits into three sword fighters. They run onto the road, block creeps and trade blows before regrouping.",
  "Crossed ice blades chill up to three foes and ignore armor.",
  "A piercing plasma beam burns every creep along its path.",
  "Twin stars push enemies back, slow them and discharge arcs through the crowd.",
];
const known = new Set();
try {
  for (let k of JSON.parse(localStorage.getItem("sunfall.alchemy") || "[]"))
    if (Number.isInteger(k) && k >= 8 && k < roster.length) known.add(k);
} catch {}
const techniques = [
  [
    ["Fault strike", "base"],
    ["Rubble fan", "sweep"],
    ["Armor fracture", "crush"],
    ["Stagger", "return"],
    ["Seismic cascade", "slam"],
  ],
  [
    ["Ice bloom", "base"],
    ["Shard spray", "sweep"],
    ["Deep chill", "draw"],
    ["Frostbite", "thrust"],
    ["Glacial prison", "cross"],
  ],
  [
    ["Arc relay", "base"],
    ["Forked bolt", "cross"],
    ["Sky conductor", "command"],
    ["Neural shock", "salvo"],
    ["Thunderhead", "spread"],
  ],
  [
    ["Rift cut", "base"],
    ["Returning blade", "return"],
    ["Shadow twin", "cross"],
    ["Death mark", "cut"],
    ["Threefold eclipse", "whirl"],
  ],
  [
    ["Kindle", "base"],
    ["Firebrand", "thrust"],
    ["Flame jets", "salvo"],
    ["White heat", "draw"],
    ["Phoenix storm", "spread"],
  ],
  [
    ["Undertow", "base"],
    ["Foam crest", "lift"],
    ["Riptide", "whirl"],
    ["Waterlock", "draw"],
    ["Tsunami", "surge"],
  ],
  [
    ["Entangle", "base"],
    ["Thorn coils", "cross"],
    ["Sap drain", "draw"],
    ["Briar canopy", "spread"],
    ["Ancient grove", "lift"],
  ],
  [
    ["Shield bash", "base"],
    ["Ram", "thrust"],
    ["Breach", "cut"],
    ["Concussion", "crush"],
    ["Iron phalanx", "command"],
  ],
  [
    ["Lava vent", "base"],
    ["Cinders", "sweep"],
    ["Pyroclast", "lift"],
    ["Crust break", "crush"],
    ["Volcano", "slam"],
  ],
  [
    ["Storm surge", "base"],
    ["Rain curtain", "lift"],
    ["Cloud fork", "cross"],
    ["Static lock", "draw"],
    ["Cyclone", "whirl"],
  ],
  [
    ["Whiteout", "base"],
    ["Ice needles", "thrust"],
    ["Snow drift", "sweep"],
    ["Hail hammer", "crush"],
    ["Permafrost", "spread"],
  ],
  [
    ["Briar wall", "base"],
    ["Spine lash", "cut"],
    ["Toxic sap", "draw"],
    ["Thicket", "spread"],
    ["Thorn fortress", "command"],
  ],
  [
    ["Execution", "base"],
    ["Void cut", "cut"],
    ["Nightfall", "sweep"],
    ["Blackout", "draw"],
    ["Event horizon", "whirl"],
  ],
  [
    ["Scald", "base"],
    ["Hot vents", "lift"],
    ["Condensation", "spread"],
    ["Choke", "draw"],
    ["Pressure burst", "recoil"],
  ],
  [
    ["Polar arc", "base"],
    ["Sky ribbons", "sweep"],
    ["Refraction", "cross"],
    ["Cold snap", "crush"],
    ["Northern lights", "spread"],
  ],
  [
    ["Silver tide", "base"],
    ["Twin edge", "return"],
    ["Ricochet", "salvo"],
    ["Liquid snare", "draw"],
    ["Blade tempest", "cut"],
  ],
  [
    ["Ember wall", "base"],
    ["Lava armor", "brace"],
    ["Shatter", "cut"],
    ["Ash bind", "sweep"],
    ["Caldera fort", "command"],
  ],
  [
    ["Storm bind", "base"],
    ["Rain roots", "sweep"],
    ["Thunder vines", "command"],
    ["Overgrowth", "spread"],
    ["Cloud forest", "lift"],
  ],
  [
    ["Fire spread", "base"],
    ["Ignition", "thrust"],
    ["Fire seeds", "sweep"],
    ["Flashover", "recoil"],
    ["Crown fire", "lift"],
  ],
  [
    ["Frost guard", "base"],
    ["Splinter", "cut"],
    ["Light split", "cross"],
    ["Cryostasis", "draw"],
    ["Prism citadel", "command"],
  ],
  [
    ["Shield legion", "base"],
    ["Shield lock", "brace"],
    ["Fourth blade", "command"],
    ["Siege drill", "thrust"],
    ["Five banners", "spread"],
  ],
  [
    ["Mirror cut", "base"],
    ["Cold steel", "cut"],
    ["Fourth mirror", "cross"],
    ["Deep freeze", "crush"],
    ["Five reflections", "whirl"],
  ],
  [
    ["Plasma lance", "base"],
    ["Hot core", "draw"],
    ["Long shot", "thrust"],
    ["Arc lock", "cross"],
    ["Solar cannon", "recoil"],
  ],
  [
    ["Twin orbit", "base"],
    ["Lunar drag", "draw"],
    ["Solar reach", "spread"],
    ["Cracked shell", "crush"],
    ["Gravity well", "lift"],
  ],
];
const paths = techniques.map((row) => row.map(([name]) => name));
const traits = [
  [
    "Rock fragments widen the impact.",
    "Cracks expose armor for 3 seconds.",
    "The hammer briefly stuns the pack.",
    "Three additional fault lines erupt under distant enemies.",
  ],
  [
    "Ice splinters hit a wider group.",
    "Chill lasts an extra second.",
    "Already chilled enemies take 30% more damage.",
    "Crystal cages freeze every target solid.",
  ],
  [
    "A second arc forks out to a fifth foe.",
    "A bolt from above strikes the lead target again.",
    "Lightning briefly locks every target in place.",
    "Six targets conduct a storm with three sky strikes.",
  ],
  [
    "A reverse slash cuts the first target again.",
    "A shadow twin strikes a second enemy at once.",
    "Both blades mark enemies to expose armor.",
    "Three ninjas dash to separate targets. At long range, throw three shuriken instead.",
  ],
  [
    "Burns last an extra second.",
    "Fire jets ignite a wider area.",
    "Burning enemies take 30% bonus damage.",
    "Two distant targets ignite in towering fire plumes.",
  ],
  [
    "A second crest pushes enemies farther.",
    "The wave drenches a wider area.",
    "Trapped enemies briefly stop moving.",
    "A breaking wall of water drives the pack back.",
  ],
  [
    "Tightening thorns deal a second hit.",
    "Poisonous sap drains health over time.",
    "Longer vines catch a wider group.",
    "A grove erupts and holds the pack twice as long.",
  ],
  [
    "The shield drives enemies farther back.",
    "The bash breaks armor.",
    "Impact briefly stuns enemies.",
    "Two shield echoes bash the flanks.",
  ],
  [
    "Cinders burn for four seconds.",
    "Molten rock showers a wider area.",
    "The eruption exposes armor.",
    "Two extra vents burst beneath distant targets.",
  ],
  [
    "Rain leaves foes wet for longer.",
    "A second bolt strikes from the clouds.",
    "Electricity stuns soaked foes.",
    "A vortex lifts the pack and calls down three bolts.",
  ],
  [
    "Splinters strike frozen foes twice.",
    "Wind spreads the freeze farther.",
    "Heavy hail extends the freeze.",
    "Ice tombs lock the pack for 1.6 seconds.",
  ],
  [
    "Thorns add a piercing second hit.",
    "Sap poisons enemies struck by thorns.",
    "Spreading brambles reach more enemies.",
    "Five hits break the barricade. Heavy enemies hit harder.",
  ],
  [
    "Execute below 30% health.",
    "Dark energy spreads farther.",
    "Shadows silence movement briefly.",
    "Execute non-kings below 45% and tear armor.",
  ],
  [
    "Superheated vapor leaves a burn.",
    "Mist drenches a larger area.",
    "Thick fog slows enemies.",
    "Exploding vents throw the pack back.",
  ],
  [
    "Light lingers as an extra second of chill.",
    "A refracted ray strikes twice.",
    "Polar light freezes the pack.",
    "Three beams converge in a freezing aurora.",
  ],
  [
    "A returning blade hits twice.",
    "Liquid shards spread farther.",
    "Metal binds the pack.",
    "Five spinning blades fling enemies backward.",
  ],
  [
    "Flames linger an extra second.",
    "Obsidian fragments expose armor.",
    "Ash slows the pack.",
    "Fire erupts under two extra enemies. The wall takes five regular hits.",
  ],
  [
    "Wet roots hold longer.",
    "Charged roots conduct another strike.",
    "The grove spreads wider.",
    "Three lightning strikes hit an expanded forest.",
  ],
  [
    "Fire burns an extra second.",
    "Seeds spread fire beyond the blast.",
    "Burning foes take 30% bonus damage.",
    "Fire leaps to two distant enemies.",
  ],
  [
    "Ice splinters strike twice.",
    "A second ray of lightning hits the pack.",
    "Crystal wards freeze enemies longer.",
    "Three refracted beams lock enemies in ice.",
  ],
  [
    "Each sword strike holds its target longer.",
    "A fourth warrior joins the charge.",
    "Warriors survive an extra hit and break armor.",
    "Rook divides into five independent fighters.",
  ],
  [
    "Chilled targets take 42% more damage.",
    "A fourth blade reaches a wider group.",
    "The blades briefly freeze their targets.",
    "Five mirrors cut five enemies at once.",
  ],
  [
    "The beam burns for three seconds.",
    "The lance extends beyond normal range.",
    "Hitting a burning foe stuns it.",
    "A much wider beam sweeps the lane.",
  ],
  [
    "The slow lasts twice as long.",
    "The orbit reaches farther.",
    "Stellar arcs expose armor.",
    "Doubles the knockback against ordinary enemies.",
  ],
];
const clamp = (x) => Math.min(1, Math.max(0, x));
let demo = null,
  stage = null,
  fxParent = scene;
function discard(g) {
  if (g.userData.lift) {
    g.userData.lift.position.y = 0;
    g.userData.lift.rotation.y = 0;
  }
  g.traverse((o) => {
    if (o.userData.tempGeo) o.geometry.dispose();
    if (o.userData.tempMat) o.material.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  g.removeFromParent();
}
function advanceFX(dt) {
  for (let f of [...effects]) {
    f.age += dt;
    f.fn(f.g, clamp(f.age / f.duration));
    if (f.age >= f.duration) discard(f.g);
  }
  effects = effects.filter((f) => f.age < f.duration);
}
function transient(parent, geometry, material, own = true) {
  let o = new T.Mesh(geometry, material);
  o.userData.tempGeo = own;
  o.userData.tempMat = true;
  parent.add(o);
  return o;
}
function particles(p, count, time, geometry, color, update, lit = false) {
  const temp = new T.Object3D(),
    mat = lit
      ? new T.MeshStandardMaterial({ color, roughness: 0.57 })
      : new T.MeshBasicMaterial({ color });
  let batch = new T.InstancedMesh(geometry, mat, count);
  batch.userData.tempMat = true;
  batch.frustumCulled = false;
  let g = cast(p, time, (o, t) => {
    for (let i = 0; i < count; i++) {
      temp.position.set(0, 0, 0);
      temp.rotation.set(0, 0, 0);
      temp.scale.setScalar(1);
      update(temp, i, t);
      temp.updateMatrix();
      batch.setMatrixAt(i, temp.matrix);
    }
    batch.instanceMatrix.needsUpdate = true;
  });
  g.add(batch);
  batch.visible = true;
  effects.at(-1).fn(g, 0);
  return batch;
}
function puff(p, color, size, time = 0.5, add = true) {
  let g = cast(p, time, (g, t) => {
    let s = g.children[0];
    s.material.opacity = (1 - t) ** 2;
    s.scale.setScalar(size * (0.35 + t));
  });
  let s = new T.Sprite(
    new T.SpriteMaterial({
      map: mist,
      color,
      transparent: true,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    }),
  );
  s.userData.tempMat = true;
  s.scale.setScalar(size * 0.2);
  g.add(s);
}
const mist = (() => {
  let c = document.createElement("canvas");
  c.width = c.height = 96;
  let x = c.getContext("2d"),
    g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (let j = 0; j < 6; j++)
    g.addColorStop(j / 5, "rgba(255,255,255," + (1 - j / 5) ** 2 + ")");
  x.fillStyle = g;
  x.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(c);
})();
function lights(s) {
  return Array.from({ length: 3 }, () => {
    let o = new T.PointLight(0xffffff, 0, 6, 1.55);
    s.add(o);
    return o;
  });
}
const fieldLights = lights(scene);
function flash(p, color, power, time = 0.32) {
  let arr = stage ? stage.lights : fieldLights,
    l = arr.reduce((a, b) => (a.intensity < b.intensity ? a : b));
  let id = (l.userData.token = Symbol());
  l.color.set(color);
  l.position.copy(lift(p, 0.92));
  l.intensity = power;
  cast(p, time, (_, t) => {
    if (l.userData.token === id) l.intensity = power * (1 - t) ** 2;
  });
}
let noiseBuffer;
function rumble(freq, len, vol) {
  if (!audio || muted) return;
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    let a = noiseBuffer.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  let src = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    gain = audio.createGain(),
    now = audio.currentTime;
  src.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(freq, now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(55, freq * 0.08),
    now + len,
  );
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + len);
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start(now, Math.random() * 0.34);
  src.stop(now + len);
}
// Camera-facing branching discharge with a narrow core and a falloff on both sides.
function lightning(a, b, color = 0x598aff, width = 1, delay = 0) {
  let start = a.clone(),
    end = b.clone().sub(a),
    dist = end.length();
  if (dist < 0.05) return;
  let pos = [],
    attrs = [],
    index = [],
    side = [],
    seeds = [];
  function line(from, to, w, level) {
    let points = [from, to],
      scale = from.distanceTo(to) * 0.135;
    for (let n = 0; n < (level ? 4 : 5); n++) {
      let next = [from];
      for (let j = 1; j < points.length; j++) {
        let v = points[j - 1].clone().lerp(points[j], 0.5);
        v.add(V(rnd(2) - 1, rnd(2) - 1, rnd(2) - 1).multiplyScalar(scale));
        next.push(v, points[j]);
      }
      points = next;
      scale *= 0.59;
    }
    let first = pos.length / 3;
    points.forEach((v, i) => {
      let tangent = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize();
      let seed = rnd(6);
      for (let sign of [-1, 1]) {
        pos.push(...v.toArray());
        attrs.push(...tangent.toArray());
        side.push(sign * w * (level ? 1 - i / points.length : 0.97));
        seeds.push(seed);
      }
      if (i) {
        let q = first + i * 2;
        index.push(q - 2, q - 1, q, q, q - 1, q + 1);
      }
    });
    if (level < 2)
      for (let j = 0; j < (level ? 1 : 5); j++) {
        let v = points[2 + Math.floor(rnd(points.length - 5))],
          d = to.clone().sub(from);
        let tip = v
          .clone()
          .addScaledVector(d, 0.14 + rnd(0.27))
          .add(
            V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(
              d.length() * 0.5,
            ),
          );
        line(v, tip, w * 0.47, level + 1);
      }
  }
  line(V(), end, width, 0);
  let geo = new T.BufferGeometry();
  for (let [name, data, n] of [
    ["position", pos, 3],
    ["dir", attrs, 3],
    ["wing", side, 1],
    ["seed", seeds, 1],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, n));
  geo.setIndex(index);
  let mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { t: { value: 0 }, col: { value: new T.Color(color) } },
    vertexShader: `attribute vec3 dir;attribute float wing,seed;uniform float t;varying float x;varying float strength;
void main(){vec4 v=modelViewMatrix*vec4(position,1.);vec3 d=mat3(modelViewMatrix)*dir;vec2 side=normalize(vec2(-d.y,d.x)+vec2(.0001));v.xy+=side*(wing*.26+.038*sin(seed+floor(t*10.)));gl_Position=projectionMatrix*v;x=sign(wing);strength=min(1.,abs(wing)*2.8);}`,
    fragmentShader: `uniform vec3 col;uniform float t;varying float x;varying float strength;
void main(){float a=abs(x);float f=(1.-smoothstep(.35,1.,t))*(.65+.35*cos(18.*t));vec3 c=col*(1.65*exp(-a*4.)+.35*exp(-a*2.))+vec3(1.5)*exp(-a*20.);gl_FragColor=vec4(c,(1.-a)*strength*f);}`,
  });
  let g = cast(start, 0.45 + delay, (o, x) => {
    let u = (x * (0.45 + delay) - delay) / 0.45;
    o.visible = u >= 0;
    mat.uniforms.t.value = u;
  });
  g.visible = !delay;
  transient(g, geo, mat).frustumCulled = false;
}
function sky(p, j = 0, color = 0x859fff) {
  let dest = lift(p, 0.48);
  lightning(
    lift(p, 7).add(V(j % 2 ? -1.3 : 1.22, 0, -0.54)),
    dest,
    color,
    1.6,
    j * 0.062,
  );
  flash(p, color, 17);
  puff(dest, color, 3.2, 0.51);
  particles(p, 23, 0.48, gem, color, (o, i, x) => {
    o.position.set(
      sin(i * 8) * x * 1.7,
      sin(x * PI) * (0.28 + (i % 7) * 0.17),
      cos(i * 8) * x * 1.7,
    );
    o.scale.set(0.023, 0.13 * (1 - x), 0.023);
    o.rotation.z = i + x;
  });
}
function thunder() {
  rumble(5400, 0.195, 0.19);
  rumble(380, 1.52, 0.49);
  tone(83, 26, 0.71, "triangle", 0.122);
}
function stem(parent, points, r, c) {
  let curve = new T.CatmullRomCurve3(points),
    geo = new T.TubeGeometry(curve, 34, r, 6, false);
  let vine = new T.Mesh(
    geo,
    (mats[c] ??= new T.MeshStandardMaterial({ color: c, roughness: 0.77 })),
  );
  parent.add(vine);
  vine.userData.tempGeo = true;
  geo.setDrawRange(0, 0);
  return vine;
}
function twister(p, r) {
  let g = cast(p, 1.28, (g, x) => {
    g.rotation.y = x * 14;
    g.scale.y = Math.max(0.001, Math.min(1, x * 5, (1 - x) * 4));
    for (let s of g.children)
      s.geometry.setDrawRange(0, Math.floor(34 * clamp(x * 5)) * 36);
  });
  for (let j = 0; j < 5; j++) {
    let pts = [];
    for (let n = 0; n <= 40; n++) {
      let u = n / 40,
        a = u * 9 + (j * tau) / 5,
        d = r * (0.24 + 0.69 * u);
      pts.push(V(cos(a) * d, u * 3.8, sin(a) * d));
    }
    let s = stem(g, pts, 0.038 + j * 0.005, 0x9cdeff);
    s.material = new T.MeshBasicMaterial({
      color: 0x97ddff,
      transparent: true,
      opacity: 0.41,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    s.userData.tempMat = true;
  }
  particles(
    p,
    46,
    1.25,
    rock,
    0x718697,
    (o, i, x) => {
      let a = i * 2.39 + x * 13,
        d = r * (0.34 + 0.49 * x);
      o.position.set(cos(a) * d, x * 3.66, sin(a) * d);
      o.rotation.set(a, x * i, 0);
      o.scale.setScalar(0.066 * sin(x * PI));
    },
    true,
  );
}
function liftFoe(m) {
  let obj = m.o.children[0],
    g = cast(m.o.position, 1.08, (_, x) => {
      obj.position.y = sin(PI * x) * 1.12;
      obj.rotation.y = tau * x;
    });
  g.userData.lift = obj;
}
function fanBlades(p, r, lv) {
  particles(
    p,
    lv === 5 ? 5 : lv >= 2 ? 2 : 1,
    0.86,
    gem,
    0xb8d2f9,
    (o, i, x) => {
      let a = x * 11 + (i * tau) / (lv === 5 ? 5 : 2),
        d = r * sin(PI * x);
      o.position.set(sin(a) * d, 0.6 + 0.42 * cos(a), cos(a) * d);
      o.scale.set(0.083, 0.097, 0.73);
      o.rotation.set(0.23, -a, 0);
    },
    true,
  );
}
function rankFx(t) {
  let p = t.o.position;
  particles(p, 23, 0.93, gem, roster[t.k][2], (o, i, x) => {
    let a = i * 2.41 + x * 4,
      d = 0.69 + 0.16 * sin(i);
    o.position.set(cos(a) * d, x * (2.7 + (i % 4) * 0.26), sin(a) * d);
    o.scale.set(0.026, 0.17, 0.026).multiplyScalar(sin(x * PI));
  });
  flash(p, roster[t.k][2], 6, 0.74);
}
const leafShape = (() => {
  let g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        0, -1, 0, -0.78, -0.52, 0, -1, 0.07, -0.17, -0.64, 0.54, -0.22, 0, 1,
        -0.34, 0.64, 0.54, -0.22, 1, 0.07, -0.17, 0.78, -0.52, 0, 0, 0.04, 0.24,
      ],
      3,
    ),
  );
  let ids = [];
  for (let i = 0; i < 8; i++) ids.push(i, (i + 1) % 8, 8);
  g.setIndex(ids);
  g.computeVertexNormals();
  return g;
})();

function bind(p, k, lv, time) {
  let twist = rnd(tau),
    height = (lv === 5 ? 1.82 : 1.31) * (0.74 + rnd(0.53)),
    turns = 4.74 + rnd(3.28);
  let stems = [],
    leaves = [];
  let g = cast(p, time + 0.31, (g, x) => {
    let f = clamp(x * 4.8),
      w = clamp((1 - x) * 5.2);
    for (let s of stems) s.geometry.setDrawRange(0, Math.floor(f * 34) * 36);
    for (let [leaf, u, r] of leaves)
      leaf.scale
        .copy(r)
        .multiplyScalar(0.001 + clamp((f - u) * (u > 0.95 ? 26 : 6)));
    g.scale.y = 0.001 + w;
    g.rotation.y = 0.14 * sin(x * 5);
  });
  for (let j = 0; j < (lv >= 4 ? 3 : 2); j++) {
    let points = [],
      a = j * 2.53 + twist;
    for (let i = 0; i <= 24; i++) {
      let v = i / 24,
        b = a + v * (k === 11 ? 4 : turns),
        r =
          0.47 +
          0.81 * (1 - v) ** 9 +
          0.16 * sin(10 * v + a) +
          0.093 * sin(v * 17 + twist);
      let q = V(cos(b) * r, 0.03 + v * height + 0.12 * sin(b * 2), sin(b) * r);
      points.push(q);
      if (i % 4 === 0 && i) {
        let leaf = mesh(
          g,
          leafShape,
          pick([0x367335, 0x65a438, 0xa4c340, 0x46852c]),
          q.x,
          q.y,
          q.z,
          0.118,
          0.28 + rnd(0.12),
          0.117,
        );
        leaf.material.side = T.DoubleSide;
        leaf.quaternion.setFromUnitVectors(
          V(0, 1, 0),
          V(cos(b), 0.39 + rnd(0.72), sin(b)).normalize(),
        );
        leaves.push([leaf, v * 0.85, leaf.scale.clone()]);
        leaf.scale.setScalar(0);
        if (k === 11 || lv > 1) {
          let thorn = cone(
            g,
            k === 11 ? 0xff9350 : 0xccde81,
            q.x,
            q.y,
            q.z,
            0.079,
            0.34,
          );
          thorn.rotation.z = b;
          leaves.push([thorn, v * 0.83, thorn.scale.clone()]);
          thorn.scale.setScalar(0);
        }
      }
    }
    stems.push(
      stem(g, points, j === 0 ? 0.073 : 0.049, j === 0 ? 0x304f21 : 0x518131),
    );
    if (lv === 5 && j === 0) {
      let tip = points.at(-1);
      for (let n = 0; n < 5; n++) {
        let petal = mesh(
          g,
          ball,
          k === 17 ? 0x9fffee : 0xffbb56,
          tip.x + 0.127 * sin((n * tau) / 5),
          tip.y,
          tip.z + 0.127 * cos((n * tau) / 5),
          0.108,
          0.16,
          0.089,
        );
        leaves.push([petal, 0.96, petal.scale.clone()]);
        petal.scale.setScalar(0);
      }
    }
  }
}

function fireball(p, r, lv) {
  flash(p, 0xff6d22, 10, 0.83);
  puff(lift(p, 0.7), 0xff6717, r * 3, 0.86);
  for (let j = 0; j < 2; j++)
    particles(p, j ? 28 : 19, 0.94, gem, j ? 0xffd652 : 0xff4612, (o, i, x) => {
      let f = clamp((x - (i % 6) * 0.042) * 1.39),
        h = sin(PI * f),
        a = i * 2.4 + f;
      let d = r * (j ? 0.74 : 0.58) * (0.2 + (i % 9) / 10) * (1 - f * 0.46);
      o.position.set(sin(a) * d, 0.12 + f * (j ? 2.62 : 1.79), cos(a) * d);
      o.scale
        .set(j ? 0.026 : 0.22, j ? 0.119 : 0.76, j ? 0.026 : 0.21)
        .multiplyScalar(h);
      o.rotation.z = 0.4 * sin(i + 5 * f);
    });
  rumble(1670, 0.65, 0.16);
}
function shards(p, r, lv) {
  particles(
    p,
    7 + lv * 2,
    1.09,
    gem,
    0x88eaff,
    (o, i, t) => {
      let f = clamp((t - i * 0.012) * 7) * clamp((1 - t) * 4),
        a = i * 2.4;
      let d = r * (0.28 + (i % 5) * 0.154);
      o.position.set(cos(a) * d, 0.54 * f, sin(a) * d);
      o.scale.set(0.136, f * (0.8 + (i % 6) * 0.154), 0.169);
      o.rotation.z = -0.46 * cos(a);
      o.rotation.x = 0.46 * sin(a);
    },
    true,
  );
  puff(lift(p, 0.72), 0x67ebff, 3.3, 0.81);
  flash(p, 0x68eaff, 5);
  tone(962, 1870, 0.52);
  rumble(7200, 0.27, 0.07);
}
function fracture(p, r, k) {
  for (let j = 0; j < 6; j++) {
    let a = j * 1.048 + rnd(0.4),
      points = [V(0, 0.082, 0)];
    for (let n = 1; n <= 8; n++)
      points.push(
        V(
          (sin(a) * n * r) / 8 + rnd(0.23),
          0.085,
          (cos(a) * n * r) / 8 + rnd(0.23),
        ),
      );
    let g = cast(p, 0.82, (g, x) =>
      g.children[0].geometry.setDrawRange(
        0,
        Math.floor(34 * Math.min(1, x * 5, (1 - x) * 3)) * 36,
      ),
    );
    stem(g, points, 0.032, k === 8 ? 0xff5b0d : 0x513729);
  }
  particles(
    p,
    22,
    0.78,
    rock,
    k === 8 ? 0x632314 : 0x76654f,
    (o, i, x) => {
      let a = i * 2.41,
        d = (0.25 + 0.73 * x) * r,
        h = 4 * x * (1 - x);
      o.position.set(sin(a) * d, h * (0.34 + (i % 5) * 0.27), cos(a) * d);
      o.rotation.set(i + x * 7, i * x, x * 5);
      o.scale.setScalar((0.046 + 0.048 * (i % 5)) * h);
    },
    true,
  );
  puff(lift(p, 0.42), 0xc6a885, 4.5, 0.93, false);
  rumble(460, 0.96, 0.49);
  tone(109, 26, 0.46, "triangle", 0.25);
  shake = 0.092;
}
function sweep(p, color, angle, delay = 0) {
  let mat = new T.MeshBasicMaterial({
    color,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
  });
  let g = cast(p, 0.42 + delay, (g, x) => {
    let u = clamp((x * (0.42 + delay) - delay) / 0.42);
    g.rotation.y = angle + u * 4.4;
    g.scale.setScalar(0.38 + u);
    mat.opacity = Math.min(1, u * 13) * (1 - u);
  });
  let o = transient(g, new T.RingGeometry(1.06, 1.175, 32, 1, 0, 3.84), mat);
  o.position.y = 0.68;
  o.rotation.x = 1.07 + 0.24 * sin(angle);
  rumble(3650, 0.25, 0.093);
}
function water(p, k, r, lv, from) {
  let a = Math.atan2(p.x - from.x, p.z - from.z);
  particles(p, 53, 1.06, gem, k === 15 ? 0xcfe5fa : 0x60cfee, (o, i, t) => {
    let f = (i % 13) / 12 - 0.5,
      v = t * 3.5 - 1.45,
      h = sin(PI * t);
    o.position.set(
      sin(a) * v + cos(a) * f * r * 2,
      h * (0.39 + (i % 4) * 0.37),
      cos(a) * v - sin(a) * f * r * 2,
    );
    o.scale.set(0.081, 0.23 * (1 + (i % 4)) * h, 0.074);
    o.rotation.set(a + 2 * t, i, t * 3);
  });
  for (let n = 0; n < (lv > 1 ? 2 : 1); n++) {
    let g = cast(p, 0.77 + n * 0.12, (o, x) => {
      o.rotation.y = a;
      o.position
        .copy(p)
        .addScaledVector(V(sin(a), 0, cos(a)), (x - 0.52) * 3 - n * 0.43);
      o.scale.y = Math.max(0.001, sin(x * PI)) * (lv === 5 ? 1.7 : 1);
    });
    let mat = new T.MeshStandardMaterial({
      color: k === 15 ? 0x99aabe : 0x36bbef,
      metalness: k === 15 ? 0.92 : 0.24,
      roughness: 0.12,
      transparent: true,
      opacity: 0.65,
      side: T.DoubleSide,
      envMap: env,
    });
    let o = transient(
      g,
      new T.CylinderGeometry(0.73, 0.73, r * 1.88, 24, 1, true, 0, PI * 0.81),
      mat,
    );
    o.rotation.z = PI / 2;
    o.position.y = 0.72;
  }
  rumble(1830, 1.17, 0.21);
}
function barrier(p, k, r, from) {
  let g = cast(p, 0.87, (o, x) => {
    o.scale.y = Math.max(0.001, clamp(x * 7) * clamp((1 - x) * 3));
  });
  g.rotation.y = Math.atan2(p.x - from.x, p.z - from.z);
  for (let j = -2; j <= 2; j++) {
    let part = group(g, r * sin(j * 0.46), 0.76, r * (cos(j * 0.46) - 0.7));
    part.rotation.y = j * 0.46;
    let o = mesh(part, cyl(6), paint[k], 0, 0, 0, r * 0.273, 0.113, r * 0.399);
    o.rotation.x = PI / 2;
    bar(part, "!" + roster[k][2], [0, -0.43, 0.081], [0, 0.43, 0.081], 0.031);
  }
  tone(289, 81, 0.39, "triangle", 0.14);
  rumble(1160, 0.31, 0.19);
}
function weather(p, k, r, lv) {
  let snow = k === 10;
  particles(p, 74, 1.14, gem, snow ? 0xbdfbff : 0x73cfff, (o, i, x) => {
    let a = i * 2.4 + x * (snow || lv === 5 ? 4 : 0.41),
      d = ((i % 16) / 16) * r;
    o.position.set(
      sin(a) * d,
      4 * (1 - ((x * 1.85 + i * 0.272) % 1)),
      cos(a) * d,
    );
    o.scale.set(0.019, snow ? 0.051 : 0.184, 0.019);
    o.rotation.z = snow ? i * x : 0.139;
  });
  rumble(2480, 1.12, 0.085);
}
function extras(primary, from, r, count) {
  return mobs
    .filter(
      (m) =>
        m.hp > 0 && !primary.includes(m) && m.o.position.distanceTo(from) < r,
    )
    .slice(0, count);
}
function stop(m, time) {
  m.root = Math.max(m.root, time * (m.k === 5 ? 0.29 : 1));
}
function targetsFor(t, i) {
  let start = t.origin || pads[i],
    list = mobs.filter(
      (m) => m.hp > 0 && m.o.position.distanceTo(start) <= radius(t) + 0.24,
    );
  return list
    .sort((a, b) => a.o.position.distanceTo(t.p) - b.o.position.distanceTo(t.p))
    .slice(0, t.lv === 5 ? 3 : t.lv >= 3 ? 2 : 1);
}
function palm(t, j) {
  const elbow = t.o.children[0].children[j].children[1];
  return elbow.localToWorld(V(0, -0.54, 0.08));
}
function ignite(t) {
  const jets = t.lv < 3 ? 1 : 2;
  for (let j = 0; j < jets; j++) {
    const start = palm(t, j),
      current = start.clone(),
      end = lift(t.p, 0.52).add(V(0, 0, t.lv === 3 ? (j ? -0.65 : 0.65) : 0)),
      dir = end.clone().sub(start).normalize();
    for (let layer = 0; layer < 2; layer++) {
      const jet = particles(
        start,
        36,
        0.43,
        gem,
        t.lv === 4
          ? layer
            ? 0xffffff
            : 0x99dfff
          : layer
            ? 0xffed86
            : 0xff5314,
        (o, n, x) => {
          const f = clamp(x * 2.38 - (n % 12) * 0.128);
          const spread = (layer ? 0.066 : 0.14) * (0.35 + f * 1.7);
          if (!n) current.copy(palm(t, j));
          o.position.copy(current).lerp(end, f).sub(start);
          o.position.x += sin(n * 2.4 + x * 13) * spread;
          o.position.y += sin(f * PI) * 0.31 + cos(n * 2.4 + x * 11) * spread;
          o.position.z += sin(n * 4.7) * spread;
          o.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
          o.scale.set(spread, 0.51, spread).multiplyScalar(sin(f * PI) ** 0.48);
        },
      );
      jet.material.transparent = true;
      jet.material.depthWrite = false;
      jet.material.opacity = layer ? 0.59 : 0.38;
      jet.material.blending = T.AdditiveBlending;
    }
    flash(start, 0xff7624, 4, 0.29);
  }
}
function groundStrike(t, i) {
  const from = t.origin || pads[i],
    delta = t.p.clone().sub(from),
    dir = delta.clone().normalize();
  const start = from.clone().addScaledVector(dir, 0.82);
  burst(start, t.k === 8 ? "!#ff9624" : 0xb28152, 12, 0.63);
  particles(
    start,
    36,
    0.36,
    gem,
    t.k === 8 ? 0xfa631f : 0x8d6448,
    (o, n, x) => {
      const f = n / 36,
        u = clamp((x - f * 0.49) * 2);
      o.position.copy(delta).addScaledVector(dir, -0.82).multiplyScalar(f);
      o.position.x += dir.z * sin(n * 2.4) * 0.29;
      o.position.z -= dir.x * sin(n * 2.4) * 0.29;
      o.position.y += 0.55 * sin(u * PI);
      o.rotation.z = n + x * 6;
      o.scale.set(0.105, 0.28, 0.105).multiplyScalar(sin(u * PI));
    },
    true,
  );
}
// Each attack pairs a release gesture with an impact. The original hero
// stance and equipment remain underneath the gesture.
const technique = (t) => techniques[t.k][t.lv - 1];
function releasePose(t, elapsed, draw, hit) {
  const [body, l, r] = t.o.children,
    [a, b, , head] = body.children;
  const first = a.children[1],
    second = b.children[1];
  const follow = sin(PI * clamp((elapsed - 0.28) / 0.46));
  const load = draw + hit,
    swing = hit - draw,
    flick = sin(tau * clamp((elapsed - 0.18) / 0.54));
  const split = (amount) => {
    a.rotation.z += amount;
    b.rotation.z -= amount;
  };
  const dip = (amount) => {
    body.position.y -= 0.18 * amount;
    l.rotation.x -= 0.56 * amount;
    l.children[1].rotation.x += 0.81 * amount;
    body.rotation.x += 0.31 * amount;
  };
  const liftArms = (amount) => {
    a.rotation.x -= amount;
    b.rotation.x -= amount;
  };
  switch (technique(t)[1]) {
    case "sweep":
      body.rotation.y += 1.03 * swing;
      b.rotation.z -= 0.95 * load;
      a.rotation.z += 0.8 * draw;
      break;
    case "cross":
      split(-0.81 * draw + 0.99 * hit);
      first.rotation.x -= 0.8 * draw;
      second.rotation.x -= 0.8 * draw;
      body.rotation.x -= 0.32 * load;
      break;
    case "crush":
      dip(0.86 * hit);
      b.rotation.x -= 1.53 * draw;
      b.rotation.z += 0.86 * hit;
      head.rotation.x -= 0.38 * hit;
      break;
    case "return":
      body.rotation.y += 0.84 * flick;
      b.rotation.x -= 1.6 * follow;
      b.rotation.z += 1.14 * follow;
      a.rotation.z += 0.71 * follow;
      break;
    case "lift":
      dip(draw);
      liftArms(1.12 * hit);
      body.rotation.x -= 0.36 * hit;
      head.rotation.x -= 0.47 * hit;
      break;
    case "draw":
      split(0.94 * draw - 0.57 * hit);
      first.rotation.x -= 0.93 * hit;
      second.rotation.x -= 0.93 * hit;
      body.rotation.x -= 0.46 * hit;
      break;
    case "spread":
      split(1.21 * hit);
      liftArms(0.61 * draw);
      body.rotation.y += 0.37 * flick;
      break;
    case "thrust":
      dip(draw);
      a.rotation.x -= 0.67 * hit;
      b.rotation.x += 0.81 * hit;
      body.rotation.y -= 0.77 * swing;
      break;
    case "brace":
      dip(load);
      first.rotation.x -= 0.92 * draw;
      b.rotation.z += 0.66 * hit;
      b.rotation.x -= 0.65 * hit;
      break;
    case "salvo":
      a.rotation.x += 0.81 * flick;
      b.rotation.x -= 0.81 * flick;
      body.rotation.y += 0.69 * flick;
      break;
    case "command":
      b.rotation.x -= 2.11 * draw + 1.31 * hit;
      b.rotation.z += 0.79 * draw;
      body.rotation.y += 0.68 * hit;
      break;
    case "cut":
      a.rotation.z += 1.21 * draw - 0.96 * hit;
      b.rotation.z -= 1.1 * draw;
      body.rotation.y -= 0.85 * swing;
      break;
    case "surge":
      dip(draw);
      split(0.95 * draw);
      body.rotation.x += 0.32 * hit - 0.4 * draw;
      b.rotation.x -= 1.37 * hit;
      break;
    case "recoil":
      dip(0.68 * draw);
      split(0.94 * follow);
      body.rotation.x -= 0.62 * follow;
      head.rotation.x += 0.36 * follow;
      break;
    case "whirl":
      t.o.rotation.y += tau * clamp(elapsed / 0.63);
      split(0.65 * load);
      break;
    case "slam":
      // Second pulse through the planted hammer.
      b.rotation.x -= 1.38 * load;
      first.rotation.x -= 0.65 * follow;
      body.rotation.y += 0.53 * flick;
      dip(0.66 * draw);
      break;
  }
  if (t.rangeBand === "close") {
    dip(0.48 * load);
    first.rotation.x -= 0.48 * draw;
    b.rotation.z -= 0.42 * hit;
  } else if (t.rangeBand === "far") {
    body.rotation.x -= 0.38 * draw;
    head.rotation.x -= 0.21 * load;
    b.rotation.x -= 0.86 * draw;
    a.rotation.z += 0.46 * draw;
  }
}

// Lock the range when the hero commits. A moving creep cannot switch
// the attack halfway through the windup.
function rangeAttack(t, i, distance) {
  const ratio = distance / radius(t);
  t.rangeBand = ratio < 0.56 ? "close" : ratio > 0.81 ? "far" : "mid";
  if (t.k === 3 || t.k === 20 || t.rangeBand === "mid") return;
  const p = t.p,
    from = t.origin || pads[i],
    dir = p.clone().sub(from);
  const color = roster[t.k][2],
    angle = Math.atan2(dir.x, dir.z);
  const ground = [0, 6, 8, 11, 16, 17].includes(t.k);
  const blade = [12, 15, 21].includes(t.k);
  if (t.rangeBand === "close") {
    if (blade || guard(t.k)) sweep(p, color, angle);
    else if ([2, 9, 14, 22].includes(t.k)) {
      for (const side of [-1, 1])
        lightning(
          lift(from, 1.8),
          lift(p, 0.62).add(V(side * 0.77, 0, 0)),
          color,
          0.81,
        );
    } else if (ground) fracture(p, 1, t.k);
    else {
      const start = lift(from, 1.65);
      particles(start, 24, 0.36, gem, color, (o, j, x) => {
        const f = clamp((x - 0.23) * 1.55),
          a = angle + ((j % 12) / 11 - 0.5) * 1.44;
        const d = dir.length() * f;
        o.position.set(
          sin(a) * d,
          -0.91 * f + 0.21 * sin(j * 3) * f,
          cos(a) * d,
        );
        o.rotation.set(0.35, a, 0);
        o.scale.set(0.066, 0.084, 0.51).multiplyScalar(sin(PI * f));
      });
    }
    return;
  }
  if ([2, 9, 14, 22].includes(t.k)) {
    lightning(lift(from, 2.27), lift(p, 3.9), color, 1.19);
    lightning(lift(p, 3.9), lift(p, 0.39), color, 1.19, 0.12);
    return;
  }
  if ([5, 13, 23].includes(t.k)) {
    particles(from, 30, 0.46, ball, color, (o, j, x) => {
      const f = clamp(x * 1.72 - (j % 10) * 0.069),
        a = tau * f + ((j % 3) * tau) / 3;
      o.position.copy(dir).multiplyScalar(f);
      o.position.y += 1.51 - 0.91 * f + 0.61 * sin(a);
      o.position.x += 0.61 * cos(a) * cos(angle);
      o.position.z -= 0.61 * cos(a) * sin(angle);
      o.scale.setScalar(0.22 * sin(PI * f));
    });
    return;
  }
  // Ground attacks travel along the lane. Thrown weapons arc above it.
  if (ground) {
    particles(
      from,
      20,
      0.52,
      rock,
      t.k === 6 || t.k === 11 || t.k === 17 ? 0x63994f : 0x995331,
      (o, j, x) => {
        const u = j / 20,
          h = sin(PI * clamp((x - 0.46 * u) * 2));
        o.position.copy(dir).multiplyScalar(u);
        o.position.y += 0.44 * h;
        o.rotation.set(j, angle, x * 4);
        o.scale.set(0.21, 0.56, 0.19).multiplyScalar(h);
      },
      true,
    );
  } else {
    const start = lift(from, 2.14);
    const g = cast(start, 0.29, (g, x) => {
      const u = clamp((x - 0.13) / 0.87);
      g.position.lerpVectors(start, p, u);
      g.position.y += 1.18 * sin(u * PI) + 0.71 * u;
      g.rotation.set(
        1.21 * (u - 0.5),
        angle,
        blade || guard(t.k) ? x * tau * 2 : 0,
      );
      g.scale.setScalar(clamp(x * 6));
    });
    if (guard(t.k)) {
      mesh(g, cyl(8), paint[t.k], 0, 0, 0, 0.58, 0.11, 0.58).rotation.x =
        PI / 2;
      hoop(g, "!" + color, 0, 0, 0.07, 0.48, 0.047).rotation.x = 0;
    } else if (blade) {
      for (const s of [-1, 1])
        bar(g, "!" + color, [0, 0, 0], [s * 0.84, 0.18, 0], 0.13, 0, 4);
    } else {
      mesh(g, gem, "!" + color, 0, 0, 0, 0.23, 0.23, 0.72);
      for (let j = -1; j <= 1; j++)
        bar(g, "!" + color, [0, 0, 0], [0.22 * j, 0, -1.08], 0.068, 0);
    }
  }
}

// Short-lived geometry only. Damage and control stay in the combat routines.
function skillDisplay(t, i, lane) {
  const { k, p, lv } = t,
    from = t.origin || pads[i],
    name = technique(t)[0];
  const c = roster[k][2],
    glow = "!" + c;
  const dir = p.clone().sub(from),
    yaw = Math.atan2(dir.x, dir.z);
  const victims = () =>
    mobs
      .filter((m) => m.hp > 0 && m.o.position.distanceToSquared(lane) < 12)
      .sort(
        (a, b) =>
          a.o.position.distanceToSquared(lane) -
          b.o.position.distanceToSquared(lane),
      )
      .slice(0, 5);
  const fan = (col, shape = gem, high = 1.6) => {
    particles(
      p,
      29,
      0.78,
      shape,
      col,
      (o, n, x) => {
        const u = clamp(x * 1.31 - (n % 6) * 0.061),
          a = yaw + sin(n * 2.41) * 1.31;
        const d = (1.33 + (n % 7) * 0.25) * u;
        o.position.set(
          d * sin(a),
          0.27 + high * sin(u * PI) * (0.47 + (n % 4) * 0.18),
          d * cos(a),
        );
        o.rotation.set(2 * u, a, u * 4);
        o.scale
          .set(0.14, 0.19, shape === rock ? 0.25 : 0.63)
          .multiplyScalar(sin(PI * u) ** 0.5);
      },
      shape === rock,
    );
  };
  const spiral = (col, inward = false, height = 2.3, shape = gem) => {
    particles(p, 48, 0.95, shape, col, (o, n, x) => {
      const u = clamp(x * 1.36 - (n % 12) * 0.032),
        a = n * 2.4 + u * 5;
      const d = 0.39 + (inward ? 1 - u : u) * 2.1;
      o.position.set(sin(a) * d, 0.21 + height * u, cos(a) * d);
      o.rotation.set(0.23, -a, 1.06);
      o.scale.set(0.13, 0.45, 0.13).multiplyScalar(sin(PI * u) ** 0.55);
    });
  };
  const rain = (col, shape = gem, size = 0.18) => {
    particles(p, 44, 0.94, shape, col, (o, n, x) => {
      const u = clamp(x * 1.72 - (n % 11) * 0.07),
        a = n * 2.4,
        d = 0.28 + (n % 8) * 0.26;
      o.position.set(
        cos(a) * d + 0.71 * (1 - u),
        0.18 + (1 - u) * 4.47,
        sin(a) * d,
      );
      o.rotation.z = -0.16;
      o.scale
        .set(size, shape === rock ? size : size * 4, size)
        .multiplyScalar(sin(u * PI) ** 0.4);
    });
  };
  const pulse = (col, count = 2) => {
    for (let j = 0; j < count; j++) {
      const g = cast(p, 0.81, (o, x) => {
        const u = clamp(x * 1.48 - j * 0.21);
        o.scale.setScalar(Math.max(0.001, 2.57 * u));
        o.scale.y = sin(u * PI) * 2;
        o.position.y = p.y + 0.17 + u * 0.37;
        o.visible = u > 0 && u < 1;
      });
      hoop(g, "!" + col, 0, 0, 0, 1, 0.032);
    }
  };
  const pillars = (col, n, h, spread = 1.7, shape = gem) => {
    const spikes = particles(
      p,
      n,
      1.16,
      shape,
      col,
      (o, j, x) => {
        const a = (j * tau) / n,
          u = clamp(x * 5 - (j % 4) * 0.28) * clamp((1 - x) * 4);
        const height = h * u * (0.83 + 0.17 * cos(j * 2));
        o.position.set(cos(a) * spread, height * 0.5, sin(a) * spread);
        o.rotation.set(-0.25 * sin(a), a, 0.25 * cos(a));
        o.scale.set(0.23 * u, height * 0.66, 0.23 * u);
      },
      true,
    );
    if (stage) {
      spikes.material.transparent = true;
      spikes.material.opacity = 0.62;
      spikes.material.depthWrite = false;
    }
  };
  const flashes = (col, n = 3) => {
    for (const [j, m] of victims().slice(0, n).entries()) {
      const q = lift(effectBase(m), 1);
      lightning(lift(p, 2.9), q, col, 1.05, 0.08 * j);
      puff(q, col, 1.86, 0.56);
    }
  };
  const crest = (position, count, kind) => {
    const g = cast(position, 1.17, (o, x) => {
      o.scale.y = Math.max(0.001, clamp(x * 5) * clamp((1 - x) * 4));
      if (kind === "mirror") o.rotation.y = yaw + x * 1.46;
    });
    g.rotation.y = yaw;
    for (let j = 0; j < count; j++) {
      const a = (j - (count - 1) * 0.5) * 0.77;
      const unit = group(g, 1.94 * sin(a), 0, 1.94 * cos(a));
      unit.rotation.y = a;
      if (kind === "tree") {
        if (stage) unit.scale.setScalar(0.69);
        bar(unit, 0x65492a, [0, 0, 0], [0, 2.1, 0], 0.19, 0.48);
        for (let side of [-1, 1]) {
          bar(
            unit,
            0x583c23,
            [0, 0.87, 0],
            [0.53 * side, 1.79, 0],
            0.093,
            0.47,
          );
          orb(
            unit,
            k === 17 ? 0x248977 : 0x6ea438,
            0.45 * side,
            1.96,
            0,
            0.59,
            0.52,
            0.48,
          );
        }
        orb(unit, k === 17 ? 0x167062 : 0x3c761f, 0, 2.47, 0, 0.65, 0.73, 0.56);
      } else if (kind === "banner") {
        bar(unit, chrome, [0, 0, 0], [0, 2.56, 0], 0.045);
        panel(unit, 0xbc3f1a, 0.34, 2, 0, 0.66, 0.99, 0.056);
        panel(unit, glow, 0.34, 2, 0.04, 0.27, 0.27, 0.04).rotation.z = PI / 4;
      } else if (kind === "shield") {
        mesh(unit, cyl(8), plate, 0, 1, 0, 0.79, 0.13, 0.93).rotation.x =
          PI / 2;
        hoop(unit, glow, 0, 1, 0.09, 0.59, 0.054).rotation.x = 0;
      } else {
        panel(unit, k === 21 ? 0x8689ec : paint[k], 0, 1.1, 0, 0.71, 2.2, 0.15);
        for (const side of [-1, 1])
          panel(unit, glow, 0.33 * side, 1.1, 0, 0.06, 2.24, 0.21);
        panel(unit, "!#efffff", 0, 1.27, 0.1, 0.09, 1.04, 0.04).rotation.z =
          -0.41;
      }
    }
  };
  const mark = (col) => {
    for (let m of victims().slice(0, 3)) {
      const q = lift(effectBase(m), 1.66);
      const g = cast(q, 0.79, (o, x) => {
        o.scale.setScalar(sin(x * PI) ** 0.55);
        o.position.y = q.y + x * 0.41;
      });
      for (const s of [-1, 1])
        bar(g, "!" + col, [-0.39 * s, -0.42, 0], [0.39 * s, 0.42, 0], 0.068);
    }
  };
  const cloud = (col) => {
    particles(
      p,
      13,
      1.12,
      rock,
      col,
      (o, j, x) => {
        const a = j * 2.4,
          d = 0.34 + (j % 5) * 0.37;
        o.position.set(cos(a) * d, 3.46 + sin(a) * 0.25, sin(a) * d * 0.59);
        o.scale.set(0.96, 0.51, 0.83).multiplyScalar(sin(PI * x) ** 0.44);
      },
      true,
    );
  };
  const waves = (col) => {
    particles(p, 44, 0.87, gem, col, (o, n, x) => {
      const a = n * 0.21 + 4 * x;
      o.position.set(
        (n / 43 - 0.5) * 4.69,
        1.84 + sin(a) * 0.67 + 1.35 * x,
        cos(a),
      );
      o.scale.set(0.11, 0.78 + 0.34 * cos(a), 0.12).multiplyScalar(sin(PI * x));
      o.rotation.z = 0.23 * cos(a);
    });
  };
  const vortex = (col) => {
    spiral(col, true, 2);
    const g = cast(lift(p, 1.39), 1.02, (o, x) => {
      o.rotation.z = 6 * x;
      o.scale.setScalar(Math.max(0.001, sin(x * PI) ** 0.72));
    });
    mesh(g, ball, 0x130e26, 0, 0, 0, 0.83);
    for (let side of [-1, 1])
      hoop(g, "!" + col, 0, 0, 0, 1.16, 0.054).rotation.x = side * 0.74;
  };
  switch (name) {
    case "Rubble fan":
      fan(0xad8058, rock);
      break;
    case "Armor fracture":
      mark("#ffbc52");
      fan(0x8194a3, rock, 0.9);
      break;
    case "Stagger":
      pulse("#ffba54", 3);
      break;
    case "Seismic cascade":
      particles(
        p,
        21,
        1.21,
        rock,
        0x88563b,
        (o, n, x) => {
          const a = yaw + ((n % 3) - 1) * 1.14,
            d = 0.52 + Math.floor(n / 3) * 0.44;
          const h = sin(PI * clamp(2 * x - d * 0.29)) * (1 + d * 0.44);
          o.position.set(d * sin(a), h * 0.49, d * cos(a));
          o.rotation.set(0.24, a, 0.18);
          o.scale.set(0.33, h * 0.71, 0.35).multiplyScalar(clamp(h * 5));
        },
        true,
      );
      break;
    case "Shard spray":
    case "Splinter":
    case "Ice needles":
      fan("#91ecff");
      break;
    case "Deep chill":
    case "Choke":
    case "Ash bind":
    case "Snow drift":
      spiral(name === "Ash bind" ? "#6e5c60" : c, true, 1.38);
      for (let j = -1; j <= 1; j++)
        puff(lift(p, 0.59).add(V(j, 0, 0)), c, 4.1, 1.12, false);
      break;
    case "Frostbite":
    case "Cold snap":
    case "Deep freeze":
      mark("#aafaff");
      pillars(0x93deff, 6, 1.8, 1.23);
      break;
    case "Glacial prison":
    case "Permafrost":
    case "Cryostasis":
      pillars(0x58c8ff, 11, 3.35);
      pulse("#acfaff");
      break;
    case "Forked bolt":
    case "Cloud fork":
    case "Light split":
    case "Thunder vines":
      flashes(c, 2);
      break;
    case "Sky conductor":
    case "Hot core":
    case "Ignition":
      spiral(c, true, 3);
      flash(lift(p, 2), c, 11, 0.65);
      break;
    case "Neural shock":
    case "Static lock":
    case "Arc lock":
      flashes(c, 4);
      pulse(c);
      break;
    case "Thunderhead":
      cloud(0x273954);
      rain("#86cfff", gem, 0.05);
      break;
    case "Returning blade":
    case "Twin edge":
      particles(from, 2, 0.69, gem, c, (o, n, x) => {
        o.position.copy(dir).multiplyScalar(sin(x * PI));
        o.position.y += 1.15;
        o.position.z += (n ? 1 : -1) * sin(tau * x);
        o.scale.set(0.13, 0.12, 0.77);
        o.rotation.y = x * 19;
      });
      break;
    case "Shadow twin":
      sweep(p, "#efe4ff", 0.38, 0.24);
      break;
    case "Death mark":
      mark("#ff456c");
      break;
    case "Threefold eclipse":
      for (let m of (t.victims || victims()).slice(0, 3))
        sweep(effectBase(m), "#ecacff", PI, 0.25);
      break;
    case "Firebrand":
      mark("#ffac22");
      break;
    case "Flame jets":
    case "Hot vents":
      pillars(0xff8722, 5, 2.34, 1.21);
      break;
    case "White heat":
    case "Flashover":
      pulse("#fff9c2");
      fan("#fff9b3", gem, 2.3);
      break;
    case "Phoenix storm":
      phoenix(from, p, yaw);
      break;
    case "Foam crest":
      waves("#c2f6ff");
      break;
    case "Riptide":
      spiral(c, true, 1.15);
      break;
    case "Waterlock":
      pillars(0x42b7ff, 9, 2.7);
      break;
    case "Tsunami":
      waves("#7bdaff");
      fan("#e6ffff", gem, 3);
      break;
    case "Thorn coils":
    case "Spine lash":
      spiral("#9ea831", true, 2.8);
      break;
    case "Sap drain":
    case "Toxic sap":
      particles(p, 24, 0.96, ball, 0xaff43a, (o, n, x) => {
        const f = clamp(x * 1.4 - (n % 7) * 0.06);
        o.position.copy(dir).multiplyScalar(-f);
        o.position.y += 0.7 + sin(PI * f) * 1.62 + f;
        o.position.z += sin(n) * 0.84 * (1 - f);
        o.scale.setScalar(0.15 * sin(f * PI));
      });
      break;
    case "Briar canopy":
    case "Overgrowth":
    case "Thicket":
      waves("#8dd53b");
      spiral("#79a62c", false, 2.5, leafShape);
      break;
    case "Ancient grove":
    case "Cloud forest":
      crest(p, 5, "tree");
      break;
    case "Ram":
    case "Shield lock":
      crest(from.clone().lerp(p, 0.26), 2, "shield");
      break;
    case "Breach":
    case "Shatter":
    case "Cracked shell":
      fan(0x8e9ba4, rock, 2.56);
      break;
    case "Concussion":
    case "Pressure burst":
      pulse(c, 3);
      break;
    case "Iron phalanx":
      crest(p, 5, "shield");
      break;
    case "Fire seeds":
      spiral(c, false, 2.69, rock);
      break;
    case "Rain curtain":
      cloud(0x556578);
      rain("#63dfff", gem, 0.051);
      break;
    case "Hail hammer":
      rain("#d3fcff", rock, 0.31);
      break;
    case "Thorn fortress":
      pillars(0x698c39, 8, 2.61);
      break;
    case "Void cut":
      sweep(p, "#fa69ff", 0.76, 0.24);
      fan("#7e36b2");
      break;
    case "Nightfall":
      rain("#883098");
      break;
    case "Blackout":
      cloud(0x160e25);
      spiral("#6e42aa", true);
      break;
    case "Event horizon":
    case "Gravity well":
      vortex(c);
      break;
    case "Condensation":
      rain("#86dbff", ball, 0.13);
      break;
    case "Refraction":
    case "Northern lights":
    case "Prism citadel":
      for (let j = -1; j <= 1; j++)
        lightning(
          lift(p, 3.72).add(V(j * 1.8, 0, j * 0.4)),
          lift(p, 0.8),
          [0x5effdb, 0xbb73ff, 0xffb885][j + 1],
          1,
          j * 0.08 + 0.08,
        );
      if (lv === 5) {
        if (k === 19) crest(p, 5, "mirror");
        else waves("#60ffce");
      }
      break;
    case "Ricochet":
    case "Fourth blade":
      fan("#b2d7ff", gem, 1.14);
      break;
    case "Liquid snare":
    case "Lunar drag":
      spiral(c, true, 1.67);
      break;
    case "Lava armor":
      crest(from, 3, "shield");
      break;
    case "Caldera fort":
      pillars(0x70291d, 9, 2.34);
      rain("#ff7038", rock, 0.16);
      break;
    case "Rain roots":
      rain("#4cdad0", gem, 0.05);
      break;
    case "Crown fire":
      crest(p, 3, "tree");
      rain("#ff821a", rock, 0.17);
      break;
    case "Siege drill":
      spiral("#ffcf45", true, 1.12);
      break;
    case "Five banners":
      crest(from, 5, "banner");
      break;
    case "Cold steel":
      fan("#a39eff");
      break;
    case "Fourth mirror":
      crest(p, 4, "mirror");
      break;
    case "Five reflections":
      crest(p, 5, "mirror");
      flashes("#b58aff", 5);
      break;
    case "Long shot":
      fan("#ff4261", gem, 0.55);
      break;
    case "Solar cannon":
      pulse("#ff603c", 3);
      fan("#ffbd44");
      break;
    case "Solar reach":
      spiral("#ff9927", false, 2.01);
      break;
  }
}
function phoenix(from, p, yaw) {
  const g = cast(from, 0.96, (o, x) => {
    o.position.lerpVectors(from, p, clamp(x * 1.36));
    o.position.y += 1.36 + 1.86 * sin(PI * x);
    o.scale.setScalar(Math.max(0.001, sin(x * PI) ** 0.52));
    for (let [j, wing] of o.children.slice(0, 2).entries())
      wing.rotation.z = (j ? 1 : -1) * (0.36 + 0.75 * sin(12 * x));
  });
  g.rotation.y = yaw;
  for (let side of [-1, 1]) {
    const wing = group(g);
    for (let j = 0; j < 8; j++)
      bar(
        wing,
        j % 2 ? "!#ff7b22" : "!#ffdc4c",
        [0, 0, 0.43 - j * 0.127],
        [side * (2.39 - j * 0.176), 0.35, -0.36 - j * 0.22],
        0.175,
        0,
        5,
      );
  }
  mesh(g, gem, "!#fff0ad", 0, 0, 0, 0.34, 0.36, 1.31);
  for (let j = -1; j <= 1; j++)
    bar(g, "!#ff7631", [0, 0, -0.42], [j * 0.55, 0.26, -2.14], 0.19, 0, 4);
}

// Keep lane coordinates for reach, splash and pathfinding. Aim at the
// rendered body instead, including Vesper's dive and Nyx's windup.
const airborne = (m) => m?.id === 1 || m?.id === 6;
function flightBase(m, clock) {
  const a = clock * (m.id === 1 ? 18 : 9) + m.phase;
  const p = (m.home || at(m.d)).clone();
  const rise = m.id === 6 && m.windup > 0 ? 0.73 * (1 - m.windup / m.total) : 0;
  p.y = (stage ? 1.18 : 2.06) + 0.16 * sin(a * 0.47) + rise;
  if (m.id === 1 && m.dive > 0) p.lerp(m.diveTo, sin((PI * m.dive) / 0.49));
  return p;
}
function effectBase(m) {
  return airborne(m) ? flightBase(m, sim) : m.o.position;
}
function hitPoint(m) {
  return airborne(m)
    ? lift(flightBase(m, sim), m.id === 6 ? 0.98 : 0.55)
    : lift(m.o.position, 0.69);
}
const throwsWeapon = (k) => [0, 7, 8, 11, 12, 15, 16, 19, 21].includes(k);
function throwWeapon(start, m, k, duration = 0.27) {
  const glow = "!" + roster[k][2],
    hammer = k === 0 || k === 8;
  const g = cast(start, duration, (o, x) => {
    const u = clamp((x - 0.25) / 0.75);
    const end = hitPoint(m);
    o.position.lerpVectors(start, end, u);
    o.position.y += 0.54 * sin(PI * u);
    o.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
    o.children[0].rotation[hammer ? "x" : "y"] = tau * 2 * u;
    o.scale.setScalar(clamp(x * 6) * (k === 20 ? 0.61 : 1));
  });
  const weapon = group(g);
  if (hammer) {
    box(weapon, chrome, 0, -0.21, 0, 0.13, 1.09, 0.13);
    box(weapon, plate, 0, 0.29, 0, 0.49, 0.48, 0.94);
    for (const z of [-0.42, 0.42])
      box(weapon, glow, 0, 0.29, z, 0.53, 0.52, 0.1);
  } else if (guard(k) || k === 20) {
    mesh(weapon, cyl(8), paint[k], 0, 0, 0, 0.59, 0.15, 0.59);
    hoop(weapon, glow, 0, 0.08, 0, 0.51, 0.065);
    box(weapon, glow, 0, 0.09, 0, 0.61, 0.04, 0.12);
  } else {
    for (const side of [-1, 1]) {
      bar(weapon, chrome, [0, 0, 0], [side * 0.84, 0, 0.28], 0.19, 0, 4);
      bar(weapon, glow, [0, 0, 0.16], [side * 0.84, 0, 0.28], 0.084, 0, 4);
    }
  }
  for (const side of [-1, 1])
    bar(g, glow, [side * 0.15, 0, 0], [side * 0.15, -0.12, -1.09], 0.052, 0);
}
// Each tier changes the silhouette before the named release gesture.
const powerScale = [1, 1.29, 1.66, 2.07, 3.1];
function accent(k, lv) {
  const color = new T.Color(roster[k][2]);
  return color
    .offsetHSL([0, -0.069, 0.052, -0.105, 0][lv - 1], 0.12, 0)
    .lerp(new T.Color(0xfff4c0), [0, 0.04, 0.14, 0.08, 0.46][lv - 1])
    .getHex();
}
function footwork(t, elapsed, load, hit) {
  const [body, l, r] = t.o.children;
  const f = clamp(elapsed / 0.77),
    beat = sin(PI * f);
  const step = (forward, side) => {
    t.o.position.x += sin(t.angle) * forward + cos(t.angle) * side;
    t.o.position.z += cos(t.angle) * forward - sin(t.angle) * side;
  };
  if (t.k === 3 && !t.throwing) return;
  if (t.lv === 2) {
    step(0.13 * hit, 0.39 * beat);
    body.rotation.z = -0.29 * beat;
    l.rotation.x -= 0.74 * beat;
    r.rotation.x += 0.45 * beat;
  } else if (t.lv === 3) {
    const leap = sin(PI * clamp(elapsed / 0.54));
    t.o.position.y += 0.67 * leap;
    l.rotation.x -= 1.09 * leap;
    l.children[1].rotation.x += 1.28 * leap;
    r.rotation.x += 0.54 * leap;
    body.rotation.x -= 0.26 * leap;
  } else if (t.lv === 4) {
    step(0.5 * hit - 0.24 * load, 0);
    body.position.y -= 0.36 * hit;
    r.rotation.x -= 1.02 * hit;
    r.children[1].rotation.x += 1.34 * hit;
    l.rotation.x += 0.87 * hit;
    body.rotation.y -= 0.72 * load;
  } else if (t.lv === 5) {
    const vault = sin(PI * clamp(elapsed / 0.34));
    t.o.position.y += 0.92 * vault;
    l.rotation.x -= 1.16 * vault;
    r.children[1].rotation.x += 1.17 * vault;
    body.rotation.y += 1.2 * vault;
    step(0.37 * hit, 0);
    body.position.y -= 0.22 * hit;
  }
}
function magmaPose(t, elapsed, draw, hit) {
  const [body] = t.o.children,
    [arm, off, , head] = body.children;
  const elbow = arm.children[1],
    tool = elbow.children[1];
  const f = clamp(elapsed / 0.77),
    flow = sin(PI * f);
  if (t.lv === 2) {
    // A waist-high horizontal backswing scatters the cinders.
    t.o.rotation.y += tau * clamp(elapsed / 0.49);
    arm.rotation.z = 1.54 * flow + 0.24;
    off.rotation.z = -1.18 * flow - 0.24;
    elbow.rotation.x = -0.23;
    tool.rotation.z = -1.43;
  } else if (t.lv === 3) {
    arm.rotation.x = 0.69 * draw - 2.84 * hit;
    elbow.rotation.x = -0.9 * draw;
    off.rotation.z -= 1.3 * hit;
    body.rotation.x = 0.78 * draw - 0.54 * hit;
    head.rotation.x -= 0.6 * hit;
    tool.rotation.x = 1.64;
  } else if (t.lv === 4) {
    arm.rotation.x = -2.25 * draw + 0.47 * hit;
    off.rotation.x = -2 * draw + 0.09 * hit;
    body.rotation.x = 0.99 * hit;
    body.rotation.y += 0.76 * hit;
    tool.rotation.x = 2.72;
    tool.rotation.z = 0;
  } else {
    const lift =
      clamp((elapsed - 0.32) / 0.22) * clamp((0.77 - elapsed) / 0.17);
    arm.rotation.x = -2.9 * draw + 0.39 * hit - 2.91 * lift;
    off.rotation.x = -2.43 * draw - 2.58 * lift;
    off.rotation.z -= 0.85 * lift;
    body.rotation.x = 1.06 * hit - 1.47 * lift;
    tool.rotation.x = 2.62 - 1.77 * lift;
    head.rotation.x -= 0.66 * lift;
  }
}
function eruption(t, from) {
  const { p, lv } = t;
  const hot = [0xff480d, 0xff9827, 0xffda49, 0xff3821, 0xfff4ab][lv - 1];
  if (lv === 1) return;
  const delta = p.clone().sub(from);
  const yaw = Math.atan2(delta.x, delta.z);
  if (lv === 2) {
    particles(from, 21, 0.68, rock, hot, (o, j, x) => {
      const a = yaw + ((j % 7) - 3) * 0.17,
        u = clamp(x * 1.44 - Math.floor(j / 7) * 0.18);
      o.position.set(
        sin(a) * delta.length() * u,
        1.35 * (1 - u) + 0.7 * sin(PI * u),
        cos(a) * delta.length() * u,
      );
      o.scale.setScalar(0.14 * sin(PI * u));
    });
  } else if (lv === 3) {
    particles(
      p,
      11,
      0.97,
      rock,
      0x6d3226,
      (o, j, x) => {
        const a = j * 2.4,
          h = sin(x * PI);
        o.position.set(sin(a) * x * 2, h * (2.5 + (j % 3)), cos(a) * x * 2);
        o.rotation.set(7 * x, j, x * 4);
        o.scale.setScalar(0.35 * h);
      },
      true,
    );
  } else if (lv === 4) {
    for (const side of [-1, 1])
      particles(
        p,
        8,
        0.83,
        cube,
        0x492f34,
        (o, j, x) => {
          const rise = sin(PI * clamp(1.6 * x - j * 0.078));
          const d = side * (0.59 + rise * 0.47),
            z = j * 0.55 - 1.91;
          o.position.set(
            d * cos(yaw) + z * sin(yaw),
            0.61 * rise,
            z * cos(yaw) - d * sin(yaw),
          );
          o.rotation.set(0, yaw, -side * 0.63 * rise);
          o.scale.set(0.44, 1.46, 0.52).multiplyScalar(rise);
        },
        true,
      );
  } else {
    const volcano = cast(p, 1.29, (g, x) => {
      const rise = clamp(x * 5) * clamp((1 - x) * 3);
      g.scale.set(rise, rise * (1 + 0.09 * sin(38 * x)), rise);
    });
    for (let j = 0; j < 3; j++) {
      const r = 1.43 - j * 0.32;
      bar(
        volcano,
        j === 1 ? 0x773332 : 0x45323b,
        [0, j * 0.41, 0],
        [0, j * 0.41 + 0.37, 0],
        r,
        0.78,
        9,
      );
      bar(
        volcano,
        "!#ff510c",
        [0, j * 0.41 + 0.36, 0],
        [0, j * 0.41 + 0.45, 0],
        r * 0.79,
        0.91,
        9,
      );
    }
    particles(p, 38, 1.32, rock, 0xff6614, (o, j, x) => {
      const u = clamp((x - 0.13 - (j % 6) * 0.049) * 1.76),
        d = u * (1.5 + (j % 4) * 0.48);
      o.position.set(
        d * sin(j * 5),
        1.13 * (1 - u) + sin(u * PI) * (2.6 + (j % 4) * 0.43),
        d * cos(j * 5),
      );
      o.scale.setScalar(0.24 * sin(u * PI));
    });
    rumble(490, 0.96, 0.19);
  }
  particles(p, 26, 0.98, gem, hot, (o, j, x) => {
    const d = lv === 4 ? 0.28 : 1.35 * x;
    o.position.set(
      sin(j * 2.4) * d,
      0.27 + sin(PI * x) * (1 + (j % 5) * 0.38),
      cos(j * 2.4) * d,
    );
    o.scale.set(0.08, 0.36, 0.08).multiplyScalar(sin(PI * x));
  });
}
// A Kage echo is a separate articulated fighter. Its path and weapon
// follow the second parent; damage is resolved once by the hero's attack.
function shadowPartners(t, from) {
  const { k, lv } = t,
    ice = k === 21,
    lava = k === 16;
  const radius = ice ? (lv >= 3 ? 3.26 : 2.5) : elementRadius(k, lv);
  const targets = mobs.filter(
    (m) => m.hp > 0 && m.o.position.distanceTo(t.p) <= radius,
  );
  const primary = t.victims?.[0];
  const count = ice ? [1, 2, 4, 4, 5][lv - 1] : lv === 5 ? 3 : lv >= 3 ? 2 : 1;
  const color = ice ? 0x84efff : lava ? 0xff6534 : 0xb381ff;
  for (let j = 0; j < count; j++) {
    const a = (j / count) * tau + t.angle + 0.94,
      side = j % 2 ? -1 : 1;
    const aim = targets[j] ?? primary;
    const end = aim ? effectBase(aim).clone() : t.p.clone();
    const start = ice
      ? end.clone().add(V(sin(a) * 2.05, 0, cos(a) * 2.05))
      : from.clone();
    const offset = V(cos(a) * 1.24, 0, sin(a) * 1.24);
    if (airborne(aim)) {
      throwWeapon(lift(from, 1.81).add(offset), aim, k);
      start.copy(from).add(offset);
    }
    const echo = models[k].clone();
    const actor = cast(start, 0.79 + j * 0.032, (g, x) => {
      const u = clamp(x * 2.85),
        fade = clamp((1 - x) * 3.3),
        f = sin(PI * u);
      const dest = aim ? effectBase(aim) : end;
      if (airborne(aim)) g.position.copy(start);
      else g.position.lerpVectors(start, dest, u).addScaledVector(offset, u);
      if (!ice && !airborne(aim)) {
        g.position.x += side * cos(t.angle) * f * 1.17;
        g.position.z -= side * sin(t.angle) * f * 1.17;
      }
      g.position.y += 0.17 + (lava ? 1.62 : ice ? 0.26 : 0.68) * f;
      const size = clamp(x * 8) * fade * (ice ? 0.59 : 0.73);
      echo.scale.setScalar(size);
      echo.rotation.y = Math.atan2(
        dest.x - g.position.x,
        dest.z - g.position.z,
      );
      const [body, l, r] = echo.children;
      body.rotation.x = 0.29 + 0.53 * f;
      body.rotation.y = side * (1.32 - 2.46 * u);
      body.children[0].rotation.x = -1.82 * u;
      body.children[1].rotation.z = -1.25 * f;
      l.rotation.x = -0.93 * f;
      r.rotation.x = 0.75 * f;
    });
    actor.add(echo);
    if (ice) {
      const shard = cast(start, 0.54, (g, x) =>
        g.scale.setScalar(Math.max(0.001, 1 - x)),
      );
      mesh(shard, gem, "!#8addff", 0, 1, 0, 0.35, 1.3, 0.29);
    } else if (lava) {
      particles(start, 12, 0.69, rock, color, (o, n, x) => {
        const u = n / 12;
        o.position.lerpVectors(V(), end.clone().sub(start), u);
        o.position.y = 0.24 + 1.45 * sin(PI * u);
        o.scale.setScalar(0.13 * sin(PI * clamp(1.8 * x - 0.74 * u)));
      });
    } else
      lightning(
        lift(start, 1.53),
        lift(aim ? effectBase(aim) : end, 0.89).add(offset),
        color,
        1.04,
        0.065 * j,
      );
  }
}
// The original attack supplies one element. Add the missing parent's
// geometry at the point where the two powers interact.
function fusionHit(t, from) {
  const { p, k, lv } = t;
  const high = lift(p, 1.48);
  const sparks = (shape, c, n, fall = false) => {
    particles(p, n, 0.94, shape, c, (o, j, x) => {
      const a = j * 2.4 + x * 2,
        d = 0.59 + (j % 5) * 0.32;
      o.position.set(
        d * sin(a),
        fall ? 3.86 * (1 - x) : 0.4 + x * 2.27,
        d * cos(a),
      );
      o.rotation.set(j + x * 6, a, x * 7);
      o.scale.set(0.11, 0.28, 0.11).multiplyScalar(sin(PI * x));
    });
  };
  switch (k) {
    case 8:
      eruption(t, from);
      break;
    case 9:
      water(p, k, 1.5, lv, from);
      break;
    case 10:
      water(p, k, 1.29, lv, from);
      break;
    case 11:
      barrier(from.clone().lerp(p, 0.29), k, 0.89, from);
      sparks(leafShape, 0x9dec50, 15);
      break;
    case 12:
      lightning(lift(from, 1.84), high, 0xffdf69, 1.1, 0.09);
      break;
    case 13:
      sparks(ball, 0x4acbff, 18, true);
      sparks(gem, 0xff8037, 21);
      break;
    case 14:
      sparks(gem, 0x64eaff, 17, true);
      break;
    case 15:
      water(p, k, 1.36, lv, from);
      barrier(from.clone().lerp(p, 0.35), k, 1, from);
      break;
    case 16:
      if (!t.air) fracture(p, 1.74, 8);
      sweep(p, 0xdd99ff, 0.7);
      break;
    case 17:
      sparks(ball, 0x53cafe, 14, true);
      break;
    case 18:
      bind(p, 6, lv, 0.89);
      sparks(leafShape, 0xa3e854, 14);
      break;
    case 19:
      lightning(lift(from, 1.73), high, 0xc084ff, 1.13);
      break;
    case 20:
      if (!t.air) fracture(p, 1.63, 0);
      break;
    case 21:
      sweep(p, 0xbf91ff, 1.7);
      break;
    case 22:
      fireball(p, 1.11, lv);
      break;
    case 23:
      sparks(leafShape, 0x77f596, 19);
      shards(p, 1.19, 2);
      break;
  }
}
function signatureTrail(t, from) {
  const { lv, k, p } = t;
  if (lv === 1) return;
  const hue = accent(k, lv),
    angle = t.angle;
  const style = technique(t)[1];
  const wide = ["sweep", "spread", "whirl", "cut", "cross", "return"].includes(
    style,
  );
  const up = ["lift", "command", "salvo", "draw"].includes(style);
  const heavy = ["slam", "crush", "brace"].includes(style);
  const start = lift(from, 1.54);
  particles(start, lv === 5 ? 36 : 19, 0.68, gem, hue, (o, n, x) => {
    const u = clamp(1.8 * x - (n % 18) * 0.041),
      s = n % 2 ? 1 : -1;
    const a = angle + (wide ? s * (u - 0.5) * 3.4 : 0.24 * s);
    const d = wide ? 1.39 : up ? 0.65 : heavy ? 1.08 : 1.91 * u;
    const h = up
      ? 2.04 * u
      : heavy
        ? 1.42 - 2.6 * u
        : wide
          ? 0.64 * sin(PI * u)
          : 0.38 * s;
    o.position.set(d * sin(a), h, d * cos(a));
    o.rotation.set(heavy ? u * 3.14 : 0.5, a, wide ? 1.24 : 0);
    o.scale.set(0.073, 0.26, 0.09).multiplyScalar(sin(u * PI));
  });
  if (lv === 5) {
    flash(p, hue, 10, 0.53);
    particles(p, 26, 0.74, gem, hue, (o, n, x) => {
      const a = n * 2.4,
        d = 2.73 * x;
      o.position.set(
        sin(a) * d,
        0.37 + sin(PI * x) * (0.48 + (n % 4) * 0.29),
        cos(a) * d,
      );
      o.rotation.set(1.36, a, 0);
      o.scale.set(0.066, 0.44, 0.064).multiplyScalar(1 - x);
    });
  }
}
function fusionSequence(p, k) {
  for (const [index, parent] of recipes[k - 8].entries()) {
    particles(p, 26, 1.12, gem, roster[parent][2], (o, n, x) => {
      const u = clamp(1.56 * x - n * 0.02),
        a = index * PI + u * tau,
        d = 1.69 * (1 - u);
      o.position.set(d * cos(a), 0.4 + u * 1.84, d * sin(a));
      o.scale.setScalar(0.16 * sin(PI * u));
    });
  }
}

function prepareAttack(t, i, distance, target) {
  t.air = airborne(target);
  t.victims = null;
  if (t.air) {
    t.rangeBand = "far";
    if (t.k !== 3 && t.k !== 20) {
      t.victims = [target];
      if (throwsWeapon(t.k)) throwWeapon(palm(t, 0), target, t.k);
    }
  } else rangeAttack(t, i, distance);
  if ([12, 16, 21].includes(t.k)) shadowPartners(t, t.origin || pads[i]);
  t.combo = (t.combo || 0) + 1;
  if (t.k !== 3) return;
  t.victims = targetsFor(t, i);
  t.throwing =
    t.victims.some(airborne) ||
    t.rangeBand === "far" ||
    (t.rangeBand === "mid" && t.combo % 3 === 2);
  if (!t.throwing) return shadowDash(t, i);
  for (const [j, m] of t.victims.entries()) {
    const from = palm(t, 0);
    const g = cast(from, 0.27, (g, x) => {
      const p = hitPoint(m);
      g.position.copy(palm(t, 0)).lerp(p, clamp((x - 0.32) / 0.68));
      g.position.y += 0.24 * sin(x * PI);
      g.rotation.y = x * tau * 3;
      g.rotation.x = 0.36 + j * 0.36;
    });
    for (let n = 0; n < 4; n++) {
      const blade = group(g);
      blade.rotation.y = (n * PI) / 2;
      bar(blade, chrome, [0, 0, 0], [0.13, 0, 0.49], 0.13, 0, 4);
      bar(blade, "!#bf9aff", [0.085, 0, 0.04], [0.13, 0, 0.49], 0.043, 0, 4);
    }
    mesh(g, cyl(8), carbon, 0, 0, 0, 0.12, 0.09, 0.12);
    tone(1300, 320, 0.21, "triangle", 0.048);
  }
}

// Distance along the lane is authoritative, including on corners.
// The practice bay uses the same hit and break logic on a short straight lane.
function raiseWall(t, front, saved) {
  if ((t.wall && !saved) || (!front && !saved)) return;
  const d = saved?.d ?? (stage ? 0 : front.d + (front.k === 5 ? 1.84 : 1.39));
  if (!saved && !stage) {
    if (
      d >= length - 0.45 ||
      towers.some((u) => u.wall && Math.abs(u.wall.d - d) < 2.1)
    )
      return;
    if (
      mobs.some(
        (m) =>
          m !== front &&
          m.hp > 0 &&
          Math.abs(m.d - d) < (m.k === 5 ? 1.58 : 1.04),
      )
    )
      return;
  }
  const max = 3 + Math.floor(t.lv / 2);
  const w = (t.wall = saved || { d, hp: max, max, age: 0, shake: 0 });
  const p = stage ? V(0, 0.17, 0) : at(d);
  const tangent = stage
    ? V(-1, 0, 0)
    : at(d + 0.25)
        .clone()
        .sub(at(d - 0.25));
  const lava = t.k === 16,
    offset = w.age;
  const root = cast(p, 6 - offset, (g, x) => {
    if (t.wall !== w || !t.o.parent) {
      g.visible = false;
      return;
    }
    const age = offset + x * (6 - offset);
    w.shake = Math.max(0, w.shake - (age - w.age));
    w.age = age;
    g.scale.y = Math.max(0.001, clamp(age * 6) * clamp((6 - age) * 4));
    g.rotation.x = w.shake * 1.2;
    for (let [j, part] of g.children.entries()) {
      const broken = Math.abs(j - 3) > Math.ceil((3 * w.hp) / w.max);
      part.scale.y = broken ? 0.22 : 1;
      part.rotation.z = broken ? (j - 3) * 0.24 : 0;
    }
    if (w.hp <= 0 || x >= 1) {
      delete t.wall;
      g.visible = false;
      burst(lift(p, 0.64), lava ? 0xff7834 : 0x93b84c, 18, 1.24);
      rumble(610, 0.28, 0.17);
    }
  });
  root.rotation.y = Math.atan2(tangent.x, tangent.z);
  for (let j = -3; j <= 3; j++) {
    const post = group(root, j * 0.34, 0, 0),
      h = 1.54 - 0.083 * Math.abs(j) + 0.12 * sin(5 * j);
    bar(post, lava ? 0x332e39 : 0x633e22, [0, 0, 0], [0, h, 0], 0.2, 0.81, 6);
    bar(
      post,
      lava ? 0xa04026 : 0x8e6737,
      [0, h, 0],
      [0.054, h + 0.31, -0.085],
      0.16,
      0,
      6,
    );
    for (let side of [-1, 1]) {
      panel(
        post,
        lava ? 0x562f36 : 0x345c32,
        0,
        0.75,
        side * 0.146,
        0.311,
        0.94,
        0.13,
      );
      bar(
        post,
        lava ? "!#ff6529" : 0x91be46,
        [-0.17, 0.45, side * 0.22],
        [0.17, 1.1, side * 0.22],
        0.045,
      );
      bar(
        post,
        lava ? 0xda5134 : 0xc9bf78,
        [0, 0.83, side * 0.17],
        [0, 1.06, side * 0.46],
        0.084,
        0,
        4,
      );
    }
  }
  if (!saved) rumble(341, 0.27, 0.16);
}
function intercept(m, before, dt, team) {
  m.ram = Math.max(0, (m.ram || 0) - dt);
  if (!stage && airborne(m)) return false;
  let wall;
  for (const t of team) {
    const w = t?.wall;
    if (w && w.hp > 0 && before < w.d && (!wall || w.d < wall.d)) wall = w;
  }
  const reach = m.k === 5 ? 1.45 : 0.98;
  if (!wall || m.d < wall.d - reach) return false;
  m.d = Math.min(m.d, wall.d - reach);
  if (!stage) m.o.position.copy(at(m.d));
  if (m.ram <= 0 && m.root <= 0) {
    m.ram = 0.56;
    wall.shake = 0.14;
    wall.hp -= m.k === 5 ? 3 : m.k === 2 ? 2 : 1;
    burst(lift(stage ? V() : at(wall.d), 0.84), "!#ffd583", 6, 0.53);
    tone(155, 56, 0.1, "triangle", 0.11);
  }
  return true;
}

function shadowDash(t, i) {
  let origin = t.origin || pads[i];
  for (let [j, m] of t.victims.entries()) {
    let target = m.o.position.clone();
    if (!stage && m.root <= 0 && m.duel == null)
      target.copy(at(m.d + 0.27 * m.v * (m.slow > 0 ? 0.44 : 1)));
    let g = cast(origin, 0.84, (g, x) => {
      let f = clamp(x / 0.322),
        u = f * f * (3 - 2 * f),
        ret = clamp((x - 0.63) / 0.37),
        v = u * (1 - ret);
      if (j) {
        let o = g.children[0],
          side = j === 1 ? -1 : 1;
        o.position.copy(target).sub(origin).multiplyScalar(v);
        o.position.x += side * (0.49 * v + 0.74 * sin(v * PI));
        o.position.z += 0.36 * v;
        o.position.y = 0.17 + 0.47 * sin(v * PI);
        o.rotation.y = t.angle + side * tau * u + side * ret * PI - side * 0.74;
        o.scale.setScalar(Math.min(1, 0.16 + f * 3, 1.1 - ret));
        let torso = o.children[0];
        torso.rotation.x = 0.48 * v;
        torso.children[0].rotation.x = -1.42 * v;
        torso.children[1].rotation.x = -1.19 * v;
        torso.children[0].rotation.z = side * 1.23 * v;
        torso.children[1].rotation.z = -side * 1.18 * v;
        o.children[2].rotation.x = -0.83 * v;
        o.children[2].children[1].rotation.x = 0.95 * v;
      }
    });
    if (j) {
      let echo = models[3].clone();
      echo.scale.setScalar(0.1);
      g.add(echo);
    }
    let dest = target.clone().sub(origin);
    particles(origin, 14, 0.625, gem, j ? 0xe4acff : 0x9990ff, (o, n, x) => {
      let u = clamp(x * 2.38 - n * 0.028);
      o.position.copy(dest).multiplyScalar(u);
      o.position.y += 0.79 + sin(n) * 0.24;
      o.scale.set(0.017, 0.029, 0.316).multiplyScalar(1 - x);
      o.lookAt(dest);
    });
  }
}
function elementRadius(k, lv) {
  return (
    (k >= 16 ? 2.31 : k >= 8 ? 1.89 : 1.49) +
    (lv >= 3 ? 0.26 : 0) +
    (lv >= 4 ? 0.17 : 0) +
    (lv === 5 ? 0.37 : 0)
  );
}
function elementalHit(t, i, power, near) {
  const { k, p, lv } = t,
    from = t.origin || pads[i],
    r = elementRadius(k, lv);
  let roots = [6, 17].includes(k),
    fire = [4, 8, 16, 18].includes(k),
    frost = [10, 14, 19].includes(k),
    storm = [9, 12, 14, 17, 19].includes(k);
  let victims = near(r);
  if (k === 11 || k === 16)
    raiseWall(
      t,
      victims.find((m) => !airborne(m)),
    );
  else if (guard(k)) barrier(from.clone().lerp(p, 0.23), k, 1, from);
  if (k === 8 && !t.air && lv !== 2 && lv !== 3) fracture(p, r, k);
  if (k === 5) water(p, k, r, lv, from);
  if (k === 15) fanBlades(p, r, lv);
  if (k === 9 && lv === 5) {
    twister(p, r);
    for (let m of victims) {
      liftFoe(m);
      stop(m, 0.98);
    }
  }
  if (k === 12 || k === 15)
    for (let j = 0; j < (lv === 5 ? 5 : lv >= 2 ? 2 : 1); j++)
      sweep(p, roster[k][2], j * 2.7, j * 0.069);
  if (k === 13) {
    for (let j = 0; j < 9; j++)
      puff(
        lift(p, 0.25 + j * 0.166).add(
          V(sin(j * 5) * 1.22, 0, cos(j * 5) * 1.22),
        ),
        0xe2e3d6,
        3,
        1.15,
        false,
      );
    rumble(5870, 0.79, 0.092);
  }
  if ((k === 9 || k === 10 || k === 17) && lv !== 2) weather(p, k, r, lv);
  if (frost) shards(p, r, lv);
  if (fire && (k !== 8 || lv === 1)) fireball(p, r, lv);
  if (roots) rumble(732, 0.65, 0.19);
  if (k === 14 && (lv === 2 || lv === 5))
    for (let j = 0; j < 3; j++) {
      let g = cast(p, 0.89, (o, x) => {
        o.rotation.y = x * 1.76;
        o.children[0].geometry.setDrawRange(
          0,
          Math.floor(34 * clamp(x * 4)) * 36,
        );
        o.scale.y = Math.max(0.001, clamp(3 - 3 * x));
      });
      stem(
        g,
        Array.from({ length: 24 }, (_, l) =>
          V(
            cos(l * 0.29) * r,
            0.44 + j * 0.28 + sin(l * 0.54) * 0.45 + l * 0.065,
            sin(l * 0.29) * r,
          ),
        ),
        0.047,
        [0x19efcc, 0x658afa, 0xb28bfe][j],
      );
    }
  if (storm) {
    let n = lv === 5 ? 3 : lv >= 3 ? 2 : 1;
    for (let j = 0; j < n; j++)
      sky(
        victims[j] ? effectBase(victims[j]) : p.clone().add(V(j * 0.47, 0, 0)),
        j,
        roster[k][2],
      );
    thunder();
  }
  if (lv === 5 && [4, 7, 8, 16, 18].includes(k)) {
    for (let m of extras(victims, from, radius(t) + 1.5, 2)) {
      if (fire) fireball(effectBase(m), 0.86, lv);
      else burst(m.o.position, "!#acefff");
      damage(m, power * 0.6, k);
      if (fire) {
        m.burn = 3;
        m.dot = Math.max(m.dot, power * 0.22);
      }
    }
  }
  for (let [idx, m] of victims.entries()) {
    let mult = 1;
    if (
      k === 12 &&
      m.k !== 5 &&
      m.hp <= [0, 0.25, 0.3, 0.3, 0.3, 0.45][lv] * m.max
    ) {
      if (!stage) score += Math.max(0, m.hp);
      m.hp = 0;
    }
    if ([5, 9, 13, 17, 14].includes(k)) m.wet = k === 9 && lv >= 2 ? 6 : 4;
    if (k === 13 || (lv >= 3 && [7, 16].includes(k)) || (k === 12 && lv === 5))
      m.exposed = 4;
    if (k === 5 || k === 15 || k === 7 || (k === 13 && lv === 5))
      m.d = Math.max(
        0,
        m.d -
          (m.k === 5
            ? 0.1
            : k === 7 && lv < 2
              ? 0.38
              : lv === 5
                ? 1.62
                : k === 5 && lv >= 2
                  ? 1
                  : 0.73),
      );
    if (roots || k === 10 || k === 19) {
      let dur =
        lv === 5 ? 1.6 : lv >= 4 ? 1.02 : k === 17 && lv >= 2 ? 0.89 : 0.68;
      stop(m, dur);
      if (roots && idx < 6)
        bind(effectBase(m), k, lv, dur * (m.k === 5 ? 0.29 : 1));
    }
    if (frost) m.slow = k === 14 && lv >= 2 ? 3.3 : 2.3;
    if (lv >= 4 && [5, 7, 9, 12, 14, 15].includes(k)) stop(m, 0.32);
    if (lv >= 4 && [13, 16].includes(k)) m.slow = 1.54;
    if (lv >= 2 && [6, 10, 11, 15, 19].includes(k)) mult += 0.19;
    if (lv >= 3 && storm && idx === 0) mult += 0.27;
    if (fire || ([6, 11].includes(k) && lv >= 3) || (k === 13 && lv >= 2)) {
      if (lv >= 4 && [4, 18].includes(k) && m.burn > 0) mult += 0.3;
      m.burn = fire && lv >= 2 ? 4 : 3;
      m.dot = Math.max(m.dot, power * (fire ? 0.28 : 0.14));
    }
    damage(m, power * mult, k);
    if (k === 18)
      for (let n of mobs)
        if (
          n !== m &&
          n.o.position.distanceTo(m.o.position) < (lv >= 3 ? 2.6 : 1.65)
        ) {
          n.burn = 3;
          n.dot = Math.max(n.dot, power * 0.22);
        }
  }
}

// Small articulated legionaries share geometry across every deployment.
function legionary() {
  const soldier = new T.Group(),
    body = group(soldier),
    sword = group(soldier, 0.23, 0.73, 0);
  const gold = 0xf1b348,
    visor = "!#fff0ae";
  panel(body, plate, 0, 0.58, 0, 0.39, 0.41, 0.28);
  panel(body, gold, 0, 0.75, 0, 0.44, 0.13, 0.26);
  mesh(body, cyl(10, 0.91), gold, 0, 0.938, 0, 0.191, 0.29);
  panel(body, carbon, 0, 0.932, 0.149, 0.316, 0.115, 0.084);
  panel(body, visor, 0, 0.94, 0.196, 0.246, 0.043, 0.013);
  for (let n = -2; n <= 2; n++)
    panel(
      body,
      0xdd4624,
      0,
      1.14 - 0.025 * n * n,
      n * 0.081,
      0.087,
      0.21,
      0.081,
    );
  panel(body, carbon, -0.24, 0.57, 0.253, 0.38, 0.58, 0.113);
  panel(body, gold, -0.24, 0.57, 0.311, 0.33, 0.52, 0.045);
  panel(body, 0xac3427, -0.24, 0.57, 0.334, 0.252, 0.431, 0.019);
  mesh(body, gem, visor, -0.24, 0.57, 0.355, 0.079, 0.162, 0.02);
  bar(sword, plate, [0, 0, 0], [0.137, -0.18, 0.26], 0.081);
  panel(sword, gold, 0.137, -0.18, 0.26, 0.272, 0.045, 0.069);
  bar(sword, chrome, [0.137, -0.18, 0.26], [0.14, 0.49, 0.49], 0.081, 0, 4);
  bar(sword, visor, [0.137, -0.18, 0.311], [0.14, 0.49, 0.49], 0.029, 0);
  weld(body);
  weld(sword);
  for (let s of [-1, 1]) {
    let leg = group(soldier, 0.111 * s, 0.413, 0);
    panel(leg, plate, 0, -0.171, 0, 0.147, 0.363, 0.137);
    panel(leg, gold, 0, -0.32, 0.046, 0.175, 0.191, 0.224);
    weld(leg);
  }
  return soldier;
}
function deployLegion(t, i, power, saved = null) {
  const origin = t.origin || pads[i],
    n = t.lv >= 5 ? 5 : t.lv >= 3 ? 4 : 3;
  const duration = 3.58,
    offset = saved?.age || 0;
  const squad = (t.squad = saved || {
    age: 0,
    power,
    units: Array.from({ length: n }, (_, j) => ({
      x: origin.x,
      z: origin.z,
      guard: t.lv >= 4 ? 5 : 4,
      cd: 0,
      hit: 0,
    })),
  });
  const scale = 1 + 0.05 * (t.lv - 1);
  const g = cast(V(), duration - offset, (ctx, ratio) => {
    const elapsed = offset + ratio * (duration - offset),
      dt = elapsed - squad.age;
    squad.age = elapsed;
    const end =
      !t.o.parent ||
      t.down > 0 ||
      t.k !== 20 ||
      t.squad !== squad ||
      !squad.units.some((u) => u.guard > 0);
    if (end || ratio >= 1) {
      ctx.visible = false;
      if (t.squad === squad) {
        delete t.squad;
        t.o.visible = true;
        t.o.scale.setScalar(1 + 0.05 * (t.lv - 1));
      }
      return;
    }
    const returning = elapsed > duration - 0.52;
    t.o.visible = elapsed < 0.22 || elapsed > duration - 0.23;
    t.o.scale.setScalar(
      scale *
        Math.max(
          0.001,
          clamp(1 - elapsed / 0.22),
          clamp((elapsed - duration + 0.23) / 0.23),
        ),
    );
    const assigned = new Set(),
      candidates = mobs.filter(
        (m) => m.hp > 0 && m.o.position.distanceTo(origin) < radius(t) + 1.04,
      );
    squad.units.forEach((u, j) => {
      const o = ctx.children[j];
      if (u.guard <= 0) {
        o.visible = false;
        return;
      }
      u.cd -= dt;
      u.hit -= dt;
      let target =
        candidates.find((m) => m.hp > 0 && !assigned.has(m)) ||
        candidates.find((m) => m.hp > 0);
      if (target) assigned.add(target);
      const p = target?.o.position,
        spread = (j - (n - 1) * 0.5) * 0.37;
      const dest = returning
        ? origin
        : p
          ? V(p.x - 0.76, 0, p.z + spread)
          : V(
              origin.x + sin((j * tau) / n) * 0.86,
              0,
              origin.z + cos((j * tau) / n) * 0.86,
            );
      if (!returning && p && t.rangeBand === "far") {
        const flank = sin(PI * clamp(elapsed / 0.66)) * (j % 2 ? -1 : 1);
        dest.z += flank * 1.34;
      }
      const dx = dest.x - u.x,
        dz = dest.z - u.z,
        d = Math.hypot(dx, dz),
        step = clamp((dt * (returning ? 20 : 10.6)) / Math.max(0.01, d));
      u.x += dx * step;
      u.z += dz * step;
      let moving = d > 0.22,
        phase = elapsed * 21 + j * 1.5;
      o.position.set(
        u.x,
        0.19 + (moving ? 0.06 * Math.abs(sin(phase)) : 0),
        u.z,
      );
      o.rotation.y =
        !returning && p && d < 1
          ? Math.atan2(p.x - u.x, p.z - u.z)
          : Math.atan2(dx, dz);
      o.scale.setScalar(Math.min(1, elapsed * 5, (duration - elapsed) * 4));
      let [body, blade, l, r] = o.children;
      body.rotation.x = u.hit > 0 ? -0.32 : 0.1;
      l.rotation.x = moving ? 0.57 * sin(phase) : -0.14;
      r.rotation.x = -l.rotation.x;
      blade.rotation.x =
        -0.71 + 2.36 * Math.max(0, 1 - Math.abs(u.cd - 0.41) * 7);
      if (t.rangeBand === "close")
        blade.rotation.z = 0.97 * sin(phase) * clamp(u.cd * 3);
      blade.rotation.y = t.lv === 4 ? elapsed * 12 : 0;
      if (
        returning ||
        !p ||
        Math.hypot(p.x - u.x, p.z - u.z) > 1.13 ||
        u.cd > 0
      )
        return;
      u.cd = 0.58;
      if (airborne(target)) {
        throwWeapon(lift(o.position, 0.72), target, 20, 0.18);
        cast(V(), 0.18, (_, x) => {
          if (x < 1 || target.hp <= 0 || !mobs.includes(target)) return;
          if (t.lv >= 4) target.exposed = Math.max(target.exposed, 1.7);
          damage(target, power * 0.31, 20);
          burst(hitPoint(target), "!#ffcd62", 4, 0.37);
        });
        return;
      }
      stop(target, t.lv >= 2 ? 0.51 : 0.29);
      if (t.lv >= 4) target.exposed = Math.max(target.exposed, 1.7);
      damage(target, power * 0.31, 20);
      burst(lift(o.position, 0.64), "!#ffcd62", 4, 0.37);
      tone(514 + j * 42, 137, 0.1, "triangle", 0.047);
      if (target.hp > 0) {
        u.guard -= target.k === 5 ? 2 : 1;
        u.hit = 0.16;
        if (u.guard <= 0) burst(o.position, "!#ff6638", 8, 0.72);
      }
    });
  });
  for (let j = 0; j < squad.units.length; j++) g.add(unitModel.clone());
  if (!saved) {
    burst(origin, "!#ffeeaa", 16, 1.18);
    tone(150, 780, 0.27);
  }
}
function extraAttack(t, i, power, near, lane) {
  const { k, p, lv } = t,
    from = t.origin || pads[i];
  if (k === 20) return deployLegion(t, i, power);
  if (k === 21) {
    const targets = near(lv >= 3 ? 3.26 : 2.5).slice(
      0,
      lv === 5 ? 5 : lv >= 3 ? 4 : 3,
    );
    for (let [j, m] of targets.entries()) {
      const q = effectBase(m).clone();
      sweep(q, 0xc097ff, j * 2.5);
      shards(q, 0.63, 1);
      const g = cast(q, 0.62, (g, x) => {
        g.rotation.y = j + x * 5;
        g.scale.setScalar(Math.max(0.001, sin(x * PI)));
      });
      for (let s of [-1, 1])
        bar(
          g,
          "!#a0eaff",
          [s * 0.77, 0.12, 0],
          [-s * 0.77, 1.79, 0],
          0.093,
          0,
          4,
        );
      const ice = m.slow > 0;
      m.slow = 2.47;
      if (lv >= 4) stop(m, 0.45);
      damage(m, power * (lv >= 2 && ice ? 1.42 : 1), k);
    }
  } else if (k === 22) {
    const dir = lane.clone().sub(from).normalize();
    const tip = from
        .clone()
        .addScaledVector(dir, radius(t) + (lv >= 3 ? 1.96 : 0.65)),
      line = new T.Line3(from, tip);
    const a = lift(from, 2.69),
      b = t.air ? lift(p, 0.74) : lift(tip, 0.48);
    const ray = cast(a, 0.45, (g, x) => {
      for (const o of g.children)
        o.scale.x = o.scale.z =
          o.userData.radius * (1 - x) * (lv === 5 ? 3.3 : lv === 2 ? 1.74 : 1);
      if (lv === 5) g.rotation.y = 0.22 * sin(x * tau);
    });
    const v = b.clone().sub(a);
    for (let [r, c] of [
      [0.084, "!#ff3674"],
      [0.043, "!#fffadd"],
    ])
      bar(ray, c, [0, 0, 0], v.toArray(), r).userData.radius = r;
    lightning(a, b, 0xff4964, 1.26);
    flash(p, 0xff2059, 9);
    tone(841, 56, 0.37);
    for (let m of mobs)
      if (
        m.hp > 0 &&
        m.o.position.distanceTo(
          line.closestPointToPoint(m.o.position, true, V()),
        ) < (lv >= 5 ? 1.79 : 1.06)
      ) {
        const hot = m.burn > 0;
        m.dot = Math.max(m.dot, power * 0.16);
        m.burn = lv >= 2 ? 3 : 1.65;
        if (lv >= 4 && hot) stop(m, 0.4);
        damage(m, power, k);
        puff(lift(effectBase(m), 0.44), 0xff4627, 1.76);
      }
  } else {
    const area = lv >= 3 ? 3.38 : 2.49;
    const g = cast(p, 1.17, (o, x) => {
      o.rotation.y = x * tau;
      o.scale.setScalar(Math.max(0.001, sin(PI * x) ** 0.44));
    });
    for (let s of [-1, 1]) {
      let c = s < 0 ? "!#ff993e" : "!#68dfff";
      mesh(g, ball, c, s * area * 0.76, 1, 0, 0.4);
      hoop(g, c, 0, 1, 0, area * 0.76, 0.037).rotation.z = s * 0.39;
    }
    flash(p, 0xb586ff, 12);
    rumble(480, 0.98, 0.26);
    const targets = near(area);
    for (let [j, m] of targets.entries()) {
      m.d = Math.max(0, m.d - (m.k === 5 ? 0.14 : lv === 5 ? 1.61 : 0.76));
      m.slow = lv >= 2 ? 2.6 : 1.3;
      if (lv >= 4) m.exposed = 3;
      damage(m, power, k);
      if (j < 5)
        lightning(
          lift(p, 1),
          lift(effectBase(m), 0.47),
          j % 2 ? 0xff814a : 0x6baaff,
          0.7,
        );
    }
  }
}

function attack(t, i) {
  const target = t.air && t.k !== 3 && t.victims?.[0];
  const lane = target ? target.o.position.clone() : t.p;
  if (target) {
    t.p = flightBase(target, sim);
    t.victims = null;
    if (throwsWeapon(t.k)) {
      burst(hitPoint(target), "!" + roster[t.k][2], 9, 0.86);
      flash(t.p, roster[t.k][2], 5);
    }
  }
  let { k, lv, p } = t,
    from = t.origin || pads[i],
    power = roster[k][6] * powerScale[lv - 1],
    near = (r) =>
      mobs.filter((m) => m.hp > 0 && m.o.position.distanceTo(lane) <= r);
  signatureTrail(t, from);
  if (k >= 8) fusionHit(t, from);
  if (lv > 1 && k !== 8) skillDisplay(t, i, lane);
  if (k === 4 || k === 18) ignite(t);
  if (!t.air && (k === 0 || (k === 8 && [1, 4, 5].includes(lv))))
    groundStrike(t, i);
  if (k >= 20) return extraAttack(t, i, power, near, lane);
  if (k >= 4) return elementalHit(t, i, power, near);
  if (k === 0) {
    let r = lv === 1 ? 1.95 : lv === 5 ? 2.68 : 2.24,
      victims = near(r);
    if (!t.air) fracture(p, r, k);
    for (let m of victims) {
      if (lv >= 3) m.exposed = 3;
      if (lv >= 4) stop(m, 0.28);
      damage(m, power, k);
    }
    if (lv === 5)
      for (let m of extras(victims, from, radius(t) + 1.68, 3)) {
        if (airborne(m)) burst(hitPoint(m), "!#ffbc5a");
        else fracture(m.o.position, 0.83, k);
        damage(m, power * 0.54, k);
      }
  }
  if (k === 1) {
    let r = lv === 1 ? 1.44 : 1.89;
    shards(p, r, lv);
    for (let m of near(r)) {
      damage(m, power * (m.slow > 0 && lv >= 4 ? 1.3 : 1), k);
      if (lv >= 3) m.slow = 3.25;
      if (lv === 5) {
        stop(m, 0.82);
        shards(effectBase(m), 0.74, 1);
      }
    }
  }
  if (k === 2) {
    let seen = [],
      source = lift(from, 2.68),
      m = target?.hp > 0 ? target : near(1.72)[0],
      limit = lv === 5 ? 6 : lv >= 2 ? 5 : 4;
    thunder();
    for (let j = 0; j < limit && m; j++) {
      let b = hitPoint(m);
      let parent = seen.at(-1);
      if (parent && lv >= 2)
        for (let n of seen)
          if (n.o.position.distanceTo(b) < parent.o.position.distanceTo(b))
            parent = n;
      lightning(
        j === 2 && lv >= 2 ? source : j ? hitPoint(parent) : source,
        b,
        0x469cff,
        j ? 0.84 : 1.25,
        j * 0.031,
      );
      if (j === 0) flash(effectBase(m), 0x469cff, 10);
      let overhead = lv >= 3 && j < (lv === 5 ? 3 : 1);
      if (overhead) sky(effectBase(m), j);
      if (lv >= 4) stop(m, 0.21);
      damage(m, power * (overhead ? 1.26 : 1), k);
      seen.push(m);
      power *= 0.84;
      m = mobs.find(
        (n) =>
          n.hp > 0 &&
          !seen.includes(n) &&
          (n.o.position.distanceTo(seen.at(-1).o.position) < 3.55 ||
            (lv >= 2 &&
              seen.some((q) => q.o.position.distanceTo(n.o.position) < 3.55))),
      );
    }
  }
  if (k === 3) {
    let picked = t.victims || targetsFor(t, i),
      hit = new Set();
    for (let [j, m] of picked.entries()) {
      let q = effectBase(m).clone();
      sweep(q, 0xe195ff, j * 2.3);
      flash(q, 0xb982fa, 3);
      if (lv >= 2) {
        sweep(q, 0xb587ed, PI + j, 0.13);
        if (m.hp > 0) damage(m, power * 0.24, k);
      }
      let line = new T.Line3(from, m.o.position);
      for (let n of mobs) {
        if (hit.has(n) || n.hp <= 0) continue;
        if (
          n !== m &&
          (picked.includes(n) ||
            n.o.position.distanceTo(
              line.closestPointToPoint(n.o.position, true, V()),
            ) > 0.94)
        )
          continue;
        if (lv >= 4) n.exposed = 3;
        damage(n, power, k);
        hit.add(n);
      }
    }
    t.victims = null;
  }
}

function shieldPower(t) {
  return guard(t.k) ? 2 + shields.indexOf(t.k) + Math.floor(t.lv / 2) : 0;
}
let spentShield = 0;
function capacity() {
  return shields.reduce(
    (sum, k) =>
      sum + Math.max(0, ...towers.filter((t) => t.k === k).map(shieldPower)),
    0,
  );
}
function refreshShield() {
  spentShield = 0;
  shield = capacity();
}
function rank(t) {
  t.lv++;
  t.xp = 0;
  if (state !== "ready") rankFx(t);
  t.o.scale.setScalar(1 + 0.05 * (t.lv - 1));
  tone(440, 1020, 0.24);
}
// A wave keeps one ruleset, even if the player selects the next one mid-fight.
const modes = [
  { name: "Normal", health: 1, pace: 1, damage: 1, cooldown: 1 },
  { name: "Hard", health: 1.31, pace: 1.09, damage: 1.24, cooldown: 0.88 },
  { name: "Nightmare", health: 1.68, pace: 1.18, damage: 1.54, cooldown: 0.73 },
];
let difficulty = 0,
  nextDifficulty = 0;
function showMode() {
  const mode = modes[nextDifficulty];
  const pending = difficulty !== nextDifficulty;
  $("#mode").textContent = (pending ? "Next · " : "") + mode.name;
  $("#mode").title =
    "Difficulty · " +
    modes[difficulty].name +
    " now. Click to change " +
    (state === "fight" ? "the next wave" : "difficulty") +
    ".";
  $("#setMode").textContent = "Difficulty · " + mode.name + " ›";
  $("#setMode").hidden = state !== "ready";
  $("#setMode").title = "Click to cycle Normal, Hard and Nightmare";
  $("#mode").dataset.index = $("#setMode").dataset.index = nextDifficulty;
}
function changeMode() {
  nextDifficulty = (nextDifficulty + 1) % modes.length;
  if (state !== "fight") difficulty = nextDifficulty;
  showMode();
  saveRun();
}
// Gates count completed waves in this defense, not the all-time record.
const gates = [0, 2, 4, 7, 10];
function canTrain(t) {
  return t.lv < 5 && wave - (state === "fight" ? 1 : 0) >= gates[t.lv];
}
function trainingCost(t) {
  const discount = Math.min(2, t.xp) * 0.15;
  return Math.round(roster[t.k][3] * (0.41 + t.lv * 0.34) * (1 - discount));
}
function trainHero(i) {
  const t = towers[i];
  if (!t || !canTrain(t)) return;
  const cost = trainingCost(t);
  if (cash < cost) return;
  cash -= cost;
  t.paid += cost;
  rank(t);
  burst(pads[i], light);
  hud();
  saveRun();
}
function displayRank(t) {
  return t.lv === 5
    ? "★ MAX"
    : "Lv " + t.lv + (canTrain(t) && cash >= trainingCost(t) ? " ↑" : "");
}
function waveXP() {
  for (const t of towers) if (t && t.lv < 5) t.xp = Math.min(2, t.xp + 1);
}

let shelf = 0,
  shield = 0;
function page(n) {
  shelf = n;
  cards.forEach((e, k) => (e.hidden = Math.floor(k / 4) !== n));
  $("#swap").innerHTML = (n ? "1–4" : "5–8") + "<small>Swap</small>";
}
function transform(i, k, cost) {
  let t = towers[i];
  cash -= cost;
  t.paid += cost;
  t.k = k;
  t.wind = 0;
  t.p = null;
  t.o.removeFromParent();
  t.o = models[k].clone();
  scene.add(t.o);
  t.o.scale.setScalar(1 + 0.05 * (t.lv - 1));
  fusionSequence(pads[i], k);
  tone(370, 1320, 0.52);
  hud();
}
function discover(k) {
  if (k < 8 || known.has(k)) return true;
  known.add(k);
  tone(350, 1400, 0.59, "triangle", 0.17);
  try {
    localStorage.setItem("sunfall.alchemy", JSON.stringify([...known]));
    return true;
  } catch {
    return false;
  }
}
function formula(k) {
  return (
    recipes[k - 8].map((n) => elements[n]).join(" + ") + " → " + elements[k]
  );
}
function fusionChoices(i) {
  const base = towers[i],
    first = base.k,
    lv = base.lv;
  paused = true;
  function close() {
    veil.replaceChildren();
    paused = false;
    hud();
  }
  const choices = recipes.flatMap((pair, j) =>
    pair.includes(first) ? [j + 8] : [],
  );
  function render() {
    veil.innerHTML = `<section id="lab" class="choices" role="dialog" aria-label="Fusion options">
    <div class="flex heading"><b>FUSE ${roster[first][0].toUpperCase()}</b>
    <span>${elements[first]} · Lv ${lv} · ${base.xp} XP</span><strong>${cash} gold</strong></div>
    <p>Battle paused. Evolve this hero on the same pad and keep its level and XP. Partners are elements. You don’t need to buy or sacrifice another hero.</p>
    <div class="routes"></div></section>`;
    const h = $(".heading"),
      list = $(".routes");
    btn(h, "All recipes", () => lab(-1, true));
    btn(h, "×", close, "close").setAttribute("aria-label", "Close");
    if (!choices.length) {
      list.innerHTML = `<div class="finalForm"><img src="${photos[first]}" alt=""><div><b>${roster[first][0]} · Final form</b><p>${talents[first]}</p>
      <p>No further fusion is available. ${lv === 5 ? "This hero is also at maximum level." : "Clear wave " + gates[lv] + " and spend gold to unlock " + paths[first][lv] + ". " + traits[first][lv - 1]}</p></div></div>`;
      btn(list, "Back to hero", close, "gold");
      return;
    }
    for (const k of choices) {
      const partner = recipes[k - 8].find((n) => n !== first),
        missing = partner >= 8 && !known.has(partner);
      const [name, skill, color, cost, range, cd, power] = roster[k],
        delta = cost - roster[first][3];
      const row = document.createElement("div");
      row.className = "route";
      row.style.setProperty("--c", color);
      row.innerHTML = `<div class="partner"><img src="${photos[partner]}" alt=""><div><small>ADD</small><b>${elements[partner]}</b><small>${roster[partner][0]}</small></div></div>
      <span class="arrow">→</span><img class="result" src="${photos[k]}" alt="">
      <div class="power"><b>${name} · ${elements[k]}</b> <em>${skill}</em><p>${talents[k]}</p>
      <details><summary>Stats & level powers</summary>
      <p>Base power ${power} · Range ${range} · Recovery ${cd}s${guard(k) ? " · Shield at Lv " + lv + " +" + shieldPower({ k, lv }) : ""}</p>
      ${traits[k].map((text, j) => `<div class="${j + 2 <= lv ? "earned" : ""}">Lv ${j + 2} · ${paths[k][j + 1]} — ${text}</div>`).join("")}</details></div>
      <div class="purchase"><small>${elements[first]} + ${elements[partner]}</small></div>`;
      list.append(row);
      const buy = row.querySelector(".purchase");
      if (missing) {
        buy.insertAdjacentHTML(
          "beforeend",
          `<small>First mix ${formula(partner)}</small>`,
        );
        btn(buy, "Mix " + elements[partner] + " · Free", () => {
          discover(partner);
          render();
        });
        buy.insertAdjacentHTML(
          "beforeend",
          `<small>Then ${delta} gold to evolve</small>`,
        );
      } else {
        const evolve = btn(
          buy,
          "Evolve · " + delta + " gold",
          () => {
            if (towers[i] !== base || base.k !== first || cash < delta) return;
            discover(k);
            close();
            transform(i, k, delta);
            saveRun();
          },
          "gold",
        );
        evolve.disabled = cash < delta;
        if (evolve.disabled)
          buy.insertAdjacentHTML(
            "beforeend",
            `<small>Need ${delta - cash} more gold</small>`,
          );
      }
    }
  }
  render();
}

function lab(first = -1, book = false) {
  if (first >= 0) return fusionChoices(slot);
  paused = true;
  let pair = [],
    result = -1,
    notice = "";
  function close() {
    paused = false;
    veil.replaceChildren();
    hud();
  }
  function pickHero(k) {
    if (pair.length === 2) pair = [];
    if (pair.includes(k)) pair = [];
    else pair.push(k);
    notice = "";
    result = -1;
    if (pair.length === 2) {
      let ix = recipes.findIndex((a) => a.every((k) => pair.includes(k)));
      if (ix < 0) {
        notice = "No reaction. Try a different pair.";
        tone(180, 110, 0.18);
      } else {
        result = ix + 8;
        notice = known.has(result) ? "Known fusion" : "New discovery!";
        if (!discover(result)) notice += " • This session only";
      }
    }
    render();
  }
  function tile(k, fn) {
    let el = document.createElement("button");
    el.style.setProperty("--c", roster[k][2]);
    el.className = "tile" + (pair.includes(k) ? " picked" : "");
    el.innerHTML =
      '<img src="' +
      photos[k] +
      '"><div>' +
      elements[k] +
      "<small>" +
      roster[k][0] +
      "</small></div>";
    el.onclick = fn;
    return el;
  }
  function render() {
    veil.innerHTML =
      '<section id="lab"><div class="flex heading"><b>ELEMENT FORGE</b><span>' +
      known.size +
      " / " +
      recipes.length +
      ' discovered</span></div><p>Combine two elements. Heroes stay on the field. Mix discoveries again to find rarer forms.</p><div class="labbody"><div id="collection"></div><div id="mix"></div></div></section>';
    let h = $(".heading"),
      grid = $("#collection"),
      mix = $("#mix");
    btn(h, book ? "Mix elements" : "Recipe book", () => {
      book = !book;
      render();
    });
    btn(h, "×", close, "close");
    if (book) {
      for (let [i, [a, b]] of recipes.entries()) {
        const k = i + 8;
        const missing = [a, b].find((n) => n >= 8 && !known.has(n));
        const e = btn(grid, "", () => {
          const [left, right] =
            missing === undefined ? [a, b] : recipes[missing - 8];
          pair = [left];
          book = false;
          pickHero(right);
        });
        e.innerHTML =
          "<small>" +
          formula(k) +
          "</small>" +
          roster[k][0] +
          " · " +
          roster[k][1] +
          (missing === undefined
            ? ""
            : "<small>Mix " + elements[missing] + " first</small>");
        e.title = talents[k];
      }
      grid.className = "book";
    } else
      for (let k = 0; k < roster.length; k++) {
        if (k < 8 || known.has(k)) grid.append(tile(k, () => pickHero(k)));
        else {
          let e = document.createElement("div");
          e.className = "locked";
          e.textContent = "?";
          grid.append(e);
        }
      }
    let k = result >= 0 ? result : pair.length === 1 ? pair[0] : -1;
    mix.innerHTML =
      '<div class="formula">' +
      [0, 1]
        .map((i) => (pair[i] == null ? "Choose" : elements[pair[i]]))
        .join("   +   ") +
      "</div>";
    if (k >= 0) {
      let [name, skill, color, cost] = roster[k];
      mix.style.setProperty("--c", color);
      mix.insertAdjacentHTML(
        "beforeend",
        "<small>" +
          notice +
          '</small><img src="' +
          photos[k] +
          '"><b>' +
          name +
          " · " +
          elements[k] +
          "</b><p>" +
          talents[k] +
          "</p>",
      );
      let base = towers[slot];
      if (k >= 8 && base && recipes[k - 8].includes(base.k)) {
        let delta = cost - roster[base.k][3];
        let evolve = btn(
          mix,
          "Evolve " +
            roster[base.k][0] +
            " · Keep Lv " +
            base.lv +
            " · " +
            delta,
          () => {
            close();
            transform(slot, k, delta);
          },
          "gold",
        );
        evolve.disabled = cash < delta;
      }
      let hire = btn(
        mix,
        "Recruit  ·  " + cost,
        () => {
          close();
          selected = -1;
          choose(k);
        },
        "gold",
      );
      if (cash < cost) {
        hire.disabled = true;
        hire.textContent = "Need " + (cost - cash) + " more gold";
      }
      if (result >= 0)
        btn(mix, "Use in another fusion", () => {
          pair = [k];
          result = -1;
          notice = "";
          book = false;
          render();
        });
    } else {
      mix.innerHTML +=
        "<b>" +
        (notice ? "Try again" : "Discover a hero") +
        "</b><p>" +
        (notice ||
          "Try Earth + Fire to start. Select any known element to inspect its powers or recruit its hero.") +
        "</p>";
    }
    if (pair.length)
      btn(mix, "Clear", () => {
        pair = [];
        result = -1;
        notice = "";
        render();
      });
  }
  render();
}

import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const paint = [
  0xb24f20, 0xe0ebee, 0x214677, 0x4c396b, 0xbd2916, 0x1376a9, 0x35704b,
  0x9eafbf, 0x352833, 0x354a8e, 0x84adc0, 0x426942, 0x342342, 0xbd8772,
  0x6251bc, 0xa4afc2, 0x4e3441, 0x137347, 0xed5413, 0xae6fd6, 0xcea043,
  0x494491, 0xbb2c57, 0x424d88,
];
const plate = 0x364354,
  seal = 0x101820,
  chrome = 0x9ba4a8,
  carbon = 0x20272d,
  trim = 0xc59550;
const pm = new T.PMREMGenerator(renderer),
  studio = new RoomEnvironment();
const env = pm.fromScene(studio, 0.025).texture;
studio.dispose();
pm.dispose();
renderer.setClearColor(0x000000, 0);
scene.environment = env;
scene.environmentIntensity = 0.32;
const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.69,
  roughness: 0.31,
  envMap: env,
  envMapIntensity: 0.47,
});
grain(metal, "metal");
const rubber = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.23,
  roughness: 0.57,
});
const emissive = new T.MeshBasicMaterial({
  vertexColors: true,
  toneMapped: false,
});
const smooth = new T.SphereGeometry(1, 14, 10),
  bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.135);
function shell(p, c, ...a) {
  return mesh(p, smooth, c, ...a);
}
function panel(p, c, ...a) {
  return mesh(p, bevel, c, ...a);
}
// Contoured armor plates, built from cross-sections along the spine.
function loft(p, c, rows, facets = 16, shape = 0.73) {
  let xyz = [],
    idx = [];
  for (let [y, w, d, z = 0, x = 0, peak = 0] of rows)
    for (let j = 0; j < facets; j++) {
      let u = (tau * j) / facets,
        s = (v) => Math.sign(v) * Math.abs(v) ** shape;
      xyz.push(
        x + w * s(sin(u)),
        y + peak * Math.max(0, cos(u)) ** 4,
        z + d * s(cos(u)),
      );
    }
  for (let i = 1; i < rows.length; i++)
    for (let j = 0; j < facets; j++) {
      let lo = (i - 1) * facets + j,
        hi = (i - 1) * facets + ((j + 1) % facets);
      idx.push(lo, hi, lo + facets, hi, hi + facets, lo + facets);
    }
  for (let j = 1; j < facets - 1; j++) {
    let n = (rows.length - 1) * facets;
    idx.push(0, j + 1, j, n, n + j, n + j + 1);
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return mesh(p, geo, c, 0, 0, 0, 1);
}
function weld(g) {
  g.updateWorldMatrix(true, true);
  const inv = g.matrixWorld.clone().invert(),
    parts = [[], [], []];
  g.traverse((o) => {
    if (!o.isMesh) return;
    let a = o.geometry.clone();
    a.deleteAttribute("uv");
    if (!a.index)
      a.setIndex(
        Array.from({ length: a.attributes.position.count }, (_, i) => i),
      );
    a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let col = o.material.color,
      cc = new Float32Array(a.attributes.position.count * 3);
    for (let i = 0; i < cc.length; i += 3) col.toArray(cc, i);
    a.setAttribute("color", new T.BufferAttribute(cc, 3));
    parts[
      o.material.isMeshBasicMaterial
        ? 2
        : [seal, carbon].includes(col.getHex())
          ? 1
          : 0
    ].push(a);
  });
  g.clear();
  parts.forEach((a, i) => {
    if (!a.length) return;
    let m = new T.Mesh(mergeGeometries(a), [metal, rubber, emissive][i]);
    m.castShadow = m.receiveShadow = i < 2;
    g.add(m);
  });
  return g;
}
// Compact equipment mounted on hardpoints, shared by all three views.
function signature(k, rig, head, chest, glow, col) {
  for (const s of [-1, 1]) {
    const pod = group(rig, s * 0.36, 0.08, -0.16);
    const stripe = (p, y, w = 0.2, c = glow) =>
      panel(p, c, 0, y, 0.142, w, 0.038, 0.024);
    if ([3, 12, 15, 21].includes(k)) {
      // Angled scabbards, wrapped grips and an offset optical sight.
      if (k !== 12 || s === 1) {
        const sheath = group(rig, s * 0.23, 0.06, -0.24);
        sheath.rotation.z = -s * (k === 15 ? 1.04 : k === 3 ? 0.49 : 0.76);
        panel(sheath, carbon, 0, -0.15, 0, 0.138, 1.34, 0.131);
        panel(sheath, chrome, 0, 0.5, 0, 0.34, 0.06, 0.15);
        bar(sheath, seal, [0, 0.5, 0], [0, 0.97, 0], 0.068);
        for (let j = 0; j < 5; j++)
          panel(
            sheath,
            j === 4 ? glow : col,
            0,
            0.56 + j * 0.09,
            0,
            0.143,
            0.052,
            0.144,
          ).rotation.z = 0.2;
      }
      if (k === 12 && s < 0) {
        panel(head, carbon, -0.2, 0.01, 0.09, 0.16, 0.21, 0.21);
        bar(head, glow, [-0.2, 0.04, 0.18], [-0.2, 0.04, 0.23], 0.056);
        for (let j = 0; j < 3; j++)
          panel(
            pod,
            plate,
            -j * 0.055,
            0.26 - j * 0.13,
            0,
            0.44,
            0.15,
            0.46,
          ).rotation.z = 0.3;
      }
      if (k === 21)
        panel(
          head,
          chrome,
          s * 0.148,
          0.09,
          0.168,
          0.14,
          0.067,
          0.073,
        ).rotation.z = s * 0.28;
      continue;
    }
    if (k === 8) {
      // Volcano vents: layered basalt with a visible molten core.
      pod.rotation.z = -s * 0.32;
      pod.rotation.x = -0.23;
      for (let j = 0; j < 3; j++) {
        const y = 0.08 + j * 0.22;
        bar(
          pod,
          j === 1 ? col : carbon,
          [0, y - 0.18, 0],
          [0, y, 0],
          0.26 - j * 0.018,
          0.87,
          6,
        );
        bar(pod, glow, [0, y, 0], [0, y + 0.044, 0], 0.188, 1, 6);
      }
      bar(pod, "!#ffbd3a", [0, 0.56, 0], [0, 0.58, 0], 0.12, 1, 6);
      panel(
        chest,
        glow,
        s * 0.146,
        0.67,
        0.235,
        0.29,
        0.078,
        0.065,
      ).rotation.z = s * 0.61;
      panel(head, carbon, s * 0.166, -0.05, 0.088, 0.099, 0.25, 0.21);
      continue;
    }
    if (k === 18) {
      // Split swept jet vanes with pale ceramic leading edges.
      pod.rotation.x = -0.68;
      pod.rotation.z = -s * 0.81;
      for (let j = 0; j < 3; j++) {
        const x = s * j * 0.18,
          h = 1.12 - j * 0.26;
        const vane = group(pod, x, -j * 0.11, -j * 0.054);
        vane.rotation.z = -s * j * 0.21;
        loft(
          vane,
          j === 0 ? 0xffe7b0 : col,
          [
            [-0.14, 0.082, 0.1],
            [0.23, 0.116, 0.11],
            [h, 0.012, 0.024, -0.21, s * 0.08],
          ],
          6,
        );
        bar(
          vane,
          j === 0 ? "!#ff7422" : "!#ffdd58",
          [0, 0.02, 0.104],
          [s * 0.077, h, -0.18],
          0.046,
          0,
          4,
        );
      }
      panel(
        head,
        0xffdda2,
        s * 0.151,
        0.046,
        0.034,
        0.062,
        0.146,
        0.31,
      ).rotation.x = 0.45;
      bar(
        chest,
        "!#ffe88b",
        [0, 0.51, 0.22],
        [s * 0.31, 0.85, 0.184],
        0.054,
        0.24,
        4,
      );
      continue;
    }
    if ([4, 6, 11, 13, 17].includes(k)) {
      const fuel = [4, 13].includes(k),
        h = k === 13 ? 0.91 : k === 17 ? 0.68 : 0.52;
      pod.rotation.z = -s * 0.18;
      bar(pod, carbon, [0, -0.43, 0], [0, h, 0], 0.183, 1, 10);
      bar(
        pod,
        fuel ? col : plate,
        [0, -0.31, 0],
        [0, h - 0.12, 0],
        0.197,
        1,
        10,
      );
      for (let y of [-0.29, h - 0.12, h])
        bar(
          pod,
          y === h ? chrome : seal,
          [0, y - 0.04, 0],
          [0, y + 0.04, 0],
          0.207,
        );
      bar(pod, glow, [0, h + 0.04, 0], [0, h + 0.06, 0], 0.132);
      if (k === 13)
        for (let j = 0; j < 3; j++)
          panel(pod, glow, 0, h - 0.23 - j * 0.105, 0.188, 0.118, 0.037, 0.02);
      if (!fuel) {
        for (let j = 0; j < 3; j++)
          mesh(
            pod,
            gem,
            j === 1 ? 0x8cad3d : col,
            s * (0.12 + j * 0.085),
            0.3 - j * 0.12,
            0.06,
            0.096,
            0.29,
            0.089,
          ).rotation.z = -s * (0.52 + j * 0.34);
        if (k === 17)
          bar(pod, chrome, [s * 0.14, 0.4, 0], [s * 0.26, 1, 0], 0.024);
        if (k === 11)
          for (let j = 0; j < 3; j++)
            bar(
              pod,
              trim,
              [s * 0.11, 0.29 - j * 0.13, 0.16],
              [s * 0.41, 0.45 - j * 0.1, 0.22],
              0.085,
              0,
              5,
            );
      }
      continue;
    }
    if (k === 9 || k === 22 || k === 23) {
      // Twin recoil housings. Sol carries a cold and a hot barrel.
      pod.position.set(s * 0.51, 0.44, -0.09);
      pod.rotation.x = k === 22 ? -0.39 : -0.12;
      const light = k === 23 ? (s === 1 ? "!#ff8738" : "!#74cfff") : glow;
      panel(pod, carbon, 0, -0.15, -0.19, 0.287, 0.52, 0.44);
      panel(pod, col, 0, 0.06, 0, 0.337, 0.28, 0.78);
      for (let j = 0; j < (k === 9 ? 2 : 1); j++) {
        let x = k === 9 ? (j - 0.5) * 0.17 : 0,
          r = k === 9 ? 0.072 : 0.13;
        bar(pod, plate, [x, 0.06, 0.29], [x, 0.06, 0.64], r);
        bar(pod, light, [x, 0.06, 0.64], [x, 0.06, 0.66], r * 0.72);
      }
      for (let j = 0; j < 3; j++)
        panel(pod, light, 0, 0.209, j * 0.112 - 0.17, 0.21, 0.013, 0.045);
      continue;
    }
    if (k >= 8) {
      const count = k === 10 ? 3 : k === 16 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const fin = group(pod, s * (0.05 + j * 0.137), 0.16 - j * 0.14, 0);
        fin.rotation.z =
          -s *
          ((k === 14 ? 1.01 : k === 20 ? 0.04 : k === 19 ? 0.69 : 0.36) +
            j * 0.32);
        const h = k === 20 ? 0.61 : k === 14 ? 0.83 : 0.71 - j * 0.1;
        panel(fin, carbon, 0, 0.09, 0, 0.32, h, 0.28);
        panel(fin, k === 19 ? chrome : col, 0, 0.19, 0, 0.287, h, 0.301);
        for (let a = 0; a < (k === 20 ? 3 : 1); a++)
          stripe(
            fin,
            0.12 + h * 0.46 - a * 0.121,
            0.223,
            a ? plate : glow,
          ).position.z = 0.16;
        if (k === 16 || k === 10)
          bar(
            fin,
            k === 10 ? 0x99e3fa : plate,
            [0, 0.38, 0],
            [0, 0.8, 0],
            0.145,
            0,
            4,
          );
      }
      if (k === 20 && s === 1)
        panel(head, trim, 0, 0.22, -0.05, 0.084, 0.1, 0.4);
    }
  }
}

function suit(k) {
  const root = new T.Group(),
    torso = group(root, 0, 1.35, 0),
    arm = group(torso, 0.365, 0.85, 0),
    left = group(torso, -0.365, 0.85, 0);
  const chest = group(torso),
    head = group(torso, 0, 1.195, 0.01),
    rig = group(torso, 0, 0.71, -0.205);
  const col = paint[k],
    glow = "!" + roster[k][2],
    edge = [0, 2, 4, 6, 8, 11, 18].includes(k) ? trim : chrome;
  const heavy = k === 0 || guard(k) || k === 8,
    blade = [3, 12, 15, 21].includes(k),
    wings = [2, 9, 14, 17, 19, 22, 23].includes(k);
  const width =
    k === 8 ? 1.21 : k === 18 ? 0.92 : heavy ? 1.079 : blade ? 0.93 : 1;
  torso.scale.x = width;
  // Hip harness, segmented flexible abdomen and articulated cuirass.
  loft(chest, seal, [
    [-0.11, 0.175, 0.126],
    [0.09, 0.264, 0.168],
    [0.29, 0.221, 0.16],
    [0.53, 0.26, 0.189],
    [0.78, 0.384, 0.195],
    [0.92, 0.31, 0.157],
    [0.98, 0.13, 0.112],
  ]);
  loft(chest, plate, [
    [-0.065, 0.122, 0.16, 0, 0, -0.038],
    [0.063, 0.269, 0.175],
    [0.136, 0.262, 0.181],
  ]);
  loft(chest, carbon, [
    [0.114, 0.269, 0.189],
    [0.199, 0.24, 0.177],
  ]);
  panel(chest, chrome, 0, 0.155, 0.185, 0.132, 0.078, 0.04);
  panel(chest, carbon, 0, 0.155, 0.209, 0.098, 0.051, 0.014);
  for (let j = 0; j < 4; j++) {
    let y = 0.192 + j * 0.093,
      r = 0.223 + 0.01 * j;
    loft(chest, j === 3 ? col : plate, [
      [y, r * 0.86, 0.167, 0.011, 0, -0.032],
      [y + 0.042, r, 0.182, 0.012, 0, -0.035],
      [y + 0.093, r, 0.187, 0.012, 0, -0.02],
      [y + 0.105, r * 0.94, 0.18, 0.01],
    ]);
  }
  loft(chest, plate, [
    [0.51, 0.265, 0.189, 0, 0, -0.063],
    [0.675, 0.349, 0.236],
    [0.87, 0.377, 0.21],
    [0.954, 0.247, 0.182],
  ]);
  loft(chest, carbon, [
    [0.921, 0.182, 0.165],
    [1.13, 0.119, 0.123],
  ]);
  for (let i = 0; i < 5; i++)
    mesh(
      chest,
      cyl(20),
      i % 2 ? plate : seal,
      0,
      0.99 + i * 0.026,
      0,
      0.14 - i * 0.004,
      0.019,
    );
  for (let s of [-1, 1]) {
    let pec = group(chest, 0, 0, 0);
    loft(
      pec,
      col,
      [
        [0.617, 0.111, 0.062, 0.165, 0.154 * s, -0.042],
        [0.648, 0.14, 0.073, 0.174, 0.158 * s, -0.033],
        [0.803, 0.152, 0.087, 0.161, 0.166 * s],
        [0.885, 0.125, 0.063, 0.137, 0.175 * s],
        [0.907, 0.098, 0.056, 0.127, 0.169 * s],
      ],
      12,
      0.57,
    ).rotation.z = -0.105 * s;
    panel(chest, edge, s * 0.183, 0.885, 0.17, 0.272, 0.039, 0.065).rotation.z =
      -s * 0.18;
    panel(
      chest,
      carbon,
      s * 0.199,
      0.705,
      0.252,
      0.206,
      0.038,
      0.018,
    ).rotation.z = s * 0.12;
    panel(chest, glow, s * 0.197, 0.708, 0.264, 0.146, 0.012, 0.01).rotation.z =
      s * 0.12;
    for (let j = 0; j < 3; j++)
      panel(
        chest,
        seal,
        s * (0.115 + 0.036 * j),
        0.802,
        0.247,
        0.018,
        0.061,
        0.012,
      ).rotation.z = -s * 0.35;
    for (let j = 0; j < 3; j++)
      panel(
        chest,
        carbon,
        s * (0.226 + j * 0.014),
        0.337 + j * 0.082,
        0.106,
        0.064,
        0.11,
        0.091,
      ).rotation.z = -s * 0.29;
    panel(chest, plate, s * 0.244, 0.13, 0.059, 0.099, 0.141, 0.19).rotation.z =
      s * 0.09;
    panel(chest, edge, s * 0.247, 0.158, 0.161, 0.053, 0.024, 0.013);
    panel(chest, plate, s * 0.301, 0.86, -0.09, 0.11, 0.27, 0.23).rotation.z =
      -s * 0.22;
  }
  loft(
    chest,
    seal,
    [
      [0.528, 0.036, 0.042, 0.203],
      [0.698, 0.085, 0.047, 0.229],
      [0.873, 0.058, 0.047, 0.19],
    ],
    8,
  );
  panel(chest, edge, 0, 0.717, 0.268, 0.056, 0.199, 0.032);
  panel(chest, glow, 0, 0.723, 0.286, 0.025, 0.157, 0.012);
  // Helmet with a recessed wraparound optical strip, jaw plates and air intakes.
  loft(
    head,
    col,
    [
      [-0.164, 0.081, 0.105, 0.026],
      [-0.088, 0.143, 0.153, 0.018],
      [0.025, 0.166, 0.193],
      [0.117, 0.159, 0.173, -0.012],
      [0.173, 0.116, 0.131, -0.015],
      [0.203, 0.056, 0.071, -0.02],
      [0.209, 0.02, 0.022, -0.02],
    ],
    20,
    0.84,
  );
  loft(
    head,
    seal,
    [
      [-0.072, 0.135, 0.097, 0.089, 0, -0.012],
      [0.015, 0.165, 0.123, 0.092, 0, -0.02],
      [0.078, 0.156, 0.107, 0.076],
    ],
    16,
    0.64,
  );
  loft(
    head,
    heavy ? plate : col,
    [
      [0.051, 0.158, 0.12, 0.082, 0, -0.026],
      [0.072, 0.167, 0.125, 0.076, 0, -0.024],
      [0.122, 0.15, 0.129, 0.048],
      [0.177, 0.097, 0.107, 0.019],
    ],
    16,
    0.7,
  );
  loft(
    head,
    plate,
    [
      [-0.194, 0.073, 0.082, 0.084],
      [-0.162, 0.105, 0.095, 0.093],
      [-0.079, 0.125, 0.091, 0.096, 0, 0.023],
      [-0.053, 0.098, 0.076, 0.103, 0, 0.018],
    ],
    12,
    0.65,
  );
  for (let s of [-1, 1]) {
    let lens = group(head, s * 0.073, -0.004, 0.21);
    lens.rotation.z = s * 0.209;
    lens.rotation.y = s * 0.208;
    panel(lens, glow, 0, 0, 0, 0.129, 0.024, 0.016);
    panel(lens, "!#ebffff", -0.011 * s, 0.003, 0.009, 0.095, 0.008, 0.003);
    panel(head, col, s * 0.12, -0.091, 0.121, 0.065, 0.131, 0.112).rotation.z =
      -s * 0.34;
    panel(head, edge, s * 0.104, -0.072, 0.18, 0.026, 0.108, 0.021).rotation.z =
      -s * 0.54;
    bar(
      head,
      plate,
      [s * 0.14, 0.004, -0.022],
      [s * 0.19, 0.004, -0.022],
      0.072,
      1,
      16,
    );
    bar(
      head,
      edge,
      [s * 0.187, 0.004, -0.022],
      [s * 0.194, 0.004, -0.022],
      0.046,
      1,
      16,
    );
    if (k % 4 === 1 || blade)
      panel(
        head,
        col,
        s * 0.166,
        0.067,
        -0.037,
        0.027,
        0.16,
        0.074,
      ).rotation.x = -0.36;
    for (let j = 0; j < 3; j++)
      panel(
        head,
        seal,
        s * 0.056,
        -0.112 - j * 0.02,
        0.188,
        0.048,
        0.009,
        0.013,
      ).rotation.z = -0.3 * s;
    if (k === 0 || k === 16) {
      panel(head, plate, s * 0.159, 0.068, -0.018, 0.031, 0.051, 0.18);
      for (let j = 0; j < 3; j++)
        panel(
          head,
          seal,
          s * 0.179,
          0.069,
          -0.046 + j * 0.035,
          0.009,
          0.038,
          0.016,
        );
    }
    if (heavy)
      panel(
        head,
        carbon,
        s * 0.066,
        0.166,
        0.042,
        0.041,
        0.057,
        0.192,
      ).rotation.x = 0.32;
  }
  panel(head, seal, 0, -0.112, 0.194, 0.051, 0.091, 0.025);
  panel(head, edge, 0, -0.168, 0.181, 0.094, 0.024, 0.019);
  for (let s of [-1, 1]) {
    panel(
      head,
      seal,
      s * 0.074,
      -0.014,
      0.207,
      0.156,
      0.052,
      0.012,
    ).rotation.z = 0.201 * s;
    panel(head, plate, s * 0.142, -0.023, 0.129, 0.025, 0.061, 0.081);
    bar(
      head,
      chrome,
      [s * 0.188, 0.004, -0.022],
      [s * 0.198, 0.004, -0.022],
      0.023,
      1,
      12,
    );
    for (let j = 0; j < 4; j++)
      panel(
        chest,
        seal,
        s * (0.147 + j * 0.025),
        0.596,
        0.196,
        0.013,
        0.049,
        0.015,
      ).rotation.z = 0.3 * s;
  }
  if (k % 3 === 1)
    panel(head, edge, 0, 0.124, 0.153, 0.04, 0.13, 0.034).rotation.x = -0.65;
  // Individual leg chains and plated boots.
  for (let s of [-1, 1]) {
    let hip = group(root, s * 0.159, 1.36, 0),
      thigh = group(hip),
      shin = group(hip, 0, -0.633, 0),
      lower = group(shin);
    hip.rotation.x = s === 1 ? -0.175 : 0.08;
    hip.rotation.z = s * 0.141;
    shin.rotation.x = s === 1 ? 0.224 : 0.102;
    shell(thigh, carbon, 0, -0.29, 0, 0.148, 0.362, 0.161);
    loft(
      thigh,
      col,
      [
        [-0.534, 0.112, 0.108, 0.02],
        [-0.444, 0.129, 0.143, 0.025],
        [-0.216, 0.152, 0.153, 0.023],
        [-0.129, 0.134, 0.138, 0.006],
      ],
      12,
    );
    panel(
      thigh,
      plate,
      s * 0.134,
      -0.296,
      -0.016,
      0.062,
      0.348,
      0.172,
    ).rotation.x = -0.13;
    if (heavy || blade) {
      panel(thigh, seal, s * 0.165, -0.238, 0.005, 0.066, 0.24, 0.182);
      for (let j = 0; j < 2; j++) {
        panel(
          thigh,
          plate,
          s * 0.211,
          -0.23,
          0.046 - j * 0.086,
          0.047,
          0.183,
          0.071,
        );
        panel(
          thigh,
          edge,
          s * 0.235,
          -0.197,
          0.046 - j * 0.086,
          0.016,
          0.029,
          0.048,
        );
      }
    }
    panel(thigh, edge, s * 0.167, -0.253, 0.014, 0.012, 0.184, 0.038);
    loft(thigh, seal, [
      [-0.458, 0.137, 0.152, 0.016],
      [-0.408, 0.139, 0.154, 0.018],
    ]);
    shell(lower, seal, 0, 0, 0, 0.129, 0.139, 0.144);
    loft(lower, plate, [
      [-0.51, 0.093, 0.107],
      [-0.361, 0.103, 0.136],
      [-0.17, 0.134, 0.158, -0.018],
      [-0.074, 0.118, 0.132],
    ]);
    loft(
      lower,
      col,
      [
        [-0.501, 0.069, 0.069, 0.05],
        [-0.39, 0.083, 0.071, 0.07],
        [-0.205, 0.116, 0.092, 0.079],
        [-0.138, 0.108, 0.083, 0.064],
      ],
      10,
    );
    panel(lower, edge, 0, -0.315, 0.154, 0.024, 0.211, 0.021).rotation.x =
      0.141;
    loft(
      lower,
      chrome,
      [
        [-0.105, 0.082, 0.068, 0.107],
        [-0.025, 0.121, 0.074, 0.109],
        [0.081, 0.104, 0.076, 0.111],
        [0.111, 0.076, 0.06, 0.104],
      ],
      10,
    );
    panel(lower, seal, 0, -0.018, 0.183, 0.136, 0.029, 0.013);
    let boot = group(lower, 0, -0.523, 0);
    boot.rotation.x = -hip.rotation.x - shin.rotation.x;
    boot.rotation.y = s * 0.13;
    boot.rotation.z = -s * 0.141;
    panel(boot, carbon, 0, -0.137, 0.074, 0.244, 0.074, 0.47);
    loft(boot, plate, [
      [-0.111, 0.122, 0.222, 0.068],
      [-0.059, 0.124, 0.214, 0.059],
      [0.009, 0.113, 0.156, 0.018],
      [0.061, 0.11, 0.118],
    ]);
    panel(boot, col, 0, -0.064, 0.215, 0.226, 0.092, 0.16);
    weld(thigh);
    weld(lower);
  }
  // Shoulder, elbow, wrist and hand are independent of the torso.
  for (let s of [-1, 1]) {
    let shoulder = s === 1 ? arm : left,
      upper = group(shoulder),
      elbow = group(shoulder, 0, -0.435, 0),
      fore = group(elbow);
    shoulder.rotation.z = s * 0.251;
    shoulder.rotation.x = 0.11;
    elbow.rotation.x = -0.49;
    shell(upper, seal, 0, -0.17, 0, 0.122, 0.268, 0.134);
    loft(upper, plate, [
      [-0.368, 0.099, 0.108],
      [-0.239, 0.122, 0.132],
      [-0.129, 0.125, 0.126],
    ]);
    let pad = group(upper, s * 0.049, 0, 0);
    pad.scale.setScalar(heavy ? 1.24 : 1);
    if (k === 8) {
      for (let j = 0; j < 3; j++) {
        const x = s * (0.049 + j * 0.062),
          y = 0.14 - j * 0.115;
        panel(
          pad,
          j === 1 ? 0x602928 : carbon,
          x,
          y,
          0,
          0.37,
          0.126,
          0.46,
        ).rotation.z = s * 0.22;
        panel(pad, glow, x, y - 0.041, 0.23, 0.31, 0.032, 0.021).rotation.z =
          s * 0.22;
      }
    }
    if (k === 18) {
      panel(pad, 0xffdda2, 0, 0.084, 0, 0.34, 0.125, 0.36).rotation.z =
        -s * 0.35;
      bar(
        fore,
        "!#ffd14d",
        [s * 0.12, -0.48, 0],
        [s * 0.23, 0.15, -0.25],
        0.076,
        0,
        4,
      );
    }
    loft(pad, carbon, [
      [-0.177, 0.147, 0.154],
      [-0.108, 0.168, 0.182],
      [0.052, 0.142, 0.159],
    ]);
    loft(
      pad,
      col,
      [
        [-0.123, 0.172, 0.183],
        [-0.057, 0.176, 0.189],
        [0.061, 0.157, 0.168],
        [0.105, 0.104, 0.121],
        [0.118, 0.063, 0.077],
      ],
      16,
    );
    loft(pad, edge, [
      [-0.133, 0.172, 0.184],
      [-0.112, 0.173, 0.184],
    ]);
    for (let j = 0; j < 3; j++)
      panel(
        pad,
        plate,
        s * (0.111 - 0.029 * j),
        0.056,
        0.121,
        0.017,
        0.063,
        0.046,
      ).rotation.z = -s * 0.47;
    panel(pad, glow, s * 0.171, -0.055, 0.002, 0.012, 0.023, 0.154);
    for (let j = 0; j < 3; j++)
      panel(upper, seal, 0, -0.259 - j * 0.033, 0.124, 0.092, 0.017, 0.021);
    shell(fore, seal, 0, 0, 0, 0.103, 0.11, 0.12);
    loft(fore, col, [
      [-0.382, 0.085, 0.088],
      [-0.303, 0.105, 0.107],
      [-0.166, 0.129, 0.139],
      [-0.087, 0.122, 0.124],
      [-0.04, 0.095, 0.105],
    ]);
    panel(fore, plate, 0, -0.208, 0.115, 0.103, 0.215, 0.046).rotation.x =
      0.114;
    for (let j = 0; j < 3; j++)
      panel(
        fore,
        carbon,
        s * 0.106,
        -0.139 - j * 0.045,
        0.041,
        0.04,
        0.024,
        0.111,
      );
    panel(fore, glow, 0, -0.19, 0.142, 0.035, 0.122, 0.018).rotation.x = 0.114;
    mesh(fore, cyl(16), carbon, 0, -0.374, 0, 0.102, 0.077);
    panel(fore, seal, 0, -0.484, 0.014, 0.149, 0.171, 0.157);
    for (let j = 0; j < 4; j++) {
      panel(
        fore,
        plate,
        s * 0.024,
        -0.445 - j * 0.039,
        0.076,
        0.118,
        0.036,
        0.083,
      );
      panel(
        fore,
        carbon,
        -s * 0.061,
        -0.444 - j * 0.039,
        0.055,
        0.068,
        0.037,
        0.102,
      );
    }
    panel(
      fore,
      plate,
      -s * 0.076,
      -0.449,
      0.108,
      0.061,
      0.113,
      0.062,
    ).rotation.z = s * 0.46;
    if (s === 1) {
      let tool = group(k === 0 || k === 8 ? elbow : fore, 0, -0.49, 0.054);
      if (k === 0 || k === 8) {
        tool.rotation.set(1.06, 0.32, -0.61);
        bar(tool, plate, [0, -0.36, 0], [0, 1.04, 0], 0.036, 1, 14);
        for (let j = 0; j < 7; j++)
          mesh(tool, cyl(12), seal, 0, 0.12 + j * 0.092, 0, 0.044, 0.039);
        for (let [x, r, c] of [
          [0, 0.51, plate],
          [-0.29, 0.08, edge],
          [0.29, 0.08, edge],
          [-0.36, 0.09, carbon],
          [0.36, 0.09, carbon],
        ])
          panel(tool, c, x, 0.941, 0, r, 0.331, 0.281);
        for (let s of [-1, 1])
          panel(tool, glow, s * 0.169, 0.938, 0.144, 0.035, 0.23, 0.015);
        if (k === 8) {
          tool.scale.setScalar(1.16);
          for (const side of [-1, 1]) {
            panel(tool, glow, side * 0.31, 0.94, 0, 0.073, 0.41, 0.35);
            panel(tool, carbon, side * 0.415, 0.94, 0, 0.138, 0.43, 0.38);
          }
        }
        weld(tool);
      } else if (guard(k) || k === 20) {
        let shield = group(tool, -0.06, 0.19, 0.21);
        shield.rotation.y = 0.32;
        for (let [r, z, c] of [
          [0.65, 0, plate],
          [0.594, 0.045, edge],
          [0.559, 0.074, col],
          [0.394, 0.11, seal],
          [0.32, 0.129, plate],
        ]) {
          let o = mesh(shield, cyl(8, 0.955), c, 0, 0, z, r, 0.074, r);
          o.rotation.x = PI / 2;
        }
        for (let i = 0; i < 8; i++) {
          let a = (i * PI) / 4;
          panel(
            shield,
            chrome,
            sin(a) * 0.47,
            cos(a) * 0.47,
            0.12,
            0.036,
            0.107,
            0.022,
          ).rotation.z = -a;
          bar(
            shield,
            seal,
            [sin(a) * 0.567, cos(a) * 0.567, 0.06],
            [sin(a) * 0.567, cos(a) * 0.567, 0.103],
            0.023,
          );
        }
        hoop(shield, glow, 0, 0, 0.181, 0.305, 0.016).rotation.x = 0;
      } else if (!blade && !wings && ![4, 6, 18].includes(k)) {
        tool.rotation.set(0.79, 0.08, -0.36);
        bar(tool, chrome, [0, -0.63, 0], [0, 1.37, 0], 0.027, 1, 12);
        for (let j = -1; j <= 1; j++)
          bar(
            tool,
            j === 0 ? glow : col,
            [0, 1.09, 0],
            [j * 0.152, 1.39 - 0.124 * Math.abs(j), 0],
            0.058,
            0,
            6,
          );
      }
    }
    if (k === 4 || k === 18 || k === 6) {
      for (let j = 0; j < 3; j++) {
        panel(fore, plate, s * 0.12, -0.17 - j * 0.094, 0, 0.09, 0.081, 0.28);
        panel(fore, glow, s * 0.17, -0.17 - j * 0.094, 0, 0.02, 0.036, 0.19);
      }
      bar(fore, glow, [0, -0.54, 0.04], [0, -0.61, 0.04], 0.073);
    }
    if (k === 2 || k === 9 || k === 22)
      for (let j = 0; j < 3; j++)
        bar(
          fore,
          glow,
          [s * 0.084, -0.33, 0.12 - j * 0.056],
          [s * 0.16, -0.73, 0.43 - j * 0.056],
          0.025,
          0,
          5,
        );
    if (blade) {
      bar(fore, glow, [0, -0.49, 0.09], [s * 0.321, -0.35, 1.29], 0.044, 0, 4);
      panel(fore, edge, 0, -0.49, 0.17, 0.27, 0.044, 0.04);
    }
    weld(upper);
    weld(fore);
  }
  for (let s of [-1, 1]) {
    panel(rig, plate, s * 0.144, 0, -0.091, 0.216, 0.52, 0.167);
    panel(rig, glow, s * 0.144, -0.23, -0.181, 0.107, 0.047, 0.012);
    if (k === 2 || k === 1)
      for (let j = 0; j < 3; j++) {
        let fin = group(rig, s * (0.29 + j * 0.079), 0.09 - j * 0.105, -0.14);
        fin.rotation.z = -s * (0.52 + j * 0.29);
        panel(fin, col, 0, 0.37, 0, 0.128, 0.86 - j * 0.091, 0.071);
        panel(fin, glow, s * 0.047, 0.37, 0.038, 0.016, 0.73 - j * 0.09, 0.01);
      }
  }
  signature(k, rig, head, chest, glow, col);
  weld(chest);
  weld(head);
  weld(rig);
  return root;
}

const bay = new T.Scene(),
  lens = new T.PerspectiveCamera(32, 1, 0.05, 40);
bay.environment = env;
bay.environmentIntensity = 0.5;
function spot(color, power, x, y, z) {
  let l = new T.DirectionalLight(color, power);
  l.position.set(x, y, z);
  bay.add(l);
  return l;
}
spot(0xffdfc3, 2.48, 4, 4, 3);
spot(0x78bcff, 3.81, -3, 2, -2);
spot(0xffffff, 3, 2, 2, -3);
bay.add(new T.HemisphereLight(0xc9dbff, 0x343649, 0.56));
const unitModel = legionary();
const models = roster.map((_, i) => suit(i));
function portrait(i) {
  let o = models[i];
  bay.add(o);
  o.rotation.y = 0.405;
  lens.position.set(0, 2.38, i >= 8 ? 3.96 : 2.23);
  lens.lookAt(0, i >= 8 ? 2.41 : 2.25, 0);
  renderer.setSize(192, 192, false);
  renderer.render(bay, lens);
  bay.remove(o);
  return canvas.toDataURL();
}
let photos = models.map((_, i) => portrait(i));
resize();
// The training floor owns its targets, lights and transient meshes.
// Preview playback stays independent of the battle clock and saved game.
let frozen = false,
  slowPreview = false,
  viewOffset = 0,
  magnification = 1;
function playState(hold = false) {
  frozen = hold;
  $("#hold").textContent = hold ? "Play" : "Pause";
  $("#hold").setAttribute("aria-pressed", String(hold));
  $("#slow").setAttribute("aria-pressed", String(slowPreview));
}
$("#numbers").onclick = () => {
  const off = $("#impacts").classList.toggle("quiet");
  $("#numbers").textContent = off ? "Show hits" : "Hide hits";
};
$("#hold").onclick = () => playState(!frozen);
$("#slow").onclick = () => {
  slowPreview = !slowPreview;
  playState(frozen);
};
$("#again").onclick = () =>
  foeView ? enemyRange(foeIndex) : selectLevel(trialLevel);
$("#stepFrame").onclick = () => {
  playState(true);
  if (foeView) playEnemy(1 / 30);
  else showAttack(1 / (30 * 0.64));
};
$("#resetView").onclick = () => {
  viewOffset = 0;
  magnification = 1;
};
function frameTrial() {
  const { cam } = stage;
  const wall = !foeView && [11, 16].includes(shown);
  const angle = (foeView ? 0.63 : wall ? 0.59 : 0.26) + viewOffset;
  const ratio = innerWidth / innerHeight;
  let span = trialRange === 2 ? 7.95 : 6.92;
  if (foeView) span = foeDistance === 2 ? 7.75 : 6.85;
  else if ([3, 12, 16, 20, 21].includes(shown)) span = 8.12;
  else if ([5, 7, 13, 15, 23].includes(shown)) span = 7.95;
  const w = Math.max(span, ratio * (foeView ? 4.36 : 4.08)) / magnification;
  const center = -w * 0.32;
  cam.left = -w;
  cam.right = w;
  cam.top = w / ratio;
  cam.bottom = -cam.top;
  cam.updateProjectionMatrix();
  cam.position.set(
    center * cos(angle) + 12.5 * sin(angle),
    foeView ? 8.4 : 7.8,
    12.5 * cos(angle) - center * sin(angle),
  );
  cam.lookAt(center * cos(angle), foeView ? 1.53 : 1.22, -center * sin(angle));
  cam.updateMatrixWorld();
}
function resetFeedback() {
  $("#impacts").replaceChildren();
  $("#summary").textContent = "Ready";
  if (stage) stage.readouts = new Map();
}
function hitReadout(m, loss, status, height) {
  const { readouts, cam } = stage;
  let entry = readouts.get(m);
  if (!entry) {
    const tag = document.createElement("div");
    tag.className = "impact";
    tag.innerHTML = "<strong></strong><span></span><i></i>";
    $("#impacts").append(tag);
    entry = { tag, loss: 0 };
    readouts.set(m, entry);
  }
  entry.height = height;
  const { tag } = entry;
  const point = lift(m.o.position, height).project(cam);
  entry.x = (1 + point.x) * 50;
  entry.y = (1 - point.y) * 50;
  const value = Math.round(loss);
  if (entry.loss !== value || entry.status !== status) {
    entry.loss = value;
    entry.status = status;
    tag.children[0].textContent =
      value > 0 ? "−" + value : value < 0 ? "+" + Math.abs(value) : "";
    tag.children[1].textContent = status;
    tag.style.setProperty(
      "--hp",
      100 * clamp(m.hull === undefined ? m.hp / m.max : m.hull / 100) + "%",
    );
    tag.classList.toggle("benefit", value < 0 || status === "Shielded");
  }
}
function paintFeedback() {
  const items = Array.from(stage.readouts.values()).sort((a, b) => a.y - b.y);
  let total = 0,
    damaged = 0;
  const placed = [];
  for (const entry of items) {
    const { tag, loss, status } = entry;
    if (loss > 0) {
      total += loss;
      damaged++;
    }
    let y = Math.min(81, entry.y),
      x = Math.max(35, Math.min(96, entry.x));
    const w = status ? 8.8 : 4.6;
    while (
      y > 19 &&
      placed.some(
        (p) =>
          Math.abs(p.x - x) < (p.w + w) / 2 &&
          Math.abs(p.y - y) < (3.2 * innerWidth) / innerHeight,
      )
    )
      y -= (3.25 * innerWidth) / innerHeight;
    y = Math.max(18, y);
    placed.push({ x, y, w });
    tag.style.left = x + "%";
    tag.style.top = y + "%";
  }
  const line = damaged
    ? damaged + " hit  ·  " + total + (foeView ? " armor lost" : " damage")
    : items.length
      ? items.length + (items.some((e) => e.loss < 0) ? " healed" : " shielded")
      : stage.age < 0.27
        ? "Ready"
        : "Windup";
  if ($("#summary").textContent !== line) $("#summary").textContent = line;
}
function reactToStrike(m, dt, wall) {
  if (m.hit > 0 && m.max - m.hp > m.lastLoss) {
    m.reaction = 0.36;
  }
  m.root -= dt;
  m.wet -= dt;
  m.slow -= dt;
  m.exposed -= dt;
  if (m.burn > 0) {
    m.hp = Math.max(0, m.hp - m.dot * Math.min(dt, m.burn));
    m.burn -= dt;
  }
  const delta = (m.lastLoss = m.max - Math.max(0, m.hp));
  if (m.hp <= 0) {
    m.o.rotation.z = -1.32;
    m.o.position.y = 0.23;
    hitReadout(m, delta, "Defeated", 1.2);
    return;
  }
  m.hit -= dt;
  m.reaction = Math.max(0, (m.reaction || 0) - dt);
  const phase = 1 - m.reaction / 0.36,
    kick = sin(PI * phase) * (1 - phase) * 1.7;
  const push = wall ? 0 : Math.max(0, 30 - m.d);
  const frozenHit = m.root > 0 && [1, 10, 19, 21].includes(shown);
  const bound = m.root > 0 && [6, 17].includes(shown);
  const fixed = bound || frozenHit;
  if (!wall) {
    m.travel += (push - m.travel) * (1 - Math.exp(-dt * 10));
    m.o.position.x = m.baseX + m.travel + (fixed ? 0.04 : 0.34) * kick;
  }
  m.o.position.y = 0.17 + (fixed ? 0.035 : 0.29) * kick;
  m.o.rotation.z = wall ? Math.max(0, (m.ram || 0) - 0.27) * 1.5 : -kick * 0.25;
  m.o.rotation.x = -kick * (fixed ? 0.19 : 0.71);
  if (delta > 0 || m.burn > 0) {
    const status = push
      ? "Pushed"
      : frozenHit
        ? "Frozen"
        : bound
          ? "Rooted"
          : m.root > 0
            ? "Stunned"
            : m.burn > 0
              ? shown === 6 || shown === 11
                ? "Poison"
                : "Burn"
              : m.exposed > 0
                ? "Exposed"
                : m.slow > 0
                  ? "Chill"
                  : m.wet > 0
                    ? "Wet"
                    : "";
    hitReadout(m, delta, status, 1.69 + m.o.children[0].position.y);
  }
}
function renderTrial(dt) {
  if (frozen) {
    frameTrial();
    renderer.render(stage.s, stage.cam);
    for (const [m, entry] of stage.readouts)
      hitReadout(m, entry.loss, entry.status, entry.height);
    paintFeedback();
    return;
  }
  const step = Math.min(0.05, dt) * (slowPreview ? 0.35 : 1);
  if (foeView) playEnemy(step);
  else showAttack(step);
}

function toggleRange(on) {
  resetFeedback();
  playState();
  if (foeView) {
    foeView = false;
    $("#drill small").textContent = "ATTACK LEVEL";
    document.body.classList.remove("foes");
    $("#foes").textContent = "Enemies";
    $("#profile").innerHTML = savedInfo;
    $("#hangar").style.setProperty("--accent", roster[shown][2]);
  }
  document.body.classList.toggle("practice", on);
  $("#test").textContent = on ? "Armor" : "Try attacks";
  if (stage) {
    for (let f of stage.effects) discard(f.g);
    stage = null;
  }
  if (!on) {
    viewOffset = 0;
    magnification = 1;
    return;
  }
  let s = new T.Scene(),
    cam = new T.OrthographicCamera(-7, 7, 4, -4, 0.1, 60);
  s.environment = env;
  s.environmentIntensity = 0.41;
  lighting(s);
  let base = group(s),
    origin = V(-2.85, 0.16, 1.13);
  mesh(base, cyl(64), 0x223341, 0, -0.043, 0, 5.46, 0.22);
  for (let r of [1.28, 2.57, 3.86, 5.19])
    hoop(base, 0x60778b, 0, 0.072, 0, r, 0.012);
  for (let i = 0; i < 36; i++) {
    let a = (i * tau) / 36;
    box(
      base,
      i % 3 ? 0x657483 : "!" + roster[shown][2],
      5 * sin(a),
      0.083,
      5 * cos(a),
      0.042,
      0.018,
      i % 3 ? 0.14 : 0.36,
    ).rotation.y = a;
  }
  bake(base);
  let o = models[shown].clone();
  s.add(o);
  let layout = [11, 16].includes(shown)
    ? [
        [1.64, 0.14],
        [2.94, -0.58],
        [3.91, 0.24],
      ]
    : shown === 20
      ? [
          [0, 0.55],
          [0.12, -2.22],
          [1.7, 2.78],
          [2.35, -1.35],
          [3.32, 1.3],
          [3, -3],
        ]
      : shown === 3
        ? [
            [0.48, 1.08],
            [-1.67, -1.55],
            [2.74, 0.36],
            [3.23, -2.55],
            [3.93, -0.93],
            [0.46, -3.54],
          ]
        : [
            [1.28, 0.23],
            [0.52, -1.37],
            [1.42, 1.94],
            [2.91, -1.22],
            [3.22, 1.19],
            [0.92, -3.17],
          ];
  let targets = layout.map(([x, z], idx) => {
    const kind = [2, 0, 3, 2, 0, 1][idx];
    let o = beasts[kind].clone();
    o.position.set(x, 0.17, z);
    o.rotation.y = -1.32;
    s.add(o);
    return {
      o,
      k: kind,
      d: 30,
      hp: 500,
      max: 500,
      hit: 0,
      root: 0,
      dot: 0,
      wet: 0,
      slow: 0,
      exposed: 0,
      burn: 0,
    };
  });
  stage = {
    s,
    cam,
    lights: lights(s),
    effects: [],
    origin,
    targets,
    layout,
    t: { k: shown, lv: trialLevel, origin, o, cd: 0, stun: 0 },
    age: 0,
  };
  selectLevel(trialLevel);
}
let trialLevel = 1,
  trialRange = 1;
function positionTrial() {
  const { layout, targets, origin, t } = stage;
  const distance = radius(t) * [0.49, 0.69, 0.92][trialRange];
  const [x, z] = layout[0];
  // Keep the entire formation on the training platform at long range.
  const wallDemo = [11, 16].includes(t.k);
  const shift = wallDemo
    ? 0
    : Math.max(
        distance - x - 3.85,
        Math.min(1.28 - x, Math.max(-1.27, distance - x - 3.3)),
      );
  const dz = wallDemo && trialRange === 0 ? 1.55 : 0;
  origin.set(x + shift - Math.sqrt(distance ** 2 - dz ** 2), 0.16, z + dz);
  targets.forEach((m, j) => {
    // At the edge of range, spread the targets across the lane so
    // Threefold Eclipse and Five Banners can show their full formations.
    const spread = trialRange === 2 && (t.k === 3 || t.k === 20);
    const [a, b] =
      spread && j > 0
        ? [
            [x, z],
            [x - 0.86, z - 1.67],
            [x - 0.47, z + 1.65],
            [x - 1.35, z - 3.34],
            [x - 1.43, z + 3.27],
            [x + 1.59, z - 0.89],
          ][j]
        : layout[j];
    const limit = Math.sqrt(4.98 ** 2 - b * b);
    m.o.position.set(Math.min(limit, a + shift), 0.17, b);
    Object.assign(m, {
      hp: m.max,
      d: 30,
      slow: 0,
      root: 0,
      wet: 0,
      exposed: 0,
      hit: 0,
      burn: 0,
      dot: 0,
    });
    m.baseX = m.o.position.x;
    m.lastLoss = m.reaction = m.travel = 0;
    m.o.rotation.set(0, -1.32, 0);
    m.ram = 0;
  });
  t.facing = Math.atan2(targets[0].o.position.x - origin.x, -dz);
  t.o.position.copy(origin);
  t.o.rotation.y = t.facing;
}

function selectLevel(lv) {
  trialLevel = lv;
  playState();
  resetFeedback();
  if (!stage) return;
  stage.age = 0;
  stage.fired = false;
  stage.started = false;
  for (let f of stage.effects) discard(f.g);
  stage.effects = [];
  stage.lights.forEach((l) => (l.intensity = 0));
  let t = stage.t;
  t.lv = lv;
  positionTrial();
  document.querySelectorAll("#distances button").forEach((b, i) => {
    b.classList.toggle("chosen", i === trialRange);
    b.setAttribute("aria-pressed", String(i === trialRange));
  });
  delete t.squad;
  delete t.wall;
  t.combo = 0;
  t.o.visible = true;
  t.o.scale.setScalar(1);
  t.p = null;
  t.cd = 0;
  $("#ability").innerHTML =
    "<b>" +
    paths[shown][lv - 1] +
    "</b><p>" +
    (lv === 1 ? talents[shown] : traits[shown][lv - 2]) +
    "</p><small class=powerHint>" +
    Math.round(powerScale[lv - 1] * 100) +
    "% base power" +
    (shown >= 8
      ? " · " + recipes[shown - 8].map((k) => elements[k]).join(" + ")
      : "") +
    "</small>";
  document
    .querySelectorAll("#levels button")
    .forEach((b, i) => b.classList.toggle("chosen", lv === i + 1));
}
function showAttack(dt) {
  const { s, cam, t, origin, targets } = stage;
  const wallDemo = [11, 16].includes(shown);
  frameTrial();
  let old = [effects, mobs, fxParent, shake, seed];
  effects = stage.effects;
  mobs = targets;
  fxParent = s;
  stage.age += dt * 0.64;
  try {
    let sec = stage.age;

    if (sec > (shown === 20 ? 4.72 : wallDemo ? 3.22 : 2.23)) {
      stage.age = 0;
      stage.started = stage.fired = false;
      delete t.wall;
      positionTrial();
      resetFeedback();
      sec = 0;
      t.p = null;
    }
    if (sec > 0.27 && !stage.started) {
      stage.started = true;
      t.p = targets[0].o.position.clone();
      let v = t.p.clone().sub(origin);
      t.angle = Math.atan2(v.x, v.z);
      prepareAttack(t, 0, v.length());
    }
    t.cd = roster[t.k][5] - (sec - 0.27);
    if (sec >= 0.54 && !stage.fired) {
      stage.fired = true;
      attack(t, 0);
    }
    if (wallDemo && stage.fired) {
      for (const [j, m] of mobs.entries()) {
        const before = -m.o.position.x;
        m.d = before + dt * 0.96;
        intercept(m, before, dt * 0.64, [t]);
        m.o.position.x = -Math.min(m.d, 1.61 - j);
        m.o.rotation.y = -PI / 2;
      }
    }
    advanceFX(dt * 0.64);
    animateSuit(t, 0);
    for (const m of mobs) reactToStrike(m, dt * 0.64, wallDemo);
    paintFeedback();
    renderer.render(s, cam);
  } finally {
    stage.effects = effects;
    [effects, mobs, fxParent, shake, seed] = old;
  }
}

let display = null,
  shown = 0,
  spin = -0.23,
  inspectTime = 0,
  closeView = false,
  priorPause = false;
function preview(k = 0) {
  let wasTrying = !!stage;
  if (wasTrying) toggleRange(false);
  if (display === null) priorPause = paused;
  paused = true;
  shown = k;
  if (display) bay.remove(display);
  display = models[k].clone();
  bay.add(display);
  spin = -0.23;
  closeView = false;
  document.body.classList.add("studio");
  $("#profile").innerHTML =
    "<small>OPERATIVE &nbsp; / &nbsp; " +
    String(k + 1).padStart(2, "0") +
    " &nbsp; — &nbsp; " +
    elements[k].toUpperCase() +
    "</small><h2>" +
    roster[k][0] +
    "</h2><h3>" +
    roster[k][1] +
    "</h3><p>" +
    talents[k] +
    '</p><div class="ratings"><span>POWER<b>' +
    roster[k][6] +
    "</b></span><span>RANGE<b>" +
    roster[k][4].toFixed(1) +
    "</b></span><span>RECOVERY<b>" +
    roster[k][5].toFixed(2) +
    "s</b></span></div>";
  $("#hangar").style.setProperty("--accent", roster[k][2]);
  $("#begin").textContent =
    state === "ready"
      ? "Start wave  /  Enter"
      : "Resume wave " + wave + "  /  Enter";
  $("#return").hidden = state !== "ready";
  if (wasTrying) toggleRange(true);
}
function exitBay(start = false) {
  if (stage) toggleRange(false);
  bay.remove(display);
  display = null;
  paused = priorPause;
  document.body.classList.remove("studio");
  renderer.shadowMap.needsUpdate = true;
  if (start && state === "ready") next();
}
function cycle(step) {
  if (foeView) return enemyRange((foeIndex + step + 8) % 8);
  let eligible = roster.map((_, k) => k).filter((k) => k < 8 || known.has(k));
  preview(
    eligible[
      (eligible.indexOf(shown) + step + eligible.length) % eligible.length
    ],
  );
}
function renderBay(dt) {
  inspectTime += dt;
  let a = inspectTime;
  lens.aspect = innerWidth / innerHeight;
  lens.updateProjectionMatrix();
  let scale = Math.max(1, 1.24 / lens.aspect);
  lens.position.set(
    0,
    closeView ? 2.37 : 1.61,
    (closeView ? 2.54 : 6.21) * scale,
  );
  lens.lookAt(0, closeView ? 2.247 : 1.42, 0);
  display.children[2].rotation.x = -0.24;
  display.children[2].children[1].rotation.x = 0.328;
  display.children[1].rotation.z = -0.174;
  display.children[1].children[1].rotation.x = 0.125;
  display.rotation.y = spin + 0.106 * sin(a * 0.81);
  display.position.x =
    innerWidth / innerHeight < 1
      ? 0.23
      : (closeView ? 0.245 : 0.571) * lens.aspect;
  let [ch] = display.children;
  ch.rotation.y = -0.09;
  ch.rotation.x = 0.013 * sin(a * 2);
  ch.children[3].rotation.y = 0.175 + 0.09 * sin(0.72 * a);
  ch.children[0].rotation.x = 0.14 + 0.045 * sin(1.61 * a);
  renderer.render(bay, lens);
}
function animateSuit(t, i) {
  let home = t.origin || pads[i];
  let { k, o } = t,
    [torso, left, right] = o.children,
    [arm, other, chest, head, rig] = torso.children;
  let elapsed = t.wind > 0 ? 0.27 - t.wind : roster[k][5] - t.cd,
    a = (t.origin ? stage.age : anim) * 2.63 + i,
    attack = t.p && elapsed < 0.77 && t.stun <= 0;
  let u = attack
    ? Math.min(
        1,
        Math.max(0, elapsed / 0.27),
        Math.max(0, (0.77 - elapsed) / 0.5),
      )
    : 0;
  const strike = u * u * (3 - 2 * u);
  torso.position.y = 1.35;
  o.position.copy(home);
  o.position.y = 0.37;
  let angle = attack ? t.angle : 0.26 + 0.14 * sin(a * 0.52);
  t.facing ??= o.rotation.y;
  t.facing += Math.atan2(sin(angle - t.facing), cos(angle - t.facing)) * 0.42;
  o.rotation.y = t.facing;
  torso.rotation.y = torso.rotation.z = 0;
  torso.rotation.x = 0.014 * sin(a) + (t.stun > 0 ? 0.47 : 0);
  head.rotation.y = sin(a * 0.53) * 0.16 * (1 - strike);
  head.rotation.x = 0.08 + 0.22 * strike;
  arm.rotation.set(0.105 + 0.048 * sin(a), 0, 0.25);
  other.rotation.set(0.08 - 0.04 * sin(a), 0, -0.25);
  arm.children[1].rotation.x = -0.49;
  other.children[1].rotation.x = -0.49;
  right.rotation.x = -0.175;
  left.rotation.x = 0.08;
  right.children[1].rotation.x = 0.224;
  left.children[1].rotation.x = 0.102;
  if (k === 0 || k === 8) {
    const hammer = arm.children[1].children[1];
    hammer.visible = !(t.air && attack && elapsed > 0.06 && elapsed < 0.43);
    hammer.rotation.set(1.06, 0.32, -0.61);
  }
  // Pose timing follows the attack clock, including slowed or paused attacks.
  if (!attack) return;
  const wind = clamp(elapsed / 0.17),
    release = clamp((elapsed - 0.17) / 0.1);
  const draw = wind * (1 - release),
    hit = clamp((0.77 - elapsed) / 0.32) * release;
  const elbow = arm.children[1],
    off = other.children[1];
  const brace = (d) => {
    right.rotation.x -= 0.57 * d;
    right.children[1].rotation.x += 0.92 * d;
    left.rotation.x += 0.18 * d;
    torso.position.y -= 0.11 * d;
  };
  footwork(t, elapsed, draw, hit);
  if (k === 8 && t.lv > 1 && !t.air) return magmaPose(t, elapsed, draw, hit);
  if (t.air && throwsWeapon(k)) {
    brace(strike);
    torso.rotation.y += 0.87 * draw - 0.66 * hit;
    head.rotation.x -= 0.51 * strike;
    arm.rotation.x -= 2.81 * draw + 1.97 * hit;
    arm.rotation.z += 0.71 * draw;
    elbow.rotation.x -= 1.05 * draw;
    other.rotation.z -= 0.89 * strike;
    return;
  }
  if (k === 0 || k === 8) {
    brace(hit);
    torso.position.y -= 0.18 * hit;
    elbow.children[1].rotation.set(
      1.06 + 1.45 * hit + 0.38 * draw,
      0.32 * (1 - hit),
      -0.61 + 0.54 * hit,
    );
    arm.rotation.x -= 2.94 * draw + 0.05 * hit;
    arm.rotation.z += 0.53 * draw - 0.21 * hit;
    elbow.rotation.x -= 0.57 * draw;
    other.rotation.x -= 1.3 * draw + 0.68 * hit;
    other.rotation.z -= 0.81 * hit;
    torso.rotation.x += 0.85 * hit - 0.36 * draw;
    torso.rotation.y += 0.54 * draw - 0.42 * hit;
    head.rotation.x -= 0.51 * hit;
  } else if (k === 3 && !t.throwing) {
    const dash = clamp(Math.min(elapsed / 0.27, (0.77 - elapsed) / 0.26));
    o.position.lerp(
      t.p,
      Math.max(0, 1 - 0.58 / Math.max(0.01, home.distanceTo(t.p))) * dash,
    );
    o.position.y = 0.37 + 0.21 * sin(PI * dash);
    brace(dash);
    torso.rotation.x += 0.61 * dash;
    torso.rotation.y += 0.69 * draw - 0.54 * hit;
    arm.rotation.x -= 1.18 * dash;
    other.rotation.z -= 1.37 * dash;
    other.rotation.x -= 0.71 * hit;
    o.rotation.y += tau * clamp(elapsed / 0.27);
  } else if ([12, 16, 21].includes(k)) {
    const split = sin(PI * clamp(elapsed / 0.77));
    if (k === 12) {
      o.rotation.y += tau * clamp(elapsed / 0.42);
      torso.rotation.x += 0.79 * split;
      arm.rotation.z += 1.37 * split;
      other.rotation.z -= 1.29 * split;
    } else if (k === 16) {
      brace(strike);
      arm.rotation.x -= 2.96 * draw;
      other.rotation.x -= 2.31 * draw;
      torso.rotation.x += 0.81 * hit;
      arm.rotation.z += 1.03 * hit;
    } else {
      arm.rotation.z += 1.53 * hit - 0.93 * draw;
      other.rotation.z -= 1.53 * hit - 0.93 * draw;
      elbow.rotation.x -= 1.63 * draw;
      off.rotation.x -= 1.63 * draw;
      torso.rotation.x -= 0.43 * split;
    }
  } else if ([3, 15].includes(k)) {
    const slash = k === 15;
    brace(0.6 * strike);
    torso.rotation.y += 1.01 * draw - 0.82 * hit;
    arm.rotation.x -= 1.61 * wind * clamp((0.77 - elapsed) / 0.27);
    arm.rotation.z += 1.19 * draw - 0.55 * hit;
    elbow.rotation.x -= 1.42 * draw;
    other.rotation.z -= slash ? 1.2 * draw - 0.6 * hit : 0.94 * hit;
    other.rotation.x -= slash ? 1.54 * strike : 0.67 * draw;
    if (k === 15) o.rotation.y += tau * clamp(elapsed / 0.4);
  } else if (k === 4 || k === 18) {
    brace(0.79 * hit);
    torso.rotation.x += 0.2 * hit - 0.19 * draw;
    torso.rotation.y += (k === 18 ? 0.58 : 0.21) * (draw - hit);
    arm.rotation.x -= 1.05 * hit;
    other.rotation.x -= 1.05 * hit;
    elbow.rotation.x -= 1.61 * draw;
    off.rotation.x -= 1.61 * draw;
    arm.rotation.z += 0.7 * draw - 0.19 * hit;
    other.rotation.z -= 0.7 * draw - 0.19 * hit;
    if (k === 18) {
      arm.rotation.z += 0.93 * strike;
      other.rotation.z -= 0.93 * strike;
    }
  } else if ([6, 11, 17].includes(k)) {
    const pull =
      clamp((elapsed - 0.14) / 0.22) * clamp((0.77 - elapsed) / 0.31);
    brace(draw + 0.32 * hit);
    torso.rotation.x += 0.72 * draw - 0.21 * pull;
    head.rotation.x -= 0.63 * pull;
    arm.rotation.x -= 2.52 * pull;
    other.rotation.x -= 2.52 * pull;
    arm.rotation.z += 0.42 * pull;
    other.rotation.z -= 0.42 * pull;
    elbow.rotation.x -= 0.49 * pull;
    off.rotation.x -= 0.49 * pull;
  } else if (k === 2 || k === 9 || k === 14) {
    torso.rotation.x -= 0.33 * strike;
    arm.rotation.x -= 2.49 * strike;
    other.rotation.x -= k === 9 ? 2.54 * strike : 1.18 * hit;
    other.rotation.z -= k === 14 ? 1.26 * strike : 0.53 * draw;
    head.rotation.x -= 0.71 * strike;
    if (k === 14) arm.rotation.z += 1.07 * strike;
  } else if (k === 1 || k === 10) {
    brace(0.61 * hit);
    torso.rotation.x += 0.38 * hit;
    arm.rotation.z += 1.25 * draw;
    other.rotation.z -= 1.25 * draw;
    arm.rotation.x -= 1.24 * hit;
    other.rotation.x -= k === 10 ? 1.24 * hit : 2.06 * draw;
    elbow.rotation.x -= 1.16 * draw;
  } else if (k === 5 || k === 13 || k === 23) {
    const sweep = sin((elapsed * PI) / 0.77);
    torso.rotation.y += 1.25 * (draw - hit);
    arm.rotation.z += 1.31 * sweep;
    other.rotation.z -= 1.31 * sweep;
    arm.rotation.x -= 1.72 * draw;
    other.rotation.x -= 1.47 * hit;
    if (k === 23) o.rotation.y += tau * clamp(elapsed / 0.59);
  } else if (k === 22) {
    brace(strike);
    torso.rotation.x += 0.43 * draw - 0.11 * hit;
    elbow.rotation.x -= 1.41 * strike;
    off.rotation.x -= 1.41 * strike;
    head.rotation.x -= 0.29 * draw;
  } else {
    brace(strike);
    torso.rotation.x += 0.42 * hit;
    torso.rotation.y += 0.79 * draw - 0.57 * hit;
    arm.rotation.x -= 0.84 * hit;
    elbow.rotation.x -= 1.6 * draw;
    other.rotation.z -= 1.08 * hit;
    if (k === 19) other.rotation.x -= 2.62 * hit;
    if (k === 20) {
      arm.rotation.z += 1.25 * hit;
      torso.rotation.x -= 0.56 * hit;
    }
  }
  releasePose(t, elapsed, draw, hit);
}

function monster(k) {
  let g = new T.Group(),
    main = group(g),
    a = group(g),
    b = group(g),
    col = [0x983c29, 0x584a65, 0x3c5752, 0x748447, 0xa2a555, 0x672029][k];
  orb(main, col, 0, 0.46, -0.19, 0.534, 0.46, 0.75);
  orb(main, dark, 0, 0.49, 0.34, 0.384, 0.341, 0.44);
  for (let j = 0; j < 4; j++)
    bar(
      main,
      slate,
      [0, 0.61, -0.25 * j],
      [0, 1.17 - j * 0.11, -0.41 * j],
      0.137,
      0,
    );
  for (let s of [-1, 1])
    for (let j = 0; j < 3; j++) {
      let z = 0.3 - j * 0.45;
      bar(
        main,
        col,
        [s * 0.29, 0.43, z],
        [s * 0.72, 0.54, z - 0.16],
        0.138,
        0.72,
      );
      bar(
        main,
        dark,
        [s * 0.72, 0.54, z - 0.16],
        [s * 0.83, 0.01, z + 0.11],
        0.105,
        0.1,
      );
    }

  for (let i of [-1, 1]) {
    orb(
      main,
      "!#fff25d",
      i * 0.153,
      0.54,
      0.722,
      0.083,
      0.042,
      0.046,
    ).rotation.z = i * 0.33;
    let limb = i > 0 ? a : b;
    limb.position.set(0.34 * i, 0.38, 0);
    if (k === 1) {
      bar(limb, col, [0, 0, 0], [i * 0.81, 0.65, -0.13], 0.25, 0, 4);
      bar(limb, dark, [0, 0, 0], [i * 0.95, 0.28, 0.1], 0.19, 0, 4);
    } else
      orb(limb, k === 5 ? brass : col, i * 0.11, -0.16, 0.18, 0.2, 0.24, 0.24);
    if (k !== 3)
      bar(
        main,
        k === 2 ? slate : ivory,
        [i * 0.28, 0.8, 0],
        [i * 0.6, 1.31, 0.15],
        0.137,
        0,
      );
    if (k === 2 || k === 5)
      orb(
        main,
        k === 2 ? 0x668894 : brass,
        i * 0.53,
        0.63,
        0,
        0.31,
        0.25,
        0.42,
      );
    if (k === 5)
      bar(
        main,
        brass,
        [i * 0.28, 0.83, 0.29],
        [i * 0.45, 1.48, 0.17],
        0.19,
        0,
        4,
      );
  }
  if (k === 3)
    for (let i = -1; i < 2; i++)
      orb(main, 0xc0ea43, 0.27 * i, 1, 0.05, 0.17, 0.24, 0.2);
  if (k === 2) {
    mesh(main, cyl(8, 0.34), 0x718697, 0, 0.95, 0, 0.67, 0.46);
    hoop(main, "!#64cfff", 0, 0.89, 0, 0.567, 0.026);
    for (let s of [-1, 1])
      for (let j = 0; j < 3; j++)
        panel(
          main,
          slate,
          s * 0.48,
          0.71,
          -0.21 * j,
          0.32,
          0.64,
          0.144,
        ).rotation.z = s * 0.48;
  }
  if (k === 0) {
    orb(main, "!#ffad42", 0, 0.35, 0.735, 0.115, 0.112, 0.09);
    for (let s of [-1, 1])
      bar(
        main,
        brass,
        [s * 0.24, 0.42, 0.55],
        [s * 0.16, 0.22, 0.96],
        0.104,
        0.05,
      );
  }
  if (k === 1)
    for (let s of [-1, 1]) {
      let wing = s > 0 ? a : b;
      for (let j = 0; j < 3; j++)
        bar(
          wing,
          0x724790,
          [s * 0.16, 0.12, 0],
          [s * (1.14 - j * 0.21), 0.55 - j * 0.27, -0.23 - j * 0.23],
          0.155,
          0.016,
          4,
        );
    }
  if (k === 3)
    for (let j = 0; j < 9; j++)
      orb(
        main,
        "!#a8f656",
        0.46 * sin(j * 2.4),
        0.88 + (j % 3) * 0.097,
        0.48 * cos(j * 2.4),
        0.093,
      );
  if (k === 4)
    for (let s of [-1, 1])
      bar(
        main,
        "!#ffd76f",
        [s * 0.14, 0.73, 0.26],
        [s * 0.31, 1.39, -0.14],
        0.113,
        0,
        4,
      );
  if (k === 5) {
    mesh(main, gem, "!#ff405b", 0, 0.96, 0.49, 0.18, 0.31, 0.17);
    hoop(main, brass, 0, 0.86, -0.44, 0.94).rotation.x = 0;
  }
  bake(main);
  bake(a);
  bake(b);
  g.scale.setScalar([0.78, 0.69, 1, 0.87, 0.5, 1.61][k]);
  return g;
}
const hostile = [
  [
    "Cinder",
    "Corrosive spit",
    "#ff874a",
    "Lobs acid onto a hero, slowing attacks and eating through armor. Freeze it before the shot.",
  ],
  [
    "Vesper",
    "Dive strike",
    "#c991ff",
    "Swoops at a nearby hero and briefly interrupts their attack. A shield hero prevents the stagger.",
  ],
  [
    "Rampart",
    "Iron shelter",
    "#7acfff",
    "Slams its shell down and shields nearby creeps. An armor-breaking attack bypasses the barrier.",
  ],
  [
    "Spore",
    "Life bloom",
    "#b2ef64",
    "Heals its neighbors with a pulse of pollen, then splits into two mites on death.",
  ],
  [
    "Mite",
    "Spark theft",
    "#ffda72",
    "Discharges stolen energy into the nearest suit and overloads its weapon.",
  ],
  [
    "Krag",
    "Fault breaker",
    "#ff724a",
    "Hammers the ground, sending shockwaves into multiple heroes. Below half health he strikes twice.",
  ],
  [
    "Nyx",
    "Sky harpoon",
    "#9abaff",
    "Chains a storm through your best-trained heroes. Below half health her chain jumps to more targets.",
  ],
  [
    "Veyra",
    "Brood tide",
    "#86efad",
    "Spits binding webs and calls a brood onto the road. Below half health she hatches an armored escort.",
  ],
];
let autoBless = 0,
  best = 0,
  boost = 0,
  kills = 0,
  score = 0,
  foeView = false,
  foeIndex = 5;
try {
  best = Number(localStorage.getItem("sunfall.best")) || 0;
} catch {}
const creepWaves = [1, 4, 8, 12, 16],
  bossWaves = [5, 10, 15, 20, 25];
function enemyLevel(id, n) {
  return Math.max(
    1,
    (id >= 5 ? bossWaves : creepWaves).filter((w) => n >= w).length,
  );
}
function enemyReach(id) {
  return id >= 5 ? 6.15 : id === 1 ? 4.25 : 4.69;
}
// The first three names are range choices. Each later tier adds a tactic.
const enemySkills = [
  [
    ["Acid bite", "Corrosive spit", "Mortar glob"],
    [
      "Acid slows a suit’s attacks.",
      "Caustic spray splashes the target.",
      "A second hero can be hit.",
      "Acid briefly stuns the target.",
      "A delayed eruption burns the pad.",
    ],
  ],
  [
    ["Wing shear", "Dive strike", "Razor feather"],
    [
      "Interrupts the hero’s attack.",
      "A reverse cut follows the strike.",
      "A second wing blade strikes nearby.",
      "The dive jams weapons.",
      "A vortex hits the formation.",
    ],
  ],
  [
    ["Shell bash", "Iron shelter", "Siege plate"],
    [
      "Shields allies. Bash and thrown plates also hit heroes.",
      "Armor plates last longer.",
      "A shockwave hits a hero.",
      "A larger shield covers more creeps.",
      "A second impact stuns the front line.",
    ],
  ],
  [
    ["Spore cloud", "Life bloom", "Seed cannon"],
    [
      "Heals nearby creeps. Close and distant spores also hit heroes.",
      "Pollen heals more health.",
      "Barbed seeds hit a hero.",
      "Vines jam the target’s weapon.",
      "A second bloom shields the pack.",
    ],
  ],
  [
    ["Spark bite", "Spark theft", "Arc dart"],
    [
      "Overloads a suit’s weapon.",
      "A second spark jolts the suit.",
      "Electricity jumps to a second suit.",
      "An overload briefly stuns.",
      "A delayed discharge hits again.",
    ],
  ],
  [
    ["Crushing fists", "Fault breaker", "Boulder siege"],
    [
      "Smashes marked heroes. Strikes twice when enraged.",
      "Seismic cracks jam weapons.",
      "Stone spikes erupt under the marks.",
      "Falling rubble strikes again.",
      "A final aftershock stuns marked heroes.",
    ],
  ],
  [
    ["Wing storm", "Sky harpoon", "Storm lance"],
    [
      "Chains lightning through trained heroes. Enrage extends the chain.",
      "A second bolt strikes the lead hero.",
      "The chain reaches another hero.",
      "An electric cage stuns targets.",
      "A storm strikes every marked pad again.",
    ],
  ],
  [
    ["Fang strike", "Brood tide", "Web artillery"],
    [
      "Binds heroes and calls mites. Enrage adds an armored escort.",
      "Venom damages the lead hero.",
      "A third web can bind another hero.",
      "Hatches an extra mite.",
      "An armored guard joins the brood.",
    ],
  ],
];
let foeLevel = 1,
  foeDistance = 1;
function skillName(m) {
  return enemySkills[m.id][0][m.band ?? 1];
}
function enemyControls() {
  const id = foeIndex;
  const unlock = (id >= 5 ? bossWaves : creepWaves)[foeLevel - 1];
  $("#profile h3").textContent = enemySkills[id][0][foeDistance];
  $("#ability").innerHTML =
    "<b>Level " +
    foeLevel +
    " · Wave " +
    unlock +
    "+</b><p>" +
    enemySkills[id][1][foeLevel - 1] +
    "</p>";
  $("#drill small").textContent = "ENEMY LEVEL";
  document
    .querySelectorAll("#levels button")
    .forEach((b, i) => b.classList.toggle("chosen", i + 1 === foeLevel));
  document.querySelectorAll("#distances button").forEach((b, i) => {
    b.classList.toggle("chosen", i === foeDistance);
    b.setAttribute("aria-pressed", String(i === foeDistance));
  });
}
function setDrillLevel(n) {
  if (!foeView) return selectLevel(n);
  foeLevel = n;
  enemyRange(foeIndex);
}
function decorateFoe(m) {
  if (m.lv < 2) return;
  const s = m.id >= 5 ? 1.15 : 0.58;
  const crest = group(m.o.children[0], 0, m.id >= 5 ? 1.43 : 0.76, -0.16);
  for (let j = 1; j < m.lv; j++) {
    const side = j % 2 ? 1 : -1,
      x = side * s * (j <= 2 ? 0.45 : 0.83);
    bar(
      crest,
      0x323944,
      [x * 0.51, -0.31, 0],
      [x, 0.21, -0.25],
      s * 0.2,
      0.68,
      5,
    );
    bar(
      crest,
      "!" + hostile[m.id][2],
      [x, 0.21, -0.25],
      [x * 1.33, 0.21 + s * 0.44, -0.43],
      s * 0.14,
      0,
      5,
    );
  }
}
function enemyMissile(a, b, color, kind) {
  const g = cast(a, 0.32, (o, u) => {
    o.position.lerpVectors(a, b, u);
    o.position.y += sin(PI * u) * (kind === "rock" ? 2.3 : 0.74);
    o.rotation.set(5 * u, 8 * u, 2 * u);
  });
  if (kind === "rock") orb(g, 0x7f5441, 0, 0, 0, 0.65, 0.56, 0.6);
  else if (kind === "disc") {
    mesh(g, cyl(8), plate, 0, 0, 0, 0.54, 0.16, 0.54);
    hoop(g, "!" + color, 0, 0.09, 0, 0.49, 0.044);
  } else
    for (let j = -1; j <= 1; j++)
      mesh(g, gem, "!" + color, j * 0.17, 0, 0, 0.1, 0.12, 0.63);
}
function enemyTechnique(m, targets, p, start) {
  const { id, lv, band } = m,
    c = hostile[id][2],
    first = targets[0];
  if (first === undefined) return;
  const dest = lift(pads[first], 1.39);
  // Delayed hits belong to the original defender, even if the pad is sold.
  function hit(i, n, delay = 0, jam = 0, stun = 0) {
    const victim = towers[i];
    const land = () => {
      if (!victim || towers[i] !== victim) return;
      burst(lift(pads[i], 1.1), "!" + c, 7, 0.74);
      hurtSuit(i, n, jam, stun);
    };
    if (!delay) return land();
    cast(p, delay, (_, u) => {
      if (u === 1) land();
    });
  }
  if (band === 0) {
    sweep(p, c, 0.32);
    if (id === 2 || id === 5) quake(p, 1.89);
    if (id === 3) puff(dest, c, 3.7, 0.81, false);
    if ([0, 1, 2, 3, 4, 7].includes(id)) {
      sweep(dest, c, 1.6);
      hit(
        first,
        [16, 19, 12, 9, 11, 0, 0, 32][id],
        0,
        id === 0 ? 1.64 : 0.74,
        id === 1 || id === 7 ? 0.48 : 0,
      );
    }
    if (id === 6) twister(p, 1.56);
  } else if (band === 2) {
    for (const i of targets) {
      const q = lift(pads[i], 1.31);
      if (id === 0 || id === 7)
        shot(lift(start, 1.16), i, c, id, id === 0 ? 19 : 39);
      else if (id === 4 || id === 6) lightning(lift(start, 2.34), q, c, 1.38);
      else {
        enemyMissile(
          start,
          q,
          c,
          id === 5 ? "rock" : id === 2 ? "disc" : "blade",
        );
        if (id !== 5)
          hit(
            i,
            id === 1 ? 20 : 12,
            0.32,
            id === 3 ? 0.87 : 0,
            id === 1 ? 0.41 : 0,
          );
      }
    }
  }
  if (lv < 2) return;
  if (id === 0) {
    puff(dest, 0x97ed41, 2.64, 0.62);
    hit(first, 5, 0.31, 1.25, lv >= 4 ? 0.38 : 0);
    if (lv >= 3 && targets.length > 1 && band === 0)
      shot(start, targets[1], c, 0, 11);
    if (lv >= 5) {
      fireball(pads[first], 1, 2);
      hit(first, 9, 0.64);
    }
  } else if (id === 1) {
    sweep(dest, c, 2.3, 0.25);
    hit(first, 6, 0.33, lv >= 4 ? 1.65 : 0);
    if (lv >= 3 && targets.length > 1 && band !== 2) {
      enemyMissile(start, lift(pads[targets[1]], 1), c, "blade");
      hit(targets[1], 13, 0.32);
    }
    if (lv >= 5) {
      twister(dest, 1.2);
      for (const i of targets) hit(i, 8, 0.6);
    }
  } else if (id === 2) {
    for (const side of [-1, 1]) barrierAt(p.clone().add(V(side * 0.74, 0, 0)));
    if (lv >= 3) {
      fracture(pads[first], 1.3, 0);
      hit(first, 10, 0.19);
    }
    if (lv >= 5) {
      quake(pads[first], 1.92);
      hit(first, 13, 0.57, 0, 0.62);
    }
  } else if (id === 3) {
    puff(lift(p, 1), 0xacee51, 4.2, 0.88);
    if (lv >= 3) {
      enemyMissile(start, dest, c, "seed");
      hit(first, 11, 0.32, lv >= 4 ? 2 : 0);
    }
    if (lv >= 4) bind(pads[first], 6, 2, 1.26);
    if (lv >= 5) {
      barrierAt(p);
      for (const ally of mobs)
        if (ally.o.position.distanceTo(p) < 4)
          ally.ward = Math.max(ally.ward, 1.45);
    }
  } else if (id === 4) {
    lightning(start, dest, c, 0.74, 0.22);
    hit(first, 5, 0.25, 0, lv >= 4 ? 0.45 : 0);
    if (lv >= 5) {
      flash(dest, c, 9);
      hit(first, 9, 0.61);
    }
  } else if (id === 5) {
    for (const i of targets) {
      fracture(pads[i], 1.88, 8);
      hit(i, 5, 0.34, 1.72);
      if (lv >= 3) {
        shards(pads[i], 1.08, 1);
        hit(i, 6, 0.48);
      }
      if (lv >= 4) {
        enemyMissile(lift(pads[i], 5), pads[i], c, "rock");
        hit(i, 9, 0.32);
      }
      if (lv >= 5) {
        quake(pads[i], 1.54);
        hit(i, 12, 0.87, 0, 0.72);
      }
    }
  } else if (id === 6) {
    sky(pads[first], 2, c);
    hit(first, 9, 0.23);
    for (const i of targets) {
      if (lv >= 4) {
        for (const side of [-1, 1])
          lightning(
            lift(pads[i], 3),
            pads[i].clone().add(V(side * 0.74, 0, 0)),
            c,
            1.28,
          );
        hit(i, 6, 0.4, 0, 0.82);
      }
      if (lv >= 5) {
        sky(pads[i], 3, c);
        hit(i, 12, 0.83);
      }
    }
  } else {
    puff(dest, 0xa3f742, 3.21, 0.86);
    hit(first, 9, 0.47, 1.72);
    if (lv >= 3 && band === 0)
      for (const i of targets.slice(1)) shot(start, i, c, id, 22);
  }
}

function species(n) {
  return 5 + ((Math.floor(n / 5) + 2) % 3);
}
function lineup(n) {
  if (n < 10) return waves[n - 1];
  let packs = [
    "020100223",
    "312312310",
    "111211031",
    "232333022",
    "000212013",
    "232110321",
  ];
  let seq = "",
    count = 22 + Math.min(28, Math.floor((n - 10) * 1.25));
  for (let i = 0; seq.length < count; i++)
    seq += packs[(n * 7 + i * i + Math.floor(n / 6)) % packs.length];
  seq = seq.slice(0, count);
  return n % 5 === 0 ? seq.slice(0, 4) + "5" + seq.slice(4) : seq;
}
function healthScale(n) {
  let early = Math.min(n, 10),
    late = Math.max(n - 10, 0);
  return (
    (1 +
      0.19 * (early - 1) +
      0.139 * Math.max(0, early - 4) ** 2 +
      0.075 * Math.max(0, early - 2)) *
    (1 + 0.129 * late + 0.014 * late * late)
  );
}
function titan(id) {
  let root = new T.Group(),
    body = group(root),
    a = group(root),
    b = group(root),
    col = [0x7e3b28, 0x344675, 0x25574b][id - 5],
    glow = "!" + hostile[id][2];
  if (id === 5) {
    loft(body, plate, [
      [0.19, 0.37, 0.31],
      [0.69, 0.54, 0.46],
      [1.35, 0.88, 0.45],
      [1.56, 0.5, 0.34],
    ]);
    orb(body, col, 0, 1.59, 0.14, 0.45, 0.49, 0.47);
    for (let j = 0; j < 4; j++)
      box(body, glow, 0, 0.65 + j * 0.17, 0.463, 0.18 + j * 0.07, 0.046, 0.04);
    for (let s of [-1, 1]) {
      bar(
        body,
        brass,
        [s * 0.29, 1.74, 0.06],
        [s * 0.61, 2.35, 0.12],
        0.137,
        0,
      );
      orb(body, dark, s * 0.34, 0.24, 0, 0.31, 0.34, 0.42);
      let arm = s > 0 ? a : b;
      arm.position.set(s * 0.76, 1.24, 0);
      orb(arm, col, 0, 0.02, 0, 0.41, 0.45, 0.47);
      bar(arm, plate, [0, 0, 0], [s * 0.24, -0.66, 0.25], 0.25);
      panel(arm, col, s * 0.24, -0.71, 0.28, 0.61, 0.66, 0.64);
      for (let j = 0; j < 3; j++)
        box(arm, glow, s * 0.24, -0.51 - j * 0.14, 0.609, 0.43, 0.044, 0.032);
    }
    box(body, glow, 0, 1.65, 0.561, 0.47, 0.083, 0.062);
  } else if (id === 6) {
    for (let j = 0; j < 7; j++)
      orb(
        body,
        j % 2 ? col : plate,
        0,
        0.96 - 0.06 * j,
        -0.23 * j,
        0.56 - 0.064 * j,
        0.58 - 0.063 * j,
        0.62 - 0.065 * j,
      );
    for (let s of [-1, 1]) {
      let wing = s > 0 ? a : b;
      wing.position.set(s * 0.36, 1.15, 0);
      for (let j = 0; j < 6; j++) {
        let x = s * (2.04 - j * 0.22),
          z = 0.43 - j * 0.34;
        bar(wing, col, [0, 0, 0], [x, 1 - j * 0.19, z], 0.32, 0.02, 4);
        bar(wing, glow, [0, 0.16, 0], [x, 0.98 - j * 0.19, z], 0.043, 0);
      }
      bar(
        body,
        ivory,
        [s * 0.24, 1.36, 0.46],
        [s * 0.56, 1.99, -0.24],
        0.117,
        0,
      );
      bar(body, glow, [s * 0.16, 1.31, 0.87], [s * 0.32, 1.37, 0.65], 0.062);
    }
    orb(body, col, 0, 1.19, 0.54, 0.42, 0.41, 0.49);
    cone(body, plate, 0, 1.02, 0.91, 0.29, 0.67).rotation.x = PI / 2;
  } else {
    orb(body, col, 0, 1, -0.35, 0.89, 0.91, 1.06);
    orb(body, dark, 0, 0.81, 0.57, 0.61, 0.52, 0.62);
    for (let s of [-1, 1]) {
      let legs = s > 0 ? a : b;
      for (let j = 0; j < 4; j++) {
        let z = 0.62 - j * 0.49,
          x = s * (1.12 + j * 0.13);
        bar(legs, col, [0, 0.81, z * 0.7], [x, 1.23, z], 0.145, 0.69);
        bar(legs, plate, [x, 1.23, z], [x * 1.19, 0, z + 0.41], 0.12, 0);
        mesh(legs, gem, glow, x, 1.23, z, 0.132, 0.19, 0.14);
        orb(body, glow, s * (0.11 + j * 0.09), 0.92, 1.18 - j * 0.044, 0.067);
      }
      bar(body, ivory, [s * 0.31, 0.69, 0.97], [s * 0.23, 0.29, 1.29], 0.1, 0);
    }
    for (let j = 0; j < 7; j++)
      orb(
        body,
        glow,
        sin(j * 2.4) * 0.53,
        1.72 - 0.17 * (j % 2),
        -0.39 + cos(j * 2.4) * 0.59,
        0.21,
        0.32,
        0.22,
      );
  }
  bake(body);
  bake(a);
  bake(b);
  root.scale.setScalar(id === 5 ? 1.48 : 1.27);
  return root;
}
function attackState(id) {
  return {
    lv: enemyLevel(id, wave),
    band: 1,
    id,
    wait: id >= 5 ? 1.68 : 0.58 + rnd(1.05),
    windup: 0,
    recoil: 0,
    enraged: false,
    ward: 0,
    warning: null,
    aim: [],
  };
}
function removeMark(m) {
  if (m.warning) {
    m.warning.removeFromParent();
    m.warning = null;
  }
  m.windup = 0;
}
function interrupt(m) {
  removeMark(m);
  m.wait = 4.3;
  m.recoil = 0.31;
}
function barrierAt(p) {
  let g = cast(p, 1.64, (o, t) => {
    o.scale.setScalar(0.91 + 0.12 * sin(PI * t));
    o.children[0].material.opacity = 0.51 * (1 - t);
  });
  let mat = new T.MeshBasicMaterial({
    color: 0x64caff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    wireframe: true,
  });
  let dome = transient(g, ball, mat, false);
  dome.scale.set(2.38, 1.65, 2.38);
  tone(148, 520, 0.34);
}
function hurtSuit(i, n, slow = 0, stun = 0) {
  let t = towers[i];
  if (!t || t.down > 0) return;
  const warrior = t.squad?.units.find((u) => u.guard > 0);
  if (warrior) {
    warrior.guard--;
    warrior.hit = 0.16;
    burst(V(warrior.x, 0.67, warrior.z), "!#ffab45", 6, 0.66);
    return;
  }
  if (!stage)
    n *=
      modes[difficulty].damage *
      Math.min(
        1.88,
        0.7 + 0.05 * Math.min(wave, 6) + 0.037 * Math.max(0, wave - 10),
      );
  let protectedBy = towers.some(
    (u, j) =>
      u.down <= 0 && guard(u.k) && pads[i].distanceTo(pads[j]) <= radius(u),
  );
  if (protectedBy) {
    n *= 0.47;
    slow *= 0.48;
    stun = 0;
    burst(lift(pads[i], 0.6), "!#86dfff", 5, 0.89);
  }
  t.hull = Math.max(0, t.hull - n);
  t.jam = Math.max(t.jam, slow);
  t.blink = 0.28;
  if (t.hull <= 0) {
    t.down = 4;
    t.jam = 0;
    t.stun = 4;
    rumble(310, 0.68, 0.21);
  } else t.stun = Math.max(t.stun, stun);
  if (t.stun > 0) {
    t.wind = 0;
    t.cd = 0;
    t.p = null;
  }
  burst(lift(pads[i], 1), "!#ff633f", 7, 0.99);
}
function shot(start, i, color, kind, power) {
  let end = lift(pads[i], 1.52),
    victim = towers[i],
    g = cast(start, 0.43, (o, t) => {
      o.position.lerpVectors(start, end, t);
      o.position.y += 1.83 * sin(PI * t);
      o.rotation.z = t * 8;
      if (t === 1 && towers[i] === victim) {
        hurtSuit(i, power, kind === 0 ? 1.64 : 2.34, kind === 7 ? 0.49 : 0);
        if (kind === 7) {
          for (let j = 0; j < 6; j++) {
            let web = cast(
              pads[i],
              1.69,
              (o, u) => (o.scale.y = Math.max(0.01, 1 - u * u)),
            );
            bar(
              web,
              "!#abf9db",
              [cos(j * 1.05), 0, sin(j * 1.05)],
              [0, 1.34 + j * 0.135, 0],
              0.024,
            );
          }
        } else puff(end, color, 1.67);
      }
    });
  orb(g, "!" + color, 0, 0, 0, 0.184);
  for (let j = 0; j < 5; j++)
    orb(g, "!" + color, sin(j) * 0.19, cos(j) * 0.21, 0, 0.058);
  tone(715, 176, 0.19, "triangle");
}
function executeFoe(m) {
  let { id, aim, enraged } = m,
    p = effectBase(m).clone(),
    c = hostile[id][2],
    start = lift(p, id >= 5 ? 1.67 : 0.7);
  let targets = aim.filter((i) => towers[i] && towers[i].down <= 0);
  enemyTechnique(m, targets, p, start);
  if ((id === 0 || id === 7) && m.band === 1)
    for (let i of targets) shot(start, i, c, id, id === 0 ? 17 : 38);
  if (id === 1 && m.band === 1 && targets.length) {
    let i = targets[0],
      to = lift(pads[i], 1.68),
      victim = towers[i];
    m.dive = 0.49;
    m.diveTo = to;
    cast(p, 0.255, (_, t) => {
      if (t === 1 && victim === towers[i]) {
        sweep(to, c, 0.58);
        hurtSuit(i, 21, 0, 0.46);
      }
    });
    rumble(2430, 0.35, 0.11);
  }
  if (id === 2 || id === 3) {
    if (id === 2) barrierAt(p);
    for (let ally of mobs)
      if (
        ally.hp > 0 &&
        p.distanceTo(ally.o.position) < (m.lv >= 4 ? 4.67 : 3.55)
      ) {
        if (id === 2) ally.ward = m.lv >= 2 ? 3.15 : 2.35;
        else {
          ally.hp = Math.min(
            ally.max,
            ally.hp +
              ally.max * (ally.k === 5 ? 0.026 : m.lv >= 2 ? 0.27 : 0.214),
          );
          let v = ally.o.position.clone().sub(p),
            g = cast(p, 0.67, (o, t) => {
              o.scale.y = Math.max(0.01, sin(t * PI));
            });
          bar(g, "!#92e859", [0, 0.53, 0], [v.x, 0.69, v.z], 0.039);
          particles(ally.o.position, 9, 0.81, gem, 0xcaff65, (o, j, t) => {
            o.position.set(sin(j) * 0.59, 1.5 * t, cos(j) * 0.59);
            o.scale.setScalar(0.071 * sin(t * PI));
          });
        }
      }
    if (id === 3) tone(451, 1111, 0.43);
  }
  if ((id === 4 && m.band !== 0) || id === 6) {
    let source = start;
    for (let i of targets) {
      let dest = lift(pads[i], 1.87);
      lightning(source, dest, c, id === 4 ? 0.67 : 1.24);
      source = dest;
      hurtSuit(
        i,
        id === 4 ? 12 : enraged ? 46 : 38,
        id === 4 ? 0.82 : 2.1,
        id === 6 ? 0.48 : 0,
      );
      if (id === 6) sky(pads[i], 0, c);
    }
    if (id === 6) thunder();
    else tone(710, 85, 0.21);
  }
  if (id === 5) {
    let hit = () => {
      fracture(p, 3.44, 0);
      for (let i of targets) {
        fracture(pads[i], 0.92, 0);
        hurtSuit(i, enraged ? 29 : 47, 0, 1.34);
      }
    };
    if (m.band === 2)
      cast(p, 0.32, (_, u) => {
        if (u === 1) hit();
      });
    else hit();
    if (enraged)
      cast(p, 0.52, (_, t) => {
        if (t === 1) hit();
      });
  }
  if (id === 7) {
    rumble(632, 0.59, 0.16);
    for (let j of [
      -1,
      1,
      ...(m.lv >= 4 ? [-2] : []),
      ...(m.lv >= 5 ? [2] : []),
    ]) {
      const child = (enraged && j === 1) || j === 2 ? 2 : 4;
      let d = Math.max(0, m.d + j * 1.15);
      if (!stage) spawn(child, d);
      else {
        let g = cast(p, 1.54, (o, t) => {
          o.position.z = p.z + j * (0.6 + t * 2);
          o.position.x = p.x + t * 1.8;
          o.scale.setScalar(Math.min(1, t * 7, (1 - t) * 5));
        });
        g.add(beasts[child].clone());
      }
      burst(stage ? p : at(d), "!#69ffc1", 7);
    }
  }
  m.recoil = 0.48;
  m.wait =
    (id >= 5 ? (enraged ? 3.7 : 5.1) : [5.7, 6.2, 7.2, 6.6, 7.5][id]) *
    (stage ? 1 : modes[difficulty].cooldown) *
    (1 - 0.045 * (m.lv - 1));
}
function markTargets(m) {
  m.warning = group(fxParent);
  for (let i of m.aim)
    hoop(m.warning, "!#ff3047", pads[i].x, 0.52, pads[i].z, 1.02, 0.048);
}
function enemyAI(m, dt) {
  let { id } = m,
    big = id >= 5;
  m.ward -= dt;
  m.recoil -= dt;
  m.dive = (m.dive || 0) - dt;
  if (big && !m.enraged && m.hp <= m.max * 0.5) {
    m.enraged = true;
    m.wait = Math.min(m.wait, 0.58);
    flash(effectBase(m), hostile[id][2], 11);
    burst(effectBase(m), "!" + hostile[id][2], 19, 2.12);
  }
  if (m.windup > 0) {
    if (m.root > 0 && !big) {
      interrupt(m);
      return;
    }
    m.windup -= dt;
    if (m.warning) {
      let f = clamp(m.windup / m.total);
      for (let o of m.warning.children) {
        o.scale.setScalar(0.5 + f);
        o.rotation.z = sim * 4;
      }
    }
    if (m.windup <= 0) {
      removeMark(m);
      executeFoe(m);
    }
    return;
  }
  m.wait -= dt;
  if (m.wait > 0 || m.root > 0) return;
  let aim = [];
  towers.forEach((t, i) => {
    if (t.down <= 0 && pads[i].distanceTo(m.o.position) < enemyReach(id))
      aim.push(i);
  });
  if (!aim.length) {
    m.wait = 0.2;
    return;
  }
  aim.sort((a, b) =>
    id === 6 && towers[a].lv !== towers[b].lv
      ? towers[b].lv - towers[a].lv
      : pads[a].distanceTo(m.o.position) - pads[b].distanceTo(m.o.position),
  );
  const range = pads[aim[0]].distanceTo(m.o.position) / enemyReach(id);
  m.band = range < 0.5 ? 0 : range > 0.78 ? 2 : 1;
  const count = big ? (id === 5 ? 5 : id === 6 && m.enraged ? 4 : 2) : 1;
  m.aim = aim.slice(
    0,
    count + (m.lv >= 3 && [0, 1, 4, 6, 7].includes(id) ? 1 : 0),
  );
  m.total = m.windup = big
    ? m.enraged
      ? 1.76
      : 2.18
    : id === 2 || id === 3
      ? 0.72
      : 0.43;
  if (big) {
    markTargets(m);
    tone(105, 364, 0.57, "triangle", 0.09);
  }
}
function poseFoe(m, v, clock) {
  let { id, o, windup, recoil } = m,
    [body, l, r] = o.children;
  let charge = windup > 0 ? 1 - windup / m.total : 0,
    hit = Math.max(0, recoil / 0.48),
    a = clock * (id === 1 ? 18 : 9) + m.phase;
  let facing =
    charge && m.aim.length ? pads[m.aim[0]].clone().sub(o.position) : v;
  o.rotation.y = Math.atan2(facing.x, facing.z);
  if (airborne(m)) o.position.copy(flightBase(m, clock));
  else o.position.y = 0.18 + 0.055 * sin(a);
  body.rotation.x = m.hit > 0 ? -0.22 : -charge * 0.36 + hit * 0.33;
  body.rotation.z = 0.046 * sin(a);
  l.rotation.z = sin(a) * 0.56;
  r.rotation.z = -l.rotation.z;
  if (id === 1 && m.dive > 0) {
    body.rotation.x = 0.62;
  }
  if (id === 2 || id === 5) {
    l.rotation.x = r.rotation.x = -charge * 2.7 + hit * 0.29;
    l.rotation.z = 0.21;
    r.rotation.z = -0.21;
    o.position.y += charge * 0.36;
  }
  if (m.ram > 0) {
    const lunge = clamp((m.ram - 0.23) / 0.33);
    body.rotation.x += 0.52 * lunge;
    l.rotation.x = r.rotation.x = -1.26 * lunge;
  } else if (id !== 2 && id !== 5) l.rotation.x = r.rotation.x = 0;
  if (id === 3) body.scale.setScalar(1 + 0.34 * charge);
  if (id === 4) o.rotation.y += charge * tau;
  if (id === 6) {
    l.rotation.z = sin(a * 0.6) * 0.53 + charge;
    r.rotation.z = -l.rotation.z;
  }
  if (id === 7) {
    l.rotation.z = 0.096 * sin(a) + 0.29 * charge;
    r.rotation.z = -l.rotation.z;
    body.rotation.y = sin(a) * 0.091;
  }
  // Each tier changes the windup. Range determines how the attack releases.
  const motion = charge + hit;
  if (m.band === 0) {
    body.rotation.x += 0.81 * hit - 0.24 * charge;
    l.rotation.z -= 0.96 * charge;
    r.rotation.z += 0.96 * charge;
  } else if (m.band === 2) {
    body.rotation.x -= 0.55 * charge;
    o.position.y += 0.51 * charge;
    l.rotation.x -= 1.23 * charge;
    r.rotation.x -= 1.23 * charge;
  }
  if (m.lv === 2) body.rotation.z += 0.53 * (charge - hit);
  if (m.lv === 3) {
    l.rotation.z += motion;
    r.rotation.z -= motion;
  }
  if (m.lv === 4) o.rotation.y += tau * charge;
  if (m.lv === 5) {
    o.position.y += 0.81 * sin(PI * charge);
    l.rotation.x -= 1.51 * motion;
    r.rotation.x -= 1.51 * motion;
    body.rotation.z += 0.34 * sin(PI * hit);
  }
}

function suitState() {
  return { hull: 100, down: 0, jam: 0, blink: 0 };
}
function recover(t, dt) {
  t.jam = Math.max(0, t.jam - dt);
  t.blink -= dt;
  if (t.down > 0) {
    t.down -= dt;
    if (t.down <= 0) {
      t.hull = 100;
      t.stun = 0;
    }
  } else if (t.blink < -2.5) t.hull = Math.min(100, t.hull + dt * 3.8);
}
function encounterHUD() {
  let b = mobs.find((m) => m.k === 5);
  if (!b) {
    $("#boss").hidden = true;
    return;
  }
  let info = hostile[b.id],
    warning = b.windup > 0;
  $("#boss").hidden = false;
  $("#bossName").textContent =
    info[0].toUpperCase() + " · LV " + b.lv + (b.enraged ? "  /  ENRAGED" : "");
  $("#castName").textContent = warning
    ? skillName(b) + " · " + b.windup.toFixed(1) + "s"
    : b.wait > 0
      ? "Recovering"
      : "Hunting";
  $("#bossBar").style.width = 100 * clamp(b.hp / b.max) + "%";
  $("#bossBar").style.background = warning ? "#ff474f" : info[2];
}
function enemyRange(id) {
  if (foeView) foeView = false;
  toggleRange(true);
  foeView = true;
  foeIndex = id;
  document.body.classList.add("foes");
  let { s, t, targets } = stage;
  s.remove(t.o);
  targets.forEach((m) => s.remove(m.o));
  let [name, skill, color] = hostile[id];
  $("#hangar").style.setProperty("--accent", color);
  $("#profile").innerHTML =
    "<small>" +
    (id >= 5
      ? "BOSS &nbsp; / &nbsp; WAVES " +
        (id - 4) * 5 +
        ", " +
        ((id - 4) * 5 + 15) +
        ", " +
        ((id - 4) * 5 + 30) +
        " …"
      : "CREEP &nbsp; / &nbsp; " + (id + 1)) +
    "</small><h2>" +
    name +
    "</h2><h3>" +
    skill +
    "</h3>";
  enemyControls();
  $("#test").textContent = "Hero skills";
  $("#foes").textContent = "Heroes";
  stage.team = [0, 1, 2].map((k, i) => {
    let o = models[k].clone();
    s.add(o);
    return { o, k, lv: 3, stun: 0, ...suitState() };
  });
  const reach = enemyReach(id),
    distance = reach * [0.41, 0.63, 0.87][foeDistance];
  const x = -2.24 + distance;
  stage.points = [
    V(x, 0.18, 0),
    V(x + 0.12, 0.18, -1.91),
    V(x + 0.13, 0.18, 1.91),
  ];
  stage.foes = [id, ...(id === 2 || id === 3 ? [0, 1] : [])].map((k, i) => {
    let o = beasts[k].clone();
    s.add(o);
    if (k < 5) o.scale.multiplyScalar(1.37);
    let home = i ? V(-1.92, 0.18, i === 1 ? 2 : -1.84) : V(-2.24, 0.18, 0);
    o.position.copy(home);
    return {
      k: k >= 5 ? 5 : k,
      o,
      home,
      d: 1,
      hp: 50,
      max: 100,
      phase: i,
      root: 0,
      hit: 0,
      ...attackState(k),
      lv: i ? 1 : foeLevel,
      wait: 0.32,
    };
  });
  decorateFoe(stage.foes[0]);
  stage.age = 0;
}
function playEnemy(dt) {
  const { team, points, foes, s, cam } = stage;
  frameTrial();
  let old = [effects, mobs, fxParent, shake, seed, towers, pads, sim];
  effects = stage.effects;
  mobs = foes;
  fxParent = s;
  towers = team;
  pads = points;
  try {
    let m = foes[0];
    stage.age += dt;
    sim = stage.age;
    if (stage.age > (m.id >= 5 ? 4.17 : 2.67)) {
      stage.age = 0;
      m.wait = 0.35;
      m.enraged = false;
      resetFeedback();
      for (const n of foes) {
        n.hp = 50;
        n.ward = 0;
      }
      for (let t of team) Object.assign(t, suitState(), { stun: 0 });
    }
    for (let n of foes) n.o.position.copy(n.home);
    enemyAI(m, dt);
    advanceFX(dt);
    for (let n of foes) poseFoe(n, V(1, 0, 0.2), sim);
    team.forEach((t, i) => {
      t.stun -= dt;
      recover(t, dt);
      t.o.position.copy(points[i]);
      t.o.rotation.y = Math.atan2(
        m.home.x - points[i].x,
        m.home.z - points[i].z,
      );
      const recoil = sin(PI * clamp(t.blink / 0.28));
      t.o.position.x += 0.36 * recoil;
      t.o.rotation.x =
        t.down > 0
          ? 1.1
          : t.stun > 0
            ? 0.49
            : -0.45 * recoil + 0.04 * sin(sim * 3);
    });
    for (const t of team)
      if (t.hull < 100)
        hitReadout(
          t,
          100 - t.hull,
          t.down > 0
            ? "Reboot"
            : t.stun > 0
              ? "Stunned"
              : t.jam > 0
                ? "Jammed"
                : "",
          3.11,
        );
    for (const n of foes)
      if (n.hp > 50 || n.ward > 0)
        hitReadout(n, 50 - n.hp, n.ward > 0 ? "Shielded" : "Healed", 2.02);
    paintFeedback();
    renderer.render(s, cam);
  } finally {
    stage.effects = effects;
    [effects, mobs, fxParent, shake, seed, towers, pads, sim] = old;
  }
}
function endlessUpgrade() {
  let cost = 150 + boost * 45;
  dialog(
    "FIELD SUPPLIES",
    "Gold " +
      cash +
      " · Team damage +" +
      boost * 10 +
      "%<br>Armor restores fully when the next wave starts.",
    [
      [
        "+10% team damage · " + cost,
        () => {
          if (cash >= cost) {
            cash -= cost;
            boost++;
          }
          hud();
        },
      ],
      [
        "Repair 3 hearts · 120",
        () => {
          if (cash >= 120 && hp < 15) {
            cash -= 120;
            hp = Math.min(15, hp + 3);
          }
          hud();
        },
      ],
      ["Return", () => {}],
    ],
  );
  let buttons = veil.querySelectorAll("button");
  buttons[0].disabled = cash < cost;
  buttons[1].disabled = cash < 120 || hp === 15;
}

const beasts = Array.from({ length: 8 }, (_, i) =>
  i < 5 ? monster(i) : titan(i),
);

const icons = {
  crest:
    "M12 1 22 5 20 15 12 23 4 15 2 5ZM12 4 5 7 7 14 12 19 17 14 19 7ZM12 6 15 11 12 16 9 11Z",
  heart: "M12 22 2 12C-4 4 7-2 12 5 17-2 28 4 22 12Z",
  coin: "M12 1 21 6 21 18 12 23 3 18 3 6ZM12 5 8 12 12 19 16 12Z",
  wave: "M3 2H5V4Q10 1 14 4T22 4V15Q18 18 14 15T5 15V23H3Z",
  pause: "M5 3H10V21H5ZM14 3H19V21H14Z",
  play: "M5 2 21 12 5 22Z",
  sound:
    "M2 9H6L12 4V20L6 15H2ZM14 8Q19 12 14 16V13Q16 12 14 11ZM17 4Q27 12 17 20V17Q23 12 17 7Z",
  off: "M2 9H6L12 4V20L6 15H2ZM15 8 18 11 21 8 23 10 20 13 23 16 21 18 18 15 15 18 13 16 16 13 13 10Z",
  home: "M2 2H10V5H5V10H2ZM14 2H22V10H19V5H14ZM2 14H5V19H10V22H2ZM19 14H22V22H14V19H19Z",
  meteor:
    "M22 1 18 13A8 8 0 1 1 10 6L6 11 18 2 14 9ZM10 10A5 5 0 1 0 10 20A5 5 0 1 0 10 10Z",
};
const icon = (s, col = "currentColor") =>
  '<svg style="color:' +
  col +
  '" viewBox="0 0 24 24"><path fill-rule="evenodd" d="' +
  icons[s] +
  '"/></svg>';
$("#brand").insertAdjacentHTML("afterbegin", icon("crest", "#ffd16c"));
for (let id of ["home", "pause", "sound"]) $("#" + id).innerHTML = icon(id);
function stats(life, cash, wave) {
  $("#life").innerHTML = icon("heart", "#ff5872") + life;
  $("#money").innerHTML = icon("coin", "#ffcb52") + cash;
  $("#wave").innerHTML =
    icon("wave", "#9faaff") +
    "<small>WAVE</small>" +
    wave +
    "<small>· CREEPS LV " +
    enemyLevel(0, wave) +
    "</small>";
}
stats(15, 140, 1);
let cards = roster.slice(0, 8).map(([name, skill, color, cost], i) => {
  let o = document.createElement("button");
  o.className = "card";
  o.style.setProperty("--c", color);
  o.innerHTML =
    '<img src="' +
    photos[i] +
    '"><div><b>' +
    name.toUpperCase() +
    "</b><small>" +
    skill +
    "</small><span>" +
    icon("coin") +
    cost +
    "</span></div><kbd>" +
    (i + 1) +
    "</kbd>";
  $("footer").append(o);
  return o;
});
page(0);
$("#swap").onclick = () => page(1 - shelf);
$("#forge").onclick = () => lab();
const support = document.createElement("div");
support.id = "support";
const rallyButton = document.createElement("button");
rallyButton.id = "rally";
rallyButton.title = "R · Deploy five reinforcements on the road";
rallyButton.innerHTML =
  icon("crest", "#65f5cb") + "<b>REINFORCE</b><small></small>";
rallyButton.onclick = () => choose(98);
let action = document.createElement("button");
$("footer").append(support);
support.append(action, rallyButton);
action.id = "action";
action.className = "gold";
action.innerHTML = icon("play") + "<b>START WAVE</b><small>Press Enter</small>";

const waves = [
  "0000000000",
  "10110110110111",
  "200100210021002",
  "303130313031303",
  "20123101235011",
  "111121113111211131111",
  "323023232032323232",
  "211322113221132211322113",
  "313233123313233123313233",
  "222135113223115112233",
];
const types = [
  [46, 2.05, 5],
  [34, 3.53, 5],
  [147, 1.51, 9],
  [108, 1.9, 8],
  [24, 2.85, 2],
  [1500, 1.26, 65],
];
let towers = [],
  mobs = [],
  effects = [],
  wave,
  cash,
  hp,
  meteor,
  state,
  queue,
  delay,
  selected,
  slot,
  paused = false,
  speed = 1,
  audio,
  muted = false,
  sim = 0,
  anim = 0,
  shake = 0,
  perks;
const tip = $("#tip"),
  veil = $("#veil");
function wake() {
  if (window.AudioContext && !audio) audio = new AudioContext();
  audio?.resume();
}
function tone(f, end, len, kind = "sine", vol = 0.05) {
  if (!audio || muted) return;
  let o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.type = kind;
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(end, t + len);
  g.gain.value = vol;
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(t + len);
}
function label(cls) {
  let e = document.createElement("div");
  e.className = cls;
  $("#labels").append(e);
  return e;
}
const tags = pads.map(() => label("tag"));
function move(e, p, h) {
  let v = p.clone();
  v.y += h;
  v.project(camera);
  e.style.left = (v.x + 1) * 50 + "%";
  e.style.top = (1 - v.y) * 50 + "%";
}
function cast(pos, duration, fn) {
  let g = group(fxParent, ...pos.toArray());
  effects.push({ g, duration, age: 0, fn });
  return g;
}
function burst(p, color, count = 10, r = 1.3) {
  let g = cast(p, 0.51, (g, t) =>
    g.children.forEach((o, i) => {
      let a = i * 2.4;
      o.position.set(
        cos(a) * t * r,
        sin(t * PI) * (0.6 + (i % 4) * 0.39),
        sin(a) * t * r,
      );
      o.scale.setScalar(0.144 * (1 - t));
    }),
  );
  for (let i = 0; i < count; i++)
    mesh(g, gem, i % 2 ? color : light, 0, 0, 0, 0.08);
}
function quake(p, r, meteor = false) {
  let g = cast(p, 0.61, (g, t) => {
    g.children[0].scale.setScalar(0.1 + r * (1 - (1 - t) ** 4));
    g.children[1].scale.setScalar(r * t);
    for (let o of g.children.slice(2))
      o.scale.y = Math.max(0.001, sin(PI * t)) * (meteor ? 1.85 : 0.82);
  });
  hoop(g, "!#ff7120", 0, 0.15, 0, 1, 0.08);
  hoop(g, light, 0, 0.18, 0, 1, 0.032);
  for (let i = 0; i < 13; i++)
    cone(
      g,
      i % 2 ? "!#ff942c" : 0xa64831,
      cos(i * 2.4) * r * 0.79,
      0.06,
      sin(i * 2.4) * r * 0.79,
      0.22,
      0.001,
    ).rotation.z = sin(i) * 0.6;
  burst(p, "!#ff651e", 15, r);
  shake = meteor ? 0.22 : 0.09;
  tone(139, 26, 0.52, "triangle", 0.24);
  tone(81, 23, 0.24, "sawtooth", 0.06);
}
function buy(i, k, free = false) {
  let o = models[k].clone();
  scene.add(o);
  o.position.copy(pads[i]);
  o.position.y = 0.37;
  o.rotation.y = 0.36;
  towers[i] = {
    ...suitState(),
    k,
    o,
    xp: 0,
    lv: 1,
    cd: 0,
    paid: free ? 0 : roster[k][3],
    wind: 0,
    stun: 0,
  };
  if (!free) {
    cash -= roster[k][3];
    if (state !== "ready") burst(pads[i], "!" + roster[k][2]);
    tone(440, 1060, 0.29);
  }
}
function reset() {
  autoBless = 0;
  queue = "";
  delay = sim = lastSaved = shake = 0;
  difficulty = nextDifficulty;
  $("#boss").hidden = true;
  $("#alert").textContent = "";
  for (let t of towers) if (t) t.o.removeFromParent();
  for (let m of mobs) {
    m.o.removeFromParent();
    removeMark(m);
    m.el.remove();
  }
  for (let f of effects) discard(f.g);
  fieldLights.forEach((l) => (l.intensity = 0));
  effects = [];
  mobs = [];
  towers = [];
  selected = slot = -1;
  paused = false;
  page(0);
  wave = 0;
  boost = 0;
  kills = score = rallyCooldown = 0;
  dismissPatrol();
  spentShield = 0;
  shield = 0;
  hp = 15;
  cash = 160;
  meteor = 0;
  state = "ready";
  perks = [0, 0, 0];
  veil.replaceChildren();
  buy(1, 0, true);
  buy(9, 1, true);
  hud();
}
function next() {
  difficulty = nextDifficulty;
  refreshShield();
  state = "fight";
  queue = lineup(++wave);
  towers.forEach((t) => Object.assign(t, suitState(), { stun: 0 }));
  delay = 0;
  tone(240, 645, 0.48, "triangle", 0.14);
  hud();
}
function spawn(k, d = 0) {
  let [base, v] = types[k],
    id = k === 5 ? species(wave) : k,
    max =
      base *
      healthScale(wave) *
      modes[difficulty].health *
      (k === 5 ? 0.81 + 0.014 * Math.max(0, wave - 10) : 1),
    o = beasts[id].clone(),
    el = label("hp");
  el.innerHTML = "<i></i>";
  if (airborne({ id })) el.classList.add("flying");
  scene.add(o);
  o.position.copy(at(d));
  mobs.push({
    ...attackState(id),
    o,
    k,
    d,
    v:
      v *
      modes[difficulty].pace *
      (1 + Math.min(0.43, Math.max(0, wave - 10) * 0.013)),
    max,
    hp: max,
    el,
    burn: 0,
    dot: 0,
    root: 0,
    wet: 0,
    exposed: 0,
    slow: 0,
    hit: 0,
    phase: rnd(6),
    roar: 3.8,
  });
  decorateFoe(mobs.at(-1));
}
function damage(m, n, k) {
  const before = Math.max(0, m.hp);
  m.hp -=
    n *
    (m.ward > 0 && m.exposed <= 0 && k !== 99 ? 0.57 : 1) *
    (m.k === 2 && m.exposed <= 0 && ![3, 8, 15, 16, 21, 99].includes(k)
      ? 0.55
      : 1) *
    (k === 0 && m.slow > 0 ? 1.65 : 1) *
    (m.wet > 0 && [2, 9, 14, 17, 19].includes(k) ? 1.42 : 1) *
    (1 + perks[0] * 0.17) *
    (1 + boost * 0.1);
  if (!stage) score += before - Math.max(0, m.hp);
  m.hit = 0.16;
  if (k === 99 && m.k === 5) interrupt(m);
  if (k === 1) m.slow = 2.25;
}
const lift = (p, h) => p.clone().add(V(0, h, 0));
const starfallLimit = 3;
const meteorDelay = () => 22 - 3 * Math.min(starfallLimit, perks[2]);
const troopRadius = 2.65;
let patrol = null,
  rallyCooldown = 0;
const defenders = Array.from({ length: 5 }, () => {
  const o = unitModel.clone();
  o.visible = false;
  scene.add(o);
  const bar = box(o, "!#61ffcb", 0, 1.46, 0, 0.65, 0.065, 0.065);
  return { o, bar };
});
const rallyZone = hoop(scene, "!#54f7cf", 0, 0.32, 0, troopRadius, 0.043);
rallyZone.visible = false;
function nearestRoad(p) {
  let index = 0,
    best = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = path[i].distanceToSquared(p);
    if (d < best) {
      best = d;
      index = i;
    }
  }
  return (length * index) / (path.length - 1);
}
function dismissPatrol() {
  patrol = null;
  rallyZone.visible = false;
  for (const m of mobs) {
    delete m.duel;
    delete m.slipped;
  }
  for (const { o } of defenders) o.visible = false;
}
function rally(p) {
  if (state !== "fight" || rallyCooldown > 0) return;
  const d = nearestRoad(p),
    center = at(d);
  if (center.distanceTo(p) > 2.5) {
    tone(187, 104, 0.14);
    return;
  }
  dismissPatrol();
  rallyCooldown = 26;
  patrol = {
    d,
    left: 11,
    units: defenders.map((_, j) => ({
      hp: 5,
      cd: 0.26 + j * 0.046,
      counter: 0.81,
      x: center.x,
      z: center.z,
    })),
  };
  burst(center, "!#6affe0", 18, 1.6);
  tone(340, 690, 0.23);
  clear();
  saveRun();
}
// The creep holds the soldier index. The index survives mob sorting and saves.
function patrolTick(dt) {
  rallyCooldown = Math.max(0, rallyCooldown - dt);
  if (!patrol) return;
  if ((patrol.left -= dt) <= 0) return dismissPatrol();
  const { units, d } = patrol,
    center = at(d),
    pairs = Array(5).fill(null);
  for (const m of mobs) {
    if (m.duel == null) continue;
    if (
      m.hp <= 0 ||
      !units[m.duel]?.hp ||
      Math.abs(m.d - d) > troopRadius ||
      pairs[m.duel]
    )
      delete m.duel;
    else pairs[m.duel] = m;
  }
  for (const m of mobs) {
    if (
      m.duel != null ||
      m.slipped ||
      m.hp <= 0 ||
      airborne(m) ||
      Math.abs(m.d - d) > troopRadius ||
      m.windup > 0
    )
      continue;
    const j = units.findIndex((u, i) => u.hp > 0 && !pairs[i]);
    if (j < 0) {
      m.slipped = true;
      continue;
    }
    // Stagger incoming duels along the road so a column cannot stack
    // all five creep meshes on the same point at the zone entrance.
    if (
      patrol.left < 10.65 &&
      pairs.some((n) => n && Math.abs(n.d - m.d) < 0.93)
    )
      continue;
    m.duel = j;
    pairs[j] = m;
    units[j].counter = 0.78;
    units[j].cd = 0.25;
  }
  units.forEach((u, j) => {
    if (!u.hp) return;
    const m = pairs[j],
      p = m ? at(m.d) : center,
      a = m ? (j % 2 ? 1 : -1) * 1.3 + j * 0.67 : (j * tau) / 5;
    const r = m ? (m.k === 5 ? 1.42 : 0.87) : 1.16;
    const dx = p.x + r * sin(a) - u.x,
      dz = p.z + r * cos(a) - u.z;
    const step = clamp((dt * 11) / Math.max(0.01, Math.hypot(dx, dz)));
    u.x += dx * step;
    u.z += dz * step;
    if (!m || Math.hypot(dx, dz) > 0.32) return;
    if ((u.cd -= dt) <= 0) {
      u.cd = 0.79;
      damage(m, 6 + wave * 0.35, 20);
      burst(lift(p, 0.48), "!#ffeb96", 3, 0.36);
    }
    if (m.hp > 0 && m.root <= 0 && (u.counter -= dt) <= 0) {
      u.counter = 0.91;
      u.hp = Math.max(0, u.hp - (m.k === 5 ? 3 : m.k === 2 ? 2 : 1));
      burst(
        V(u.x, 0.76, u.z),
        u.hp ? "!#ff904d" : "!#69ffe2",
        u.hp ? 3 : 10,
        0.49,
      );
      if (!u.hp) delete m.duel;
    }
  });
  if (units.every((u) => !u.hp)) dismissPatrol();
}
function drawPatrol() {
  if (!patrol) return;
  rallyZone.visible = true;
  rallyZone.position.copy(at(patrol.d));
  rallyZone.position.y = 0.29;
  patrol.units.forEach((u, i) => {
    const { o, bar } = defenders[i];
    o.visible = u.hp > 0;
    if (!o.visible) return;
    const foe = mobs.find((m) => m.duel === i),
      dest = at(foe?.d ?? patrol.d);
    const swing = foe ? clamp((u.cd - 0.52) / 0.27) : 0;
    o.position.set(u.x, 0.2 + Math.max(0, patrol.left - 10.65) * 6, u.z);
    o.rotation.y = Math.atan2(dest.x - u.x, dest.z - u.z);
    o.children[0].rotation.x = foe && u.counter > 0.74 ? -0.38 : 0.08;
    o.children[1].rotation.x = -0.66 + 2.53 * swing;
    bar.scale.x = (0.65 * u.hp) / 5;
    bar.rotation.y = -o.rotation.y;
  });
}

function meteorStrike(p) {
  meteor = meteorDelay();
  let g = cast(p, 0.65, (o, t) => {
    o.children[0].position.set(4 * (1 - t), 12 * (1 - t), 0);
    o.children[0].rotation.y = t * 8;
    if (t === 1) {
      quake(p, 3.42, true);
      for (let m of mobs)
        if (m.o.position.distanceTo(p) <= 3.42) damage(m, 275, 99);
    }
  });
  let fire = group(g, 4, 12, 0);
  orb(fire, 0xe8451e, 0, 0, 0, 0.87);
  for (let j = 0; j < 10; j++)
    cone(
      fire,
      j % 2 ? light : "!#ff741c",
      cos(j) * 0.56,
      0.94,
      sin(j) * 0.56,
      0.25,
      2 + rnd(2),
    );
  hoop(g, "!#ff5019", 0, 0.16, 0, 3.42, 0.069);
  tone(1050, 65, 0.68, "triangle", 0.15);
  clear();
}
function tick(dt) {
  sim += dt;
  meteor = Math.max(0, meteor - dt);
  patrolTick(dt);
  delay -= dt;
  if (state === "rest" && delay <= 0) next();
  if (queue && delay <= 0) {
    spawn(+queue[0]);
    queue = queue.slice(1);
    delay = Math.max(
      0.35,
      0.96 - Math.min(10, wave) * 0.045 - Math.max(0, wave - 10) * 0.009,
    );
  }
  for (let m of mobs) {
    if (m.hp <= 0) continue;
    m.root -= dt;
    m.wet -= dt;
    m.exposed -= dt;
    if (m.burn > 0) {
      score += Math.max(0, Math.min(m.hp, m.dot * dt));
      m.hp -= m.dot * dt;
      m.burn -= dt;
      if (m.burn <= 0) m.dot = 0;
      if (m.hp <= 0) continue;
    }
    m.slow -= dt;
    m.hit -= dt;
    const before = m.d;
    m.d +=
      dt *
      (m.duel != null || m.root > 0 || (m.windup > 0 && m.k === 5) ? 0 : m.v) *
      (m.slow > 0 ? (m.k === 5 ? 0.73 : 0.44) : 1);
    m.o.position.copy(at(m.d));
    const blocked = intercept(m, before, dt, towers);
    if (m.duel == null && m.d < length && (!blocked || m.windup > 0))
      enemyAI(m, dt);
    if (m.d >= length) {
      let loss =
          m.k === 5
            ? 6 + Math.max(0, Math.floor(wave / 5) - 2) * 2
            : m.k === 2
              ? 2
              : 1,
        blocked = Math.min(shield, loss);
      spentShield += blocked;
      shield -= blocked;
      hp = Math.max(0, hp - loss + blocked);
      if (blocked) burst(at(length), "!#86dfff");
      removeMark(m);
      m.el.remove();
      m.o.removeFromParent();
      tone(212, 44, 0.42);
      hud();
    }
  }
  mobs = mobs.filter((m) => m.d < length).sort((a, b) => b.d - a.d);
  if (hp <= 0) return finish(false);
  towers.forEach((t, i) => {
    recover(t, dt);
    t.stun -= dt;
    if (t.stun > 0 || t.down > 0) return;
    t.cd -= dt * (t.jam > 0 ? 0.49 : 1);
    if (t.wind > 0) {
      t.wind -= dt;
      if (t.wind <= 0) attack(t, i);
    }
    if (t.cd > 0 || t.squad) return;
    let k = t.k,
      m = mobs.find(
        (m) => m.hp > 0 && m.o.position.distanceTo(pads[i]) <= radius(t),
      );
    if (!m) return;
    t.wind = 0.27;
    t.cd = roster[k][5];
    t.p = at(
      m.d +
        (m.duel != null || m.root > 0 || (m.k === 5 && m.windup > 0)
          ? 0
          : m.v * (m.slow > 0 ? 0.12 : 0.27)),
    );
    let dir = t.p.clone().sub(pads[i]);
    t.angle = Math.atan2(dir.x, dir.z);
    prepareAttack(t, i, m.o.position.distanceTo(pads[i]), m);
  });
  advanceFX(dt);
  let dead = mobs.filter((m) => m.hp <= 0);
  mobs = mobs.filter((m) => m.hp > 0);
  for (let m of dead) {
    kills++;
    cash += types[m.k][2];
    if (m.k === 3)
      for (let offset of [-0.48, 0.48]) spawn(4, Math.max(0, m.d + offset));
    removeMark(m);
    m.el.remove();
    m.o.removeFromParent();
    burst(m.o.position, "!#ffb64e", 6, 0.78);
  }
  if (dead.length) hud();
  if (
    state === "fight" &&
    !mobs.length &&
    !queue &&
    !effects.some((f) => f.duration === 0.65)
  ) {
    best = Math.max(best, wave);
    try {
      localStorage.setItem("sunfall.best", best);
    } catch {}
    waveXP();
    dismissPatrol();
    if (selected === 98) selected = -1;
    state = "rest";
    delay = 7;
    cash += 25;
    tone(560, 1100, 0.4);
    hud();
    if (wave % 3 === 0) blessing();
  }
}
function radius(t) {
  return roster[t.k][4] + 0.36 * (t.lv - 1) + (t.origin ? 0 : perks[1] * 0.52);
}
function dialog(title, body, buttons) {
  paused = true;
  veil.innerHTML = "<section><b>" + title + "</b><p>" + body + "</p></section>";
  for (let [name, fn] of buttons)
    btn(
      veil.firstChild,
      name,
      () => {
        paused = false;
        veil.replaceChildren();
        fn();
      },
      "gold",
    );
}
function blessing() {
  autoBless = 12;
  dialog(
    "CHOOSE A SHRINE BLESSING",
    "Wave " + wave + " cleared. <br><span id=auto>War drums in 12s</span>",
    [
      "War drums  ·  +17% damage",
      perks[1] < 6 ? "Far sight  ·  +0.52 range" : "Supply drop  ·  +180 gold",
      perks[2] < starfallLimit
        ? "Starfall · " +
          meteorDelay() +
          "s → " +
          (meteorDelay() - 3) +
          "s (" +
          (perks[2] + 1) +
          "/3)"
        : "Salvage  ·  +220 gold",
    ].map((s, i) => [
      s,
      () => {
        autoBless = 0;
        if (i === 1 && perks[i] >= 6) cash += 180;
        else if (i === 2 && perks[i] >= starfallLimit) cash += 220;
        else perks[i]++;
        hud();
      },
    ]),
  );
}
function finish() {
  state = "end";
  saveRun();
  tone(240, 35, 0.87);
  dialog(
    "THE CRYSTAL FELL",
    "Wave " +
      wave +
      " reached · " +
      kills +
      " enemies defeated · " +
      Math.floor(score) +
      " points<br>Best completed wave · " +
      best,
    [
      [
        "Play again",
        () => {
          reset();
          next();
        },
      ],
    ],
  );
  addMenuButton();
}
function mainMenu() {
  if (display) exitBay();
  if (state === "end") reset();
  else saveRun();
  paused = false;
  veil.replaceChildren();
  preview();
}
function addMenuButton() {
  const panel = veil.firstChild;
  panel.classList.add("withMenu");
  btn(panel, "Main menu", mainMenu);
}
function confirmReset(all) {
  const modal = $("#confirmReset");
  const title = all ? "Reset all progress" : "Restart run";
  $("#resetTitle").textContent = title + "?";
  $("#resetInfo").textContent = all
    ? "Erase your run, best wave and all Forge discoveries for this game in this browser? This cannot be undone."
    : "Return to wave 1 with the starting heroes and gold? Your best wave and Forge discoveries will stay unlocked.";
  const confirm = $("#applyReset");
  confirm.textContent = title;
  confirm.onclick = () => {
    modal.close();
    exitBay();
    if (all) {
      known.clear();
      best = 0;
      difficulty = nextDifficulty = 0;
      speed = 1;
      $("#speed").textContent = "1×";
    }
    trialLevel = foeLevel = 1;
    trialRange = foeDistance = 1;
    reset();
    $("#home").click();
    try {
      localStorage.removeItem(runKey);
      if (all) {
        localStorage.removeItem("sunfall.best");
        localStorage.removeItem("sunfall.alchemy");
      }
    } catch {
      window.alert(
        "The game restarted, but this browser blocked access to saved progress.",
      );
    }
    if (!all) saveRun();
    preview();
  };
  modal.showModal();
}
$("#cancelReset").onclick = () => $("#confirmReset").close();
$("#menu").onclick = $("#backMenu").onclick = mainMenu;
$("#restart").onclick = () => confirmReset(false);
$("#erase").onclick = () => confirmReset(true);
function pause(help = false) {
  dialog(
    help ? "FIELD GUIDE" : "PAUSED",
    help
      ? "Endless defense. Bosses arrive every fifth wave. Pick a hero and a + pad to recruit. Clear waves 2, 4, 7 and 10 to unlock upgrades. Select a hero and spend gold to level up. Each XP gives 15% off, up to 30%. Enemies evolve at waves 4, 8, 12 and 16. Bosses gain a level every five waves. Change difficulty from the top bar. Changes during battle start next wave. Level 5 unlocks mastery. Shields recharge each wave and prevent stuns within range. The strongest shield of each element contributes. Forge discoveries are saved in this browser when storage is available.<br><br>Goro shatters chilled foes for 65% bonus damage. Yuki raises slowing ice. Raijin chains lightning across four targets. Kage alternates dashes and shuriken throws. Cyan wing marks identify flyers. Melee heroes throw weapons at them, even up close. Bara and Kuro build walls. Heavy creeps break them faster, and flying enemies pass above them.<br><br>Meteor cancels boss attacks during red warnings. Starfall lowers its cooldown from 22s to a minimum of 13s. Press R and click a road to deploy five soldiers for up to 11s. Each holds one ground enemy. Reinforcements recharge in 26s. Broken suits reboot after 4 seconds. Shields reduce incoming damage. Spend gold in Supplies. Choose a blessing every 3 waves. Best clear · " +
          best +
          ".<br><br>1–8 recruit · F forge · M meteor · R reinforcements · Esc cancel · Space pause<br>Drag to pan · Wheel to zoom · Q / E rotate"
      : "Sunfall Crossing &nbsp; • &nbsp; Wave " + (wave || 1),
    [["Resume", () => {}]],
  );
  addMenuButton();
}
function btn(p, name, fn, cls = "") {
  let e = document.createElement("button");
  e.textContent = name;
  e.onclick = fn;
  e.className = cls;
  p.append(e);
  return e;
}
function clear() {
  selected = slot = -1;
  hud();
}
function choose(k) {
  if (k < 8) page(Math.floor(k / 4));
  if (k === 98 && (state !== "fight" || rallyCooldown > 0)) return;
  if (k === 99 && (state === "ready" || meteor > 0)) return;
  if (slot >= 0 && !towers[slot] && k < 98) {
    if (cash < roster[k][3]) {
      tip.textContent =
        "Pad selected · Need " + (roster[k][3] - cash) + " more gold";
      tone(156, 87, 0.2);
      return;
    }
    buy(slot, k);
    clear();
    return;
  }
  slot = -1;
  selected = selected === k ? -1 : k;
  hud();
  tone(490, 680, 0.1);
}
function hud() {
  showMode();
  stats(hp, cash, wave || 1);
  shield = Math.max(0, capacity() - spentShield);
  let ward = state === "ready" || state === "rest" ? capacity() : shield;
  $("#life").title =
    "Crystal hearts • Blue shields refill every wave. Only the strongest of each element counts.";
  if (ward) $("#life").innerHTML += icon("crest", "#7ddaff") + ward;
  $("#forge small").textContent = known.size + "/" + recipes.length;
  cards.forEach((e, k) => {
    e.classList.toggle("active", k === selected);
    e.style.opacity = cash < roster[k][3] ? 0.69 : 1;
  });
  tags.forEach((e, i) => {
    let t = towers[i];
    e.textContent = t ? displayRank(t) : "+";
    e.style.fontSize = t ? ".92vw" : "2vw";
    e.classList.toggle("rank", !!t);
    e.classList.toggle("focused", i === slot);
  });
  tip.replaceChildren();
  let t = towers[slot];
  if (t) {
    const cost = trainingCost(t),
      sell = Math.floor(t.paid * 0.65);
    let mastery = paths[t.k][4];
    let info = document.createElement("div");
    info.innerHTML =
      roster[t.k][0] +
      " · " +
      elements[t.k] +
      " · Lv " +
      t.lv +
      "<br><small>" +
      (t.lv === 5
        ? "★ " + mastery
        : (canTrain(t) ? "Ready" : "Clear wave " + gates[t.lv]) +
          " · " +
          t.xp +
          " XP · " +
          15 * t.xp +
          "% off") +
      "</small>";
    info.title = t.lv === 5 ? traits[t.k][3] : traits[t.k][t.lv - 1];
    tip.append(info);
    if (t.lv < 5)
      info.insertAdjacentHTML(
        "beforeend",
        "<br><small>Next · " + paths[t.k][t.lv] + "</small>",
      );
    if (guard(t.k)) tip.append("Shield +" + shieldPower(t));
    if (t.lv < 5) {
      const unlocked = canTrain(t);
      const index = slot;
      const buyLevel = btn(
        tip,
        (unlocked ? "Upgrade · " : "Locked · ") + cost,
        () => trainHero(index),
        unlocked && cash >= cost ? "gold" : "",
      );
      buyLevel.disabled = !unlocked || cash < cost;
      buyLevel.title = !unlocked
        ? "Clear wave " + gates[t.lv]
        : cash < cost
          ? "Need " + (cost - cash) + " more gold"
          : "Unlock " + paths[t.k][t.lv];
    }
    btn(tip, "Skills", () => {
      trialLevel = t.lv;
      preview(t.k);
      toggleRange(true);
    });
    btn(tip, "Fuse", () => fusionChoices(slot));
    btn(tip, "Sell  +" + sell, () => {
      cash += sell;
      t.o.removeFromParent();
      delete towers[slot];
      clear();
    });
  } else if (slot !== -1) tip.append("Pad selected · Pick a hero below");
  else if (selected === 98)
    tip.append("Choose a road · 5 soldiers hold 5 ground enemies");
  else if (selected === 99) tip.append("Choose where the meteor lands");
  else if (selected >= 0)
    tip.append(
      cash < roster[selected][3]
        ? "Need " + (roster[selected][3] - cash) + " more gold"
        : talents[selected] + "   /   Pick a + pad",
    );
  else if (state === "rest") {
    tip.append(
      "Wave " +
        wave +
        " cleared  +25" +
        ((wave + 1) % 5
          ? ""
          : " · " + hostile[species(wave + 1)][0] + " incoming"),
    );
    btn(tip, "Next wave", next, "gold");
  }
  if (slot !== -1 || selected !== -1) btn(tip, "×", clear);
  rallyButton.hidden = state === "ready";
  support.classList.toggle("battle", state !== "ready");
  rallyButton.classList.toggle("active", selected === 98);
  action.className =
    state === "ready" ? "gold" : selected === 99 ? "active" : "";
  if (state !== "ready") {
    action.innerHTML =
      icon("meteor", "#ff914c") + "<b>METEOR</b><small></small>";
  } else
    action.innerHTML =
      icon("play") + "<b>START WAVE</b><small>Press Enter</small>";
}
cards.forEach((e, i) => (e.onclick = () => choose(i)));
action.onclick = () => (state === "ready" ? next() : choose(99));
$("#help").onclick = () => pause(true);
$("#pause").onclick = () => pause();
$("#mode").onclick = $("#setMode").onclick = changeMode;
$("#speed").onclick = (e) => {
  speed = speed === 4 ? 1 : speed * 2;
  saveRun();
  e.currentTarget.textContent = speed + "×";
};
$("#sound").onclick = (e) => {
  muted = !muted;
  e.currentTarget.innerHTML = icon(muted ? "off" : "sound");
  tone(450, 730, 0.15);
};
document.addEventListener("pointerdown", wake);
window.onkeydown = (e) => {
  if ($("#confirmReset").open) return;
  let k = e.key.toLowerCase();
  if (e.repeat) return;
  if (k === " " || k === "enter") e.preventDefault();
  wake();
  if (display) {
    if (k === "t") toggleRange(!stage);
    if (stage && k === "r") $("#again").click();
    if (stage && /^[1-5]$/.test(k)) setDrillLevel(+k);
    if (k === "enter" || k === "escape") exitBay(k === "enter");
    if (k === "arrowleft" || k === "arrowright")
      cycle(k === "arrowleft" ? -1 : 1);
    if (k === " ") {
      if (stage) playState(!frozen);
      else closeView = !closeView;
    }
    return;
  }
  if (paused && $("#lab")) {
    if (k === "escape" || k === "f") $(".close").click();
    return;
  }
  if (paused) {
    if (
      (veil.querySelectorAll("button").length === 1 ||
        veil.querySelector(".withMenu")) &&
      [" ", "enter", "escape"].includes(k)
    )
      veil.querySelector("button").click();
    return;
  }
  if (k === "enter" && state !== "fight") {
    clear();
    next();
  }
  if (k === "escape") clear();
  if (k === " ") pause();
  if (k === "f") lab();
  if (k === "r") choose(98);
  if (/^[1-8m]$/.test(k)) choose(k === "m" ? 99 : +k - 1);
  if (k === "q" || k === "e") {
    yaw += k === "q" ? -0.2 : 0.2;
    resize();
  }
};

const ray = new T.Raycaster(),
  plane = new T.Plane(V(0, 1, 0), -0.36);
let hover = null,
  drag = null;
function pointer(e) {
  ray.setFromCamera(
    new T.Vector2(
      (2 * e.clientX) / innerWidth - 1,
      1 - (2 * e.clientY) / innerHeight,
    ),
    camera,
  );
  return ray.ray.intersectPlane(plane, V());
}
function near(p) {
  if (!p) return -1;
  let i = pads.findIndex((v) => v.distanceTo(p) < 1.11);
  if (i >= 0) return i;
  return towers.findIndex(
    (t, i) =>
      t &&
      new T.Line3(
        pads[i],
        pads[i].clone().addScaledVector(V(sin(yaw), 0, cos(yaw)), -2),
      )
        .closestPointToPoint(p, true, V())
        .distanceTo(p) < 0.86,
  );
}
function setZoom(v) {
  zoom = T.MathUtils.clamp(v, 0.81, 2.35);
  resize();
}
$("#home").onclick = () => {
  yaw = 0;
  focus = V(0, 0, 0.6);
  setZoom(1);
};
$("#in").onclick = () => setZoom(zoom + 0.2);
$("#out").onclick = () => setZoom(zoom - 0.2);
canvas.style.touchAction = "none";
canvas.onwheel = (e) => {
  e.preventDefault();
  if (display) {
    if (stage)
      magnification = T.MathUtils.clamp(
        magnification * Math.exp(-e.deltaY * 0.001),
        0.78,
        1.65,
      );
    else closeView = e.deltaY < 0;
    return;
  }
  let p = pointer(e);
  setZoom(zoom * Math.exp(-e.deltaY * 0.001));
  focus.add(p.sub(pointer(e)));
  resize();
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, p: pointer(e) };
};
canvas.onpointermove = (e) => {
  if (display) {
    if (drag) {
      if (stage) viewOffset -= (e.clientX - drag.x) * 0.009;
      else spin += (e.clientX - drag.x) * 0.012;
      drag.x = e.clientX;
    }
    return;
  }
  hover = pointer(e);
  if (
    drag &&
    (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5)
  ) {
    drag.moved = true;
    focus.add(drag.p.clone().sub(hover));
    focus.clamp(V(-14, 0, -9), V(14, 0, 9));
    resize();
    canvas.style.cursor = "grabbing";
    return;
  }
  canvas.style.cursor =
    selected >= 98 ? "crosshair" : near(hover) >= 0 ? "pointer" : "grab";
};
canvas.onpointerleave = () => (hover = null);
canvas.onpointercancel = () => (drag = null);
canvas.onpointerup = (e) => {
  let skip = !drag || drag.moved;
  drag = null;
  if (skip || paused) return;
  let p = pointer(e),
    i = near(p);
  if (selected === 98) return rally(p);
  if (selected === 99) {
    meteorStrike(p);
    return;
  }
  if (i < 0) return clear();
  if (!towers[i] && selected !== -1) {
    if (cash >= roster[selected][3]) {
      buy(i, selected);
      clear();
    } else tone(156, 87, 0.2);
    return;
  }
  selected = -1;
  slot = i;
  hud();
};
const padFocus = group(scene);
hoop(padFocus, "!#ffe421", 0, 0, 0, 1.08, 0.085);
hoop(padFocus, "!#fff8ad", 0, 0.025, 0, 0.92, 0.027);
for (let j = 0; j < 4; j++) {
  const tick = group(padFocus);
  tick.rotation.y = (j * PI) / 2;
  box(tick, "!#ffea35", 0, 0, 1.27, 0.3, 0.08, 0.13);
}
const padHover = hoop(scene, "!#fffadc", 0, 0, 0, 1.02, 0.045);
let range = hoop(scene, "!#ffed99", 0, 0.41, 0, 1, 0.009);
const petal = mesh(scene, gem, "!#ffb550", 0, 0, 0, 0.04);
const leaves = Array.from({ length: 62 }, () => {
  let o = petal.clone();
  scene.add(o);
  o.scale.set(0.045, 0.021, 0.096);
  return o;
});
let alertBox = $("#alert");
function draw() {
  encounterHUD();
  let warning = mobs.find((m) => m.warning),
    message = warning
      ? meteor > 0
        ? "Incoming attack on marked heroes"
        : "Strike the boss with Meteor to interrupt"
      : "";
  if (alertBox.textContent !== message) alertBox.textContent = message;
  portal.rotation.z = anim * 0.77;
  core.rotation.y = anim;
  core.position.y = 1.76 + 0.13 * sin(anim * 2.5);
  river.position.z = (anim * 0.88) % 1;
  leaves.forEach((o, i) => {
    o.position.set(
      ((i * 3.4 + anim * 1.3) % 34) - 17,
      6 - ((i * 0.81 + anim * 0.87) % 6),
      sin(i * 457) * 7 + sin(i + anim) * 0.76,
    );
    o.rotation.set(i + anim * 3, i, anim * 4);
  });
  let h = near(hover),
    idx = slot >= 0 ? slot : h,
    t = towers[idx];
  padFocus.visible = slot >= 0;
  if (padFocus.visible) {
    padFocus.position.copy(pads[slot]);
    padFocus.position.y = 0.42;
    padFocus.scale.setScalar(1 + 0.035 * sin(anim * 5));
  }
  padHover.visible = h >= 0 && h !== slot && selected < 98;
  if (padHover.visible) {
    padHover.position.copy(pads[h]);
    padHover.position.y = 0.39;
  }
  range.visible = false;
  if (selected === 98 && hover) {
    const dest = at(nearestRoad(hover));
    range.visible = dest.distanceTo(hover) <= 2.5;
    range.position.copy(dest);
    range.position.y = 0.38;
    range.scale.setScalar(troopRadius);
  } else if (selected === 99 && hover) {
    range.visible = true;
    range.position.copy(hover);
    range.scale.setScalar(3.42);
  } else if (idx >= 0 && (t || (selected >= 0 && selected < 98))) {
    range.visible = true;
    range.scale.setScalar(radius(t || { k: selected, lv: 1 }));
    range.position.copy(pads[idx]);
    range.position.y = 0.42;
  }
  pads.forEach((v, i) => {
    let t = towers[i];
    move(tags[i], v, t ? -0.71 : 0.26);
    tags[i].style.color = i === h || i === slot ? "white" : "#ffe296";
    if (!t) return;
    let status = t.squad
      ? "LEGION ×" + t.squad.units.filter((u) => u.guard > 0).length
      : t.down > 0
        ? "REBOOT " + Math.ceil(t.down)
        : t.stun > 0
          ? "STUN"
          : t.jam > 0
            ? "JAM"
            : displayRank(t);
    if (t.hull < 100 && t.down <= 0) status += " · " + Math.ceil(t.hull) + "%";
    if (tags[i].textContent !== status) tags[i].textContent = status;
    tags[i].style.color =
      t.down > 0 || t.stun > 0 ? "#ff9285" : t.jam > 0 ? "#f6a4ff" : "#ffe296";
    animateSuit(t, i);
    if (t.down > 0) {
      t.o.position.y = 0.04;
      t.o.children[0].rotation.x = 1.04;
      t.o.children[1].rotation.x = -0.92;
      t.o.children[2].rotation.x = -0.92;
    } else if (t.blink > 0) t.o.children[0].rotation.x -= 0.27;
  });
  for (let m of mobs) {
    let { k, o, d } = m,
      [body, l, r] = o.children,
      phase = m.phase + sim * (k === 1 ? 19 : 11),
      v = at(d + 0.29)
        .clone()
        .sub(at(d));
    poseFoe(m, v, sim);
    const rival = patrol?.units[m.duel];
    if (rival) {
      o.rotation.y = Math.atan2(rival.x - o.position.x, rival.z - o.position.z);
      const jab = clamp((rival.counter - 0.66) / 0.25);
      body.rotation.x += 0.48 * jab;
      l.rotation.x = r.rotation.x = -1.83 * jab;
      o.position.x += (rival.x - o.position.x) * 0.29 * jab;
      o.position.z += (rival.z - o.position.z) * 0.29 * jab;
    }
    m.el.hidden = !airborne(m) && m.hp >= m.max && m.ward <= 0;
    move(m.el, o.position, k === 5 ? 2.63 : 1.37 * o.scale.x);
    m.el.firstChild.style.width = (100 * m.hp) / m.max + "%";
    m.el.firstChild.style.background =
      m.ward > 0
        ? "#4bbaff"
        : m.burn > 0
          ? "#ff922e"
          : m.root > 0
            ? "#b4f95c"
            : m.slow > 0 || m.wet > 0
              ? "#65eaff"
              : "#ff4265";
  }
  drawPatrol();
  const points = Math.floor(score).toLocaleString("en-US");
  if ($("#score").textContent !== points) $("#score").textContent = points;
  if (state !== "ready") {
    const msgR = patrol
      ? patrol.units.filter((u) => u.hp).length +
        " alive · " +
        Math.ceil(patrol.left) +
        "s"
      : rallyCooldown > 0
        ? Math.ceil(rallyCooldown) + "s"
        : state === "fight"
          ? "Ready · R"
          : "Next wave";
    const label = rallyButton.querySelector("small");
    if (label.textContent !== msgR) label.textContent = msgR;
    rallyButton.disabled = state !== "fight" || rallyCooldown > 0;
    let el = action.querySelector("small"),
      msg =
        meteor > 0 ? "Charging  ·  " + Math.ceil(meteor) + "s" : "Ready  ·  M";
    if (el.textContent !== msg) el.textContent = msg;
  }
  if (
    state === "rest" &&
    slot < 0 &&
    selected < 0 &&
    tip.querySelector(".gold")
  )
    tip.querySelector(".gold").textContent = "Next wave  " + Math.ceil(delay);
  if (anim - shadowTime > 0.068) {
    renderer.shadowMap.needsUpdate = true;
    shadowTime = anim;
  }
  camera.position.x += shake * sin(sim * 98);
  renderer.render(scene, camera);
  camera.position.x -= shake * sin(sim * 98);
}
let last = 0,
  shadowTime = -1;
function frame(ms) {
  let dt = Math.min(0.16, (ms - last) / 1000);
  last = ms;
  if (autoBless > 0 && paused && $("#auto")) {
    autoBless -= dt;
    $("#auto").textContent =
      "War drums automatically in " + Math.ceil(autoBless) + "s";
    if (autoBless <= 0) veil.querySelector("button").click();
  }
  if (stage) renderTrial(dt);
  else if (display) renderBay(dt);
  else if (!paused) {
    anim += dt;
    shake = Math.max(0, shake - dt * 0.73);
    dt *= speed;
    while (dt > 0 && !paused && state !== "ready") {
      let d = Math.min(dt, 1 / 50);
      tick(d);
      dt -= d;
    }
    draw();
    if (sim - lastSaved >= 3) saveRun();
  }
  requestAnimationFrame(frame);
}
$("#hangar .mast").insertAdjacentHTML("afterbegin", icon("crest", "#d9e3eb"));
let savedInfo = "";
$("#foes").onclick = () => {
  if (foeView) toggleRange(false);
  else {
    foeLevel = enemyLevel(5, wave);
    savedInfo = $("#profile").innerHTML;
    enemyRange(5);
  }
};
$("#test").onclick = () => toggleRange(foeView || !stage);
$("#supply").onclick = endlessUpgrade;
for (let n = 1; n <= 5; n++)
  btn($("#levels"), String(n), () => setDrillLevel(n));
["Close", "Mid", "Far"].forEach((name, j) =>
  btn($("#distances"), name, () => {
    if (foeView) {
      foeDistance = j;
      return enemyRange(foeIndex);
    }
    trialRange = j;
    selectLevel(trialLevel);
  }),
);
$("#prev").onclick = () => cycle(-1);
$("#after").onclick = () => cycle(1);
$("#begin").onclick = () => exitBay(true);
$("#return").onclick = () => exitBay();
$("#detail").onclick = () => (closeView = !closeView);
$("#suits").onclick = () => preview(towers[slot]?.k ?? shown);
// Save plain simulation state only. Scene meshes and transient particles are rebuilt.
const runKey = "sunfall.run.v1";
let lastSaved = 0;
function saveRun() {
  try {
    if (state === "end") {
      localStorage.removeItem(runKey);
      return;
    }
    const data = {
      state,
      wave,
      cash,
      hp,
      meteor,
      queue,
      delay,
      speed,
      difficulty,
      nextDifficulty,
      muted,
      sim,
      spentShield,
      perks,
      boost,
      kills,
      score,
      rallyCooldown,
      patrol,
      autoBless,
      shelf,
      towers: towers.map((tower) => {
        if (!tower) return null;
        const { o, p, victims, ...t } = tower;
        return { ...t, p: p?.toArray() };
      }),
      mobs: mobs.map(({ o, el, warning, diveTo, ...m }) => ({
        ...m,
        diveTo: diveTo?.toArray(),
      })),
    };
    localStorage.setItem(runKey, JSON.stringify(data));
    lastSaved = sim;
  } catch {
    /* Private browsing and file URLs can restrict storage. */
  }
}
function restoreRun() {
  try {
    const data = JSON.parse(localStorage.getItem(runKey));
    if (
      !data ||
      !["ready", "fight", "rest"].includes(data.state) ||
      !Number.isInteger(data.wave) ||
      !Number.isFinite(data.cash) ||
      !Number.isFinite(data.hp) ||
      data.hp <= 0 ||
      !Array.isArray(data.towers) ||
      data.towers.length > pads.length ||
      !Array.isArray(data.mobs)
    )
      return false;
    for (const t of towers) if (t) t.o.removeFromParent();
    towers = [];
    ({
      state,
      wave,
      cash,
      hp,
      meteor,
      queue,
      delay,
      speed,
      muted,
      sim,
      spentShield,
      perks,
      boost,
      kills,
    } = data);
    score = data.score ?? 0;
    rallyCooldown = data.rallyCooldown ?? 0;
    patrol = data.patrol ?? null;
    perks[2] = Math.min(starfallLimit, perks[2]);
    difficulty = modes[data.difficulty] ? data.difficulty : 0;
    nextDifficulty = modes[data.nextDifficulty]
      ? data.nextDifficulty
      : difficulty;
    if (![1, 2, 4].includes(speed)) speed = 1;
    data.towers.forEach((t, i) => {
      if (!t) return;
      buy(i, t.k, true);
      Object.assign(towers[i], t, { p: t.p ? V(...t.p) : null });
      towers[i].o.scale.setScalar(1 + 0.05 * (t.lv - 1));
    });
    towers.forEach((t, i) => {
      if (t?.wall) raiseWall(t, null, t.wall);
      if (t?.k === 20 && t.squad) deployLegion(t, i, t.squad.power, t.squad);
    });
    for (const saved of data.mobs) {
      spawn(saved.k, saved.d);
      const m = mobs.at(-1);
      Object.assign(m, saved, {
        diveTo: saved.diveTo ? V(...saved.diveTo) : null,
      });
      if (m.k === 5 && m.windup > 0) markTargets(m);
    }
    page(data.shelf);
    lastSaved = sim;
    $("#speed").textContent = speed + "×";
    $("#sound").innerHTML = icon(muted ? "off" : "sound");
    hud();
    if (state === "ready") return false;
    draw();
    if (data.autoBless > 0) {
      blessing();
      autoBless = data.autoBless;
    } else {
      dialog(
        "RESUME DEFENSE",
        "Wave " + wave + " · " + hp + " hearts · " + cash + " gold",
        [["Resume · Enter", () => {}]],
      );
      addMenuButton();
    }
    return true;
  } catch {
    reset();
    return false;
  }
}
window.addEventListener("pagehide", saveRun);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveRun();
});

reset();
if (!restoreRun()) preview();
requestAnimationFrame(frame);
