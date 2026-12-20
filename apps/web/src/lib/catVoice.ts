/**
 * Cat sounds made from scratch, sample by sample, so they can sound like a real cat instead of a
 * filtered beep: a meow is a voice (a buzzing source rich in harmonics) shaped by a mouth that opens
 * from "m" through "ee" and "aa" to "ow", and a purr is the voice box clicking about 25 times a second,
 * louder breathing out than in.
 */

/** A resonance of the mouth: centre, width and loudness. */
type Formant = [number, number, number]
/** The mouth through a meow, at points from 0 to 1: closed "m", "ee", open "aa", rounding to "ow". */
const MOUTH: { at: number; f: [Formant, Formant, Formant] }[] = [
  { at: 0, f: [[380, 160, 0.5], [1500, 300, 0.25], [3000, 500, 0.08]] },
  { at: 0.12, f: [[520, 180, 1], [2300, 300, 0.7], [3500, 450, 0.25]] },
  { at: 0.42, f: [[950, 220, 1], [1750, 280, 0.75], [3100, 450, 0.25]] },
  { at: 0.72, f: [[700, 200, 1], [1150, 240, 0.55], [2800, 450, 0.15]] },
  { at: 1, f: [[450, 170, 0.7], [800, 200, 0.35], [2600, 450, 0.08]] },
]
function mouthAt(k: number): [Formant, Formant, Formant] {
  let j = 0
  while (j < MOUTH.length - 2 && k > MOUTH[j + 1].at) j++
  const a = MOUTH[j]
  const b = MOUTH[j + 1]
  const u = Math.min(1, Math.max(0, (k - a.at) / (b.at - a.at)))
  const s = u * u * (3 - 2 * u)
  return a.f.map((fa, i) => fa.map((v, m) => v + (b.f[i][m] - v) * s)) as [Formant, Formant, Formant]
}
const gainAt = (f: number, fs: [Formant, Formant, Formant]) => {
  let g = 0
  for (const [c, w, a] of fs) {
    const d = (f - c) / w
    g += a / (1 + d * d)
  }
  return g
}

/**
 * One meow. `voice` lifts the pitch (little cats are higher), `mood` from 0 to 1 goes from a short
 * chirpy "mrrp" to a long pleading "meeeoow".
 */
export function meowSamples(rate: number, voice: number, mood: number, rnd: () => number = Math.random): Float32Array {
  const secs = 0.32 + mood * 0.55 + rnd() * 0.12
  const n = Math.floor(rate * secs)
  const out = new Float32Array(n)
  const f0 = 560 * voice * (0.93 + rnd() * 0.14)
  // Where the pitch peaks, and how far it climbs
  const peakAt = 0.3 + rnd() * 0.15
  const climb = 1.18 + mood * 0.2 + rnd() * 0.08
  let phase = 0
  let jitter = 0
  let breath = 0
  let fs = mouthAt(0)
  const amps: number[] = []
  for (let i = 0; i < n; i++) {
    const k = i / n
    if (i % 48 === 0) {
      fs = mouthAt(k)
      jitter += (rnd() - 0.5) * 0.004 - jitter * 0.05
    }
    // Rises to the peak, then falls away below where it started
    const shape = k < peakAt ? 0.88 + (climb - 0.88) * Math.sin((k / peakAt) * Math.PI / 2) : climb - (climb - 0.72) * ((k - peakAt) / (1 - peakAt)) ** 1.3
    const f = f0 * shape * (1 + jitter + Math.sin(i / rate * 2 * Math.PI * 5.5) * 0.006 * k)
    phase += f / rate
    if (phase > 1e6) phase -= 1e6
    const top = Math.min(24, Math.floor((rate * 0.45) / f))
    if (i % 48 === 0) {
      amps.length = 0
      // A voice is loudest in its low harmonics and fades up the scale; the mouth then picks out its own
      for (let h = 1; h <= top; h++) amps.push(gainAt(f * h, fs) / h ** 0.9)
    }
    let v = 0
    const p = phase * 2 * Math.PI
    for (let h = 0; h < amps.length; h++) v += amps[h] * Math.sin(p * (h + 1))
    // A little breath through it, strongest as the mouth opens
    breath = breath * 0.7 + (rnd() * 2 - 1) * 0.3
    v += breath * 0.06 * (0.3 + Math.sin(k * Math.PI))
    // Hums in through the closed mouth, opens up, then trails off
    const env = Math.min(1, k / 0.05) * (k < 0.12 ? 0.35 + (k / 0.12) * 0.65 : 1) * Math.min(1, (1 - k) / 0.28) ** 1.5
    out[i] = v * env
  }
  normalise(out, 0.9)
  return out
}

/**
 * A purr `secs` long: little clicks of the voice box, each ringing in the chest, about 26 a second
 * breathing out and 22 breathing in, the in-breath quieter, with a short pause where they turn over.
 */
export function purrSamples(rate: number, secs: number, voice = 1, rnd: () => number = Math.random): Float32Array {
  const n = Math.floor(rate * secs)
  const out = new Float32Array(n)
  const breathLen = 1.5 + rnd() * 0.3
  const outPart = 0.58
  // Two resonances of the chest and throat, rung by each click
  const res = [[95 * voice, 0.9965], [240 * voice, 0.992], [620 * voice, 0.985]].map(([f, r]) => ({ c: 2 * r * Math.cos((2 * Math.PI * f) / rate), r2: r * r, y1: 0, y2: 0 }))
  let next = 0
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const b = (t % breathLen) / breathLen
    const out1 = b < outPart
    const u = out1 ? b / outPart : (b - outPart) / (1 - outPart)
    // Each half swells and fades, with a hush where the breath turns
    const swell = Math.sin(Math.min(1, Math.max(0, (u - 0.04) / 0.92)) * Math.PI) ** 0.7
    const loud = (out1 ? 1 : 0.55) * swell
    let x = 0
    if (i >= next) {
      x = loud * (0.8 + rnd() * 0.4)
      const hz = out1 ? 26 : 22
      next = i + Math.floor((rate / hz) * (0.94 + rnd() * 0.12))
    }
    // A rasp of breath under the clicks
    x += (rnd() * 2 - 1) * 0.035 * loud
    let v = 0
    for (const r of res) {
      const y = x + r.c * r.y1 - r.r2 * r.y2
      r.y2 = r.y1
      r.y1 = y
      v += y
    }
    lp += (v - lp) * 0.35
    out[i] = lp
  }
  // Soft ends so it never clicks on or off
  const edge = Math.min(n / 2, Math.floor(rate * 0.25))
  for (let i = 0; i < edge; i++) {
    const g = i / edge
    out[i] *= g
    out[n - 1 - i] *= g
  }
  normalise(out, 0.9)
  return out
}

function normalise(a: Float32Array, peak: number) {
  let m = 0
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]))
  if (m > 0) for (let i = 0; i < a.length; i++) a[i] *= peak / m
}
