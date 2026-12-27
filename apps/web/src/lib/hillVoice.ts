/**
 * The sounds of a night on Sakawrhmuituai Tlang, made sample by sample as in catVoice.ts: the ghosts' scream and
 * laughter, and what lives in the woods. Every maker takes the sample rate and gives back one sound.
 */
type Rnd = () => number
const TAU = 2 * Math.PI
const ease = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, t)); return a + (b - a) * k * k * (3 - 2 * k) }
/** Up over the first `up`, down over the last `down`, both as parts of the whole. */
const hump = (k: number, up: number, down: number) => Math.min(1, k / up) * Math.min(1, Math.max(0, (1 - k) / down))

/** A resonance of the mouth: centre, width and loudness. */
type Formant = [number, number, number]
/**
 * A voice that sings into `out` from `at` on: a buzz rich in harmonics, shaped by a mouth. `pitch` and `loud` say how
 * it goes from 0 to 1, `breath` is the air in it and `rough` how much it breaks, which is what makes a scream one.
 */
function sing(out: Float32Array, rate: number, at: number, secs: number, o: { pitch: (k: number) => number; loud: (k: number) => number; mouth: Formant[]; breath: number; rough: number; tilt: number; vol: number }, rnd: Rnd) {
  const from = Math.floor(at * rate)
  const n = Math.min(out.length - from, Math.floor(secs * rate))
  let [phase, shake, wander, air, amps] = [0, 0, 0, 0, [] as number[]]
  let roughHz = 70
  for (let i = 0; i < n; i++) {
    const k = i / n
    if (i % 64 === 0) wander += (rnd() - 0.5) * 0.02 * (1 + o.rough) - wander * 0.06
    const f = o.pitch(k) * (1 + wander)
    phase = (phase + f / rate) % 1024
    if (i % 64 === 0) {
      amps = []
      for (let h = 1, top = Math.min(18, Math.floor((rate * 0.45) / f)); h <= top; h++) {
        let g = 0.03
        for (const [c, w, a] of o.mouth) g += a / (1 + ((f * h - c) / w) ** 2)
        amps.push(g / h ** o.tilt)
      }
      // The ear takes a tremble of 40 to 120 a second for alarm
      roughHz += (rnd() - 0.5) * 24
      roughHz = Math.max(42, Math.min(118, roughHz))
    }
    let v = 0
    for (let h = 0; h < amps.length; h++) v += amps[h] * Math.sin(TAU * phase * (h + 1))
    // Half the pitch comes in where the voice breaks
    if (o.rough) v += o.rough * 0.45 * Math.sin(Math.PI * phase) * Math.sin(TAU * phase * 2)
    shake = (shake + roughHz / rate) % 1
    v *= 1 - o.rough * (0.5 + 0.5 * Math.sin(TAU * shake))
    const white = rnd() * 2 - 1
    air += (white - air) * 0.55
    v += (white - air) * o.breath
    out[from + i] += v * o.loud(k) * o.vol
  }
}
/** Pushes it all towards the same loudness, as a throat at its limit does. */
function strain(a: Float32Array, by: number) { for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * by) }
export function level(a: Float32Array, peak = 0.95) {
  let m = 0
  for (const v of a) m = Math.max(m, Math.abs(v))
  if (m) for (let i = 0; i < a.length; i++) a[i] *= peak / m
  return a
}
const WIDE: Formant[] = [[1050, 260, 1], [1700, 320, 0.85], [3300, 600, 0.6]]
const DEEP: Formant[] = [[620, 200, 1], [1080, 240, 0.7], [2500, 500, 0.25]]

/** There at once, up to the top of the voice, held while it breaks, and torn down again. A second throat an unclean step below. */
export function screamSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 2.5))
  const pitch = (k: number) => (k < 0.07 ? ease(620, 1320, k / 0.07) : k < 0.62 ? 1320 + 90 * Math.sin(k * 60) + 120 * k : ease(1390, 430, (k - 0.62) / 0.38))
  const loud = (k: number) => hump(k, 0.012, 0.3)
  sing(out, rate, 0, 2.4, { pitch, loud, mouth: WIDE, breath: 0.5, rough: 0.55, tilt: 0.35, vol: 1 }, rnd)
  sing(out, rate, 0.02, 2.3, { pitch: (k) => pitch(k) * 0.707, loud, mouth: WIDE, breath: 0.2, rough: 0.7, tilt: 0.5, vol: 0.55 }, rnd)
  level(out)
  strain(out, 3)
  return level(out)
}
/** An old woman's cackle: "ha" after "ha", each a little lower, slower and longer than the last, with something deep laughing along. */
export function laughSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 3.1))
  let at = 0
  for (let i = 0; i < 12 && at < 2.6; i++) {
    const secs = i === 11 ? 0.5 : 0.13 + i * 0.006
    const top = (i < 2 ? 760 + i * 90 : 900 - i * 42) * (0.96 + rnd() * 0.08)
    const vol = i < 9 ? 1 : 0.85
    // The "h", then the open mouth
    sing(out, rate, at, 0.05, { pitch: () => top, loud: (k) => hump(k, 0.3, 0.3), mouth: WIDE, breath: 1, rough: 0, tilt: 3, vol: 0.4 }, rnd)
    const loud = (k: number) => hump(k, 0.12, 0.55)
    sing(out, rate, at + 0.035, secs, { pitch: (k) => ease(top * 1.08, top * 0.72, k), loud, mouth: WIDE, breath: 0.22, rough: 0.35, tilt: 0.7, vol }, rnd)
    sing(out, rate, at + 0.05, secs, { pitch: (k) => ease(top * 0.27, top * 0.2, k), loud, mouth: DEEP, breath: 0.1, rough: 0.5, tilt: 0.6, vol: vol * 0.55 }, rnd)
    at += 0.165 + i * 0.012
  }
  level(out)
  strain(out, 2.2)
  return level(out)
}

/** A big owl: "hoo, hoo-hoo, hooo", soft, round and nearly a pure tone. */
export function hootSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 2.9))
  const base = 325 * (0.95 + rnd() * 0.1)
  for (const [at, secs, up, vol] of [[0, 0.36, 1, 0.8], [0.72, 0.17, 1.03, 0.7], [0.98, 0.24, 1.04, 0.9], [1.6, 0.85, 1, 1]]) {
    const n = Math.floor(secs * rate)
    const from = Math.floor(at * rate)
    let [p, lp] = [0, 0]
    for (let i = 0; i < n; i++) {
      const k = i / n
      // Swells up into the note and sinks at its end
      p += (base * up * (0.93 + 0.07 * Math.sin(Math.min(1, k * 3) * Math.PI / 2) - 0.07 * Math.max(0, k - 0.6) / 0.4)) / rate
      lp += (rnd() * 2 - 1 - lp) * 0.07
      out[from + i] += (Math.sin(TAU * p) + 0.13 * Math.sin(TAU * p * 2) + 0.05 * Math.sin(TAU * p * 3) + lp * 0.3) * Math.sin(Math.PI * k ** 0.7) ** 0.9 * vol
    }
  }
  return level(out)
}
/** The tokay gecko, which says its own name from a tree: a rattle, then "tok-kay" five times, slower and slower. */
export function geckoSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 5))
  const croak = (at: number, secs: number, a: number, b: number, vol: number) =>
    sing(out, rate, at, secs, { pitch: (k) => ease(a, b, k), loud: (k) => hump(k, 0.12, 0.5), mouth: [[700, 200, 1], [1500, 260, 0.6]], breath: 0.1, rough: 0.35, tilt: 0.8, vol }, rnd)
  for (let i = 0; i < 6; i++) croak(i * 0.075, 0.05, 150, 140, 0.25 + i * 0.05)
  for (let i = 0; i < 5; i++) { const at = 0.75 + i * (0.68 + i * 0.05); croak(at, 0.11, 330, 390, 0.9 - i * 0.08); croak(at + 0.19, 0.22, 300, 205, 1 - i * 0.1) }
  return level(out)
}
/** A nightjar on the ground: "chonk, chonk, chonk", like somebody knocking on hollow wood. */
export function nightjarSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const count = 5 + Math.floor(rnd() * 5)
  const out = new Float32Array(Math.floor(rate * (count * 0.62 + 0.3)))
  for (let c = 0; c < count; c++) {
    const from = Math.floor(c * 0.62 * rate)
    let p = 0
    for (let i = 0; i < rate * 0.13; i++) {
      const t = i / rate
      p += (720 - 1500 * t) / rate
      out[from + i] += (Math.sin(TAU * p) + 0.4 * Math.sin(TAU * p * 2.02)) * Math.min(1, t / 0.006) * Math.exp(-t * 34)
    }
  }
  return level(out)
}
/** A barking deer (sakhi) down in the valley: hoarse single barks. */
export function deerSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 4.2))
  for (let i = 0; i < 3; i++) sing(out, rate, i * (1.25 + rnd() * 0.25), 0.24, { pitch: (k) => (k < 0.25 ? ease(420, 640, k / 0.25) : ease(640, 350, (k - 0.25) / 0.75)), loud: (k) => hump(k, 0.06, 0.6), mouth: [[900, 260, 1], [1700, 380, 0.5]], breath: 0.4, rough: 0.6, tilt: 0.7, vol: 1 - i * 0.12 }, rnd)
  return level(out)
}
/** A frog by the river: a quick row of dry, throaty pulses. */
export function frogSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 0.62))
  let [p, was] = [0, 0]
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    // Two calls, the second a little higher, each of them a purr of 38 pulses a second
    const k = t < 0.26 ? t / 0.26 : t > 0.33 && t < 0.6 ? (t - 0.33) / 0.27 : -1
    if (k < 0) continue
    p += (TAU * (t < 0.3 ? 480 + 170 * k : 540 + 210 * k)) / rate
    was += ((rnd() * 2 - 1) - was) * 0.4
    const pulse = Math.max(0, Math.sin(TAU * 38 * t)) ** 1.5
    out[i] = (Math.sin(p) + 0.45 * Math.sin(p * 2.02) + 0.25 * Math.sin(p * 3.1) + was * 0.35) * pulse * hump(k, 0.15, 0.3)
  }
  return level(out)
}
/** Something steps on dry leaves and a twig. */
export function twigSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 1.1))
  for (const [at, len, vol] of [[0, 0.16, 0.35], [0.42, 0.2, 0.45], [0.47, 0.014, 1], [0.5, 0.02, 0.6], [0.85, 0.15, 0.25]]) {
    const from = Math.floor(at * rate)
    let was = 0
    // Leaves crackle: noise with holes in it
    for (let i = 0, on = 0; i < len * rate; i++) {
      if (i % 40 === 0) on = rnd() < 0.55 ? rnd() : 0.08
      const w = rnd() * 2 - 1
      out[from + i] += (w - was * 0.7) * (len < 0.05 ? 1 : on) * Math.exp((-i / rate / len) * 2.6) * vol
      was = w
    }
  }
  return level(out)
}
/** Eight seconds of crickets that fit onto themselves: some near, many far, each with its own note and pace. */
export function cricketSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const secs = 8
  const out = new Float32Array(rate * secs)
  for (let c = 0; c < 9; c++) {
    const near = c < 3
    const hz = 3300 + rnd() * 1700
    // A whole number of chirps, or there would be a gap where it starts again
    const count = Math.round(secs * (near ? 1.1 + rnd() * 0.9 : 2 + rnd() * 1.6))
    const pulses = near ? 3 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3)
    const off = rnd() * out.length
    const vol = near ? 0.5 + rnd() * 0.5 : 0.12 + rnd() * 0.2
    for (let i = 0; i < count; i++) {
      // Now and then one takes a breath
      if (rnd() < 0.12) continue
      const start = off + ((i + rnd() * 0.06) / count) * out.length
      for (let p = 0; p < pulses; p++) for (let j = 0, m = Math.floor(rate * 0.018); j < m; j++) {
        const at = Math.floor(start + p * rate * 0.031 + j) % out.length
        out[at] += Math.sin((TAU * hz * j) / rate) * Math.sin((Math.PI * j) / m) ** 1.5 * vol
      }
    }
  }
  return level(out)
}
/** Ten seconds of air in the trees that also fit onto themselves. Only low sounds, so a low rate will do. */
export function windSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const n = rate * 10
  const over = rate
  const raw = new Float32Array(n + over)
  let [a, b, c] = [0, 0, 0]
  for (let i = 0; i < raw.length; i++) {
    const t = (i / n) * TAU
    const gust = 0.55 + 0.3 * Math.sin(t) + 0.15 * Math.sin(t * 3 + 1)
    // It whistles a little higher where it is stronger
    const k = 0.1 + 0.16 * gust
    a += (rnd() * 2 - 1 - a) * k
    b += (a - b) * k
    c += (b - c) * 0.02
    raw[i] = (b - c) * gust
  }
  const out = raw.slice(0, n)
  for (let i = 0; i < over; i++) { const k = i / over; out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) }
  return level(out)
}

/** Laid over its own beginning, so that it goes round without a seam. */
function round(raw: Float32Array, n: number): Float32Array {
  const over = raw.length - n
  const out = raw.slice(0, n)
  for (let i = 0; i < over; i++) { const k = i / over; out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) }
  return level(out)
}
/** Ten seconds of a river over stones: a soft rush, and bubbles that glug in it. */
export function riverSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const n = rate * 10
  const raw = new Float32Array(n + rate)
  let [a, b, c] = [0, 0, 0]
  for (let i = 0; i < raw.length; i++) {
    const w = rnd() * 2 - 1
    a += (w - a) * 0.35
    b += (a - b) * 0.3
    c += (b - c) * 0.05
    raw[i] = (b - c) * (0.75 + 0.25 * Math.sin((i / n) * TAU * 2))
  }
  for (let k = 0; k < 170; k++) {
    // Each bubble rises a little in its note before it bursts
    const from = Math.floor(rnd() * (raw.length - rate * 0.12))
    const [f, len, vol] = [350 + rnd() * 900, 0.02 + rnd() * 0.06, 0.05 + rnd() * 0.16]
    for (let i = 0, p = 0; i < len * rate; i++) {
      const t = i / rate / len
      p += (TAU * f * (1 + 0.5 * t)) / rate
      raw[from + i] += Math.sin(p) * Math.sin(Math.PI * t) ** 2 * vol
    }
  }
  return round(raw, n)
}
/** Eight seconds of a waterfall: a deep roar with a hiss on top. */
export function fallsSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const n = rate * 8
  const raw = new Float32Array(n + rate)
  let [a, b, h] = [0, 0, 0]
  for (let i = 0; i < raw.length; i++) {
    const w = rnd() * 2 - 1
    a += (w - a) * 0.12
    b += (a - b) * 0.12
    h += (w - h) * 0.6
    raw[i] = b * 2.4 + h * 0.16 * (0.8 + 0.2 * Math.sin((i / n) * TAU * 3))
  }
  return round(raw, n)
}
/** A float, or a fish, that breaks the water. */
export function plopSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(rate * 0.4))
  let [p, was] = [0, 0]
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    p += (TAU * (260 + 520 * Math.min(1, t / 0.09))) / rate
    was += ((rnd() * 2 - 1) - was) * 0.3
    out[i] = Math.sin(p) * Math.exp(-t * 26) * Math.min(1, t * 300) + was * 0.5 * Math.exp(-t * 14) * Math.min(1, t * 60)
  }
  return level(out)
}
