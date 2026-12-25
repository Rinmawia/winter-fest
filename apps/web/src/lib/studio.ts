import { AREAS, MOMENT_NAMES, type MomentFilm, type MomentInfo, PIECE, type StudioState } from '@winter-fest/shared'

/** Talks to the studio, which keeps the filmed clips and reels: apps/server/src/studio.ts. */
const API = '/api/studio'
/** A key from the hub for this admin. The film page gets one in its address instead. */
let key = ''
export const setKey = (k: string) => { key = k }
export const theKey = () => key

export type Call = (path: string, init?: RequestInit) => Promise<Response>
/** Swaps the admin's sign-in for a key. */
async function unlock(call: Call) {
  const r = await call('?studioKey')
  const v = r.ok ? await r.json().catch(() => null) as { key?: string } | null : null
  if (!v?.key) throw new Error(r.status === 401 ? 'You are signed out.' : 'The game server needs the newest version for this.')
  key = v.key
}
async function ask(path: string, init: RequestInit = {}, call?: Call): Promise<Response> {
  if (!key && call) await unlock(call)
  const go = () => fetch(`${API}/${path}`, { ...init, headers: { 'x-key': key } })
  let r = await go()
  if (r.status === 401 && call) { await unlock(call); r = await go() }
  if (!r.ok) throw new Error((await r.json().catch(() => null) as { error?: string } | null)?.error ?? (r.status === 401 ? 'The key for this ran out. Open Admin again.' : 'The server did not answer. Try again in a minute.'))
  return r
}
export const studioState = async (call?: Call) => await (await ask('state', {}, call)).json() as StudioState
export const momentFilm = async (id: number) => await (await ask(`moment/${id}`)).json() as MomentFilm
export const tell = (what: string, body: object, call?: Call) => ask(what, { method: 'POST', body: JSON.stringify(body) }, call)

async function send(file: File): Promise<string> {
  const f = crypto.randomUUID()
  for (let n = 0; n * PIECE < file.size; n++) {
    const body = file.slice(n * PIECE, (n + 1) * PIECE)
    for (let tries = 1; ; tries++) {
      try { await ask(`piece/${f}?n=${n}`, { method: 'POST', body }); break } catch (e) {
        if (tries === 4) throw e
        await new Promise((r) => setTimeout(r, tries * 1500))
      }
    }
  }
  return f
}
/** Stores a video and its photo. */
export async function keepFilm(video: File, still: File, about: { kind: 'clip'; moment: MomentInfo; style: string; secs: number; soft: boolean } | { kind: 'reel'; secs: number; clips: number }) {
  await tell('filmed', { ...about, video: await send(video), still: await send(still), bytes: video.size + still.size })
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Sorts by time in any folder: 2026-12-25_19-30_main-stage_dancing. */
export const nameOf = (m: MomentInfo) => `${new Date(m.ts + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', '_').replace(':', '-')}_${slug(AREAS[m.area])}_${slug(MOMENT_NAMES[m.kind])}`
