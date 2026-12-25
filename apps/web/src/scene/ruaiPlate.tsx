import { RUAI_MENU, onPlate } from '@winter-fest/shared'
import { Ball, Box, Cyl } from './prims.tsx'

/** Round the rice, which has the middle to itself. */
const ring = (i: number, r: number): [number, number] => [Math.cos((i / 9) * Math.PI * 2) * r, Math.sin((i / 9) * Math.PI * 2) * r]
const DRINK = RUAI_MENU.length - 1
/** A Krismas Ruai plate with whatever is still on it, see RUAI_MENU. */
export function RuaiPlate({ plate }: { plate: number }) {
  return (
    <>
      <Cyl s={[0.44, 0.02, 0.44]} at={[0, 0.012, 0]} c="#f4f2ec" />
      <Cyl s={[0.4, 0.02, 0.4]} at={[0, 0.016, 0]} c="#dfe3e6" />
      {onPlate(plate).map((i) => {
        const { c, kind } = RUAI_MENU[i]
        if (i === 0) return <Ball key={i} s={[0.17, 0.12, 0.17]} at={[0, 0.045, 0]} c={c} />
        if (i === DRINK) return <group key={i} position={[-0.26, 0, 0.1]}><Cyl s={[0.075, 0.14, 0.075]} at={[0, 0.07, 0]} c={c} glow={0.15} /><Cyl s={[0.08, 0.012, 0.08]} at={[0, 0.14, 0]} c="#ffffff" /><Ball s={[0.05, 0.015, 0.05]} at={[0, 0.148, 0]} c="#7fc23a" /></group>
        const [x, z] = ring(i - 1, 0.14)
        if (RUAI_MENU[i].name === 'Artui chhum') return <group key={i} position={[x, 0.04, z]}><Ball s={[0.075, 0.045, 0.06]} c={c} /><Ball s={[0.036, 0.03, 0.036]} at={[0, 0.013, 0]} c="#f5b32e" /></group>
        if (kind === 'bowl') return <Ball key={i} s={[0.085, 0.05, 0.085]} at={[x, 0.035, z]} c={c} />
        return <group key={i} position={[x, 0.035, z]} rotation-y={i}>{[-1, 0, 1].map((k) => <Box key={k} s={[0.045, 0.028, 0.03]} at={[k * 0.024, Math.abs(k) ? 0 : 0.018, k * 0.014]} rotation-y={k} c={c} />)}</group>
      })}
    </>
  )
}
