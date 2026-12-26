import { Ball, Box, Cyl } from './prims.tsx'

/** The Bluetooth speaker itself, 0.62 m wide and standing on y 0: planted on the ground, or small in the hand. */
export function SpeakerBody() {
  return (
    <>
      {/* A rounded barrel lying on its side, with rubber feet */}
      <Cyl s={[0.34, 0.5, 0.34]} at={[0, 0.2, 0]} rotation-z={Math.PI / 2} c="#1c2b3a" />
      <Box s={[0.46, 0.27, 0.05]} at={[0, 0.2, 0.15]} c="#26394c" />
      {[-1, 1].map((k) => <group key={k}>
        <Cyl s={[0.36, 0.05, 0.36]} at={[k * 0.265, 0.2, 0]} rotation-z={Math.PI / 2} c="#ff7a3d" />
        <Cyl s={[0.26, 0.02, 0.26]} at={[k * 0.297, 0.2, 0]} rotation-z={Math.PI / 2} c="#101820" />
        <Ball s={[0.05, 0.12, 0.12]} at={[k * 0.3, 0.2, 0]} c="#8fa3b5" />
        <Cyl s={[0.21, 0.02, 0.21]} at={[k * 0.115, 0.2, 0.18]} rotation-x={Math.PI / 2} c="#0d141b" />
        <Ball s={[0.13, 0.13, 0.05]} at={[k * 0.115, 0.2, 0.185]} c="#5c7084" />
        <Box s={[0.06, 0.05, 0.22]} at={[k * 0.16, 0.025, 0]} c="#0d141b" />
        <Box s={[0.03, 0.12, 0.04]} at={[k * 0.2, 0.41, 0]} c="#ff7a3d" />
      </group>)}
      <Box s={[0.43, 0.035, 0.05]} at={[0, 0.47, 0]} c="#ff7a3d" />
      <Box s={[0.14, 0.02, 0.06]} at={[0, 0.372, 0.03]} c="#5fe9ff" glow={0.7} />
    </>
  )
}

/** The projector itself, 0.5 m wide on three short legs, standing on y 0. Its lens looks along +z, tipped up. */
export function ProjectorBody() {
  return (
    <>
      {[[-0.18, 0.14], [0.18, 0.14], [0, -0.15]].map(([x, z], i) => <Cyl key={i} s={[0.05, 0.12, 0.05]} at={[x, 0.06, z]} c="#0d141b" />)}
      <Box s={[0.5, 0.17, 0.4]} at={[0, 0.2, 0]} c="#e8edf2" />
      <Box s={[0.51, 0.03, 0.41]} at={[0, 0.2, 0]} c="#26394c" />
      <Box s={[0.34, 0.02, 0.24]} at={[0, 0.295, -0.03]} c="#c7d1da" />
      <Cyl s={[0.17, 0.1, 0.17]} at={[-0.12, 0.215, 0.22]} rotation-x={Math.PI / 2 - 0.35} c="#1c2b3a" />
      <Cyl s={[0.12, 0.02, 0.12]} at={[-0.12, 0.234, 0.27]} rotation-x={Math.PI / 2 - 0.35} c="#9ff4ff" glow={1} />
      {[0, 1, 2].map((i) => <Box key={i} s={[0.16, 0.014, 0.01]} at={[0.12, 0.25 - i * 0.035, 0.203]} c="#26394c" />)}
      <Box s={[0.05, 0.012, 0.05]} at={[0.17, 0.308, -0.1]} c="#5ff0b0" glow={0.8} />
    </>
  )
}
