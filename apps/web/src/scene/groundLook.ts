import * as THREE from 'three'
import { WATER } from '@winter-fest/shared'
import { REAL, creep } from './realShade.ts'
import { noiseTex } from './Sky.tsx'

/**
 * The ground in Realistic (Rin, 2026-12-28: bumps, so that some parts reflect, most of all on the hill). Bumps are only
 * in the light. Here and there water stands in the hollows, small and with a dry rim, so that it never looks like rain:
 * Rin had the wet floor of 2026-12-24 taken out.
 */
export const bumps = { value: 1 }
/** The height of the bumps from 0 to 1, for a place in metres. Real.tsx uses the same one. */
export const ROUGH = 'float rough(vec2 p) { return .5 * texture2D(tNoise, p * .055).r + .32 * texture2D(tNoise, p * .19 + .3).r + .18 * texture2D(tNoise, p * .61 + .7).r; }\n'
const BUMPY = (much: number, pools: number) => `
#if ${REAL}
if (bumps > 0.) {
  vec2 p = vGround.xz;
  float away = length(vViewPosition), e = .05 + away * .004;
  float h = rough(p), hx = rough(p + vec2(e, 0.)), hz = rough(p + vec2(0., e));
  vec3 up = normalize((vec4(normal, 0.) * viewMatrix).xyz);
  // Water only stands where it is nearly level, in a few places above the river, and in their deepest hollows
  float place = smoothstep(${(1 - pools).toFixed(3)}, 1., texture2D(tNoise, p * .0125 + .15).r) * smoothstep(${(WATER + 0.1).toFixed(2)}, ${(WATER + 0.5).toFixed(2)}, vGround.y);
  float pool = smoothstep(0., .05, mix(.2, .47, place) - h) * place * smoothstep(.93, .975, up.y) * bumps;
  float damp = smoothstep(-.09, .03, mix(.2, .47, place) - h) * place * smoothstep(.9, .96, up.y) * bumps;
  vec3 slope = vec3(hx - h, 0., hz - h) / e * ${much.toFixed(3)} * bumps * (1. - pool) / (1. + away * .06);
  normal = normalize(normal - (viewMatrix * vec4(slope - up * dot(slope, up), 0.)).xyz);
  diffuseColor.rgb *= mix(1., 1. + (h - .5) * ${(0.12 + much * 0.14).toFixed(3)}, bumps) * (1. - .38 * damp) * (1. - .3 * pool);
  mirrored = max(mirrored, pool * .95 + damp * .06);
}
#endif`

/** Adds the bumps to a lit material. `much` is how high they are, `pools` how much of the ground may have water. */
export function bumpy(s: THREE.WebGLProgramParametersWithUniforms, much: number, pools: number) {
  s.uniforms.tNoise ??= { value: noiseTex() }
  s.uniforms.bumps = bumps
  s.uniforms.creep = creep
  s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vGround;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.)).xyz;')
  if (!s.fragmentShader.includes('uniform sampler2D tNoise')) s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D tNoise;\nvoid main() {')
  s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vGround;\nuniform float bumps;\n${ROUGH}void main() {`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${BUMPY(much, pools)}`)
}
const flats = new Map<string, THREE.MeshLambertMaterial>()
/** Flat ground of one color: snow, turf and paths of the fest and the park. */
export function groundMat(color: string, much = 0.16, pools = 0.14) {
  const k = `${color}|${much}|${pools}`
  let m = flats.get(k)
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color })
    m.onBeforeCompile = (s) => bumpy(s, much, pools)
    m.customProgramCacheKey = () => `ground${much}|${pools}`
    flats.set(k, m)
  }
  return m
}
