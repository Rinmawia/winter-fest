/** The sounds of a bulldog, made sample by sample as in catVoice.ts: a gruff bark, panting, and a snore. */
type Rnd = () => number
const TAU = 2 * Math.PI

/** Rings at one pitch when something goes through it, like a throat or a snout. */
function resonance(rate: number, hz: number, wide: number) {
  const r = Math.exp((-Math.PI * wide) / rate)
  const c = 2 * r * Math.cos((TAU * hz) / rate)
  let [a, b] = [0, 0]
  return (x: number) => { const y = x * (1 - r) + c * a - r * r * b; b = a; a = y; return y }
}
function level(d: Float32Array, peak: number) {
  let most = 0
  for (const v of d) most = Math.max(most, Math.abs(v))
  if (most) for (let i = 0; i < d.length; i++) d[i] *= peak / most
  return d
}

/** One low, hoarse "wuff": a voice that breaks as it falls, with a cough of air before it. */
export function barkSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const secs = 0.24 + rnd() * 0.05
  const out = new Float32Array(Math.floor(rate * secs))
  const throat = [resonance(rate, 420, 130), resonance(rate, 980, 200), resonance(rate, 2100, 420)]
  const high = 250 + rnd() * 40
  let [phase, rough] = [0, 0]
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length
    if (i % 90 === 0) rough = (rnd() - 0.5) * 0.16
    phase = (phase + (high * (k < 0.2 ? 0.75 + k * 1.25 : 1 - (k - 0.2) * 0.65) * (1 + rough)) / rate) % 1
    const x = (1 - 2 * phase) * (0.75 + 0.25 * Math.sin(phase * Math.PI)) + (rnd() * 2 - 1) * (k < 0.12 ? 0.9 : 0.35)
    const loud = Math.min(1, k / 0.05) * (1 - k) ** 1.6
    out[i] = Math.tanh((throat[0](x) * 1.2 + throat[1](x) + throat[2](x) * 0.5) * loud * 5)
  }
  return level(out, 0.9)
}
/** Quick breaths through a flat nose, out harder than in. Meant to be repeated. */
export function pantSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const breath = 0.36
  const out = new Float32Array(Math.floor(rate * breath * 4))
  const mouth = [resonance(rate, 900, 500), resonance(rate, 1900, 900), resonance(rate, 3400, 1500)]
  for (let i = 0; i < out.length; i++) {
    const u = (i / rate / breath) % 1
    const loud = u < 0.45 ? Math.sin((u / 0.45) * Math.PI) ** 1.4 : u > 0.55 ? 0.5 * Math.sin(((u - 0.55) / 0.45) * Math.PI) ** 1.6 : 0
    const x = (rnd() * 2 - 1) * loud
    out[i] = mouth[0](x) + mouth[1](x) * (u < 0.5 ? 0.6 : 1.1) + mouth[2](x) * 0.4
  }
  return level(out, 0.7)
}
/** One breath of a sleeping bulldog: a rattle on the way in, a sigh on the way out. */
export function snoreSamples(rate: number, rnd: Rnd = Math.random): Float32Array {
  const secs = 2.6
  const out = new Float32Array(Math.floor(rate * secs))
  const nose = [resonance(rate, 190, 70), resonance(rate, 520, 150), resonance(rate, 1300, 400)]
  let next = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    let x = 0
    if (t < 1.25) {
      const loud = Math.sin((t / 1.25) * Math.PI) ** 1.2
      if (i >= next) { x = loud * (0.7 + rnd() * 0.6) * 9; next = i + Math.floor((rate / (34 - t * 8)) * (0.85 + rnd() * 0.3)) }
      x += (rnd() * 2 - 1) * 0.25 * loud
    } else if (t > 1.5) x = (rnd() * 2 - 1) * 0.22 * Math.sin(((t - 1.5) / 1.1) * Math.PI)
    out[i] = nose[0](x) + nose[1](x) * 0.8 + nose[2](x) * 0.3
  }
  return level(out, 0.8)
}
