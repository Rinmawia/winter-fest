import { useFrame } from '@react-three/fiber'
import { Anim, PhoneBit, WATER, hill, tallOf } from '@winter-fest/shared'
import { useEffect, useMemo, useRef } from 'react'
import { inEyes } from '../lib/firstPerson.ts'
import * as THREE from 'three'
import { type Ent, cam, ents, me } from '../lib/runtime.ts'
import { sky } from '../lib/sky.ts'
import { get } from '../lib/store.ts'
import { valley } from '../lib/wild.ts'
import { sizeOf } from './body.ts'
import { glowDot } from './prims.tsx'

/**
 * The phone's flash as a torch down at the riverside (Rin, 2026-12-28): by night it lights the way in front of whoever
 * has it on, whatever else is in their hand, for as long as it is on. One real lamp does it, which is always there, as
 * a lamp that comes and goes would have every material made again. It is your own torch, or else the nearest one. All
 * others show as a beam and a pool of light on the ground.
 */
const SEEN = 10
const FAR = 45
/** How it is held: so high, a little ahead, and pointing slightly down. */
const HELD = { up: 1.35, ahead: 0.5, down: 0.17 }
/** Where the pool of light lies, in metres ahead. */
const POOL = 4.6

const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const poolMat = new THREE.MeshBasicMaterial({ map: glowDot, color: '#cfe0ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })
/** One metre long along +z here, and stretched. */
const cone = new THREE.CylinderGeometry(0.42, 0.02, 1, 18, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2)
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { k: { value: 0 } },
  vertexShader: 'varying float v; varying vec3 n, e; void main() { v = position.z; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalMatrix * mat3(instanceMatrix) * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
  // Soft at its sides, used up with the distance, and gone where it would shine over your own eyes
  fragmentShader: 'uniform float k; varying float v; varying vec3 n, e; void main() { float side = abs(dot(normalize(n), normalize(e))); float f = 1. - v; gl_FragColor = vec4(.82, .9, 1., k * f * f * side * side * smoothstep(0., .04, v) * smoothstep(1.5, 7., length(e))); }',
})
const o = new THREE.Object3D()
const at = new THREE.Vector3()
const way = new THREE.Vector3()

/** The ground, or the water over it. */
const top = (x: number, z: number) => Math.max(hill(x, z), WATER)
const shines = (e: Ent) => (e.pose.phone & PhoneBit.light) !== 0 && !e.pose.under && e.anim !== Anim.swim && e.anim !== Anim.sleep && e.anim !== Anim.doze
/** Where somebody's torch is, and which way it points. */
function aim(e: Ent) {
  const look = get().players[e.id]?.look
  const k = look ? sizeOf(tallOf(look)) : 1
  const [s, c] = [Math.sin(e.ry), Math.cos(e.ry)]
  const low = e.anim === Anim.sit || e.anim === Anim.seat || e.anim === Anim.paddle ? 0.6 : 0
  at.set(e.pos.x + s * HELD.ahead * k, e.pos.y + (HELD.up - low) * k, e.pos.z + c * HELD.ahead * k)
  way.set(s, -HELD.down, c).normalize()
}

export function Torch() {
  const lamp = useRef<THREE.SpotLight>(null!)
  const { beams, pools } = useMemo(() => {
    const beams = new THREE.InstancedMesh(cone, beamMat, SEEN)
    const pools = new THREE.InstancedMesh(flat, poolMat, SEEN)
    for (const m of [beams, pools]) { m.frustumCulled = false; m.count = 0; m.visible = false; m.raycast = () => {} }
    beams.renderOrder = 5
    return { beams, pools }
  }, [])
  useEffect(() => () => { beams.dispose(); pools.dispose() }, [beams, pools])
  useFrame(({ camera }) => {
    const l = lamp.current
    const eye = camera.position
    const night = valley(eye) * smooth(sky.dark)
    l.intensity = 0
    beams.count = pools.count = 0
    if (night > 0.01) {
      const own = shines(me)
      const others = [...ents.values()].filter((e) => shines(e) && e.pos.distanceTo(eye) < FAR).sort((a, b) => a.pos.distanceToSquared(eye) - b.pos.distanceToSquared(eye))
      const eyes = inEyes() && own
      const filming = eyes || (cam.photo && get().light)
      const real = filming ? null : own ? me : others[0]
      if (filming) {
        // With the camera out it is the flash beside the lens, and close to a face it takes little
        camera.getWorldDirection(way)
        at.copy(eye)
        // In first person it is in the hand, a little lower
        if (eyes) at.y -= 0.35
        l.intensity = (cam.selfie ? 5 : 130) * night
      } else if (real) {
        aim(real)
        l.intensity = 130 * night
      }
      l.position.copy(at)
      l.target.position.copy(at).add(way)
      l.target.updateMatrixWorld()
      const all = own && !cam.photo && !eyes ? [me, ...others] : others
      for (const e of all.slice(0, SEEN)) {
        aim(e)
        o.position.copy(at)
        // Level and slim enough to stay clear of the ground, which would cut it off with a hard edge
        o.scale.set(3, 3, 6.5)
        way.y = 0
        o.up.set(0, 1, 0)
        o.lookAt(at.add(way))
        o.updateMatrix()
        beams.setMatrixAt(beams.count++, o.matrix)
        if (e === real) continue
        // Lies along the slope there, or the ground would cut it off
        const [sx, cz] = [Math.sin(e.ry), Math.cos(e.ry)]
        const [x, z] = [e.pos.x + sx * POOL, e.pos.z + cz * POOL]
        const [near, far] = [top(x - sx * 2, z - cz * 2), top(x + sx * 2, z + cz * 2)]
        const [one, two] = [top(x - cz * 1.4, z + sx * 1.4), top(x + cz * 1.4, z - sx * 1.4)]
        way.set(sx * 4, far - near, cz * 4)
        o.up.set(cz * 2.8, two - one, -sx * 2.8)
        o.up.crossVectors(way, o.up).normalize()
        o.position.set(x, Math.max(top(x, z), (near + far) / 2, (one + two) / 2) + 0.08, z)
        o.lookAt(at.copy(o.position).add(way))
        o.scale.set(4.4, 1, 6.6)
        o.updateMatrix()
        pools.setMatrixAt(pools.count++, o.matrix)
      }
      beamMat.uniforms.k.value = 0.34 * night
      poolMat.opacity = 0.4 * night
    }
    for (const m of [beams, pools]) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true }
  })
  return (
    <>
      <spotLight ref={lamp} color="#f3f1ff" intensity={0} distance={42} decay={1.15} angle={0.64} penumbra={0.85} />
      <primitive object={beams} />
      <primitive object={pools} />
    </>
  )
}
/** From dusk on. */
const smooth = (dark: number) => THREE.MathUtils.smoothstep(dark, 0.25, 0.8)
