import { Anim, LYING, type MomentFilm, type MomentKind, type Pos, REELS, STAGE, WATER, depthAt, fromEntry, hill, kiteAt, kiteUp, readFrame, reelOf, sizeOf, solidAt, tallOf, unpackLook, unpackPos } from '@winter-fest/shared'

export type V3 = [number, number, number]
/** Where the camera is, what it looks at, and its angle of view from top to bottom in degrees. */
export interface View { eye: V3; at: V3; fov: number }
/** How much of them is seen: head to toe, a face through a long lens, from the waist up, small in their surroundings, or from the air. */
export type Style = 'regular' | 'portrait' | 'mid' | 'wide' | 'drone'
export interface Shot { name: string; style: Style; view: (t: number) => View }
export interface Plan { style: Style; focus: string; /** Seconds into the moment. */ from: number; secs: number; /** Best first. Which one is really free of walls only shows in the scene. */ video: Shot[]; stillAt: number; still: Shot[] }

const VIDEO_S = 7
const RUN_UP_S = 1
/** Width of the picture for each metre of its height. */
const SLIM = 9 / 16
const STEP = 0.1
/**
 * For each style the angle of view, and in heights of whoever it is about: how much fits into the picture from top to
 * bottom, how high the camera is, how far over that it looks (which puts them in the lower half, with the fest above
 * and less bare ground), and how much of a turn or a rise in `MOVES` is left.
 */
const SIZES: Record<Style, { fov: number; tall: number; height: number; over: number; up: number }> = {
  regular: { fov: 50, tall: 3, height: 1.2, over: 0.42, up: 1 },
  // A longer lens, from further off: a flatter face and a softer background
  portrait: { fov: 24, tall: 1.5, height: 1.38, over: 0.02, up: 1 },
  mid: { fov: 35, tall: 2.1, height: 1.38, over: 0.06, up: 0.6 },
  wide: { fov: 56, tall: 8, height: 1.3, over: 1.5, up: 1 },
  drone: { fov: 60, tall: 14, height: 1.2, over: 1.3, up: 1 },
}
/** Sitting or lying they are this much lower. */
const LOWER: Partial<Record<number, number>> = { [Anim.sit]: 0.6, [Anim.swim]: 0.6 }
const lowerBy = (anim: number) => LOWER[anim] ?? (LYING.has(anim) ? 0.95 : 0)
/** Just under and just over the water. */
const SURFACE = 0.35

const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** Gentle at both ends, but already moving when the shot begins. */
const ease = (u: number) => 0.4 * u * u * (3 - 2 * u) + 0.6 * u
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

interface Track { id: string; tall: number; at: (t: number) => Pos }
/** Where everybody is at any time, from the frames the server kept. */
function tracksOf(m: MomentFilm): Map<string, Track> {
  const steps = new Map<number, [number, Pos][]>()
  for (const e of m.players) steps.set(e[0], [[0, e.slice(12) as Pos]])
  for (const [ms, f] of m.frames) readFrame(b64(f), () => {}, (n, v, at) => void steps.get(n)?.push([ms / 1000, unpackPos(v, at)]))
  const all = new Map<string, Track>()
  for (const e of m.players) {
    const s = steps.get(e[0])!
    const at = (t: number): Pos => {
      let i = 0
      while (i < s.length - 1 && s[i + 1][0] <= t) i++
      const [t0, a] = s[i]
      const next = s[i + 1]
      if (!next) return a
      const [t1, b] = next
      // Standing still sends nothing, so the way to the next place takes a moment at most
      const k = Math.max(0, Math.min(1, (t - Math.max(t0, t1 - 0.25)) / Math.max(0.01, t1 - Math.max(t0, t1 - 0.25))))
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 14) return a
      return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k), a[3], a[4]]
    }
    all.set(e[1], { id: e[1], tall: sizeOf(tallOf(unpackLook(e[4]))), at })
  }
  // Whoever is carried, led or danced with is placed by their partner, as in Players.tsx
  for (const l of m.links) {
    const a = all.get(l.leader)
    const b = all.get(l.follower)
    if (!a || !b) continue
    const { at } = a
    const [aside, ahead] = l.kind === 'hands' ? [0.8, 0] : l.kind === 'dance' ? [0, 0.62] : [0, 0]
    b.at = (t) => { const [x, y, z, r, anim] = at(t); const s = Math.sin(r), c = Math.cos(r); return [x + c * aside + s * ahead, y, z - s * aside + c * ahead, l.kind === 'dance' ? r + Math.PI : r, anim] }
  }
  return all
}

/** Places worth having behind somebody, by how much. */
const SIGHTS: [x: number, z: number, worth: number][] = [[0, STAGE.front, 1], [-144, 27, 0.8], [-130, 30, 0.5], [-45.6, 68.6, 0.6], [-80, 45, 0.3]]
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

interface Move { name: string; /** Turn round them, nearness and height over the shot (u from 0 to 1). */ turn: (u: number) => number; near: (u: number) => number; up: (u: number) => number; /** Keeps up with them instead of watching them pass. */ along?: boolean }
const MOVES: Record<string, Move> = {
  orbit: { name: 'orbit', turn: (u) => (ease(u) - 0.5) * 1.05, near: (u) => mix(1.1, 0.95, u), up: (u) => mix(0.35, 0.8, ease(u)) },
  push: { name: 'push', turn: (u) => (ease(u) - 0.5) * 0.25, near: (u) => mix(1.5, 0.82, ease(u)), up: (u) => mix(1.3, 0.35, ease(u)) },
  rise: { name: 'rise', turn: (u) => (ease(u) - 0.5) * 0.5, near: (u) => mix(0.85, 1.7, ease(u)), up: (u) => mix(0.2, 2.8, ease(u)) },
  follow: { name: 'follow', along: true, turn: (u) => (ease(u) - 0.5) * 0.6, near: () => 1.05, up: () => 0.6 },
  drift: { name: 'drift', turn: (u) => (ease(u) - 0.5) * 0.4, near: (u) => mix(1.06, 0.96, u), up: () => 0.12 },
  slide: { name: 'slide', turn: (u) => (ease(u) - 0.5) * 0.35, near: (u) => mix(1.08, 0.92, ease(u)), up: (u) => mix(0.1, 0.7, ease(u)) },
  arc: { name: 'arc', turn: (u) => (ease(u) - 0.5) * 0.7, near: () => 1, up: () => 0.1 },
  // From the air
  circle: { name: 'circle', turn: (u) => (ease(u) - 0.5) * 1.5, near: () => 0.95, up: (u) => mix(6, 8.5, ease(u)) },
  away: { name: 'away', turn: (u) => (ease(u) - 0.5) * 0.5, near: (u) => mix(0.4, 1.5, ease(u)), up: (u) => mix(1.5, 13, ease(u)) },
  land: { name: 'land', turn: (u) => (ease(u) - 0.5) * 0.6, near: (u) => mix(1.5, 0.5, ease(u)), up: (u) => mix(12, 2.5, ease(u)) },
  chase: { name: 'chase', along: true, turn: (u) => (ease(u) - 0.5) * 0.5, near: (u) => mix(0.9, 0.65, ease(u)), up: (u) => mix(7, 4, ease(u)) },
  hover: { name: 'still', turn: () => 0, near: () => 0.95, up: () => 7 },
  hold: { name: 'still', turn: () => 0, near: () => 1, up: () => 0.15 },
}
const FOR: Record<MomentKind, (keyof typeof MOVES)[]> = {
  dance: ['orbit', 'push', 'rise'], pair: ['orbit', 'push'], ride: ['orbit', 'follow'], war: ['rise', 'orbit'], magic: ['rise', 'orbit', 'push'],
  pose: ['push', 'orbit'], group: ['orbit', 'rise', 'push'], walk: ['follow', 'rise'], calm: ['push', 'rise', 'orbit'],
  chat: ['orbit', 'push'], chill: ['push', 'orbit', 'rise'], kite: ['rise', 'orbit'], chase: ['follow'], delivery: ['follow', 'orbit'], dive: ['follow', 'orbit'],
  camp: ['push', 'orbit', 'rise'], river: ['follow', 'orbit', 'rise'], fish: ['orbit', 'push'], snow: ['orbit', 'rise'],
}
/** For the other styles, whatever goes on. The first of `drone` are for those who stay, `chase` for those who go. */
const MOVES_OF: Record<Exclude<Style, 'regular'>, (keyof typeof MOVES)[]> = { portrait: ['drift'], mid: ['arc', 'drift'], wide: ['slide', 'push'], drone: ['circle', 'away', 'land'] }
/** Which styles suit what goes on. They take turns, so that a day has some of each. */
const STYLES: Record<MomentKind, Style[]> = {
  dance: ['regular', 'mid', 'wide', 'drone', 'portrait'], pair: ['mid', 'portrait', 'regular', 'wide'], ride: ['wide', 'regular', 'drone'], war: ['wide', 'drone', 'regular'],
  magic: ['wide', 'regular', 'drone'], pose: ['mid', 'portrait', 'regular'], group: ['wide', 'mid', 'drone', 'regular'], walk: ['regular', 'wide', 'drone', 'mid'], calm: ['wide', 'portrait', 'drone', 'mid'],
  chat: ['mid', 'regular', 'wide'], chill: ['mid', 'wide', 'portrait', 'drone'], kite: ['wide', 'drone', 'wide', 'mid'], chase: ['drone', 'regular', 'wide'], delivery: ['regular', 'drone', 'wide'],
  dive: ['regular', 'mid'], camp: ['wide', 'mid', 'drone', 'regular'], river: ['drone', 'regular', 'wide', 'mid'], fish: ['wide', 'mid', 'drone', 'regular'], snow: ['regular', 'wide', 'drone'],
}

/** Everything about how a moment is filmed. The same moment always comes out the same. */
export function planOf(m: MomentFilm, want?: Style): Plan | null {
  const { who, kind, id } = m.info
  const tracks = tracksOf(m)
  const star = tracks.get(who)
  if (!star) return null
  const from = Math.min(RUN_UP_S, m.info.ms / 1000 - 5)
  const secs = Math.min(VIDEO_S, m.info.ms / 1000 - from - 0.5)
  const stillAt = Math.min(m.info.ms / 1000 - 0.3, from + secs)
  const times = Array.from({ length: Math.floor(m.info.ms / 1000 / STEP) + 1 }, (_, i) => i * STEP)
  const [a, z] = [star.at(from), star.at(from + secs)]
  const travel = Math.hypot(z[0] - a[0], z[2] - a[2])
  const high = times.some((t) => { const p = star.at(t); return p[1] - Math.max(0, hill(p[0], p[2])) > 3 })
  // Under water it stays there, close enough to see something
  const under = kind === 'dive' && times.every((t) => star.at(t)[1] < WATER - 0.6)
  const styles = kind === 'dive' && !under ? STYLES.river : STYLES[kind]
  const turned = styles[id % styles.length]
  // Not when there is too much going on for a long lens
  const style: Style = want ?? ((turned === 'portrait' || turned === 'mid') && (travel > 4 || high) ? 'regular' : turned)

  // Who else belongs in the picture: a few, close by
  const pals = m.info.with.map((p) => tracks.get(p)).filter((p): p is Track => {
    if (!p) return false
    const d = Math.hypot(p.at(from)[0] - a[0], p.at(from)[2] - a[2])
    return d < (style === 'portrait' ? 1.4 : style === 'mid' ? 1.8 : kind === 'chat' ? 4 : kind === 'chase' ? 7 : 2.2) && Math.hypot(p.at(stillAt)[0] - star.at(stillAt)[0], p.at(stillAt)[2] - star.at(stillAt)[2]) < 4
  }).slice(0, style === 'portrait' ? 1 : style === 'mid' ? 2 : 3)
  const group = [star, ...pals]
  /** The middle of them, evened out over a second so that the camera does not shake with every step. */
  const middle = (t: number): V3 => {
    const out: V3 = [0, 0, 0]
    let n = 0
    for (let k = -5; k <= 5; k++) for (const p of group) { const q = p.at(Math.max(0, Math.min(m.info.ms / 1000, t + k * STEP))); const w = p === star ? 2 : 1; out[0] += q[0] * w; out[1] += q[1] * w; out[2] += q[2] * w; n += w }
    return [out[0] / n, out[1] / n, out[2] / n]
  }
  const mids = times.map(middle)
  const mid = (t: number): V3 => {
    const f = Math.max(0, Math.min(times.length - 1.001, t / STEP))
    const i = Math.floor(f)
    return [0, 1, 2].map((k) => mix(mids[i][k], mids[Math.min(i + 1, mids.length - 1)][k], f - i)) as V3
  }
  const c0 = mid(from + secs / 2)
  const wide = Math.max(0.5, ...group.map((p) => { const q = p.at(from + secs / 2); return Math.hypot(q[0] - c0[0], q[2] - c0[2]) }))
  /** The way they look around then, most of all the one it is about. */
  const facingAt = (t: number) => { let x = 0, y = 0; for (const p of group) { const r = p.at(t)[3], w = p === star ? 2 : 1; x += Math.sin(r) * w; y += Math.cos(r) * w } return Math.atan2(x, y) }

  /** Keeps the camera off the ground, and on its side of the water. */
  const dry = (eye: V3) => {
    const ground = hill(eye[0], eye[2])
    if (under) eye[1] = Math.min(WATER - SURFACE, Math.max(eye[1], ground + 0.4))
    else eye[1] = Math.max(eye[1], ground + 0.5, depthAt(eye[0], eye[2], ground) > 0 ? WATER + SURFACE : -Infinity)
  }
  /** With somebody's kite: from behind them, low, up to where it flies. `far` is from the air. */
  const kiteShot = (off: number, far: boolean): Shot => {
    const { info } = fromEntry(m.players.find((e) => e[1] === who)!)
    const fov = 62
    return {
      name: 'kite', style: far ? 'drone' : 'wide',
      view: (t) => {
        const p = mid(t)
        const u = Math.max(0, Math.min(1, (t - from) / secs))
        const k = kiteAt(info.tag, m.info.ts + t * 1000, REELS[reelOf(info.phone)])
        const side = Math.atan2(-k.x, -k.z) + off + (ease(u) - 0.5) * 0.25
        const d = (far ? mix(6, 10, ease(u)) : mix(4.6, 3.9, ease(u))) * star.tall
        const eye: V3 = [p[0] + Math.sin(side) * d, p[1] + (far ? mix(2.5, 5.5, ease(u)) : 1) * star.tall, p[2] + Math.cos(side) * d]
        dry(eye)
        // Their feet at the bottom, the kite at the top
        const tilt = (y: number, x: number, z: number) => Math.atan2(y - eye[1], Math.hypot(x - eye[0], z - eye[2]))
        const pitch = (tilt(p[1] - 0.3, p[0], p[2]) + tilt(p[1] + 1.5 + k.y, p[0] + k.x, p[2] + k.z)) / 2
        const way = side + Math.PI + off * -0.4
        return { eye, at: [eye[0] + Math.sin(way) * d, eye[1] + Math.tan(pitch) * d, eye[2] + Math.cos(way) * d], fov }
      },
    }
  }
  /** A camera on side `side` of them, for this move. */
  const shot = (move: Move, side: number, near: number, look: Style, begin: number, len: number): Shot => {
    const { fov, ...size } = SIZES[look]
    const tan = Math.tan((fov * Math.PI) / 360)
    const close = look === 'portrait' || look === 'mid'
    const tall = size.tall * star.tall + (high && !close ? 3 : 0)
    const dist = near * (under ? 0.7 : 1) * Math.max(tall / 2 / tan, ((pals.length ? wide * 2 : 0) + (close ? 0.85 : 1.2) * star.tall) / 2 / (tan * SLIM))
    const height = (size.height - lowerBy(star.at(begin + len / 2)[4])) * star.tall
    const over = size.over * star.tall * near * (under ? 0.4 : 1)
    return {
      name: move.name, style: look,
      view: (t) => {
        const u = Math.max(0, Math.min(1, (t - begin) / len))
        const p = mid(t)
        const h = move.along || high || travel > 2.5 ? p : c0
        const a = side + move.turn(u)
        const d = dist * move.near(u)
        const eye: V3 = [h[0] + Math.sin(a) * d, h[1] + height + move.up(u) * size.up * star.tall * (under ? 0.35 : 1), h[2] + Math.cos(a) * d]
        dry(eye)
        return { eye, at: [p[0], p[1] + height + over, p[2]], fov }
      },
    }
  }
  /** Less is better: walls between, people in the way, backs of heads, nothing to see behind them. */
  const faults = (s: Shot, side: number, begin: number, len: number) => {
    let bad = 0
    const N = 7
    const facing = facingAt(begin + len / 2)
    for (let i = 0; i < N; i++) {
      const t = begin + (len * i) / (N - 1)
      const { eye, at } = s.view(t)
      const d = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2])
      const k = Math.ceil(d / 0.4)
      for (let j = 0; j < k - 2; j++) {
        const f = j / k
        if (solidAt(mix(eye[0], at[0], f), mix(eye[1], at[1], f), mix(eye[2], at[2], f))) { bad += j === 0 ? 8 : 3; break }
      }
      for (const p of tracks.values()) {
        if (group.includes(p)) continue
        const q = p.at(t)
        // Right beside the lens they would fill the edge of the picture
        if (Math.hypot(q[0] - eye[0], q[2] - eye[2]) < 1.7 && Math.abs(q[1] - eye[1]) < 3) bad += 1.5
        // How far along the line of sight they stand, and how far off it
        const f = ((q[0] - eye[0]) * (at[0] - eye[0]) + (q[2] - eye[2]) * (at[2] - eye[2])) / Math.max(0.01, (at[0] - eye[0]) ** 2 + (at[2] - eye[2]) ** 2)
        if (f < -0.05 || f > 0.92) continue
        const off = Math.hypot(q[0] - mix(eye[0], at[0], f), q[2] - mix(eye[2], at[2], f))
        const line = mix(eye[1], at[1], Math.max(0, f))
        if (off < 0.35 + 0.35 * (1 - f) && line < q[1] + 2.1 * p.tall && line > q[1]) bad += 1.2 * (1 - f * 0.5)
      }
    }
    const front = Math.cos(angle(side - facing))
    bad -= front * { portrait: 5.5, mid: 5, regular: 3.6, wide: 2.4, drone: 1 }[s.style]
    // Under water where there is hardly any
    if (under) for (const t of [begin, begin + len]) { const { eye } = s.view(t); if (hill(eye[0], eye[2]) > WATER - 1.2) bad += 12 }
    if (s.style === 'drone') return bad
    const back = side + Math.PI
    // A bare wall right behind them is dull
    for (let d = 1; d < 9; d++) if (solidAt(c0[0] + Math.sin(back) * d, c0[1] + 1.4, c0[2] + Math.cos(back) * d)) { bad += 3 * (1 - d / 9); break }
    for (const [x, zz, worth] of SIGHTS) {
      const dx = x - c0[0], dz = zz - c0[2]
      if (Math.hypot(dx, dz) < 75) bad -= worth * 2.2 * Math.max(0, Math.cos(angle(Math.atan2(dx, dz) - back)) - 0.6) / 0.4
    }
    return bad
  }
  /** The best sides to film from, nearer if there is no room. */
  const best = (moves: Move[], look: Style, begin: number, len: number): Shot[] => {
    const all: { s: Shot; f: number }[] = []
    const facing = facingAt(begin + len / 2)
    moves.forEach((move, rank) => {
      for (const near of [1, 0.75]) for (let i = 0; i < 20; i++) {
        const side = facing + (i / 20) * Math.PI * 2
        const s = shot(move, side, near, look, begin, len)
        all.push({ s, f: faults(s, side, begin, len) + rank * 0.8 + (near < 1 ? 1.5 : 0) })
      }
    })
    return all.sort((a, b) => a.f - b.f).slice(0, 24).map((x) => x.s)
  }
  const flown = kind === 'kite' && (style === 'wide' || style === 'drone') && kiteUp(fromEntry(m.players.find((e) => e[1] === who)!).info)
  const list = FOR[kind].filter((n) => (n === 'follow' ? travel > 3 : true))
  const turn = id % list.length
  const usual = [...list.slice(turn), ...list.slice(0, turn)].map((n) => MOVES[n])
  const others = (look: Exclude<Style, 'regular'>) => {
    if (travel > 4 && look !== 'portrait') return [look === 'drone' ? MOVES.chase : MOVES.follow]
    const all = MOVES_OF[look]
    const k = Math.floor(id / styles.length) % all.length
    return [...all.slice(k), ...all.slice(0, k)].map((n) => MOVES[n])
  }
  const kites = flown ? [0, 0.12, -0.12, 0.25, -0.25].map((off) => kiteShot(off, style === 'drone')) : []
  const video = [...kites, ...best(style === 'regular' ? usual : others(style), style, from, secs)]
  const still = [...kites, ...best([style === 'drone' ? MOVES.hover : MOVES.hold], style, stillAt - 0.4, 0.4)]
  // Under a roof or between trees there may be no room for it
  if (style === 'wide' || style === 'drone') { video.push(...best(usual, 'regular', from, secs)); still.push(...best([MOVES.hold], 'regular', stillAt - 0.4, 0.4)) }
  return { style, focus: who, from, secs, video, stillAt, still }
}
