import { type ReactNode, useState } from 'react'

/** A picture that may be gone from the server: then `none` shows, as if there never was one. */
export function Pic({ src, none, lazy }: { src: string | null; none: ReactNode; lazy?: boolean }) {
  const [gone, setGone] = useState<string | null>(null)
  return src && gone !== src ? <img src={src} alt="" loading={lazy ? 'lazy' : undefined} onError={() => setGone(src)} /> : none
}
