// LASTLIGHT MAIL — a real-time 3D seaplane game (three.js, vendored, offline).
// You are Mara Vane, lantern pilot of the Ember Sea. The night wall eats the
// light behind you: fly the golden route over island sea at sunset, slow
// under 95 KT over each island and drop a lantern crate into its ring.
// Every crate dropped makes the plane lighter and faster. Light 6 islands
// and get home before the light (3:44) or the fuel runs out.
//
// Screens: ?shot=1 chase cover · ?shot=2 cockpit · ?shot=3 sortie book ·
// ?shot=4 flight report. All screenshots are real renders of this scene.
import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x8a5a7a, 90, 340);
const camera = new THREE.PerspectiveCamera(55, 1280 / 800, 0.1, 900);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- deterministic rng so screenshots are stable ----------
let seed = 20261220;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const rr = (a, b) => a + rnd() * (b - a);

// ---------- light: one low sun, warm key + cool fill ----------
const SUN_DIR = new THREE.Vector3(0.55, 0.20, -1).normalize(); // ahead-right, low
const sun = new THREE.DirectionalLight(0xffb36b, 3.4);
sun.position.copy(SUN_DIR).multiplyScalar(160);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { near: 20, far: 420, left: -90, right: 90, top: 90, bottom: -90 });
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0x7a86d8, 0x2e4a5a, 0.85)); // cool sky / sea bounce
const rim = new THREE.DirectionalLight(0x8fb7ff, 0.7); // cool rim from the dark side
rim.position.set(-80, 40, 60); scene.add(rim);

// ---------- sky dome: sunset gradient + sun glow ----------
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(760, 32, 18),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vW; void main(){ vW = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; uniform vec3 sunDir;
      void main(){
        float h = clamp(vW.y, -0.08, 1.0);
        vec3 top = vec3(0.16,0.18,0.45), mid = vec3(0.62,0.30,0.48);
        vec3 hor = vec3(1.00,0.55,0.26), low = vec3(0.98,0.72,0.38);
        vec3 c = mix(low, hor, smoothstep(-0.02,0.10,h));
        c = mix(c, mid, smoothstep(0.08,0.34,h));
        c = mix(c, top, smoothstep(0.30,0.75,h));
        float s = max(dot(normalize(vW), sunDir), 0.0);
        c += vec3(1.0,0.62,0.28) * pow(s, 90.0) * 1.15;   // glow
        c += vec3(1.0,0.85,0.55) * pow(s, 900.0) * 2.4;   // disc
        // darken toward the night wall (west / -x)
        float dark = smoothstep(0.15,-0.75, vW.x) * smoothstep(0.55,0.05,h);
        c = mix(c, vec3(0.10,0.09,0.24), dark*0.72);
        gl_FragColor = vec4(c,1.0);
      }`,
  }));
scene.add(sky);

// ---------- canvas textures (painted, no external assets) ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.anisotropy = 4;
  return t;
}
const seaTex = canvasTex(512, 512, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1f7a92'); grad.addColorStop(0.55, '#2890a4'); grad.addColorStop(1, '#1a6880');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { // wave dashes, warm + cool sparkle
    const x = rnd() * w, y = rnd() * h, len = 6 + rnd() * 26;
    g.strokeStyle = rnd() < 0.30 ? 'rgba(255,190,110,0.55)' : 'rgba(190,230,240,0.34)';
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (rnd() - 0.5) * 3); g.stroke();
  }
}, 26);
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4d8a3f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = ['#5da34a', '#3e7834', '#79b657', '#8fae4a'][i % 4];
    g.fillRect(rnd() * w, rnd() * h, 3, 5 + rnd() * 6);
  }
}, 6);
const rockTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#7a5c50'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = ['#8d6d5c', '#654a40', '#9a7a63', '#57403e'][i % 4];
    const x = rnd() * w, y = rnd() * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14 + rnd() * 30, y + 4);
    g.lineTo(x + 8, y + 12 + rnd() * 22); g.closePath(); g.fill();
  }
}, 4);
const wingTex = canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = '#c22e2e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f6e3bb'; g.fillRect(0, 0, 46, h); g.fillRect(w - 46, 0, 46, h);
  g.fillStyle = '#8f1d1d'; for (let x = 60; x < w - 50; x += 34) g.fillRect(x, 0, 3, h); // ribs
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 0, w, 20);
  // roundel
  for (const cx of [120, w - 120]) {
    g.fillStyle = '#f6e3bb'; g.beginPath(); g.arc(cx, h / 2, 34, 0, 7); g.fill();
    g.fillStyle = '#c22e2e'; g.beginPath(); g.arc(cx, h / 2, 24, 0, 7); g.fill();
    g.fillStyle = '#ffd977'; g.beginPath(); g.arc(cx, h / 2, 11, 0, 7); g.fill();
  }
});
const tailTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#c22e2e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f6e3bb'; g.fillRect(0, h - 52, w, 52);
  g.fillStyle = '#ffd977'; g.font = 'bold 92px Georgia'; g.textAlign = 'center';
  g.fillText('M7', w / 2, 118);
  g.fillStyle = '#fff3d6'; g.font = 'bold 30px Georgia'; g.fillText('EMBER', w / 2, h - 14);
});

// ---------- materials ----------
const M = {
  red: new THREE.MeshStandardMaterial({ color: 0xc22e2e, roughness: 0.42, metalness: 0.12 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf6e3bb, roughness: 0.5, metalness: 0.05 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x2c2f3a, roughness: 0.38, metalness: 0.65 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9973f, roughness: 0.3, metalness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.72 }),
  wing: new THREE.MeshStandardMaterial({ map: wingTex, roughness: 0.46, metalness: 0.08 }),
  tail: new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.46, metalness: 0.08 }),
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }),
  rock: new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe8c98f, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x5d3c22, roughness: 1 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x2c6b3e, roughness: 0.95 }),
  pine2: new THREE.MeshStandardMaterial({ color: 0x3a7d46, roughness: 0.95 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.85 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xa63a2a, roughness: 0.8 }),
  windowLit: new THREE.MeshStandardMaterial({ color: 0xffc95e, emissive: 0xffa63d, emissiveIntensity: 2.2 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffc95e, emissive: 0xff9a2e, emissiveIntensity: 1.6, roughness: 0.3 }),
  cloudWarm: new THREE.MeshStandardMaterial({ color: 0xffd9b0, roughness: 1, emissive: 0xcc6a3a, emissiveIntensity: 0.34, flatShading: true }),
  cloudDark: new THREE.MeshStandardMaterial({ color: 0x3a3560, roughness: 1, emissive: 0x14102e, emissiveIntensity: 0.5, flatShading: true }),
  mountain: new THREE.MeshStandardMaterial({ color: 0x6a4a72, roughness: 1, flatShading: true }),
  snow: new THREE.MeshStandardMaterial({ color: 0xf4ecff, roughness: 0.9, flatShading: true }),
};
function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

// ---------- sea + sun glitter path + the light line ----------
const sea = mesh(new THREE.PlaneGeometry(1100, 1100, 1, 1),
  new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.32, metalness: 0.28 }), 0, 0, -160);
sea.rotation.x = -Math.PI / 2; sea.castShadow = false;
// golden glitter lane toward the sun
const glitter = new THREE.Mesh(new THREE.PlaneGeometry(32, 520),
  new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false }));
glitter.rotation.x = -Math.PI / 2; glitter.rotation.z = Math.atan2(SUN_DIR.x, -SUN_DIR.z);
glitter.position.set(95, 0.15, -215); scene.add(glitter);
// THE LIGHT LINE on the water: gold ahead of it, dark behind it
const lightLine = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 620),
  new THREE.MeshBasicMaterial({ color: 0xffc95e, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
lightLine.rotation.x = -Math.PI / 2; lightLine.rotation.z = 0.42;
lightLine.position.set(-58, 0.22, -170); scene.add(lightLine);
const darkSea = new THREE.Mesh(new THREE.PlaneGeometry(520, 900),
  new THREE.MeshBasicMaterial({ color: 0x0d0a26, transparent: true, opacity: 0.55, depthWrite: false }));
darkSea.rotation.x = -Math.PI / 2; darkSea.rotation.z = 0.42;
darkSea.position.set(-330, 0.18, -170); scene.add(darkSea);

// ---------- islands ----------
const ISLANDS = [ // name, x, z, radius, height — the golden route ahead (-z)
  ['Brine Cay', -34, -52, 17, 6], ['Tova', 30, -86, 21, 8], ['Gull Rock', -16, -128, 15, 10],
  ['Kelda', 26, -172, 26, 9], ['Sable Holm', -38, -222, 23, 12], ['Wren Strip', 18, -276, 30, 7],
  ['Far Chain', -24, -330, 20, 11], ['Last Holm', 34, -384, 24, 9],
];
const islandGroups = [];
function makeIsland([name, x, z, rad, hgt], idx) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  // sand rim
  const rimM = mesh(new THREE.CylinderGeometry(rad * 1.18, rad * 1.34, 1.6, 26), M.sand, 0, 0.4, 0, g);
  rimM.castShadow = false;
  // grassy dome with noise
  const domeGeo = new THREE.SphereGeometry(rad, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = domeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const n = 1 + 0.10 * Math.sin(px * 0.55 + idx * 7) * Math.cos(pz * 0.5);
    pos.setXYZ(i, px * n, py * (hgt / rad) * n, pz * n);
  }
  domeGeo.computeVertexNormals();
  mesh(domeGeo, M.grass, 0, 0.6, 0, g);
  // rocky peak on taller islands
  if (hgt >= 9) {
    const peak = mesh(new THREE.ConeGeometry(rad * 0.42, hgt * 1.15, 9), M.rock, rr(-4, 4), hgt * 0.72, rr(-4, 4), g);
    peak.rotation.y = rnd() * 3;
  }
  // pine trees
  const trees = Math.floor(rad * 1.5);
  for (let i = 0; i < trees; i++) {
    const a = rnd() * Math.PI * 2, d = rad * (0.35 + rnd() * 0.55);
    const tx = Math.cos(a) * d, tz = Math.sin(a) * d;
    const ty = 0.6 + hgt * Math.sqrt(Math.max(0, 1 - (d / rad) ** 2)) * 0.92;
    const s = rr(0.8, 1.5);
    mesh(new THREE.CylinderGeometry(0.16 * s, 0.22 * s, 1.1 * s, 5), M.trunk, tx, ty + 0.5 * s, tz, g);
    mesh(new THREE.ConeGeometry(1.05 * s, 3.1 * s, 7), rnd() < 0.5 ? M.pine : M.pine2, tx, ty + 2.4 * s, tz, g);
  }
  // houses with lit windows (lit islands glow; dark ones wait)
  const lit = idx < 3;
  const houses = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < houses; i++) {
    const a = rnd() * Math.PI * 2, d = rad * rr(0.3, 0.72);
    const hx = Math.cos(a) * d, hz = Math.sin(a) * d;
    const hy = 0.6 + hgt * Math.sqrt(Math.max(0, 1 - (d / rad) ** 2)) * 0.92;
    const hg = new THREE.Group(); hg.position.set(hx, hy, hz); hg.rotation.y = rnd() * Math.PI; g.add(hg);
    mesh(new THREE.BoxGeometry(2.6, 1.9, 2.2), M.wall, 0, 0.95, 0, hg);
    const roof = mesh(new THREE.ConeGeometry(2.25, 1.5, 4), M.roof, 0, 2.65, 0, hg);
    roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.95);
    const win = mesh(new THREE.BoxGeometry(0.62, 0.72, 0.08),
      lit ? M.windowLit : M.darkMetal, rr(-0.6, 0.6), 1.0, 1.13, hg);
    win.castShadow = false;
  }
  islandGroups.push(g);
  return g;
}
ISLANDS.forEach(makeIsland);

// lighthouse on Kelda (the target) + runway strip on Wren's island
(function lighthouse() {
  const g = new THREE.Group(); g.position.set(26 + 13, 4.2, -172 + 8); scene.add(g);
  for (let i = 0; i < 5; i++)
    mesh(new THREE.CylinderGeometry(1.5 - i * 0.13, 1.62 - i * 0.13, 2.3, 12),
      i % 2 ? M.cream : M.red, 0, 1.15 + i * 2.3, 0, g);
  mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.7, 10), M.windowLit, 0, 12.4, 0, g);
  mesh(new THREE.ConeGeometry(1.7, 1.8, 10), M.darkMetal, 0, 14.1, 0, g);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, 42, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(-19, 11.4, 6); beam.rotation.z = Math.PI / 2 - 0.10; beam.rotation.y = 0.3; g.add(beam);
})();
(function runway() {
  const g = new THREE.Group(); g.position.set(18, 5.4, -276); g.rotation.y = 0.35; scene.add(g);
  mesh(new THREE.BoxGeometry(9, 0.5, 46), M.darkMetal, 0, 0, 0, g);
  for (let i = -5; i <= 5; i++) mesh(new THREE.BoxGeometry(0.9, 0.56, 2.6), M.cream, 0, 0.02, i * 4.1, g);
  for (let i = -5; i <= 5; i++) for (const sx of [-4.1, 4.1]) {
    const lamp = mesh(new THREE.SphereGeometry(0.42, 8, 8), M.gold, sx, 0.55, i * 4.1, g);
    lamp.castShadow = false;
  }
})();
// harbor boats near Brine Cay / Kelda
function boat(x, z, rot) {
  const g = new THREE.Group(); g.position.set(x, 0.3, z); g.rotation.y = rot; scene.add(g);
  const hull = mesh(new THREE.CylinderGeometry(1.5, 0.7, 7.5, 8), M.roof, 0, 0.6, 0, g);
  hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, 0.55);
  mesh(new THREE.CylinderGeometry(0.12, 0.12, 6.4, 6), M.trunk, 0, 3.6, 0, g);
  const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 5.6), new THREE.Vector2(3.1, 0.4)]);
  const sail = mesh(new THREE.ShapeGeometry(sailShape),
    new THREE.MeshStandardMaterial({ color: 0xfff3d6, side: THREE.DoubleSide, roughness: 0.9 }), 0.15, 0.9, 0, g);
  sail.rotation.y = Math.PI / 2;
  const lamp = mesh(new THREE.SphereGeometry(0.34, 8, 8), M.gold, 0, 6.9, 0, g); lamp.castShadow = false;
}
boat(-52, -66, 0.7); boat(56, -150, -0.5); boat(-6, -196, 1.9); boat(64, -96, 0.2);

// far mountains + snow, both sides of the route
for (let i = 0; i < 26; i++) {
  const side = i % 2 ? 1 : -1;
  const x = side * rr(120, 300), z = rr(60, -460), h = rr(38, 95), rad = h * rr(0.75, 1.1);
  const m = mesh(new THREE.ConeGeometry(rad, h, 7), M.mountain, x, h / 2 - 4, z);
  m.rotation.y = rnd() * 3; m.castShadow = false;
  if (h > 62) {
    const cap = mesh(new THREE.ConeGeometry(rad * 0.34, h * 0.34, 7), M.snow, x, h - 4 - h * 0.17, z);
    cap.rotation.y = m.rotation.y; cap.castShadow = false;
  }
}
// warm clouds scattered, dark storm clouds to the west
function cloud(x, y, z, s, mat) {
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const puffs = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < puffs; i++) {
    const p = mesh(new THREE.SphereGeometry(rr(3, 6.5) * s, 10, 8), mat,
      (i - puffs / 2) * 3.6 * s + rr(-1.5, 1.5), rr(-1, 1.6) * s, rr(-2.4, 2.4) * s, g);
    p.scale.y = 0.52; p.castShadow = false;
  }
  return g;
}
for (let i = 0; i < 20; i++) cloud(rr(-40, 220), rr(46, 96), rr(30, -430), rr(0.9, 1.9), M.cloudWarm);
for (let i = 0; i < 16; i++) cloud(rr(-260, -95), rr(30, 88), rr(60, -400), rr(1.6, 2.8), M.cloudDark);
// storm rain curtain on the dark side
const rainGeo = new THREE.BufferGeometry();
{
  const pts = [];
  for (let i = 0; i < 900; i++) {
    const x = rr(-210, -78), y = rr(2, 62), z = rr(40, -360);
    pts.push(x, y, z, x + 1.6, y - 4.6, z);
  }
  rainGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
scene.add(new THREE.LineSegments(rainGeo,
  new THREE.LineBasicMaterial({ color: 0x9fb4e8, transparent: true, opacity: 0.4 })));
// lightning bolt in the dark
{
  const pts = []; let x = -128, y = 66; const z = -196;
  for (let i = 0; i < 9; i++) { pts.push(new THREE.Vector3(x, y, z)); x += rr(-4.5, 4.5); y -= 7.4; }
  const bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0xfff2b0 }));
  scene.add(bolt);
  const glow = new THREE.PointLight(0xcfd8ff, 900, 190, 1.8);
  glow.position.set(-128, 40, -196); scene.add(glow);
}

// ---------- golden route dots + target ring + beacon ----------
const routePts = [new THREE.Vector3(0, 14, 6),
  ...ISLANDS.map(([n, x, z]) => new THREE.Vector3(x, 17, z))];
const routeCurve = new THREE.CatmullRomCurve3(routePts);
let routeDots;
{
  const dotGeo = new THREE.SphereGeometry(0.30, 8, 8);
  const dots = new THREE.InstancedMesh(dotGeo, M.gold, 130);
  routeDots = dots;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 130; i++) {
    const p = routeCurve.getPoint(i / 129);
    m4.makeTranslation(p.x, p.y + Math.sin(i * 0.9) * 0.5, p.z);
    dots.setMatrixAt(i, m4);
  }
  scene.add(dots);
}
const ring = new THREE.Group(); scene.add(ring);
const ringMesh = mesh(new THREE.TorusGeometry(9.5, 0.85, 12, 40), M.gold, 0, 0, 0, ring);
ringMesh.castShadow = false;
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2;
  const bulb = mesh(new THREE.SphereGeometry(1.05, 10, 8), i % 2 ? M.cream : M.red,
    Math.cos(a) * 9.5, Math.sin(a) * 9.5, 0, ring);
  bulb.castShadow = false;
}
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 5.5, 46, 14, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffd977, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
beacon.position.y = -16; ring.add(beacon);
ring.position.set(26, 21, -172); // over Kelda for the cover

// falling lantern crates with parachutes (the verb, drawn)
function fallingCrate(x, y, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); scene.add(g);
  mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9), M.trunk, 0, 0, 0, g);
  const lamp = mesh(new THREE.SphereGeometry(0.72, 10, 8), M.gold, 0, 0, 0, g); lamp.castShadow = false;
  const chute = mesh(new THREE.SphereGeometry(2.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4),
    new THREE.MeshStandardMaterial({ color: 0xfff3d6, side: THREE.DoubleSide, roughness: 0.9 }), 0, 3.1, 0, g);
  chute.scale.y = 0.62;
  for (const [lx, lz] of [[-1.9, -1.2], [1.9, -1.2], [-1.9, 1.2], [1.9, 1.2]]) {
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(lx, 3.3, lz), new THREE.Vector3(0, 1, 0)]),
      new THREE.LineBasicMaterial({ color: 0x332211 }));
    g.add(line);
  }
  const pl = new THREE.PointLight(0xffb35c, 60, 26, 1.9); pl.position.y = 0.4; g.add(pl);
  return g;
}
const coverCrates = [fallingCrate(19, 13.5, -158, 1.15), fallingCrate(33, 9, -166, 0.95),
  fallingCrate(-14, 11, -120, 0.85), fallingCrate(13, 9.5, -44, 1.25), fallingCrate(-20, 12, -74, 1.0)];
// birds
for (let i = 0; i < 14; i++) {
  const bx = rr(-70, 110), by = rr(24, 52), bz = rr(-40, -300), s = rr(0.8, 1.6);
  const pts = [new THREE.Vector3(-1.6 * s, 0.5 * s, 0), new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1.6 * s, 0.5 * s, 0)];
  const bird = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x241631 }));
  bird.position.set(bx, by, bz); scene.add(bird);
}

// light pillars over the islands already lit (sortie-book view)
const bookBeacons = new THREE.Group(); bookBeacons.visible = false; scene.add(bookBeacons);
for (const [name, x, z] of ISLANDS.slice(0, 3)) {
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.8, 44, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd977, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  pillar.position.set(x, 22, z); bookBeacons.add(pillar);
  const orb = mesh(new THREE.SphereGeometry(0.85, 12, 10), M.gold, x, 16, z, bookBeacons);
  orb.castShadow = false;
}

// ---------- report dressing: lanterns + Mara on Wren's strip ----------
const reportDressing = new THREE.Group(); reportDressing.visible = false; scene.add(reportDressing);
{
  // a row of delivered lantern crates glowing along the strip
  for (let i = 0; i < 7; i++) {
    const cg = new THREE.Group();
    cg.position.set(15 - i * 0.7, 6.15, -266 - i * 3.2);
    cg.rotation.y = i * 0.7; reportDressing.add(cg);
    mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), M.trunk, 0, 0, 0, cg);
    const lamp = mesh(new THREE.SphereGeometry(0.38, 10, 8), M.gold, 0, 0.82, 0, cg);
    lamp.castShadow = false;
  }
  const stripGlow = new THREE.PointLight(0xffb35c, 260, 70, 1.8);
  stripGlow.position.set(24, 11, -264); reportDressing.add(stripGlow);
  // festoon lanterns strung between two poles beside the plane
  const poleA = new THREE.Vector3(11, 5.6, -263), poleB = new THREE.Vector3(29, 5.6, -285);
  for (const p of [poleA, poleB])
    mesh(new THREE.CylinderGeometry(0.20, 0.26, 9.5, 7), M.trunk, p.x, p.y + 4.75, p.z, reportDressing);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const p = poleA.clone().lerp(poleB, t);
    p.y += 9.5 - Math.sin(t * Math.PI) * 2.1;
    const bulb = mesh(new THREE.SphereGeometry(0.42, 9, 8), M.gold, p.x, p.y, p.z, reportDressing);
    bulb.castShadow = false;
  }
  // Mara herself, waving the last crate home: cap, scarf, coat, boots
  const mara = new THREE.Group(); mara.position.set(25, 5.95, -263.5); mara.rotation.y = 4.0; mara.scale.setScalar(1.15);
  reportDressing.add(mara);
  const coat = new THREE.MeshStandardMaterial({ color: 0x7a3b1e, roughness: 0.85 });
  for (const sx of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.17, 0.20, 1.25, 7), M.darkMetal, sx * 0.26, 0.62, 0, mara);
    mesh(new THREE.BoxGeometry(0.34, 0.22, 0.62), M.trunk, sx * 0.26, 0.11, -0.10, mara);
  }
  mesh(new THREE.CapsuleGeometry(0.55, 1.05, 5, 12), coat, 0, 1.95, 0, mara);
  const armDown = mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.25, 7), coat, -0.72, 2.05, 0, mara);
  armDown.rotation.z = 0.35;
  const armUp = mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.35, 7), coat, 0.85, 3.05, 0, mara);
  armUp.rotation.z = -2.45; // raised, waving
  mesh(new THREE.SphereGeometry(0.19, 9, 8),
    new THREE.MeshStandardMaterial({ color: 0xf2c49b, roughness: 0.65 }), 1.38, 3.62, 0, mara);
  mesh(new THREE.SphereGeometry(0.50, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf2c49b, roughness: 0.65 }), 0, 3.25, 0, mara);
  const capTop = mesh(new THREE.SphereGeometry(0.54, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2.1),
    new THREE.MeshStandardMaterial({ color: 0x5d3c22, roughness: 0.85 }), 0, 3.33, 0, mara);
  capTop.rotation.x = -0.12;
  const scarfRing = mesh(new THREE.TorusGeometry(0.42, 0.19, 8, 16), M.cream, 0, 2.82, 0.05, mara);
  scarfRing.rotation.x = Math.PI / 2.3;
  const scarfTail = mesh(new THREE.BoxGeometry(0.42, 0.09, 1.9), M.cream, 0.30, 2.55, 1.05, mara);
  scarfTail.rotation.y = 0.30; scarfTail.rotation.x = -0.18;
}

// ---------- the seaplane "Ember" (detailed, big in frame) ----------
function buildPlane() {
  const p = new THREE.Group();
  // fuselage: lathe profile, nose toward -z
  const pts = [];
  const profile = [[0.01, -4.6], [0.85, -4.35], [1.12, -3.6], [1.18, -2.2], [1.10, -0.4],
    [0.94, 1.4], [0.68, 3.0], [0.40, 4.4], [0.16, 5.4], [0.01, 5.7]];
  for (const [r, y] of profile) pts.push(new THREE.Vector2(r, y));
  const fus = mesh(new THREE.LatheGeometry(pts, 22), M.red, 0, 0, 0, p);
  fus.rotation.x = Math.PI / 2; // lathe axis y -> z (nose -z after flip below)
  fus.rotation.x = -Math.PI / 2;
  fus.scale.set(1, 1, 1);
  // cream belly stripe
  const belly = mesh(new THREE.CapsuleGeometry(0.92, 4.6, 6, 14), M.cream, 0, -0.52, -0.7, p);
  belly.rotation.x = Math.PI / 2; belly.scale.set(0.86, 1, 0.62);
  // engine cowl + brass ring + spinner + prop
  const cowl = mesh(new THREE.CylinderGeometry(1.14, 1.2, 1.25, 20), M.darkMetal, 0, 0, -4.15, p);
  cowl.rotation.x = Math.PI / 2;
  const cowlRing = mesh(new THREE.TorusGeometry(1.02, 0.16, 10, 24), M.brass, 0, 0, -4.78, p);
  const spinner = mesh(new THREE.ConeGeometry(0.42, 1.15, 14), M.cream, 0, 0, -5.25, p);
  spinner.rotation.x = -Math.PI / 2;
  const prop = new THREE.Group(); prop.position.set(0, 0, -4.95); p.add(prop);
  for (let i = 0; i < 3; i++) {
    const blade = mesh(new THREE.BoxGeometry(0.34, 3.1, 0.09), M.trunk, 0, 1.55, 0, prop);
    blade.geometry.translate(0, 0, 0);
    const holder = new THREE.Group(); holder.rotation.z = (i / 3) * Math.PI * 2;
    prop.remove(blade); holder.add(blade); prop.add(holder);
    const tip = mesh(new THREE.BoxGeometry(0.36, 0.55, 0.1), M.gold, 0, 2.95, 0, holder);
    tip.castShadow = false;
  }
  const propDisc = new THREE.Mesh(new THREE.CircleGeometry(3.25, 36),
    new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
  propDisc.position.z = -0.06; prop.add(propDisc);
  // canopy + pilot (cap, scarf, face turned to the route)
  const canopy = mesh(new THREE.SphereGeometry(1.02, 18, 12), M.glass, 0, 0.78, -1.15, p);
  canopy.scale.set(0.82, 0.78, 1.55);
  const pilot = new THREE.Group(); pilot.position.set(0, 0.62, -0.95); p.add(pilot);
  mesh(new THREE.CapsuleGeometry(0.42, 0.55, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x7a3b1e, roughness: 0.8 }), 0, 0.1, 0.15, pilot);
  const head = mesh(new THREE.SphereGeometry(0.40, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf2c49b, roughness: 0.65 }), 0, 0.78, 0, pilot);
  const cap = mesh(new THREE.SphereGeometry(0.43, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.1),
    new THREE.MeshStandardMaterial({ color: 0x5d3c22, roughness: 0.85 }), 0, 0.84, 0, pilot);
  const scarf = mesh(new THREE.TorusGeometry(0.34, 0.15, 8, 16), M.cream, 0, 0.48, 0.05, pilot);
  scarf.rotation.x = Math.PI / 2.3;
  const scarfTail = mesh(new THREE.BoxGeometry(0.34, 0.07, 1.7), M.cream, 0.22, 0.42, 1.05, pilot);
  scarfTail.rotation.y = 0.25; scarfTail.rotation.x = -0.12;
  // main wing (extruded planform, painted texture, slight dihedral halves)
  function wingHalf(sign) {
    const shape = new THREE.Shape();
    shape.moveTo(0, -1.35); shape.lineTo(sign * 7.6, -0.95); shape.quadraticCurveTo(sign * 8.35, -0.2, sign * 7.6, 0.75);
    shape.lineTo(0, 1.25); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.20, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.09, bevelSegments: 1 });
    // planar UVs from shape coords so the painted texture lands on top
    const uv = geo.attributes.uv, pp = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pp.getX(i) * sign) / 8.4, (pp.getY(i) + 1.4) / 2.8);
    const w = mesh(geo, M.wing, 0, 0, 0, p);
    w.rotation.x = -Math.PI / 2; // shape plane -> horizontal, chord along z
    w.rotation.y = 0;
    const holder = new THREE.Group(); p.remove(w); holder.add(w); p.add(holder);
    holder.position.set(0, 1.02, -1.15);
    holder.rotation.z = sign * 0.045; // dihedral
    return holder;
  }
  const wingR = wingHalf(1), wingL = wingHalf(-1);
  // wing struts to floats
  for (const sx of [-1, 1]) for (const zz of [-2.1, -0.2]) {
    const strut = mesh(new THREE.CylinderGeometry(0.075, 0.075, 3.4, 6), M.darkMetal, sx * 2.55, -0.75, zz, p);
    strut.rotation.z = sx * 0.52;
  }
  // floats with red tips + step
  for (const sx of [-1, 1]) {
    const fl = mesh(new THREE.CapsuleGeometry(0.52, 5.6, 6, 12), M.cream, sx * 2.7, -2.35, -0.9, p);
    fl.rotation.x = Math.PI / 2; fl.scale.set(0.9, 1, 0.92);
    const tipF = mesh(new THREE.ConeGeometry(0.47, 1.15, 12), M.red, sx * 2.7, -2.28, -4.35, p);
    tipF.rotation.x = -Math.PI / 2 + 0.16;
    const stripe = mesh(new THREE.TorusGeometry(0.5, 0.09, 8, 16), M.red, sx * 2.7, -2.35, -2.9, p);
    for (const zz of [-2.4, 0.7]) {
      const leg = mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.75, 6), M.darkMetal, sx * 1.75, -1.55, zz, p);
      leg.rotation.z = sx * 0.62;
    }
  }
  // tail: fin with M7 texture + stabilizers + rudder stripe
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.quadraticCurveTo(0.15, 2.1, 1.15, 2.55);
  finShape.quadraticCurveTo(2.15, 2.7, 2.3, 1.5); finShape.lineTo(2.45, 0); finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.16, bevelEnabled: false });
  {
    const uv = finGeo.attributes.uv, pp = finGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / 2.5, pp.getY(i) / 2.8);
  }
  const fin = mesh(finGeo, M.tail, -0.08, 0.25, 5.55, p);
  fin.rotation.y = Math.PI / 2; // shape +x -> -z (sweeps forward), painted cap faces +x
  for (const sign of [-1, 1]) {
    const stab = mesh(new THREE.BoxGeometry(3.3, 0.14, 1.35), M.wing, sign * 1.72, 0.42, 4.85, p);
    stab.rotation.y = -sign * 0.10;
  }
  // lantern crates slung under the wing (the cargo, glowing)
  const crates = new THREE.Group(); p.add(crates);
  for (const [cx, cz] of [[-4.6, -1.1], [4.6, -1.1], [-3.1, -1.15], [3.1, -1.15]]) {
    const cg = new THREE.Group(); cg.position.set(cx, -0.15, cz); crates.add(cg);
    mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), M.trunk, 0, 0, 0, cg);
    const lamp = mesh(new THREE.SphereGeometry(0.46, 10, 8), M.gold, 0, 0, 0, cg); lamp.castShadow = false;
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 5), M.darkMetal, 0, 1.1, 0, cg);
  }
  // exhaust + nav lights
  const exh = mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.1, 8), M.darkMetal, 0.95, -0.55, -3.4, p);
  exh.rotation.x = Math.PI / 2.4;
  const navL = mesh(new THREE.SphereGeometry(0.2, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xff2222, emissiveIntensity: 3 }), -8.15, 1.42, -1.2, p);
  const navR = mesh(new THREE.SphereGeometry(0.2, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x44ff88, emissive: 0x22dd66, emissiveIntensity: 3 }), 8.15, 1.42, -1.2, p);
  navL.castShadow = navR.castShadow = false;
  p.userData = { prop, crates, pilot, canopy, wings: [wingR, wingL] };
  return p;
}
const plane = buildPlane();
scene.add(plane);
// Wren's plane, small and ahead on the route (named in the radio quote)
const wren = buildPlane();
wren.scale.setScalar(0.8);
wren.position.set(19, 20.5, -92);
wren.rotation.set(0.02, -0.28, -0.22);
scene.add(wren);
// golden light trail behind Mara
const trail = [];
{
  const tg = new THREE.SphereGeometry(0.22, 8, 8);
  const tm = new THREE.MeshBasicMaterial({ color: 0xffc95e, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 26; i++) { const s = new THREE.Mesh(tg, tm); scene.add(s); trail.push(s); }
}

// ---------- cockpit interior (shot 2 / C key) ----------
const cockpit = new THREE.Group(); scene.add(cockpit); cockpit.visible = false;
{
  const dashTex = canvasTex(1024, 384, (g, w, h) => {
    g.fillStyle = '#241631'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#33204a'; g.fillRect(0, 0, w, 54);
    g.fillStyle = '#ffd977'; g.font = 'bold 34px Georgia'; g.textAlign = 'center';
    g.fillText('EMBER · M7 — LANTERN RUN', w / 2, 40);
    const labels = ['KT', 'ALT', 'HDG', 'FUEL', 'RPM', 'OIL', 'TEMP', 'BALL'];
    const vals = [92, 640, 104, 45, 46, 58, 66, 50];
    labels.forEach((lab, i) => {
      const cx = 78 + i * 124, cy = 205, r = 54;
      g.fillStyle = '#f6e3bb'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.lineWidth = 7; g.strokeStyle = '#c9973f'; g.stroke();
      for (let t = 0; t <= 10; t++) {
        const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
        g.strokeStyle = '#33200e'; g.lineWidth = t % 5 ? 2.5 : 5;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
        g.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); g.stroke();
      }
      const a = Math.PI * 0.75 + (vals[i] / (i === 1 ? 3000 : 140)) * Math.PI * 1.5;
      g.strokeStyle = '#c22e2e'; g.lineWidth = 6; g.beginPath();
      g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); g.stroke();
      g.fillStyle = '#33200e'; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
      g.font = 'bold 25px Georgia'; g.fillStyle = '#ffe9bd'; g.fillText(lab, cx, cy + r + 34);
      g.font = 'bold 27px Georgia'; g.fillStyle = '#8a3d0d';
      g.fillText(i === 1 ? '640' : String(vals[i]), cx, cy + 34);
    });
  });
  // A real interior around the pilot's seat: the camera sits at Mara's
  // head, the plane's own nose, wing and floats frame the view outside.
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b3410, roughness: 0.9 });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x241631, roughness: 0.75 });
  const dashGroup = new THREE.Group();
  dashGroup.position.set(0, -0.30, -2.58); dashGroup.rotation.x = -0.14;
  cockpit.add(dashGroup);
  const dashBody = mesh(new THREE.BoxGeometry(4.9, 1.55, 0.34), dashMat, 0, 0, 0, dashGroup);
  const dash = mesh(new THREE.PlaneGeometry(4.72, 1.40),
    new THREE.MeshBasicMaterial({ map: dashTex }), 0, 0, 0.18, dashGroup);
  const trim = mesh(new THREE.BoxGeometry(4.95, 0.10, 0.40), M.brass, 0, 0.82, 0, dashGroup);
  const glare = mesh(new THREE.BoxGeometry(5.15, 0.11, 0.45), leather, 0, 0.88, 0.02, dashGroup);
  glare.rotation.x = 0.10;
  dashBody.castShadow = dash.castShadow = trim.castShadow = glare.castShadow = false;
  // compass on the glareshield
  mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.12, 10), M.brass, 1.18, 0.62, -2.42, cockpit).castShadow = false;
  const compass = mesh(new THREE.SphereGeometry(0.14, 14, 10), M.glass, 1.18, 0.74, -2.42, cockpit);
  compass.castShadow = false;
  mesh(new THREE.SphereGeometry(0.09, 10, 8), M.cream, 1.18, 0.72, -2.42, cockpit).castShadow = false;
  // windshield frame: A-pillars, top bar, centre divider
  for (const sx of [-1, 1]) {
    const pillar = mesh(new THREE.BoxGeometry(0.13, 2.9, 0.13), M.red, sx * 3.05, 1.15, -2.35, cockpit);
    pillar.rotation.z = sx * 0.24; pillar.rotation.x = 0.20; pillar.castShadow = false;
    // side consoles with brass knobs, angled back toward the seat
    const console_ = mesh(new THREE.BoxGeometry(0.85, 1.05, 2.3), dashMat, sx * 2.72, -1.05, -1.55, cockpit);
    console_.rotation.y = -sx * 0.30; console_.castShadow = false;
    for (let i = 0; i < 3; i++) {
      const knob = mesh(new THREE.SphereGeometry(0.11, 8, 8), M.brass,
        sx * (2.55 - i * 0.13), -0.48, -2.15 + i * 0.55, cockpit);
      knob.castShadow = false;
    }
    // leather headrests at the bottom corners: foreground depth
    const rest = mesh(new THREE.BoxGeometry(0.95, 1.15, 0.34), leather, sx * 2.05, -1.78, -0.45, cockpit);
    rest.rotation.x = -0.16; rest.castShadow = false;
    const restTrim = mesh(new THREE.BoxGeometry(0.99, 0.12, 0.38), M.brass, sx * 2.05, -1.25, -0.47, cockpit);
    restTrim.rotation.x = -0.16; restTrim.castShadow = false;
  }
  const topBar = mesh(new THREE.BoxGeometry(6.6, 0.22, 0.26), M.red, 0, 2.72, -2.30, cockpit);
  topBar.castShadow = false;
  // a paper chart clipped to the left console
  const chartTex = canvasTex(256, 192, (g, w, h) => {
    g.fillStyle = '#173a4d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd977'; g.lineWidth = 4; g.setLineDash([9, 7]);
    g.beginPath(); g.moveTo(30, 168);
    for (const [x, y] of [[70, 128], [112, 140], [140, 96], [182, 104], [214, 52]]) g.lineTo(x, y);
    g.stroke(); g.setLineDash([]);
    for (const [x, y] of [[70, 128], [112, 140], [140, 96], [182, 104], [214, 52]]) {
      g.fillStyle = '#79b657'; g.beginPath(); g.ellipse(x, y, 17, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#ffd977'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    g.fillStyle = '#fff3d6'; g.font = 'bold 19px Georgia'; g.fillText('EMBER SEA', 14, 28);
  });
  const chart = mesh(new THREE.PlaneGeometry(0.95, 0.72),
    new THREE.MeshBasicMaterial({ map: chartTex }), -2.62, -0.50, -1.72, cockpit);
  chart.rotation.set(-Math.PI / 2.6, 0, 0.30); chart.castShadow = false;
  // stick with a leather boot, throttle quadrant with two levers
  const boot = mesh(new THREE.ConeGeometry(0.34, 0.55, 10), leather, 0.42, -2.05, -1.62, cockpit);
  boot.castShadow = false;
  const stick = mesh(new THREE.CylinderGeometry(0.07, 0.10, 1.55, 8), M.darkMetal, 0.42, -1.45, -1.72, cockpit);
  stick.rotation.x = 0.30; stick.castShadow = false;
  const grip = mesh(new THREE.BoxGeometry(0.42, 0.14, 0.16), leather, 0.42, -0.78, -1.94, cockpit);
  grip.rotation.x = 0.30; grip.castShadow = false;
  const quadrant = mesh(new THREE.BoxGeometry(0.55, 0.72, 1.15), dashMat, 1.78, -1.42, -1.95, cockpit);
  quadrant.castShadow = false;
  for (const [lx, knobMat, tilt] of [[1.66, M.red, 0.55], [1.90, M.darkMetal, 0.30]]) {
    const lever = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 6), M.brass, lx, -0.95, -2.05, cockpit);
    lever.rotation.x = tilt; lever.castShadow = false;
    const knob = mesh(new THREE.SphereGeometry(0.13, 10, 8), knobMat, lx, -0.62, -2.05 - Math.sin(tilt) * 0.42, cockpit);
    knob.castShadow = false;
  }
  for (const sx of [-1, 1]) { // wing roots overhead, roundels outboard
    const root = mesh(new THREE.BoxGeometry(4.6, 0.16, 2.1), M.wing, sx * 4.35, 2.28, -1.55, cockpit);
    root.rotation.z = sx * 0.06; root.castShadow = false;
  }
  const nose = mesh(new THREE.CylinderGeometry(0.52, 0.92, 3.6, 18), M.red, 0, -0.98, -4.55, cockpit);
  nose.rotation.x = Math.PI / 2 - 0.05; nose.castShadow = false;
  const noseStripe = mesh(new THREE.TorusGeometry(0.60, 0.10, 8, 20), M.cream, 0, -0.90, -5.95, cockpit);
  noseStripe.castShadow = false;
  const cowl = mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.55, 18), M.darkMetal, 0, -0.88, -6.35, cockpit);
  cowl.rotation.x = Math.PI / 2; cowl.castShadow = false;
  const spinner = mesh(new THREE.ConeGeometry(0.24, 0.75, 12), M.cream, 0, -0.88, -6.95, cockpit);
  spinner.rotation.x = -Math.PI / 2; spinner.castShadow = false;
  const propDisc = new THREE.Mesh(new THREE.CircleGeometry(2.55, 36),
    new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.13,
      side: THREE.DoubleSide, depthWrite: false }));
  propDisc.position.set(0, -0.88, -6.72); cockpit.add(propDisc);
  const propEdge = mesh(new THREE.TorusGeometry(2.55, 0.035, 6, 40),
    new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.35 }),
    0, -0.88, -6.72, cockpit);
  propEdge.castShadow = false;
  for (const sx of [-1, 1]) {
    const float_ = mesh(new THREE.CapsuleGeometry(0.48, 5.2, 6, 12), M.cream, sx * 2.95, -2.45, -1.9, cockpit);
    float_.rotation.x = Math.PI / 2; float_.castShadow = false;
    const floatTip = mesh(new THREE.ConeGeometry(0.44, 1.05, 12), M.red, sx * 2.95, -2.38, -5.15, cockpit);
    floatTip.rotation.x = -Math.PI / 2 + 0.14; floatTip.castShadow = false;
    const strut = mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 6), M.darkMetal, sx * 3.15, 0.85, -1.75, cockpit);
    strut.rotation.z = sx * 0.42; strut.castShadow = false;
    const crate = new THREE.Group(); crate.position.set(sx * 3.35, -0.90, -2.10); cockpit.add(crate);
    mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), M.trunk, 0, 0, 0, crate).castShadow = false;
    mesh(new THREE.SphereGeometry(0.42, 10, 8), M.gold, 0, 0, 0, crate).castShadow = false;
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 5), M.darkMetal, 0, 1.65, 0, crate).castShadow = false;
  }
  // Mara's lucky lantern charm swinging from the top frame
  const charmString = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.40, 4), M.darkMetal, -2.18, 2.48, -2.40, cockpit);
  charmString.rotation.z = 0.18; charmString.castShadow = false;
  const charm = mesh(new THREE.SphereGeometry(0.09, 10, 8), M.gold, -2.25, 2.22, -2.40, cockpit);
  charm.castShadow = false;

}

// ---------- HUD: gauge strip + minimap + route map ----------
const $ = id => document.getElementById(id);
const state = {
  mode: SHOT ? 'shot' : 'title', // title | flying | done
  kt: 118, ft: 1840, hdg: 87, fuel: 18.4, thr: 0.72, light: 224,
  crates: 6, lit: 3, score: 1140, target: 3, darkKm: 1.9,
  pos: new THREE.Vector3(0, 14, 6), yaw: 0, pitch: 0, roll: -0.30,
  dropped: [], msg: '', msgT: 0,
};
function drawGauges() {
  const g = $('gaugecanvas').getContext('2d');
  const W = 1520, H = 184; g.clearRect(0, 0, W, H);
  const defs = [
    ['KT', state.kt, 160, Math.round(state.kt)], ['ALT', state.ft, 3000, Math.round(state.ft).toLocaleString('en-US')],
    ['HDG', ((state.hdg % 360) + 360) % 360, 360, Math.round(((state.hdg % 360) + 360) % 360) + '°'],
    ['FUEL', state.fuel, 28, state.fuel.toFixed(1)], ['RPM', state.thr * 100, 110, Math.round(state.thr * 100)],
    ['OIL', 58, 100, '58'], ['TEMP', 66, 110, '66'], ['BALL', 50 + state.roll * 46, 100, '●'],
  ];
  defs.forEach(([lab, val, max, txt], i) => {
    const cx = 98 + i * 190, cy = 92, r = 80;
    g.fillStyle = '#f6e3bb'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.lineWidth = 9; g.strokeStyle = '#c9973f'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = 'rgba(51,32,14,.35)';
    g.beginPath(); g.arc(cx, cy, r - 12, 0, 7); g.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      g.strokeStyle = t >= 8 ? '#c22e2e' : '#33200e'; g.lineWidth = t % 5 ? 3.5 : 7;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
      g.lineTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9)); g.stroke();
    }
    const a = Math.PI * 0.75 + Math.min(1, Math.max(0, val / max)) * Math.PI * 1.5;
    g.strokeStyle = '#c22e2e'; g.lineWidth = 8; g.beginPath();
    g.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14);
    g.lineTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18)); g.stroke();
    g.fillStyle = '#33200e'; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill();
    g.textAlign = 'center'; g.fillStyle = '#33200e';
    g.font = 'bold 24px Georgia'; g.fillText(lab, cx, cy - 36);
    g.font = 'bold 32px Georgia'; g.fillStyle = '#8a3d0d'; g.fillText(txt, cx, cy + 58);
  });
}
function drawMap(cv, big) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const seaGrad = g.createLinearGradient(0, 0, W, 0);
  seaGrad.addColorStop(0, '#141033'); seaGrad.addColorStop(0.34, '#274b63'); seaGrad.addColorStop(1, '#1d7286');
  g.fillStyle = seaGrad; g.fillRect(0, 0, W, H);
  const px = big ? (x => W * 0.40 + x * (W / 310)) : (x => W * 0.52 + x * (W / 340));
  const pz = z => H * 0.95 + z * (H / 455);
  // route
  g.strokeStyle = '#ffd977'; g.lineWidth = big ? 6 : 4; g.setLineDash([12, 9]);
  g.beginPath(); g.moveTo(px(0), pz(6));
  for (const [, x, z] of ISLANDS) g.lineTo(px(x), pz(z));
  g.stroke(); g.setLineDash([]);
  ISLANDS.forEach(([name, x, z, rad], i) => {
    const cx = px(x), cy = pz(z), r = Math.max(7, rad * (W / 620));
    g.fillStyle = i < state.lit ? '#79b657' : '#4d7a52';
    g.beginPath(); g.ellipse(cx, cy, r, r * 0.72, 0, 0, 7); g.fill();
    g.strokeStyle = '#e8c98f'; g.lineWidth = 3; g.stroke();
    if (i < state.lit || i === state.target) {
      g.fillStyle = i === state.target ? '#ffd977' : '#ffe9bd';
      g.beginPath(); g.arc(cx, cy, big ? 10 : 6, 0, 7); g.fill();
    }
    if (big) {
      g.fillStyle = '#fff3d6'; g.font = 'bold 24px Georgia'; g.textAlign = 'left';
      g.fillText(`${i + 1} ${name}${i < state.lit ? ' ✓' : i === state.target ? ' →' : ''}`, cx + r + 8, cy + 10);
    }
  });
  // the dark wall
  g.fillStyle = 'rgba(10,6,30,0.55)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W * 0.30, 0); g.lineTo(W * 0.13, H); g.lineTo(0, H); g.closePath(); g.fill();
  g.fillStyle = '#d9ccff'; g.font = `bold ${big ? 30 : 21}px Georgia`; g.textAlign = 'left';
  g.fillText('THE DARK', 12, big ? 44 : 30);
  // plane arrow
  const ax = px(state.pos.x), ay = pz(state.pos.z);
  g.save(); g.translate(ax, ay); g.rotate(-state.yaw);
  g.fillStyle = '#ff5a3d'; g.strokeStyle = '#fff3d6'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, big ? -20 : -13); g.lineTo(big ? 13 : 9, big ? 15 : 10);
  g.lineTo(0, big ? 7 : 5); g.lineTo(big ? -13 : -9, big ? 15 : 10); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function fmtClock(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function updateHUD() {
  $('kt').textContent = Math.round(state.kt);
  $('ft').textContent = Math.round(state.ft).toLocaleString('en-US');
  $('hdg').textContent = String(Math.round(((state.hdg % 360) + 360) % 360)).padStart(3, '0') + '°';
  $('clock').textContent = fmtClock(state.light);
  $('fuelbar').style.width = `${Math.max(0, state.fuel / 28 * 100)}%`;
  $('thrbar').style.width = `${state.thr * 100}%`;
  $('thrval').textContent = `${Math.round(state.thr * 100)}%`;
  drawGauges(); drawMap($('minimap'), false);
}
function toast(text) {
  const el = $('toast'); el.textContent = text; el.style.opacity = 1;
  state.msgT = 2.6;
}

// ---------- camera poses (cover / cockpit / book / report) ----------
function setTrail() {
  for (let i = 0; i < trail.length; i++) {
    const back = new THREE.Vector3(0, -0.4, 6 + i * 1.55).applyEuler(plane.rotation);
    trail[i].position.copy(plane.position).add(back);
    trail[i].position.y += Math.sin(i * 0.75) * 0.35 - i * 0.05;
    const s = 1 - i / trail.length * 0.75;
    trail[i].scale.setScalar(s);
  }
}
function poseCover() {
  state.pos.set(1.5, 14, 6); state.roll = -0.30; state.yaw = -0.06; state.pitch = 0.03;
  plane.position.copy(state.pos);
  plane.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
  plane.userData.prop.rotation.z = 0.7;
  camera.position.set(12.5, 20.5, 29);
  camera.lookAt(-4.5, 12.8, -52);
  ring.position.set(26, 21, -172);
  setTrail(); updateHUD();
}
function hideHud(ids){ for(const id of ids) $(id).style.display='none'; }
function setHud(id, html) { $(id).innerHTML = html; }
function poseCockpit() {
  // inside the plane, slow over Kelda: nose, wing and floats frame the
  // island, the drop ring and a crate already falling toward it
  hideHud(['mapbox', 'keys', 'gauges']);
  Object.assign(state, { kt: 92, ft: 640, hdg: 104, fuel: 12.6, thr: 0.46, light: 72 });
  state.pos.set(6, 17.5, -98); state.roll = -0.04; state.yaw = -0.26; state.pitch = -0.04;
  plane.position.copy(state.pos);
  plane.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
  plane.userData.prop.rotation.z = 0.7;
  plane.visible = false; // the cockpit group carries nose, roots, floats
  wren.position.set(31, 20, -148); wren.rotation.set(0.02, -0.30, -0.20);
  cockpit.visible = true;
  cockpit.position.copy(state.pos); cockpit.rotation.copy(plane.rotation);
  const eye = new THREE.Vector3(0, 1.52, 0.55).applyEuler(plane.rotation);
  camera.position.copy(state.pos).add(eye);
  camera.lookAt(22, 6.5, -182);
  routeDots.visible = false;
  camera.rotateZ(0.02);
  ring.position.set(26, 21, -172);
  setHud('fuel1', 'FUEL 12.6 L'); setHud('fuel2', 'KELDA 0.4 KM');
  setHud('call1t', 'DROP NOW — KELDA RING');
  setHud('call1s', '+320 · 92 KT, under the 95 limit · crate away in 4 s');
  setHud('call2t', 'CLIMB &amp; CIRCLE');
  setHud('call2s', '+180 FT · −0.8 L · the dark gains 20 s on you');
  setHud('callquote', '“Steady, Mara. The ring is yours.”<br><b>— WREN, on the radio · 0.8 km ahead</b>');
  setHud('darktag', 'THE DARK&nbsp; <b>1.1 KM</b> BEHIND');
  $('darktag').style.left = '240px'; $('darktag').style.top = '392px';
  $('targettag').style.right = 'auto'; $('targettag').style.left = '468px';
  $('targettag').style.top = '132px';
  updateHUD();
}
function poseBook() {
  // the sortie book over the living scene: Ember banking large over
  // Kelda, lit islands beaming behind her, route panels at the edges
  hideHud(['leftnums', 'call', 'mapbox', 'darktag', 'targettag', 'keys']);
  Object.assign(state, { kt: 118, ft: 1840, hdg: 87, fuel: 18.4, thr: 0.72, light: 178 });
  state.pos.set(6, 18, -140); state.roll = -0.48; state.yaw = -0.55; state.pitch = 0.04;
  plane.position.copy(state.pos);
  plane.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
  plane.userData.prop.rotation.z = 0.7;
  camera.position.set(-9, 23.5, -114);
  camera.lookAt(18, 10, -172);
  for (const t of trail) t.visible = false;
  ring.position.set(26, 21, -172);
  bookBeacons.visible = true;
  $('book').classList.add('on');
  drawMap($('routemap'), true);
  updateHUD();
}
function poseReport() {
  // landed at Wren's strip at last light: Ember big in side view,
  // lanterns lit along the strip, Mara waving, giant numbers above
  hideHud(['leftnums', 'call', 'mapbox', 'darktag', 'targettag', 'keys']);
  Object.assign(state, { kt: 0, ft: 210, hdg: 104, fuel: 2.1, thr: 0, light: 41 });
  state.pos.set(18, 8.6, -276);
  plane.position.copy(state.pos);
  plane.rotation.set(0, 0.35 + Math.PI / 2.35, 0, 'YXZ');
  plane.userData.prop.rotation.z = 0.4;
  plane.userData.crates.visible = false; // every crate delivered
  ring.visible = false;
  for (const t of trail) t.visible = false;
  for (const c of coverCrates) c.visible = false;
  reportDressing.visible = true;
  wren.position.set(6, 8.0, -284); // Wren parked behind, home too
  wren.rotation.set(0, 2.45, 0, 'YXZ');
  camera.position.set(40, 11.5, -252);
  camera.lookAt(17, 8.2, -272);
  routeDots.visible = false;
  setHud('brandsub', 'Sortie 14 · home before dark');
  setHud('rulebig', 'HOME BEFORE DARK');
  setHud('rulesub', 'Eleven islands lit — Sable Holm waits for dawn');
  setHud('clocklab', 'of light to spare');
  setHud('counts', '<b>11</b> crates · <b>132 KT</b> top speed<br>' +
    '<b>2.1 L</b> fuel left · next sortie <b>dawn</b><br><b>18</b> medals · <b>3</b> endings');
  $('report').classList.add('on');
  updateHUD();
}

// ---------- playable flight ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' && state.mode === 'flying') { e.preventDefault(); dropCrate(); }
  if (e.key.toLowerCase() === 'c' && state.mode === 'flying') toggleCockpit();
  if (e.key === 'Enter' && state.mode === 'title') startFlight();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let cockpitView = false;
function toggleCockpit() {
  cockpitView = !cockpitView;
  cockpit.visible = cockpitView;
  plane.visible = !cockpitView;
  toast(cockpitView ? 'COCKPIT VIEW' : 'CHASE VIEW');
}
function startFlight() {
  $('title').classList.remove('on');
  state.mode = 'flying';
  state.pos.set(0, 14, 6); state.yaw = 0; state.pitch = 0; state.roll = 0;
  state.kt = 104; state.thr = 0.72; state.fuel = 18.4; state.light = 224;
  state.crates = 6; state.lit = 3; state.target = 3; state.score = 1140;
  plane.visible = true; cockpit.visible = false; cockpitView = false;
  plane.userData.canopy.visible = true; plane.userData.pilot.visible = true;
  for (const w of plane.userData.wings) w.visible = true;
  plane.userData.crates.visible = true; reportDressing.visible = false;
  toast('LIGHT KELDA — SLOW UNDER 95 KT TO DROP');
}
$('startbtn').addEventListener('click', startFlight);
function dropCrate() {
  if (state.crates <= 0) { toast('NO CRATES LEFT — FLY HOME'); return; }
  if (state.kt > 95) { toast(`TOO FAST — ${Math.round(state.kt)} KT · SLOW UNDER 95`); return; }
  state.crates--;
  const c = fallingCrate(state.pos.x, state.pos.y - 2.4, state.pos.z, 1.05);
  state.dropped.push({ g: c, vy: -1.5, landed: false });
  state.kt += 4; // lighter already
  const [name, ix, iz] = ISLANDS[state.target] || [];
  const dist = Math.hypot(state.pos.x - ix, state.pos.z - iz);
  if (dist < 30) {
    state.lit++; state.score += 320;
    toast(`${name.toUpperCase()} LIT ✓ +320 · ${state.lit}/12 ISLANDS`);
    state.target++;
    if (state.target < ISLANDS.length) {
      const [, nx, nz] = ISLANDS[state.target];
      ring.position.set(nx, 21, nz);
    }
    if (state.lit >= 9) endFlight(true);
  } else {
    toast('CRATE AWAY — THE SEA KEEPS THAT ONE');
  }
}
function endFlight(won) {
  state.mode = 'done';
  hideHud(['leftnums', 'call', 'mapbox', 'darktag', 'targettag', 'keys']);
  reportDressing.visible = true;
  $('report').classList.add('on');
  toast(won ? 'HOME BEFORE DARK ✓' : 'THE DARK CAUGHT HER TAIL');
}
const clockT = new THREE.Clock();
function stepFlight(dt) {
  const bank = (keys['arrowleft'] || keys['a'] ? 1 : 0) - (keys['arrowright'] || keys['d'] ? 1 : 0);
  const climb = (keys['arrowup'] ? 1 : 0) - (keys['arrowdown'] ? 1 : 0);
  if (keys['w']) state.thr = Math.min(1, state.thr + dt * 0.45);
  if (keys['s']) state.thr = Math.max(0.15, state.thr - dt * 0.45);
  state.roll += ((-bank * 0.75) - state.roll) * Math.min(1, dt * 3.2);
  state.yaw += bank * dt * 0.42 * (state.kt / 110);
  state.pitch += ((climb * 0.30) - state.pitch) * Math.min(1, dt * 2.6);
  // energy: throttle pushes, climbing bleeds, diving buys speed, light = fast
  const lightBonus = (6 - state.crates) * 2.2;
  const targetKt = 52 + state.thr * 78 + lightBonus - state.pitch * 95;
  state.kt += (targetKt - state.kt) * Math.min(1, dt * 0.55);
  state.ft = Math.max(60, state.ft + (state.pitch * state.kt * 9 - 40) * dt);
  const speed = state.kt * 0.16; // world units / s
  state.pos.x += Math.sin(state.yaw) * speed * dt * -1;
  state.pos.z += -Math.cos(state.yaw) * speed * dt;
  state.pos.y = 4 + state.ft / 210;
  state.hdg = 87 - state.yaw * 57.3;
  state.fuel -= dt * (0.028 + state.thr * 0.075);
  state.light -= dt;
  state.darkKm = Math.max(0, 1.9 - (224 - state.light) * 0.006);
  plane.position.copy(state.pos);
  plane.rotation.set(-state.pitch, state.yaw, state.roll, 'YXZ');
  plane.userData.prop.rotation.z += dt * (14 + state.thr * 46);
  plane.userData.crates.visible = state.crates > 0;
  setTrail();
  for (const d of state.dropped) {
    if (!d.landed) {
      d.g.position.y += d.vy * dt; d.g.rotation.y += dt * 0.4;
      if (d.g.position.y < 2.2) { d.g.position.y = 2.2; d.landed = true; }
    }
  }
  // camera: chase behind-above, or cockpit
  if (cockpitView) {
    cockpit.position.copy(state.pos); cockpit.rotation.copy(plane.rotation);
    const eye = new THREE.Vector3(0, 1.52, 0.55).applyEuler(plane.rotation);
    camera.position.copy(state.pos).add(eye);
    const ahead = new THREE.Vector3(Math.sin(state.yaw) * -60, -4, -Math.cos(state.yaw) * 60);
    camera.lookAt(state.pos.clone().add(ahead));
    camera.rotateZ(-state.roll * 0.55);
  } else {
    const back = new THREE.Vector3(Math.sin(state.yaw) * 19, 6.4, Math.cos(state.yaw) * 19);
    const want = state.pos.clone().add(back);
    camera.position.lerp(want, Math.min(1, dt * 2.6));
    camera.lookAt(state.pos.x, state.pos.y + 1.2, state.pos.z - 26);
  }
  ring.rotation.y += dt * 0.25;
  if (state.light <= 0 || state.fuel <= 0) endFlight(state.lit >= 6);
  if (state.ft <= 65 && state.pitch < -0.1) { toast('SHE KISSED THE SEA — CLIMB!'); state.ft = 320; state.kt *= 0.82; }
  updateHUD();
}

// ---------- boot ----------
if (SHOT === '1') poseCover();
else if (SHOT === '2') poseCockpit();
else if (SHOT === '3') poseBook();
else if (SHOT === '4') poseReport();
else { $('title').classList.add('on'); poseCover(); }
renderer.render(scene, camera);
window.__ready = true;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clockT.getDelta());
  if (state.mode === 'flying') stepFlight(dt);
  else if (state.mode === 'title') {
    plane.userData.prop.rotation.z += dt * 22;
    plane.position.y = state.pos.y + Math.sin(clockT.elapsedTime * 0.9) * 0.35;
    setTrail();
  }
  if (state.msgT > 0) { state.msgT -= dt; if (state.msgT <= 0) $('toast').style.opacity = 0; }
  renderer.render(scene, camera);
}
if (!SHOT) loop();
