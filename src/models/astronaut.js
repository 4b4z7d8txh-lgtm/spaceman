// The astronaut. There are no recorded animations: every pose is worked out from speed, gravity and the ground under
// each boot, so the stride really does change from world to world.
import * as THREE from 'three';
import { loadBuffer, loadTexture } from '../app/assets.js';
import { CASTER } from '../render/shadow.js';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  FWD = v(0, 0, 1);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => t * t * (3 - 2 * t);
const _m = new THREE.Matrix4(),
  _x = v(),
  _y = v(),
  _z = v();

/** Rotation that carries one direction and a reference across it onto another pair. */
function carry(out, d0, f0, d1, f1) {
  const q = (d, f) => {
    _y.copy(d).normalize();
    _x.crossVectors(_y, f).normalize();
    _z.crossVectors(_x, _y);
    return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  };
  const a = q(d0, f0),
    b = q(d1, f1);
  return out.copy(b).multiply(a.invert());
}

let store = null;
/** Geometry and textures are fetched once and shared by every visit. */
export function loadAstronaut(aniso = 4) {
  store ||= Promise.all([
    loadBuffer('models/astronaut.bin'),
    loadTexture('textures/suit_color.webp', { srgb: true, max: 2048, aniso }),
    loadTexture('textures/suit_normal.webp', { srgb: false, max: 2048, aniso }),
    loadTexture('textures/suit_orm.webp', { srgb: false, max: 1024, aniso })
  ])
    .then(([buf, map, normal, orm]) => {
      const n = new DataView(buf).getUint32(0, true),
        info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
      let at = 4 + n;
      const c = info.vertices,
        take = (T, k) => {
          const a = new T(buf, at, c * k);
          at += a.byteLength;
          return a;
        };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(take(Float32Array, 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(take(Float32Array, 2), 2));
      g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, 4), 4, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at, info.triangles * 3), 1));
      g.boundingSphere = new THREE.Sphere(v(0, 1, 0), 1.6);
      return { info, g, map, normal, orm };
    })
    .catch((e) => {
      store = null;
      throw e;
    });
  return store;
}

export class Astronaut {
  constructor({ info, g, map, normal, orm }, dust = [0.3, 0.3, 0.3]) {
    this.object = new THREE.Group();
    this.bones = {};
    const list = info.bones.map((b) => {
      const o = new THREE.Bone();
      o.name = b.name;
      o.userData.at = v(...b.at);
      this.bones[b.name] = o;
      return o;
    });
    info.bones.forEach((b, i) => {
      const o = list[i];
      if (b.parent < 0) o.position.copy(o.userData.at);
      else {
        o.position.copy(o.userData.at).sub(list[b.parent].userData.at);
        list[b.parent].add(o);
      }
    });
    this.dirt = { value: 0 };
    const tint = { value: new THREE.Vector3(...dust) };
    this.mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: normal,
      roughnessMap: orm,
      metalnessMap: orm,
      aoMap: orm,
      roughness: 1,
      metalness: 1,
      aoMapIntensity: 1
    });
    // Dust climbs the legs during a walk, as it did on every Apollo suit.
    this.dress = (s) => {
      s.uniforms.uDirt = this.dirt;
      s.uniforms.uDirtCol = tint;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uDirt; uniform vec3 uDirtCol;')
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nfloat dk = uDirt * clamp(1.15 - vRest.y * 1.35, 0.0, 1.0); dk *= 0.55 + 0.45 * sin(vRest.x * 41.0 + sin(vRest.y * 37.0) * 2.0) * sin(vRest.z * 47.0 + vRest.y * 29.0); diffuseColor.rgb = mix(diffuseColor.rgb, uDirtCol, clamp(dk, 0.0, 0.85)); roughnessFactor = mix(roughnessFactor, 0.95, dk);'
        );
    };
    this.mesh = new THREE.SkinnedMesh(g, this.mat);
    this.mesh.add(list[0]);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(CASTER);
    this.object.add(this.mesh);
    const hy = info.helmet,
      ch = this.bones.chest.userData.at;
    this.eye = v(...hy);
    this.visorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(1.0, 0.7, 0.33),
      metalness: 1,
      roughness: 0.07,
      envMapIntensity: 1.15
    });
    this.visor = new THREE.Mesh(new THREE.SphereGeometry(info.visor, 48, 32, 0, Math.PI, 0.25, Math.PI - 0.6), this.visorMat);
    this.visor.position.set(hy[0] - ch.x, hy[1] - ch.y, hy[2] - ch.z);
    this.bones.chest.add(this.visor);
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.044), this.lampMat);
      l.position.set(s * 0.166, hy[1] + 0.052 - ch.y, hy[2] + 0.0915 - ch.z);
      this.bones.chest.add(l);
    }
    const at = (n) => this.bones[n].userData.at;
    this.rest = {
      L: { hip: at('thighL'), knee: at('shinL'), ankle: at('footL'), sh: at('upperL'), el: at('foreL'), wr: at('handL') },
      R: { hip: at('thighR'), knee: at('shinR'), ankle: at('footR'), sh: at('upperR'), el: at('foreR'), wr: at('handR') }
    };
    this.phase = 0;
    this.t = 0;
    this.s = { go: 0, fly: 0, lean: 0, air: 0, hover: 0, crouch: 0, roll: 0, reach: 0, side: 0 };
    this.step = { L: true, R: true };
    this.onStep = null;
    this.bob = 0;
    this.plant = { L: v(), R: v() };
  }

  /** Seen from inside the helmet only the shadow remains. */
  firstPerson(on) {
    this.mesh.layers.set(on ? CASTER : 0);
    if (!on) this.mesh.layers.enable(CASTER);
    this.visor.visible = !on;
  }

  /**
   * m: { speed along the facing direction, side speed, g gravity, grounded, vy, hover, thrust, crouch 0..1, reach 0..1,
   *      ground(dx, dz): height of the ground relative to the body, for a point in the body's own axes }
   */
  update(dt, m) {
    const s = this.s,
      B = this.bones,
      sp = Math.hypot(m.speed, m.side || 0),
      run = clamp(sp / 0.5),
      g = Math.max(0.15, m.g);
    this.t += dt;
    s.go = damp(s.go, m.grounded ? run : 0, 9, dt);
    s.air = damp(s.air, m.grounded || m.hover ? 0 : 1, 7, dt);
    s.hover = damp(s.hover, m.hover ? 1 : 0, 4, dt);
    s.crouch = damp(s.crouch, m.crouch || 0, 11, dt);
    s.reach = damp(s.reach, m.reach || 0, 5, dt);
    const lo = clamp(1 - g / 7.5),
      pace = clamp((sp - 0.5) / 1.4);
    s.fly = damp(s.fly, lo * 0.8 * pace, 5, dt);
    s.lean = damp(s.lean, (0.07 + 0.045 * lo) * m.speed * 0.5 + (m.lean || 0), 5, dt);
    s.side = damp(s.side, (m.side || 0) * 0.05, 5, dt);
    s.roll = damp(s.roll, clamp((m.turn || 0) * -0.05 * sp, -0.14, 0.14), 4, dt);
    // One step lasts longer where gravity is weak, because the body has to come down before the next push.
    const T = mix(0.5, 0.98, lo ** 1.4) * mix(1.25, 0.92, clamp(sp / 3)),
      F = s.fly,
      Ts = T * (1 - F) * mix(1.28, 1, clamp(F * 3)),
      D = Ts / (2 * T);
    if (m.grounded) this.phase = (this.phase + (dt / (2 * T)) * s.go) % 1;
    const half = clamp(Math.abs(m.speed) * Ts * 0.5, 0, 0.4) * Math.sign(m.speed || 1),
      halfS = clamp((m.side || 0) * Ts * 0.5, -0.26, 0.26);
    // Rise and fall: a real parabola in flight, a soft dip on landing.
    const p2 = (this.phase * 2) % 1,
      stance = 1 - F,
      inAir = p2 > stance;
    let bob = 0;
    if (F > 0.02) {
      const h = Math.min(0.2, (g * (F * T) ** 2) / 8);
      if (inAir) {
        const q = (p2 - stance) / F;
        bob = 4 * h * q * (1 - q);
      } else bob = -0.045 * Math.sin((p2 / stance) * Math.PI);
    } else bob = -0.018 * Math.cos(p2 * Math.PI * 2) - 0.012;
    this.bob = bob * s.go * (1 - s.air) * (1 - s.hover);
    const breath = Math.sin(this.t * 1.5),
      idle = (1 - s.go) * (1 - s.air) * (1 - s.hover),
      hang = Math.max(s.air, s.hover),
      drift = Math.sin(this.t * 0.9),
      drift2 = Math.sin(this.t * 0.67 + 1);

    const feet = {};
    let low = 0;
    for (const k of ['L', 'R']) {
      const c = k === 'L' ? 1 : -1,
        ph = (this.phase + (k === 'L' ? 0 : 0.5)) % 1,
        r = this.rest[k];
      let z,
        y,
        pitch,
        x = r.ankle.x + c * 0.004;
      if (ph < D) {
        const q = ph / D;
        z = half * (1 - 2 * q);
        y = 0;
        pitch = q < 0.18 ? mix(-0.22, 0, q / 0.18) : q > 0.68 ? mix(0, 0.52, ease((q - 0.68) / 0.32)) : 0;
        y += q > 0.68 ? 0.052 * ease((q - 0.68) / 0.32) : 0;
        x += halfS * (1 - 2 * q);
      } else {
        const q = (ph - D) / (1 - D),
          e = ease(q);
        z = half * (2 * e - 1) - 0.05 * Math.sin(q * Math.PI) * Math.sign(m.speed || 1);
        y = 0.052 * (1 - q) + (0.1 + 0.07 * lo) * Math.sin(Math.min(1, q * 1.15) * Math.PI) ** 1.2;
        pitch = mix(0.6, -0.22, ease(clamp(q * 1.25)));
        x += halfS * (2 * e - 1);
      }
      if (m.grounded && s.go > 0.3) {
        const down = ph < D;
        if (down && !this.step[k]) this.onStep?.(k, clamp(sp / 2.5));
        this.step[k] = down;
      }
      z = mix(c * 0.03, z, s.go);
      y *= s.go;
      pitch *= s.go;
      x += c * 0.022 * idle;
      const gy = m.ground && m.grounded ? clamp(m.ground(x, z), -0.42, 0.42) : 0,
        tilt =
          m.ground && m.grounded && ph < D
            ? clamp(Math.atan2(m.ground(x, z + 0.12) - m.ground(x, z - 0.1), 0.22), -0.5, 0.5)
            : 0;
      low = Math.min(low, gy + 0.1 * s.go * (ph < D ? 0 : 1));
      // Off the ground the legs hang and trail behind the motion.
      const hz = -0.1 - 0.06 * c * (1 - s.hover) - clamp(m.speed * 0.045, -0.12, 0.16) + drift * 0.018 * c,
        hy2 = 0.1 + (k === 'L' ? 0.05 : 0) + clamp(m.vy * 0.03, -0.05, 0.08) + drift2 * 0.012;
      feet[k] = {
        x: mix(x, r.ankle.x * 0.86, hang),
        y: mix(r.ankle.y + y + gy, r.ankle.y + hy2, hang),
        z: mix(z + r.ankle.z, hz, hang),
        pitch: mix(pitch - tilt, 0.42 + 0.1 * c * drift, hang)
      };
    }
    const sag = 0.028 + 0.03 * s.go * (1 - F) + 0.26 * s.crouch,
      hips = v(
        0,
        B.hips.userData.at.y - sag + this.bob + low * (1 - hang) + breath * 0.002 * idle,
        -0.03 * s.crouch - 0.02 * s.go
      ),
      sway = Math.sin(this.phase * Math.PI * 2);
    const Q = {},
      e = new THREE.Euler(),
      twist = sway * 0.1 * s.go * (1 - F * 0.4),
      lean = s.lean * s.go + s.hover * clamp(m.speed * 0.045, -0.2, 0.28) + 0.2 * s.crouch + 0.05 * s.air + 0.035;
    Q.hips = new THREE.Quaternion().setFromEuler(
      e.set(lean * 0.55, twist, s.roll + s.side * -0.4 + sway * 0.022 * s.go, 'YXZ')
    );
    Q.spine = new THREE.Quaternion().setFromEuler(e.set(lean * 0.85, -twist * 0.2, s.roll * 1.2 + sway * 0.006 * s.go, 'YXZ'));
    Q.chest = new THREE.Quaternion().setFromEuler(
      e.set(lean + breath * 0.006, -twist * 1.0 + (m.look || 0) * 0.35, s.roll * 1.3 - sway * 0.012 * s.go, 'YXZ')
    );
    B.hips.position.copy(hips);
    B.hips.quaternion.copy(Q.hips);
    B.spine.quaternion.copy(Q.hips).invert().multiply(Q.spine);
    B.chest.quaternion.copy(Q.spine).invert().multiply(Q.chest);

    // Legs: put each ankle on its target and let the knee follow.
    const iHip = Q.hips.clone().invert();
    for (const k of ['L', 'R']) {
      const r = this.rest[k],
        f = feet[k],
        hip = v().copy(r.hip).sub(B.hips.userData.at).applyQuaternion(Q.hips).add(hips),
        to = v(f.x, f.y, f.z).sub(hip),
        a = r.hip.distanceTo(r.knee),
        b = r.knee.distanceTo(r.ankle),
        len = clamp(to.length(), 0.35, (a + b) * 0.9985);
      to.normalize();
      const ca = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1),
        pole = v((k === 'L' ? 1 : -1) * (0.1 + 0.14 * s.crouch), 0, 1).applyQuaternion(Q.hips);
      pole.addScaledVector(to, -pole.dot(to)).normalize();
      const d1 = to
          .clone()
          .multiplyScalar(ca)
          .addScaledVector(pole, Math.sqrt(1 - ca * ca)),
        kn = hip.clone().addScaledVector(d1, a),
        d2 = hip.clone().addScaledVector(to, len).sub(kn).normalize();
      const q1 = carry(new THREE.Quaternion(), v().copy(r.knee).sub(r.hip), FWD, d1, pole),
        q2 = carry(new THREE.Quaternion(), v().copy(r.ankle).sub(r.knee), FWD, d2, pole),
        q3 = new THREE.Quaternion().setFromEuler(e.set(f.pitch, 0, 0));
      B['thigh' + k].quaternion.copy(iHip).multiply(q1);
      B['shin' + k].quaternion.copy(q1).invert().multiply(q2);
      B['foot' + k].quaternion.copy(q2).invert().multiply(q3);
      this.plant[k].set(f.x, f.y - r.ankle.y, f.z + 0.05);
    }

    // Arms: a stiff suit holds the elbows bent. They swing against the legs, spread in the air, and rest on the controls in flight.
    for (const k of ['L', 'R']) {
      const c = k === 'L' ? 1 : -1,
        r = this.rest[k],
        swing = -c * Math.sin((this.phase + D * 0.5) * Math.PI * 2 + Math.PI / 2) * s.go * mix(0.42, 0.26, lo),
        reach = k === 'R' ? s.reach : 0;
      let out = mix(0.36, 0.3, s.go) + 0.42 * s.air + 0.06 * F + breath * 0.008 * idle,
        fwd = 0.1 + swing + 0.22 * s.go * lo + 0.1 * s.air + 0.02 * drift * c * idle,
        bend = 0.55 + 0.35 * s.go + 0.32 * lo * s.go + 0.25 * s.air + Math.max(0, swing) * 0.7,
        inn = 0.22;
      out = mix(out, 0.3, s.hover);
      fwd = mix(fwd, 0.22, s.hover);
      bend = mix(bend, 1.3, s.hover);
      fwd = mix(fwd, 1.02, reach);
      bend = mix(bend, 0.42, reach);
      out = mix(out, 0.2, reach);
      inn = mix(inn, 0.1, reach);
      fwd += s.crouch * 0.35;
      const u = v(c * Math.sin(out), -Math.cos(out) * Math.cos(fwd), Math.cos(out) * Math.sin(fwd)),
        n = v(-c * inn, 0.22, 1);
      n.addScaledVector(u, -n.dot(u)).normalize();
      const f = u.clone().multiplyScalar(Math.cos(bend)).addScaledVector(n, Math.sin(bend)),
        n2 = n.clone().addScaledVector(f, -n.dot(f)).normalize();
      const pole0 = v(-c * 0.3, 0.1, 1),
        q1 = carry(new THREE.Quaternion(), v().copy(r.el).sub(r.sh), pole0, u, n),
        q2 = carry(new THREE.Quaternion(), v().copy(r.wr).sub(r.el), pole0, f, n2);
      B['upper' + k].quaternion.copy(q1);
      B['fore' + k].quaternion.copy(q1).invert().multiply(q2);
      B['hand' + k].quaternion.setFromEuler(e.set(-0.1 * s.go, 0, c * 0.08));
    }
  }

  /** Helmet lamps, 0 to 1. */
  lamps(k) {
    this.lampMat.color.setRGB(26 * k, 25 * k, 23 * k);
  }

  /** Where the eyes are, in world space. */
  eyes(out) {
    return out.copy(this.eye).sub(this.bones.chest.userData.at).applyMatrix4(this.bones.chest.matrixWorld);
  }

  dispose() {
    this.mat.dispose();
    this.visor.geometry.dispose();
    this.visorMat.dispose();
    this.lampMat.dispose();
    this.mesh.skeleton.dispose();
    this.object.removeFromParent();
  }
}
