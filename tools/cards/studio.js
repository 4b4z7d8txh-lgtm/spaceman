// Pictures for the knowledge cards, made with the game's own renderer.
// shoot.cjs opens this page and calls window.__shot(recipe) for every card that is not photographed on the ground.
import * as THREE from 'three';
import { Pipeline } from '/src/render/pipeline.js';
import { configureTextures } from '/src/app/assets.js';
import { TIERS } from '/src/app/quality.js';
import { Planet } from '/src/render/planet.js';
import { Sun } from '/src/render/sun.js';
import { Stars } from '/src/render/stars.js';
import { CloudSea } from '/src/render/cloudsea.js';
import { SpaceGlow, GLOWS } from '/src/render/spaceglow.js';
import { NOISE } from '/src/render/glsl.js';
import { LOOKS } from '/src/worlds/looks.js';
import { SKIES } from '/src/worlds/skies.js';
import { saturnRings } from '/src/worlds/rings.js';
import { makeCraft } from './craft.js';

const W = innerWidth,
  H = innerHeight,
  D = Math.PI / 180,
  V = (...a) => new THREE.Vector3(...a);
const canvas = document.createElement('canvas');
document.body.append(canvas);
canvas.style.cssText = `width:${W}px;height:${H}px;display:block`;
const r = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false });
r.autoClear = false;
r.toneMapping = THREE.NoToneMapping;
r.outputColorSpace = THREE.LinearSRGBColorSpace;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFShadowMap;
r.debug.onShaderError = (gl, p, v, f) => console.error('SHADER ' + gl.getShaderInfoLog(f) + gl.getShaderInfoLog(v));
configureTextures({ size: 4096, aniso: 8 });
const pipe = new Pipeline(r);
pipe.setQuality({ samples: 4, levels: 6, soft: 0.5 });
pipe.resize(W, H, 1);
const stars = new Stars();
await stars.ready;
const globes = {},
  seas = {},
  PARENT = {
    moon: 'earth',
    phobos: 'mars',
    deimos: 'mars',
    io: 'jupiter',
    europa: 'jupiter',
    ganymede: 'jupiter',
    callisto: 'jupiter',
    titan: 'saturn',
    enceladus: 'saturn',
    titania: 'uranus',
    miranda: 'uranus',
    triton: 'neptune',
    charon: 'pluto'
  };

async function globe(id) {
  if (!globes[id]) {
    const p = new Planet(LOOKS[id], { segments: 128 });
    await p.load({ detail: 1, max: 4096 });
    if (LOOKS[id].alt) await p.loadAlt();
    if (GLOWS[id]) {
      p.glow = new SpaceGlow(id);
      p.glow.object.scale.copy(p.mesh.scale);
      p.spin.add(p.glow.object);
    }
    globes[id] = p;
  }
  return globes[id];
}

/** Light for hardware: one hard Sun, soft light from the planet, and reflections of both. */
function hangar(sun, sunColor, power, planetDir, planetColor, fill) {
  const scene = new THREE.Scene(),
    key = new THREE.DirectionalLight(new THREE.Color(...sunColor), power),
    soft = new THREE.DirectionalLight(new THREE.Color(...planetColor), fill);
  key.position.copy(sun).multiplyScalar(80);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(4096);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  soft.position.copy(planetDir).multiplyScalar(80);
  scene.add(key, key.target, soft);
  const sky = new THREE.Scene(),
    u = {
      d: { value: planetDir },
      c: { value: new THREE.Color(...planetColor).multiplyScalar(fill * 0.55) },
      s: { value: sun }
    };
  sky.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: u,
        vertexShader:
          'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 d, c, s; varying vec3 v; void main(){ vec3 n = normalize(v); gl_FragColor = vec4(c * smoothstep(0.25, 0.62, dot(n, d)) + vec3(0.02, 0.022, 0.028) + vec3(9.0) * smoothstep(0.955, 0.985, dot(n, s)), 1.0); }'
      })
    )
  );
  const pm = new THREE.PMREMGenerator(r),
    env = pm.fromScene(sky, 0.01);
  pm.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 1;
  return { scene, key, env };
}
/** Put a spacecraft in front of the camera. at: [x, y, distance] with x and y in half picture heights; turn: angles as seen from the camera. */
function place(rig, o, cam) {
  const craft = makeCraft(o.craft),
    [x, y, d] = o.craftAt,
    k = d * Math.tan((cam.fov * D) / 2);
  craft.position.set(x * k, y * k, -d).applyQuaternion(cam.quaternion);
  craft.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.craftTurn, 'YXZ')));
  rig.scene.add(craft);
  craft.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(craft).getBoundingSphere(new THREE.Sphere()),
    c = rig.key.shadow.camera,
    from = rig.key.position.clone().normalize();
  rig.key.target.position.copy(s.center);
  rig.key.position.copy(s.center).addScaledVector(from, s.radius * 2);
  Object.assign(c, { left: -s.radius, right: s.radius, top: s.radius, bottom: -s.radius, near: 0.1, far: s.radius * 4 });
  c.updateProjectionMatrix();
  rig.scene.updateMatrixWorld(true);
  const near = new THREE.PerspectiveCamera(cam.fov, W / H, 0.1, 2000);
  near.quaternion.copy(cam.quaternion);
  near.updateMatrixWorld();
  return near;
}

/**
 * orbit: [latitude, longitude, distance in radii]; sun: angle between Sun and camera; sunTurn: which side it comes from;
 * aim: shift of the target in radii; moons: [[id, x, y, size], …] in radii of the main body; craft, craftAt, craftTurn: see place().
 */
async function orbit(o) {
  const scene = new THREE.Scene(),
    [la, lo, dist] = o.orbit,
    id = o.body || o.w,
    isSun = !!o.sun && o.sun === true,
    dir = Planet.direction(la, lo, V()),
    up = V(0, 1, 0),
    east = V().crossVectors(up, dir).normalize(),
    north = V().crossVectors(dir, east);
  const s = (isSun ? 38 : (o.sun ?? 52)) * D,
    t = (o.sunTurn ?? 160) * D,
    sun = dir
      .clone()
      .multiplyScalar(Math.cos(s))
      .addScaledVector(east, Math.sin(s) * Math.cos(t))
      .addScaledVector(north, Math.sin(s) * Math.sin(t))
      .normalize();
  const cam = new THREE.PerspectiveCamera(o.fov || 40, W / H, 0.01, 4000);
  cam.position.copy(dir).multiplyScalar(dist);
  cam.up.copy(north);
  cam.lookAt(
    V()
      .addScaledVector(east, o.aim?.[0] || 0)
      .addScaledVector(north, o.aim?.[1] ?? -0.12)
  );
  if (o.roll) cam.rotateZ(o.roll * D);
  cam.updateMatrixWorld();
  const px = H / 2 / Math.tan((cam.fov * D) / 2),
    time = o.time ?? 40;
  scene.add(stars.object);
  let ball = null,
    star = null;
  const extra = [];
  if (isSun) {
    star = new Sun();
    star.mode = o.uv ? 1 : 0;
    star.u.uGain.value = o.gain ?? 0.66;
    star.u.uWarm.value = 1;
    star.update(cam.position, time);
    scene.add(star.object);
  } else if (!o.stars) {
    ball = await globe(id);
    ball.u.uAlt.value = o.radar || o.bare ? 1 : 0;
    if (ball.glow) ball.glow.object.visible = !!o.glow || ((id === 'io' || id === 'enceladus') && o.glow !== false);
    scene.add(ball.object);
    ball.setClose(o.close ?? 0.6);
    ball.object.updateMatrixWorld(true);
    const parent = PARENT[id];
    ball.setShine(
      o.nightGlow ? dir : Planet.direction(0, 0, V()),
      o.nightGlow ? 1 : parent ? (o.shine ?? 0.03) : 0,
      o.nightGlow || (parent ? LOOKS[parent].avg : [1, 1, 1])
    );
    if (ball.glow) ball.glow.u.uDay.value = o.uv ? 1 : 0;
    for (let i = 0; i < 3; i++) ball.update(cam.position, sun, time);
    ball.glow?.update(ball, time, px, o.glow || 1);
  }
  for (const [m, x, y, size, turn] of o.moons || []) {
    const p = await globe(m),
      near = o.behind ? 1 : Math.max(0.2, (dist - 1.45) / dist);
    p.object.position
      .copy(east)
      .multiplyScalar(x)
      .addScaledVector(north, y)
      .lerp(cam.position, 1 - near);
    p.object.scale.setScalar(size * near); // in front of the globe, drawn at the size it would have beside it
    p.object.rotation.y = lo * D + (turn || 0) * D;
    p.setClose(false);
    if (p.glow) p.glow.object.visible = false;
    p.u.uAlt.value = 0;
    p.object.updateMatrixWorld(true);
    p.setShine(p.object.position.clone().negate().normalize(), 0.02, [1, 1, 1]);
    p.update(cam.position, sun, time);
    scene.add(p.object);
    extra.push(p);
  }
  if (o.earth) {
    const p = await globe('earth');
    p.object.position.copy(east).multiplyScalar(o.earth[0]).addScaledVector(north, o.earth[1]);
    p.object.scale.setScalar(1 / 109);
    p.object.rotation.y = lo * D;
    p.setClose(false);
    p.glow.object.visible = false;
    p.object.updateMatrixWorld(true);
    p.update(cam.position, dir, time);
    scene.add(p.object);
    extra.push(p);
  }
  const layers = [{ scene, camera: cam }];
  let rig = null;
  if (o.craft) {
    const toBody = dir.clone().negate(),
      avg = isSun ? [1, 0.8, 0.5] : o.stars ? [0.3, 0.35, 0.5] : LOOKS[id].avg,
      light =
        isSun && !o.light
          ? dir.clone().multiplyScalar(0.55).addScaledVector(east, -0.5).addScaledVector(north, 0.6).normalize()
          : o.light
            ? dir
                .clone()
                .multiplyScalar(o.light[2])
                .addScaledVector(east, o.light[0])
                .addScaledVector(north, o.light[1])
                .normalize()
            : sun;
    rig = hangar(light, isSun ? [1, 0.9, 0.76] : [1, 0.97, 0.93], o.power ?? 7, toBody, avg, o.fill ?? 0.9);
    layers.push({ scene: rig.scene, camera: place(rig, o, cam), clearDepth: true });
  }
  stars.set(isSun ? 0.12 : o.stars ? 0.85 : 0.5, isSun ? 0.02 : o.stars ? 0.55 : 0.35, 0);
  stars.update(1, 0);
  const u = pipe.u;
  u.uExposure.value = o.exp || 1;
  u.uBloom.value = isSun ? 0.09 : 0.05;
  u.uVignette.value = 0.4;
  u.uFade.value.set(0, 0, 0, 0);
  pipe.setSun(null);
  pipe.render(layers, 0);
  r.getContext().finish();
  scene.clear();
  for (const p of [ball, ...extra])
    if (p) {
      p.object.position.set(0, 0, 0);
      p.object.scale.setScalar(1);
      p.object.rotation.set(0, 0, 0);
    }
  star?.dispose();
  rig?.env.dispose();
}

/** Inside the clouds of a giant planet. at: [east km, altitude km, −north km]; az and el point the camera; bolt: [x, y, z, strength]. */
async function clouds(o) {
  const id = o.w,
    look = SKIES[id];
  if (!seas[id]) {
    seas[id] = new CloudSea(r, look, TIERS.high, {
      lat: { jupiter: -22, saturn: -32, uranus: 35, neptune: -42 }[id],
      ring: id === 'saturn' ? { texture: saturnRings(), range: [1.105, 2.34], gain: 0.06 } : null
    });
    seas[id].scale = 0.6;
    seas[id].resize(W, H);
  }
  const sea = seas[id],
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(o.fov || 60, W / H, 0.1, 100);
  scene.add(sea.object);
  cam.rotation.set((o.el || 0) * D, -(o.az ?? look.look) * D, (o.roll || 0) * D, 'YXZ');
  cam.updateMatrixWorld();
  sea.fresh = true;
  if (o.bolt) sea.bolts[0].set(...o.bolt);
  else sea.bolts[0].w = 0;
  const eye = V(...o.at);
  for (let i = 0; i < (o.frames || 26); i++) sea.render(cam, eye, o.time || 0);
  await new Promise((f) => setTimeout(f, 120));
  sea.render(cam, eye, o.time || 0);
  const layers = [{ scene, camera: cam }];
  let rig = null;
  if (o.craft) {
    const top = Math.max(...look.sunlight);
    rig = hangar(
      sea.sun,
      look.sunlight.map((v) => v / top),
      (o.power ?? 5) * Math.max(0.25, sea.at.sun),
      V(0, 1, 0),
      look.haze,
      o.fill ?? 1.2
    );
    rig.scene.add(new THREE.HemisphereLight(new THREE.Color(...look.haze), new THREE.Color(...look.decks[0].light), 1.6));
    layers.push({ scene: rig.scene, camera: place(rig, o, cam), clearDepth: true });
  }
  const u = pipe.u;
  u.uExposure.value = o.exp || 1;
  u.uVignette.value = 0.42;
  u.uBloom.value = 0.055;
  u.uFade.value.set(0, 0, 0, 0);
  pipe.setSun(cam, sea.sun, look.disc * D, 0.3, 20);
  pipe.render(layers, 1);
  r.getContext().finish();
  pipe.setSun(null);
  scene.remove(sea.object);
  rig?.env.dispose();
}

/** A close-up of a mudstone with the pale, dark-rimmed "leopard spots" that Perseverance found on the rock Cheyava Falls. */
const SPOTS = /* glsl */ `precision highp float; varying vec2 vQ; uniform float uAspect; layout(location = 0) out highp vec4 outColor; ${NOISE}
vec2 cell(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = vec2(hash12(i + g), hash12(i + g + 37.0)); float keep = step(0.42, hash12(i + g + 91.0)), d = length((g + 0.15 + h * 0.7 - f) * vec2(1.0, 1.0 + 0.5 * h.x)) / (0.18 + 0.34 * hash12(i + g + 5.0)) + (1.0 - keep) * 8.0; if (d < d1) { d1 = d; id = hash12(i + g + 13.0); } } return vec2(d1, id); }
float bump(vec2 p) { return fbm(p * 0.9) * 0.8 + fbm(p * 4.0 + 9.0) * 0.13 + fbm(p * vec2(3.0, 14.0) + 2.0) * 0.05 + vnoise(p * 40.0) * 0.022 + vnoise(p * 95.0) * 0.016; }
void main() {
  vec2 p = vQ * vec2(uAspect, 1.0) * 2.4 + vec2(3.1, 1.7); p += (vec2(fbm(p * 1.3), fbm(p * 1.3 + 7.0)) - 0.5) * 0.35;
  vec2 w = p + (vec2(vnoise(p * 9.0), vnoise(p * 9.0 + 4.0)) - 0.5) * 0.16 + (vec2(vnoise(p * 30.0), vnoise(p * 30.0 + 4.0)) - 0.5) * 0.05; vec2 c = cell(w * 2.6), c2 = cell(w * 6.5 + 20.0); float e = 0.012;
  float h = bump(p); vec2 g = vec2(bump(p + vec2(e, 0.0)) - h, bump(p + vec2(0.0, e)) - h) / e;
  float vein = smoothstep(0.075, 0.045, abs(p.x * 0.36 + p.y * 0.93 - 2.62 + (fbm(p * 1.6) - 0.5) * 0.42)), vein2 = smoothstep(0.030, 0.012, abs(p.x * -0.52 + p.y * 0.85 - 0.78 + (fbm(p * 2.3 + 5.0) - 0.5) * 0.5));
  vec3 rock = mix(vec3(0.40, 0.185, 0.105), vec3(0.56, 0.295, 0.175), fbm(p * 2.2 + 3.0)) * (0.80 + 0.40 * vnoise(p * 60.0)); rock = mix(rock, vec3(0.30, 0.13, 0.08), smoothstep(0.52, 0.72, fbm(p * vec2(1.0, 4.0) + 11.0)) * 0.5);
  vec3 pale = vec3(0.62, 0.52, 0.43) * (0.88 + 0.24 * vnoise(p * 50.0)), rim = vec3(0.060, 0.050, 0.055); float grain = (vnoise(p * 34.0) - 0.5) * 0.16;
  float d = c.x + grain, in1 = smoothstep(0.80, 0.70, d), rim1 = smoothstep(0.66, 0.80, d) * smoothstep(1.20, 1.02, d); rock = mix(rock, pale, in1); rock = mix(rock, rim, rim1 * 0.92);
  float s = c2.x + grain * 1.6, dots = smoothstep(0.62, 0.42, s) * step(1.15, d) * step(0.35, c2.y); rock = mix(rock, rim * 1.3, dots * 0.85);
  rock = mix(rock, vec3(0.80, 0.77, 0.72) * (0.86 + 0.28 * vnoise(p * 44.0)), max(vein, vein2 * 0.85)); h += (vein + vein2 * 0.5) * 0.05;
  vec3 n = normalize(vec3(-g * 0.62, 1.0)), l = normalize(vec3(-0.62, 0.48, 0.52)); float sun = max(dot(n, l), 0.0), ao = 0.55 + 0.45 * smoothstep(-0.35, 0.35, h - 0.62); vec3 col = rock * (sun * vec3(3.1, 2.72, 2.25) + vec3(0.42, 0.33, 0.27) * ao); outColor = vec4(col, 1.0);
}`;
function spots(o) {
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: { uAspect: { value: W / H } },
        vertexShader: 'out vec2 vQ; void main(){ vQ = uv; gl_Position = vec4(position.xy, 0.5, 1.0); }',
        fragmentShader: SPOTS.replace('varying vec2 vQ;', 'in vec2 vQ;'),
        depthTest: false,
        depthWrite: false
      })
    );
  m.frustumCulled = false;
  scene.add(m);
  const u = pipe.u;
  u.uExposure.value = o.exp || 0.62;
  u.uVignette.value = 0.5;
  u.uBloom.value = 0.03;
  u.uFade.value.set(0, 0, 0, 0);
  pipe.setSun(null);
  pipe.render([{ scene, camera: cam }], 0);
  r.getContext().finish();
}

/** A whole world on black, for the star map. view: [longitude, latitude, distance in radii, exposure]. */
async function portrait({ w, view: [lon, lat, dist = 3.278, exp = 1.05] }) {
  const p = await globe(w),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(40, W / H, 0.01, 100),
    sun = Planet.direction(LOOKS[w].ring ? 14 : 8, lon - 52, V());
  cam.position.copy(Planet.direction(lat, lon, V())).multiplyScalar(dist);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  if (p.glow) p.glow.object.visible = false;
  p.u.uAlt.value = 0;
  p.setClose(false);
  p.setShine(V(1, 0, 0), 0, [1, 1, 1]);
  scene.add(p.object);
  p.object.updateMatrixWorld(true);
  p.update(cam.position, sun, 10);
  const u = pipe.u;
  u.uExposure.value = exp;
  u.uBloom.value = 0.05;
  u.uVignette.value = 0;
  u.uFade.value.set(0, 0, 0, 0);
  pipe.setSun(null);
  pipe.render([{ scene, camera: cam }], 1);
  r.getContext().finish();
  scene.clear();
}

window.__shot = (o) => (o.view ? portrait(o) : o.clouds ? clouds(o) : o.spots ? spots(o) : orbit(o));
window.__ready = true;
