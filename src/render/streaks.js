// Dust grains rushing past the ship: the only thing that shows speed when everything else is far away.
import * as THREE from 'three';

export class Streaks {
  constructor(count = 420, box = 260) {
    const pos = new Float32Array(count * 6),
      end = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = Math.random(),
        y = Math.random(),
        z = Math.random();
      for (let k = 0; k < 2; k++) {
        const j = i * 6 + k * 3;
        pos[j] = x;
        pos[j + 1] = y;
        pos[j + 2] = z;
        end[i * 2 + k] = k;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.u = {
      uMove: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 0, 1) },
      uLen: { value: 1 },
      uBox: { value: box },
      uGain: { value: 0 },
      uCam: { value: new THREE.Vector3() }
    };
    this.object = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        transparent: true,
        vertexShader: `attribute float end; uniform vec3 uMove, uDir, uCam; uniform float uLen, uBox; varying float vA;
        void main() { vec3 p = (fract(position - uMove) - 0.5) * uBox; float d = length(p); vA = (1.0 - end) * smoothstep(uBox * 0.5, uBox * 0.2, d) * smoothstep(5.0, 24.0, length(cross(p, uDir)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p + uCam + uDir * uLen * end, 1.0); }`,
        fragmentShader:
          'uniform float uGain; varying float vA; void main() { gl_FragColor = vec4(vec3(0.72, 0.80, 0.92) * vA * uGain, 1.0); }'
      })
    );
    this.object.frustumCulled = false;
    this.object.visible = false;
  }

  /** dir: direction of travel. speed in metres a second, gain 0..1. */
  update(dt, dir, speed, gain, cam) {
    this.object.visible = gain > 0.004;
    if (!this.object.visible) return;
    const b = this.u.uBox.value;
    this.u.uMove.value.addScaledVector(dir, Math.min(speed * dt, b * 0.4) / b);
    const m = this.u.uMove.value;
    m.set(m.x % 1, m.y % 1, m.z % 1);
    this.u.uDir.value.copy(dir);
    this.u.uLen.value = Math.min(46, speed * 0.028);
    this.u.uGain.value = gain;
    this.u.uCam.value.copy(cam);
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
