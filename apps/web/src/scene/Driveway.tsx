import { hill } from '@winter-fest/shared'
import { useMemo } from 'react'
import * as THREE from 'three'

const ROAD: [number, number][] = [[57, 37], [72, 37], [86, 35], [100, 29], [112, 20], [116, 9], [112, 0], [105, -8], [111, -18], [126, -24], [141, -18], [148, -7], [146, 7], [138, 18], [144, 28], [158, 34]]
function Ribbon({ points, width, color, lift = 0.12 }: { points: [number, number][]; width: number; color: string; lift?: number }) {
  const geometry = useMemo(() => {
    const vertices: number[] = []
    const indices: number[] = []
    points.forEach(([x, z], i) => {
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(points.length - 1, i + 1)]
      const dx = after[0] - before[0]
      const dz = after[1] - before[1]
      const len = Math.hypot(dx, dz) || 1
      const nx = -dz / len * width / 2
      const nz = dx / len * width / 2
      for (const sign of [-1, 1]) vertices.push(x + nx * sign, hill(x + nx * sign, z + nz * sign) + lift, z + nz * sign)
      if (i < points.length - 1) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }, [points, width, lift])
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial color={color} roughness={0.94} side={THREE.DoubleSide} /></mesh>
}
function Lot({ x, z, w, d, slots }: { x: number; z: number; w: number; d: number; slots: number }) {
  const y = hill(x, z) + 0.18
  return <group position={[x, y, z]}>
    <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color="#69716c" roughness={0.92} /></mesh>
    {Array.from({ length: slots + 1 }, (_, i) => <mesh key={i} position={[-w / 2 + 0.5 + i * (w - 1) / slots, 0.025, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[0.09, d * 0.82]} /><meshBasicMaterial color="#eef0e4" /></mesh>)}
  </group>
}
function Shed({ x, z, turn = 0 }: { x: number; z: number; turn?: number }) {
  const y = hill(x, z)
  return <group position={[x, y, z]} rotation-y={turn}>
    {[[-1.3, 0, -1], [1.3, 0, -1], [-1.3, 0, 1], [1.3, 0, 1]].map(([px, , pz], i) => <mesh key={i} position={[px, 1.15, pz]}><boxGeometry args={[0.12, 2.3, 0.12]} /><meshStandardMaterial color="#d4dce0" metalness={0.45} roughness={0.42} /></mesh>)}
    <mesh position={[0, 2.35, 0]}><boxGeometry args={[3.1, 0.2, 2.7]} /><meshStandardMaterial color="#426b7b" metalness={0.25} roughness={0.48} /></mesh>
    <mesh position={[0, 0.9, -1.3]}><boxGeometry args={[2.7, 0.12, 0.12]} /><meshStandardMaterial color="#d4dce0" metalness={0.45} /></mesh>
  </group>
}
function Cabin({ x, z, name, color, w = 7, d = 6 }: { x: number; z: number; name: string; color: string; w?: number; d?: number }) {
  const y = hill(x, z)
  return <group position={[x, y, z]}>
    <mesh position={[0, 1.7, 0]}><boxGeometry args={[w, 3.4, d]} /><meshStandardMaterial color={color} roughness={0.76} /></mesh>
    <mesh position={[0, 3.55, 0]}><boxGeometry args={[w + 0.5, 0.3, d + 0.5]} /><meshStandardMaterial color="#34484c" roughness={0.72} /></mesh>
    <mesh position={[0, 1.8, d / 2 + 0.03]}><boxGeometry args={[w * 0.58, 1.35, 0.08]} /><meshStandardMaterial color="#8bc7d1" transparent opacity={0.68} metalness={0.2} roughness={0.24} /></mesh>
    <group position={[0, 4.15, d / 2 + 0.1]}><mesh><boxGeometry args={[w * 0.8, 0.55, 0.1]} /><meshStandardMaterial color="#193039" /></mesh><mesh position={[0, 0, 0.07]}><planeGeometry args={[w * 0.72, 0.39]} /><meshBasicMaterial color="#e9f1eb" /></mesh></group>
  </group>
}

/** The drive-in extension: dealer and parking, a winding climb, two view shelters and the Aizawl Peak lookout. */
export function Driveway() {
  const station = [147, 30] as const
  const y = hill(...station)
  return <group name="Aizawl Peak drive-in">
    <Ribbon points={ROAD} width={5.4} color="#555b5b" />
    <Lot x={72} z={23} w={15} d={25} slots={5} />
    <Cabin x={72} z={39} name="Car Dealer" color="#806e61" w={14} d={7} />
    <Shed x={96} z={31} turn={0.9} />
    <Shed x={129} z={-21} turn={-0.5} />
    <Lot x={148} z={19} w={14} d={10} slots={4} />
    <Cabin x={139} z={28} name="Cafe" color="#947b64" w={7} d={6} />
    <group position={[station[0], y + 0.45, station[1] + 4]}>
      <mesh position={[4.5, 0, 0]} rotation-y={-0.35}><boxGeometry args={[11, 0.22, 4.2]} /><meshPhysicalMaterial color="#8de5f1" transparent opacity={0.66} roughness={0.18} metalness={0.08} /></mesh>
      {[0, 9].map((x) => <group key={x} position={[x, 0, 0]}>
        {[-1, 1].map((side) => <mesh key={side} position={[0, 0.8, side * 2.1]}><boxGeometry args={[0.12, 1.6, 0.12]} /><meshStandardMaterial color="#d9e7e9" metalness={0.65} roughness={0.32} /></mesh>)}
        <mesh position={[0, 1.4, 0]}><boxGeometry args={[0.12, 0.12, 4.2]} /><meshStandardMaterial color="#d9e7e9" metalness={0.65} roughness={0.32} /></mesh>
      </group>)}
      {[0, 3, 6, 9].map((x) => <mesh key={x} position={[x, -1.25, 0]}><boxGeometry args={[0.16, 2.5, 0.16]} /><meshStandardMaterial color="#8da6aa" metalness={0.35} roughness={0.5} /></mesh>)}
    </group>
    <mesh position={[station[0] + 4.5, y + 1.1, station[1] + 4]}><boxGeometry args={[11, 0.08, 0.08]} /><meshStandardMaterial color="#e3f2f2" metalness={0.65} /></mesh>
  </group>
}
