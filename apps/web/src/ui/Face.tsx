import { type AvatarLook, type Slot } from '@winter-fest/shared'
import { useEffect, useRef } from 'react'
import { named, useStore } from '../lib/store.ts'
import { drawFace, drawFigure, drawPiece } from './thumb.ts'

const BACK = ['#1f6b50', '#8a3b2a', '#2c5f8a', '#7a4a7c', '#a8762a', '#3f7a74']

/** Portrait of somebody who is here, or an initial if they left. */
export function Face({ name, look, size }: { name: string; look?: AvatarLook; size: number }) {
  const here = useStore(() => look ?? named(name)?.look)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (here && ref.current) drawFace(ref.current, here) }, [here])
  const bg = BACK[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % BACK.length]
  return <span className="face" style={{ width: size, height: size, background: bg, fontSize: size * 0.45 }} aria-hidden="true">{here ? <canvas ref={ref} /> : [...name][0]?.toUpperCase()}</span>
}
/** Somebody from head to toe. */
export function Figure({ look }: { look: AvatarLook }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { drawFigure(ref.current!, look) }, [look])
  return <canvas ref={ref} className="figure" aria-hidden="true" />
}
/** A piece from the wardrobe, as a picture. */
export function Piece({ slot, id, look, flat }: { slot: Slot; id: string; look: AvatarLook; flat?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { drawPiece(ref.current!, slot, id, look, flat) }, [slot, id, look, flat])
  return <canvas ref={ref} className="piece" aria-hidden="true" />
}
