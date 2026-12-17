import type { AvatarLook } from '@winter-fest/shared'
import { useStore } from '../lib/store.ts'

const BACK = ['#ff8f3d', '#5ff0b0', '#7fd6ff', '#ff8fdb', '#b98cff', '#ffd166']

/** Little blocky portrait, drawn from the avatar if they are still here, or an initial if they left. */
export function Face({ name, look, size }: { name: string; look?: AvatarLook; size: number }) {
  const here = useStore((s) => look ?? Object.values(s.players).find((p) => p.name === name)?.look)
  const bg = BACK[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % BACK.length]
  return (
    <svg className="face" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" fill={bg} />
      {here ? (
        <>
          <rect x="9" y="31" width="22" height="9" fill={here.outfit === 'santa' ? '#c81e2b' : here.outfit === 'suit' ? '#1b2230' : here.top} />
          {here.hair === 'long' && <rect x="9" y="10" width="22" height="24" fill={here.hairColor} />}
          <rect x="11" y="12" width="18" height="18" fill={here.skin} />
          {here.hair !== 'none' && <rect x="10" y={here.hair === 'afro' ? 5 : 9} width="20" height={here.hair === 'afro' ? 10 : 6} fill={here.hairColor} />}
          <path d="M16 20v3M24 20v3" stroke="#12161c" strokeWidth="2.4" />
          <path d="M17 27h6" stroke="#7c2b2b" strokeWidth="1.6" />
          {here.accessories.includes('santaHat') && <><path d="M11 11L22 1l7 10z" fill="#d4202e" /><rect x="9" y="9" width="22" height="4" fill="#f2f5f7" /></>}
          {here.accessories.includes('beanie') && <><rect x="10" y="4" width="20" height="8" fill={here.top} /><rect x="9" y="10" width="22" height="3.5" fill={here.bottom} /></>}
        </>
      ) : <text x="20" y="27" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0f1d2b">{[...name][0]?.toUpperCase()}</text>}
    </svg>
  )
}
