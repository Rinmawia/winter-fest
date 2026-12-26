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
