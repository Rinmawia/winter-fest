import * as THREE from 'three'
import { Kit } from './kit.ts'

/** What the camps and the coffee tables share: shapes that are made once, the kettle, and steam. */
const kept = new Map<string, THREE.BufferGeometry>()
export const once = (key: string, make: (kit: Kit) => void) => {
  let g = kept.get(key)
  if (!g) { const kit = new Kit(); make(kit); kept.set(key, (g = kit.done())) }
  return g
}
/** The kettle by itself, its bottom 18 cm up. */
export function kettleBody(kit: Kit) {
  const [c, dark, metal] = ['#2f7f86', '#2f3a46', '#9aa6b2']
  kit.put('cyl', [0.3, 0.16, 0.3], [0, 0.26, 0], c)
  kit.put('ball', [0.3, 0.17, 0.3], [0, 0.34, 0], c)
  kit.put('dot', [0.06, 0.06, 0.06], [0, 0.44, 0], dark)
  kit.bar([0.12, 0.27, 0], [0.26, 0.4, 0], 0.045, c, 0, true)
  for (const k of [-1, 1]) kit.bar([k * 0.13, 0.34, 0], [k * 0.1, 0.53, 0], 0.016, metal, 0, true)
  kit.bar([-0.1, 0.53, 0], [0.1, 0.53, 0], 0.035, dark, 0, true)
}
/** Seconds, for everything that flickers. Camps keeps it. */
export const time = { value: 0 }
export const SPARKS = 9
export const sparkShape = (() => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3))
  g.setAttribute('i', new THREE.Float32BufferAttribute(Array.from({ length: SPARKS }, (_, i) => i), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2)
  return g
})()
/** Soft puffs from the spout while the tea or the coffee is hot. */
export const steamMat = new THREE.ShaderMaterial({
  uniforms: { t: time }, transparent: true, depthWrite: false,
  vertexShader: `uniform float t; attribute float i; varying float k;
    void main() {
      float u = fract(t * .28 + i / ${SPARKS}.); k = u;
      vec4 p = modelViewMatrix * vec4(.27 + sin(i * 2.4 + t) * .05 * u + .12 * u, .42 + u * .75, cos(i * 1.9 + t) * .06 * u, 1.);
      gl_Position = projectionMatrix * p; gl_PointSize = clamp((60. + 160. * u) / -p.z, 1., 60.);
    }`,
  fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(vec3(.93), .3 * (1. - k) * smoothstep(0., .12, k) * smoothstep(.5, .1, length(gl_PointCoord - .5))); }',
})
