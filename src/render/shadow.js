// Moving shadows near the player: two square depth maps seen from the Sun, a sharp one close by and a wide one around it.
// Anything on layer 2 casts. Terrain is left out because its own shadows are baked.
import * as THREE from 'three';

export const CASTER = 2;

export const SHADOW_GLSL = /* glsl */ `
uniform highp sampler2DShadow tSh0, tSh1; uniform mat4 uShM0, uShM1; uniform vec4 uShK;
float shEdge(vec3 p) { vec2 e = abs(p.xy - 0.5); return p.z > 0.0 && p.z < 1.0 ? 1.0 - smoothstep(0.44, 0.495, max(e.x, e.y)) : 0.0; }
float shTap(highp sampler2DShadow t, vec3 p, float px) {
  float s = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(t, vec3(p.xy + vec2(float(i), float(j)) * px * 1.25, p.z)); return s / 9.0;
}
/** Sunlight that gets past nearby objects. n is the surface normal. */
float objectShadow(vec3 wp, vec3 n) {
  if (uShK.z < 0.5) return 1.0;
  vec3 a = (uShM0 * vec4(wp + n * uShK.x * 1.6, 1.0)).xyz; float ea = shEdge(a), s = 1.0;
  if (ea < 1.0) { vec3 b = (uShM1 * vec4(wp + n * uShK.y * 1.8, 1.0)).xyz; float eb = shEdge(b); if (eb > 0.0) s = mix(1.0, shTap(tSh1, b, uShK.w), eb); }
  if (ea > 0.0) s = mix(s, shTap(tSh0, a, uShK.w), ea);
  return s;
}`;

export class Shadows {
  constructor(renderer, { size = 2048, spans = [18, 150], depth = 260 } = {}) {
    this.renderer = renderer;
    this.size = size;
    this.spans = spans;
    this.depth = depth;
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.maps = spans.map((span) => {
      const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(size, size, {
        depthTexture: d,
        format: THREE.RedFormat,
        type: THREE.UnsignedByteType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false
      });
      const cam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 1, depth);
      cam.layers.set(CASTER);
      return { rt, cam, span, bias, m: new THREE.Matrix4(), at: new THREE.Vector3(1e9, 0, 0), age: 99 };
    });
    this.mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.mat.polygonOffset = true;
    this.mat.polygonOffsetFactor = 1.5;
    this.mat.polygonOffsetUnits = 2;
    this.u = {
      tSh0: { value: this.maps[0].rt.depthTexture },
      tSh1: { value: this.maps[1].rt.depthTexture },
      uShM0: { value: this.maps[0].m },
      uShM1: { value: this.maps[1].m },
      uShK: { value: new THREE.Vector4(spans[0] / size, spans[1] / size, 1, 1 / size) }
    };
    this._q = new THREE.Vector3();
    this._r = new THREE.Vector3();
    this._u = new THREE.Vector3();
  }

  /** focus: what the shadows should be sharpest around. sun: unit vector towards the Sun. */
  update(scene, focus, sun) {
    const r = this.renderer,
      keep = scene.overrideMaterial,
      env = scene.environment,
      bg = scene.background;
    let set = false;
    this.maps.forEach((c, i) => {
      // The wide map changes slowly, so it is redrawn every third frame.
      if (i && ++c.age < 3 && c.at.distanceToSquared(focus) < 4) return;
      c.age = 0;
      c.at.copy(focus);
      if (!set) {
        scene.overrideMaterial = this.mat;
        scene.environment = null;
        scene.background = null;
        r.setClearColor(0x000000, 1);
        set = true;
      }
      const u = this._u.set(0, 1, 0);
      if (Math.abs(sun.y) > 0.98) u.set(0, 0, 1);
      const right = this._r.crossVectors(u, sun).normalize(),
        up = u.crossVectors(sun, right),
        px = c.span / this.size,
        q = this._q;
      // Move in whole texels so that edges do not crawl.
      const a = Math.round(focus.dot(right) / px) * px,
        b = Math.round(focus.dot(up) / px) * px,
        d = focus.dot(sun);
      q.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(sun, d);
      c.cam.up.copy(up);
      c.cam.position.copy(q).addScaledVector(sun, this.depth * 0.5);
      c.cam.lookAt(q);
      c.cam.updateMatrixWorld();
      r.setRenderTarget(c.rt);
      r.clear(true, true, false);
      r.render(scene, c.cam);
      c.m.copy(c.bias).multiply(c.cam.projectionMatrix).multiply(c.cam.matrixWorldInverse);
    });
    if (set) {
      scene.overrideMaterial = keep;
      scene.environment = env;
      scene.background = bg;
      r.setRenderTarget(null);
    }
  }

  /** Redraw both maps next time, after a jump. */
  reset() {
    for (const c of this.maps) {
      c.age = 99;
      c.at.set(1e9, 0, 0);
    }
  }
  dispose() {
    for (const c of this.maps) {
      c.rt.depthTexture.dispose();
      c.rt.dispose();
    }
    this.mat.dispose();
  }
}

/** Mark a tree of objects as casting moving shadows. */
export function casts(root) {
  root.traverse((o) => {
    if (o.isMesh) o.layers.enable(CASTER);
  });
  return root;
}
