import { cricketSamples, deerSamples, fallsSamples, frogSamples, geckoSamples, hootSamples, laughSamples, nightjarSamples, plopSamples, riverSamples, screamSamples, twigSamples, windSamples } from './hillVoice.ts'

/** Makes the hill's sounds away from the page, as the longer ones would stop the picture for a moment on a phone. */
export interface Made { name: string; data: Float32Array<ArrayBuffer>; rate: number }
const RATE = 24000
const ALL: [string, (rate: number) => Float32Array, number][] = [
  ['river', riverSamples, 16000], ['falls', fallsSamples, 16000], ['plop', plopSamples, RATE], ['frog', frogSamples, RATE],
  ['crickets', cricketSamples, RATE], ['wind', windSamples, 8000], ['hoot', hootSamples, RATE], ['hoot2', hootSamples, RATE],
  ['scream', screamSamples, RATE], ['laugh', laughSamples, RATE],
  ['nightjar', nightjarSamples, RATE], ['gecko', geckoSamples, RATE], ['deer', deerSamples, RATE], ['twig', twigSamples, RATE],
]
self.onmessage = () => {
  for (const [name, make, rate] of ALL) {
    const data = make(rate) as Float32Array<ArrayBuffer>
    ;(self as unknown as Worker).postMessage({ name, data, rate } satisfies Made, [data.buffer])
  }
  ;(self as unknown as Worker).postMessage(null)
}
