import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
export { THREE };

const METAL = new Set([0x90a4ae, 0x546e7a, 0x37474f, 0x455a64, 0xcfd8dc, 0xb0bec5]);
const WOOD = 0x8a5a36;

function canvasTexture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const woodTexture = () => canvasTexture(256, 256, g => {
  g.fillStyle = "#8a5a36";
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 90; k++) {
    const y = Math.random() * 256, d = () => y + Math.random() * 8 - 4;
    g.strokeStyle = `rgba(${40 + Math.random() * 40},${20 + Math.random() * 20},10,${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 1 + Math.random() * 3;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, d(), 170, d(), 256, y); g.stroke();
  }
});

export function bench(el, { camera: cam = [0, 6, 9], target = [0, 1.5, 0], bloom = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = canvasTexture(2, 256, g => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#2f4858");
    gr.addColorStop(1, "#0e1a21");
    g.fillStyle = gr;
    g.fillRect(0, 0, 2, 256);
  });
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(...cam);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  el.append(renderer.domElement);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  let composer = null;
  if (bloom) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.6, 1.0));
    composer.addPass(new OutputPass());
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.maxPolarAngle = Math.PI / 2.1;
  controls.minDistance = 4;
  controls.maxDistance = 22;
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 0.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(5, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x15232b, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.32;
  floor.receiveShadow = true;
  scene.add(floor);

  function resize() {
    const w = el.clientWidth, h = Math.max(340, Math.min(540, w * 0.65));
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const rbox = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, r);
  const cyl = (r, h, r2 = r) => new THREE.CylinderGeometry(r, r2, h, 32);
  const wood = woodTexture();

  function part(geo, color, x = 0, y = 0, z = 0, parent = scene) {
    const metal = METAL.has(color);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: metal ? 0.35 : 0.5, metalness: metal ? 0.7 : 0.05, map: color === WOOD ? wood : null
    }));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function glass(m) {
    m.material = new THREE.MeshPhysicalMaterial({
      color: m.material.color, transparent: true, opacity: 0.3, roughness: 0.05,
      clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false
    });
    m.castShadow = false;
    return m;
  }

  function screen(w, h, x, y, z) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 160;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.position.set(x, y, z);
    scene.add(m);
    const paint = fn => { fn(canvas.getContext("2d")); tex.needsUpdate = true; };
    paint.mesh = m;
    return paint;
  }

  function label(c, text, size = 48) {
    c.fillStyle = "#f5f1e6";
    c.fillRect(0, 0, 256, 160);
    c.fillStyle = "#222";
    c.textAlign = "center";
    c.font = `bold ${size}px sans-serif`;
    c.fillText(text, 128, 98);
  }

  // floating name tag that always faces the camera
  function tag(text, x, y, z) {
    const t = canvasTexture(256, 64, g => {
      g.fillStyle = "rgba(10,20,26,0.8)";
      g.beginPath(); g.roundRect(4, 8, 248, 48, 24); g.fill();
      g.fillStyle = "#fff";
      g.font = "bold 24px 'Segoe UI', sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 128, 33);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }));
    s.position.set(x, y, z);
    s.scale.set(2.4, 0.6, 1);
    s.renderOrder = 10;
    scene.add(s);
    return s;
  }

  // analogue meter: returns update(value, fullScale)
  function instrument(name, unit, x, z) {
    part(rbox(2, 1.5, 0.9, 0.12), 0x263238, x, 0.75, z);
    for (const s of [-1, 1]) part(cyl(0.12, 0.22), 0xc9a227, x + s * 1.02, 0.3, z).rotation.z = Math.PI / 2;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;
    const g = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.125), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(x, 0.82, z + 0.46);
    scene.add(face);
    const cx = 256, cy = 290, R = 215, a0 = 1.2 * Math.PI, a1 = 1.8 * Math.PI;
    return (v, max) => {
      g.fillStyle = "#f4efe1";
      g.fillRect(0, 0, 512, 320);
      g.strokeStyle = "#222";
      g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
      g.fillStyle = "#222";
      g.font = "bold 22px sans-serif";
      g.textAlign = "center";
      for (let k = 0; k <= 50; k++) {
        const a = a0 + (a1 - a0) * k / 50, len = k % 10 === 0 ? 26 : k % 5 === 0 ? 18 : 10;
        g.lineWidth = k % 10 === 0 ? 3 : 1.5;
        g.beginPath();
        g.moveTo(cx + R * Math.cos(a), cy + R * Math.sin(a));
        g.lineTo(cx + (R - len) * Math.cos(a), cy + (R - len) * Math.sin(a));
        g.stroke();
        if (k % 10 === 0) g.fillText(String(+(max * k / 50).toFixed(1)), cx + (R - 48) * Math.cos(a), cy + (R - 48) * Math.sin(a) + 7);
      }
      const a = a0 + (a1 - a0) * Math.min(1, Math.max(0, v / max));
      g.strokeStyle = "#c62828";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx - 28 * Math.cos(a), cy - 28 * Math.sin(a));
      g.lineTo(cx + (R - 14) * Math.cos(a), cy + (R - 14) * Math.sin(a));
      g.stroke();
      g.fillStyle = "#222";
      g.beginPath(); g.arc(cx, cy, 12, 0, 7); g.fill();
      g.font = "bold 30px sans-serif";
      g.textAlign = "left";
      g.fillText(name, 22, 305);
      g.textAlign = "right";
      g.fillText(`${v.toFixed(2)} ${unit}`, 490, 305);
      tex.needsUpdate = true;
    };
  }

  // smooth rounded cable through [x, y, z] points; returns the path
  function cable(pts, color, closed = false, r = 0.35) {
    const P = pts.map(p => new THREE.Vector3(...p)), n = P.length, path = new THREE.CurvePath();
    const corner = i => {
      const prev = P[(i - 1 + n) % n], next = P[(i + 1) % n];
      const a = P[i].clone().add(prev.clone().sub(P[i]).setLength(Math.min(r, prev.distanceTo(P[i]) / 2)));
      const b = P[i].clone().add(next.clone().sub(P[i]).setLength(Math.min(r, next.distanceTo(P[i]) / 2)));
      return { a, b };
    };
    const seq = closed ? [...Array(n).keys()].slice(1).concat(0) : [...Array(n - 2).keys()].map(k => k + 1);
    let cur = closed ? corner(0).b : P[0];
    for (const i of seq) {
      const c = corner(i);
      path.add(new THREE.LineCurve3(cur, c.a));
      path.add(new THREE.QuadraticBezierCurve3(c.a, P[i], c.b));
      cur = c.b;
    }
    if (!closed) path.add(new THREE.LineCurve3(cur, P[n - 1]));
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, 240, 0.07, 10, false), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    m.castShadow = true;
    scene.add(m);
    return path;
  }

  // glowing dots moving along a path: returns update(dt, speed, visible)
  function flow(path, n = 36) {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe066).multiplyScalar(2.5) }), n);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const d = new THREE.Object3D();
    let phase = 0;
    return (dt, speed, on) => {
      mesh.visible = on;
      phase = (phase + dt * speed) % 1;
      for (let k = 0; k < n; k++) {
        d.position.copy(path.getPoint((k / n + phase) % 1));
        d.updateMatrix();
        mesh.setMatrixAt(k, d.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
  }

  // click or drag 3D objects: onPress(obj) returns a start value, onMove(obj, dx, dy, start)
  function grab(targets, onPress, onMove) {
    const dom = renderer.domElement;
    const pick = e => {
      const r = dom.getBoundingClientRect();
      const p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(p, camera);
      return ray.intersectObjects(targets, false)[0];
    };
    let drag = null;
    dom.addEventListener("pointerdown", e => {
      const hit = pick(e);
      if (!hit) return;
      controls.enabled = false;
      dom.style.cursor = "grabbing";
      drag = { obj: hit.object, x: e.clientX, y: e.clientY, start: onPress(hit.object) };
    }, { capture: true });
    dom.addEventListener("pointermove", e => { if (!drag) dom.style.cursor = pick(e) ? "grab" : "default"; });
    addEventListener("pointermove", e => {
      if (drag && onMove) onMove(drag.obj, e.clientX - drag.x, e.clientY - drag.y, drag.start);
    });
    const end = () => { drag = null; controls.enabled = true; dom.style.cursor = "default"; };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  }

  let last = 0;
  function loop(fn) {
    renderer.setAnimationLoop(ms => {
      fn(Math.min(0.05, (ms - last) / 1000));
      last = ms;
      controls.update();
      if (composer) composer.render(); else renderer.render(scene, camera);
    });
  }

  return { scene, camera, renderer, controls, box, rbox, cyl, part, glass, screen, label, tag, instrument, cable, flow, grab, loop };
}