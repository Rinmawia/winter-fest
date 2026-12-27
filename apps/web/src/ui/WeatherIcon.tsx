import type { WeatherKind } from '@winter-fest/shared'
import type { ReactNode } from 'react'

/** Drawn in color, as weather is read by its picture. */
export function WeatherIcon({ kind, night = false, size = 24 }: { kind: WeatherKind; night?: boolean; size?: number }) {
  const sun = (x: number, y: number, r: number) => night
    ? <path d={`M${x + r * 0.95} ${y + r * 0.3}a${r} ${r} 0 1 1 ${-r * 1.25} ${-r * 1.25}a${r * 0.8} ${r * 0.8} 0 0 0 ${r * 1.25} ${r * 1.25}z`} fill="#f7ecc0" />
    : <><circle cx={x} cy={y} r={r} fill="#ffc94a" />{Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <path key={i} d={`M${x + Math.cos(a) * r * 1.35} ${y + Math.sin(a) * r * 1.35}L${x + Math.cos(a) * r * 1.75} ${y + Math.sin(a) * r * 1.75}`} stroke="#ffc94a" strokeWidth="1.5" strokeLinecap="round" /> })}</>
  const cloud = (fill: string, dy = 0) => <path transform={`translate(0 ${dy})`} d="M7 18.500a4 4 0 0 1-.4-8A5.500 5.500 0 0 1 17 9.700a4.400 4.400 0 0 1 .3 8.800z" fill={fill} />
  const drops = (n: number) => Array.from({ length: n }, (_, i) => <path key={i} d={`M${8 + i * (8 / (n - 1))} 18.300l-1.100 3`} stroke="#6fc3ff" strokeWidth="1.600" strokeLinecap="round" />)
  const art: Record<WeatherKind, ReactNode> = {
    clear: sun(12, 12, 5), fair: <>{sun(11, 10.5, 4.600)}<path d="M13.500 19a2.500 2.500 0 0 1 0-5 3.300 3.300 0 0 1 6.200.3 2.400 2.400 0 0 1-.2 4.700z" fill="#e6eef5" /></>,
    partly: <>{sun(8.500, 8, 3.700)}{cloud('#e6eef5', 1)}</>, cloudy: cloud('#cbd6e0'),
    fog: <>{cloud('#cbd6e0', -4)}<path d="M4 17.500h16M6.500 21h11" stroke="#cbd6e0" strokeWidth="1.700" strokeLinecap="round" /></>,
    drizzle: <>{cloud('#cbd6e0', -3)}{drops(2)}</>, rain: <>{cloud('#b4c2cf', -3)}{drops(3)}</>, heavy: <>{cloud('#93a3b3', -3)}{drops(5)}</>,
    thunder: <>{cloud('#93a3b3', -3)}<path d="M12.800 13l-3 5h2.500l-1 4.500 4-6h-2.600l1.600-3.500z" fill="#ffd34d" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">{art[kind]}</svg>
}
