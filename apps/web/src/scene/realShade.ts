import * as THREE from 'three'
import { filming } from '../lib/filming.ts'

/**
 * How Realistic shades everything that is lit. These are changes to three.js's own pieces of shader, so they reach
 * every lit material without touching each. They only count while the moon throws shadows, which is only so in
 * Realistic: at the other levels the shaders come out as they always did.
 *
 * A material can set, before the lamps are added up:
 *   softly   how far light creeps round into the shade, for each color: skin and snow
 *   through  how much light comes through from behind: leaves and grass
 *   mirrored how much it reflects, 0 to 1. Real.tsx draws the reflections
 */
export const REAL = 'NUM_DIR_LIGHT_SHADOWS > 0'
const chunk = THREE.ShaderChunk
const swap = (name: 'lights_lambert_pars_fragment' | 'opaque_fragment' | 'shadowmap_pars_fragment', from: string, to: string) => {
  if (!chunk[name].includes(from)) { if (import.meta.env.DEV && !chunk[name].includes(to)) console.error(`three.js changed ${name}`); return }
  chunk[name] = chunk[name].replace(from, () => to)
}
/** 0 to 1, from Settings, Scene. */
export const creep = { value: 1 }

swap('lights_lambert_pars_fragment', 'varying vec3 vViewPosition;', `varying vec3 vViewPosition;
#if ${REAL}
  vec3 softly = vec3(0.);
  float through = 0., mirrored = 0.;
#endif`)
swap('lights_lambert_pars_fragment', 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;', `float facing = dot( geometryNormal, directLight.direction );
	#if ${REAL}
		vec3 dotNL = saturate( ( facing + softly ) / ( 1. + softly ) );
		// Leaves glow when the light is behind them, most when you look towards it
		if ( through > 0. ) dotNL += through * saturate( -facing * .7 + .3 ) * ( .25 + pow( saturate( -dot( geometryViewDir, directLight.direction ) ), 4. ) );
	#else
		float dotNL = saturate( facing );
	#endif
	vec3 irradiance = dotNL * directLight.color;`)

/**
 * How much a thing mirrors travels in the alpha of the picture, above 1. See-through things in front dim it as they
 * should, and the little that glows add to it is far too small to count.
 */
export const MIRROR_ALPHA = 64
swap('opaque_fragment', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `gl_FragColor = vec4( outgoingLight, diffuseColor.a );
#if defined( LAMBERT ) && defined( OPAQUE )
  #if ${REAL}
    gl_FragColor.a += ${MIRROR_ALPHA}. * saturate( mirrored );
  #endif
#endif`)

/** Metres across the shadow map, and from its front to its back, at its usual width. Wider ones say so in `radius`, see aimMoon. */
export const MAP_WIDE = 72
export const MAP_DEEP = 219
const [LOOK, TAPS] = filming.on ? [0, 5] : [4, 12]
/** The piece of three.js that softens an edge by the same little everywhere. */
function edges() {
  const all = chunk.shadowmap_pars_fragment
  const from = all.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;', all.indexOf('float getShadow( sampler2DShadow'))
  const end = ') * 0.2;'
  return all.slice(from, all.indexOf(end, from) + end.length)
}
/**
 * Shadows are sharp where something touches the ground and soft far from it. First a few looks at three heights find out
 * how far above the thing in the way is, then the edge is spread that wide.
 */
swap('shadowmap_pars_fragment', edges(), `
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				float metre = shadowRadius / ${MAP_WIDE}., tall = shadowRadius / ${MAP_DEEP}.;
				// Follows the slope of the surface, or a wide edge would find the ground itself in the way
				vec3 dx = dFdx( shadowCoord.xyz ), dy = dFdy( shadowCoord.xyz );
				float det = dx.x * dy.y - dx.y * dy.x;
				vec2 lean = abs( det ) < 1e-12 ? vec2( 0. ) : vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det;
				lean = clamp( lean, vec2( -3. * tall / metre ), vec2( 3. * tall / metre ) );
				float high = 0.;
				#if ${LOOK} > 0
					float found = 0.;
					for ( int i = 0; i < ${Math.max(1, LOOK)}; i ++ ) {
						vec2 o = vogelDiskSample( i, ${Math.max(1, LOOK)}, phi ) * metre;
						float z = shadowCoord.z + dot( lean, o * .5 );
						vec3 gone = 1. - vec3( texture( shadowMap, vec3( shadowCoord.xy + o * .18, z - .8 * tall ) ), texture( shadowMap, vec3( shadowCoord.xy + o * .3, z - 3. * tall ) ), texture( shadowMap, vec3( shadowCoord.xy + o * .5, z - 9. * tall ) ) );
						high += gone.x * .8 + gone.y * 2.2 + gone.z * 9.;
						found += max( gone.x, max( gone.y, gone.z ) );
					}
					high /= max( found, 1. );
				#endif
				float wide = clamp( .03 + high * .045, .035, .6 ) * metre;
				shadow = 0.;
				for ( int i = 0; i < ${TAPS}; i ++ ) {
					vec2 o = vogelDiskSample( i, ${TAPS}, phi ) * wide;
					shadow += texture( shadowMap, vec3( shadowCoord.xy + o, shadowCoord.z + dot( lean, o ) - length( o ) / metre * .12 * tall ) );
				}
				shadow /= ${TAPS}.;`)

/** Steel and tin, by their colors: they reflect a little in Realistic. */
const METAL = new Set(['#8b96a8', '#9aa6b2', '#c9d2da', '#c8ccd4', '#8b939c', '#c9d0d6', '#d5dae2'])
/** What something is made of goes in the fourth number of its color, which nothing else uses. */
export const STUFF = { plain: 1, skin: 0.6, metal: 0.3 }
export const stuffOf = (color: string) => (METAL.has(color) ? STUFF.metal : STUFF.plain)
/** For materials whose corners carry that number. */
export const STUFF_LOOK = `
#if ${REAL}
  if (vColor.a < .45) mirrored = .4;
  else if (vColor.a < .8) softly = vec3(.42, .16, .1) * creep;
#endif`

/** Smooth light over neighbours that meet at less than `sharp` degrees, while real edges stay edges. Works on shapes without an index too. */
export function shadeSmooth(g: THREE.BufferGeometry, sharp = 60): THREE.BufferGeometry {
  const p = g.attributes.position
  const n = g.index ? g.index.count : p.count
  const at = (i: number) => (g.index ? g.index.getX(i) : i)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const faces: THREE.Vector3[] = []
  const round = new Map<string, number[]>()
  const key = (i: number) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)); c.fromBufferAttribute(p, at(i + 2))
    faces.push(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)))
    for (let k = 0; k < 3; k++) { const at3 = key(at(i + k)); const l = round.get(at3); if (l) l.push(i / 3); else round.set(at3, [i / 3]) }
  }
  const units = faces.map((f) => f.clone().normalize())
  const min = Math.cos((sharp * Math.PI) / 180)
  const nor = new Float32Array(p.count * 3)
  for (let i = 0; i < n; i++) {
    const own = Math.floor(i / 3)
    a.set(0, 0, 0)
    for (const f of round.get(key(at(i)))!) if (units[f].dot(units[own]) >= min) a.add(faces[f])
    a.normalize().toArray(nor, at(i) * 3)
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return g
}
