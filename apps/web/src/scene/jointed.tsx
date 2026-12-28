import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Baked, cast, jointMat, useFine, useLite } from './prims.tsx'

/**
 * Figures whose parts move, drawn in one go. Each corner of the mesh knows the joint it hangs on, and the
 * graphics card puts it there, so a cat with 24 moving parts is one draw call and not 51.
 */
const HERE = new THREE.Matrix4()
/** `middle` and `reach` are a ball round every place the figure can get to, in the space the mesh is in. */
export type Reach = { middle: [number, number, number]; reach: number }

export function jointed(geo: THREE.BufferGeometry, { middle, reach }: Reach) {
  const m = new THREE.SkinnedMesh(geo, jointMat)
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(...middle), reach)
  // three.js would follow every corner on the processor. Whatever can be tapped has a plain box for it
  m.raycast = () => {}
  return m
}
/** The shapes are in the space of their joint already. */
export function setJoints(m: THREE.SkinnedMesh, joints: THREE.Object3D[]) {
  const skeleton = new THREE.Skeleton(joints as THREE.Bone[], joints.map(() => HERE))
  m.bind(skeleton, HERE)
  return skeleton
}

export function useJointed(geo: THREE.BufferGeometry | null, joints: () => (THREE.Object3D | null)[], { middle: [x, y, z], reach }: Reach) {
  const mesh = useMemo(() => geo && jointed(geo, { middle: [x, y, z], reach }), [geo, x, y, z, reach])
  useLayoutEffect(() => {
    if (!mesh) return
    const skeleton = setJoints(mesh, joints() as THREE.Object3D[])
    return () => skeleton.dispose()
  }, [mesh])
  return mesh
}

/** Marks every corner as hanging on this joint. */
export function hangOn(g: THREE.BufferGeometry, joint: number) {
  const n = g.attributes.position.count
  const at = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) at[i * 4] = joint
  g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4))
  return g
}

/**
 * Like <Bake>, for a figure whose groups go on moving: draws every primitive inside as one mesh, each held by
 * the group right around it. A group in here can move, turn and grow, but not be hidden: what comes and goes
 * belongs outside, or in a <Live>.
 */
export function Jointed({ k: name, children, ...reach }: Reach & { k: string; children: React.ReactNode }) {
  const lite = useLite()
  const fine = useFine()
  const k = lite ? `${name}~` : fine ? `${name}+` : name
  const root = useRef<THREE.Group>(null!)
  const [done, setDone] = useState<{ k: string; geo: THREE.BufferGeometry; joints: THREE.Object3D[] } | null>(null)
  const ready = done?.k === k
  useLayoutEffect(() => {
    if (ready) return
    const joints: THREE.Object3D[] = []
    const parts: THREE.BufferGeometry[] = []
    const visit = (o: THREE.Object3D) => {
      if (o !== root.current && o.userData.live) return
      if (o instanceof THREE.Mesh && 'c' in o.userData) {
        const up = o.parent!
        let j = joints.indexOf(up)
        if (j < 0) j = joints.push(up) - 1
        o.updateMatrix()
        parts.push(hangOn(cast(o, o.matrix, lite, fine), j))
      }
      o.children.forEach(visit)
    }
    visit(root.current)
    const geo = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    setDone({ k, geo, joints })
  }, [k, ready, lite, fine])
  useEffect(() => () => done?.geo.dispose(), [done])
  const mesh = useJointed(ready ? done.geo : null, () => done!.joints, reach)
  return (
    <group ref={root} userData={{ live: true }}>
      {mesh && <primitive object={mesh} dispose={null} />}
      <Baked.Provider value={ready}>{children}</Baked.Provider>
    </group>
  )
}
