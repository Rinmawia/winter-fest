import { CABINETS, TREE, streamGain } from '@winter-fest/shared'
import type * as THREE from 'three'
import otbUrl from '../assets/otb_track.mp3'
import { meowSamples, purrSamples } from './catVoice.ts'
import { get } from './store.ts'

/**
 * Everything except the YouTube stream is synthesised here and placed in the world with
 * PannerNodes. The stream lives in a cross-origin iframe that Web Audio cannot reach, so
 * its volume is set by distance instead (see scene/MainScreen.tsx).
 */
let ctx: AudioContext | null = null
let master: GainNode
/** Stage sound (the shows' music) goes through here, for its own volume setting. */
let stage: GainNode
/** Heard by this player only, and never in a video: the motors of their own drone. */
let aside: GainNode
let crowd: GainNode
/** Under water everything sounds dull. */
let ear: BiquadFilterNode
let dull = false
export function muffle(on: boolean) {
  if (!ctx || on === dull) return
  dull = on
  ear.frequency.setTargetAtTime(on ? 480 : 20_000, ctx.currentTime, on ? 0.06 : 0.12)
}
let noise: AudioBuffer

export function startAudio() {
  if (ctx) return void ctx.resume()
  ctx = new AudioContext()
  master = ctx.createGain()
  ear = ctx.createBiquadFilter()
  ear.type = 'lowpass'
  ear.frequency.value = 20_000
  master.connect(ear).connect(ctx.destination)
  aside = ctx.createGain()
  aside.connect(ctx.destination)
  setMaster(get().volume)
  stage = ctx.createGain()
  stage.connect(master)
  setStageVolume(get().stageVolume)

  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

  // Crowd murmur: slow-breathing band of noise, loudest in the pit
  const src = ctx.createBufferSource()
  src.buffer = noise
  src.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 520
  band.Q.value = 0.7
  crowd = ctx.createGain()
  crowd.gain.value = 0
  src.connect(band).connect(crowd).connect(master)
  src.start()

  loopAt(TREE.x, 5, TREE.z, musicBox, 4800)
  CABINETS.forEach((c, i) => loopAt(c.x, 1.5, c.z, (out, t) => arcadeJingle(out, t, i), 5200 + i * 900))
}

/** Where all of it comes together, for the drone's videos. Null before the first tap. */
export const soundOut = () => ctx && { ctx, master }

/** How much of everything gets through, 1 most of the time: Khuavang's silence turns it down. The stream reads it too. */
export const ears = { k: 1 }
export function setMaster(v: number) {
  if (ctx) for (const g of [master, aside]) g.gain.setTargetAtTime((v / 100) * ears.k, ctx.currentTime, 0.05)
}
export function setStageVolume(v: number) {
  if (ctx) stage.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.05)
}

function panner(x: number, y: number, z: number, ref = 5, out = master) {
  const p = ctx!.createPanner()
  p.panningModel = 'equalpower'
  p.distanceModel = 'exponential'
  p.refDistance = ref
  p.rolloffFactor = 1.6
  p.positionX.value = x
  p.positionY.value = y
  p.positionZ.value = z
  p.connect(out)
  return p
}
function loopAt(x: number, y: number, z: number, play: (out: AudioNode, t: number) => void, every: number) {
  const p = panner(x, y, z)
  const go = () => {
    if (ctx!.state === 'running' && !document.hidden) play(p, ctx!.currentTime + 0.05)
  }
  go()
  setInterval(go, every)
}
function note(out: AudioNode, t: number, hz: number, len: number, vol: number, type: OscillatorType = 'sine') {
  const o = ctx!.createOscillator()
  const g = ctx!.createGain()
  o.type = type
  o.frequency.value = hz
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + len + 0.05)
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]
const hz = (semi: number) => 523.25 * 2 ** (semi / 12)
function musicBox(out: AudioNode, t: number) {
  for (let i = 0; i < 12; i++) if (Math.random() < 0.8) note(out, t + i * 0.4, hz(SCALE[Math.floor(Math.random() * SCALE.length)]), 1.6, 0.16)
}
function arcadeJingle(out: AudioNode, t: number, i: number) {
  for (let n = 0; n < 8; n++) note(out, t + n * 0.11, hz(SCALE[(n * (i + 2)) % SCALE.length] - 12), 0.1, 0.07, 'square')
}

export type Blip = 'ping' | 'good' | 'bad' | 'tap' | 'shutter' | 'pop' | 'jump' | 'gel' | 'splat' | 'mark' | 'tick' | 'rustle' | 'tada' | 'jackpot' | 'reload' | 'swoosh' | 'bonk' | 'hush' | 'fuse'
export function blip(kind: Blip) {
  if (!ctx) return
  const t = ctx.currentTime
  if (kind === 'ping') { note(master, t, 880, 0.18, 0.12); note(master, t + 0.09, 1320, 0.25, 0.1) }
  else if (kind === 'good') { note(master, t, 660, 0.1, 0.12, 'triangle'); note(master, t + 0.06, 990, 0.14, 0.12, 'triangle') }
  else if (kind === 'bad') note(master, t, 110, 0.4, 0.18, 'sawtooth')
  else if (kind === 'tap') note(master, t, 520, 0.06, 0.08, 'triangle')
  else if (kind === 'jump') note(master, t, 300, 0.1, 0.05, 'triangle')
  else if (kind === 'splat') { burst(master, t, 0.14, 500, 0.5); burst(master, t + 0.03, 0.09, 1700, 0.2) }
  else if (kind === 'mark') note(master, t, 1500, 0.06, 0.07, 'triangle')
  else if (kind === 'reload') { burst(master, t, 0.05, 2400, 0.25); note(master, t + 0.02, 300, 0.05, 0.06, 'square'); burst(master, t + 0.32, 0.06, 1600, 0.3); note(master, t + 0.34, 420, 0.06, 0.06, 'square') }
  else if (kind === 'swoosh') { burst(master, t, 0.16, 1100, 0.28); burst(master, t + 0.04, 0.1, 2200, 0.16) }
  else if (kind === 'bonk') { note(master, t, 180, 0.12, 0.2, 'triangle'); burst(master, t, 0.08, 600, 0.4) }
  else if (kind === 'hush') burst(master, t, 0.05, 2600, 0.1)
  else if (kind === 'fuse') { burst(master, t, 0.35, 4200, 0.18); burst(master, t + 0.1, 0.3, 3000, 0.14) }
  else if (kind === 'tick') { burst(master, t, 0.025, 2600, 0.18); note(master, t, 1800, 0.03, 0.03, 'square') }
  else if (kind === 'rustle') { burst(master, t, 0.16, 3200, 0.22); burst(master, t + 0.05, 0.12, 1800, 0.16) }
  else if (kind === 'tada') {
    burst(master, t, 0.2, 1200, 0.35)
    ;[0, 4, 7, 12].forEach((s, i) => note(master, t + 0.05 + i * 0.08, hz(s), 0.5, 0.11, 'triangle'))
    note(master, t + 0.37, hz(16), 0.9, 0.08)
  }
  else if (kind === 'jackpot') {
    burst(master, t, 0.3, 900, 0.4)
    ;[0, 4, 7, 12, 16, 19, 24].forEach((s, i) => note(master, t + 0.05 + i * 0.07, hz(s), 0.6, 0.1, 'triangle'))
    for (let i = 0; i < 10; i++) note(master, t + 0.55 + i * 0.06, hz(24 + SCALE[i % SCALE.length]), 0.25, 0.05, 'square')
  }
  else if (kind === 'gel') burst(master, t, 0.06, 1500, 0.22)
  else if (kind === 'shutter') { burst(master, t, 0.05, 3000, 0.3); burst(master, t + 0.09, 0.05, 2200, 0.25) }
  else burst(master, t, 0.12, 900, 0.3)
}
function burst(out: AudioNode, t: number, len: number, freq: number, vol: number) {
  const s = ctx!.createBufferSource()
  s.buffer = noise
  const f = ctx!.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  const g = ctx!.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(out)
  s.start(t, Math.random() * 2, len + 0.02)
}
/** A one-shot at a place in the world: snowball hits, flame jets. */
export function burstAt(x: number, y: number, z: number, len: number, freq: number, vol: number) {
  if (ctx?.state === 'running') burst(panner(x, y, z, 6), ctx.currentTime, len, freq, vol)
}

/** Repeats what goes in, softer and duller each time, as off a hillside. */
function echo(out: AudioNode, gap: number, again: number, wet = 0.6) {
  const c = ctx!
  const into = c.createGain()
  const d = c.createDelay(1.5)
  const back = c.createGain()
  const dull = c.createBiquadFilter()
  const w = c.createGain()
  d.delayTime.value = gap
  back.gain.value = again
  dull.type = 'lowpass'
  dull.frequency.value = 900
  w.gain.value = wet
  into.connect(out)
  into.connect(d)
  d.connect(dull)
  dull.connect(back).connect(d)
  dull.connect(w).connect(out)
  // The loop would hold on to its nodes for good
  setTimeout(() => { into.disconnect(); d.disconnect(); dull.disconnect(); back.disconnect(); w.disconnect() }, 9000)
  return into
}
/** A gain that opens over `up` seconds, holds, and has closed after `len`. */
function swell(out: AudioNode, t: number, up: number, len: number, vol: number) {
  const g = ctx!.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + up)
  g.gain.setValueAtTime(vol, t + len * 0.55)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  g.connect(out)
  return g
}
function slide(out: AudioNode, t: number, len: number, from: number, mid: number, to: number, type: OscillatorType = 'sawtooth') {
  const o = ctx!.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(mid, t + len * 0.3)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  o.connect(out)
  o.start(t)
  o.stop(t + len + 0.1)
  return o
}
/** The Phung's roar: a throat full of gravel that trembles, the ground humming under it, and the hills answering. */
function roar(out: AudioNode, t: number) {
  const c = ctx!
  const hills = echo(out, 0.42, 0.55, 0.75)
  const len = 2.5
  const tone = c.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 3
  tone.frequency.setValueAtTime(260, t)
  tone.frequency.exponentialRampToValueAtTime(1150, t + 0.5)
  tone.frequency.exponentialRampToValueAtTime(220, t + len)
  const grit = c.createWaveShaper()
  grit.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 6))
  // The tremble: the whole voice shaken about 19 times a second
  const shake = c.createGain()
  shake.gain.value = 0.62
  const lfo = c.createOscillator()
  const deep = c.createGain()
  lfo.frequency.setValueAtTime(23, t)
  lfo.frequency.linearRampToValueAtTime(13, t + len)
  deep.gain.value = 0.38
  lfo.connect(deep).connect(shake.gain)
  lfo.start(t)
  lfo.stop(t + len + 0.1)
  const env = swell(hills, t, 0.14, len, 0.62)
  tone.connect(grit).connect(shake).connect(env)
  for (const [hz, v] of [[74, 0.5], [75.6, 0.45], [111, 0.3], [149, 0.18]]) {
    const g = c.createGain()
    g.gain.value = v
    g.connect(tone)
    slide(g, t, len, hz * 0.8, hz * 1.35, hz * 0.55)
  }
  const breath = c.createBufferSource()
  breath.buffer = noise
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 480
  band.Q.value = 0.8
  breath.connect(band).connect(shake)
  breath.start(t, 0, len)
  // Under it, what you feel more than hear
  slide(swell(out, t, 0.05, 3.2, 0.9), t, 3.2, 48, 40, 27, 'sine')
  for (const at of [0.05, 0.55, 1.05, 1.6]) { note(hills, t + at, 44, 0.4, 0.5); burst(hills, t + at, 0.14, 150, 0.5) }
}
/** A hunter's long call from the ridge: up, held, and a short cry, twice. */
function hunter(out: AudioNode, t: number) {
  const c = ctx!
  const hills = echo(out, 0.5, 0.45, 0.6)
  for (const [at, len, a, b, z, v] of [[0, 1.05, 165, 262, 247, 0.5], [1.15, 0.38, 262, 349, 294, 0.6], [1.7, 0.9, 196, 294, 175, 0.45]]) {
    const env = swell(hills, t + at, 0.08, len, v)
    // Two bands that make a buzz sound like an open mouth
    for (const [f, q, k] of [[640, 5, 1], [1080, 7, 0.6], [2500, 8, 0.15]]) {
      const m = c.createBiquadFilter()
      const g = c.createGain()
      m.type = 'bandpass'
      m.frequency.value = f
      m.Q.value = q
      g.gain.value = k * 2.2
      m.connect(g).connect(env)
      for (const bend of [1, 1.007]) slide(m, t + at, len, a * bend, b * bend, z * bend)
    }
  }
  note(out, t, 70, 0.6, 0.5)
  burst(out, t, 0.5, 300, 0.4)
}

/** Longer sounds at a place: Lalruanga's horn and spells, a Phung's step, its landing and its roar, the chief's gong, the pasaltha's call, and Khuavang's hush. */
export function soundAt(kind: 'horn' | 'spell' | 'poof' | 'step' | 'stomp' | 'roar' | 'gong' | 'hunter' | 'hush', x: number, y: number, z: number, vol = 1) {
  if (ctx?.state !== 'running') return
  const t = ctx.currentTime
  const out = panner(x, y, z, kind === 'roar' || kind === 'stomp' ? 12 : 7)
  if (kind === 'roar') roar(out, t)
  else if (kind === 'hunter') hunter(out, t)
  else if (kind === 'stomp') {
    const hills = echo(out, 0.26, 0.4, 0.5)
    note(hills, t, 58, 0.6, 0.9 * vol); note(out, t, 34, 0.95, 0.9 * vol); burst(hills, t, 0.22, 130, 1.1 * vol); burst(out, t + 0.05, 0.6, 420, 0.25 * vol)
  }
  else if (kind === 'gong') {
    // The darkhuang, a big brass gong, struck three times
    for (const [at, v] of [[0, 1], [0.7, 0.75], [1.4, 1]]) { [1, 1.49, 2.03, 2.71, 3.62].forEach((m, i) => note(out, t + at, 98 * m, 3.4 - i * 0.5, (0.34 * v) / (1 + i * 0.7))); burst(out, t + at, 0.07, 900, 0.3 * v) }
  }
  else if (kind === 'hush') [24, 19, 16, 12, 9, 7].forEach((s, i) => note(out, t + i * 0.16, hz(s), 1.8, 0.13))
  else if (kind === 'step') { note(out, t, 52, 0.28, 0.5 * vol); note(out, t, 38, 0.34, 0.4 * vol); burst(out, t, 0.1, 160, 0.5 * vol) }
  else if (kind === 'spell') [0, 4, 7, 11, 14, 19].forEach((s, i) => note(out, t + i * 0.05, hz(s), 0.5, 0.14 * vol, 'triangle'))
  else if (kind === 'poof') { burst(out, t, 0.28, 700, 0.5 * vol); note(out, t + 0.03, hz(12), 0.3, 0.1 * vol, 'triangle') }
  else {
    // A buffalo horn: two long, slightly sour notes, dark at the edges
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 620
    f.connect(out)
    for (const [at, len, h] of [[0.35, 1.2, 147], [1.6, 2.1, 196]]) { note(f, t + at, h, len, 0.5 * vol, 'sawtooth'); note(f, t + at, h * 1.006, len, 0.35 * vol, 'sawtooth') }
  }
}

/** Ears follow the avatar, facing follows the camera. */
export function updateListener(pos: THREE.Vector3, fwd: THREE.Vector3) {
  if (!ctx) return
  const l = ctx.listener
  if (l.positionX) {
    l.positionX.value = pos.x
    l.positionY.value = pos.y + 1.6
    l.positionZ.value = pos.z
    l.forwardX.value = fwd.x
    l.forwardY.value = 0
    l.forwardZ.value = fwd.z
  } else {
    // Firefox and older Safari
    l.setPosition(pos.x, pos.y + 1.6, pos.z)
    l.setOrientation(fwd.x, 0, fwd.z, 0, 1, 0)
  }
  const breathe = 0.8 + 0.2 * Math.sin(ctx.currentTime * 0.7)
  crowd.gain.setTargetAtTime(0.05 * streamGain(pos.x, pos.z) * breathe, ctx.currentTime, 0.3)
}

/**
 * OTB's track, from wherever someone does the OTB dance: everyone nearby hears it, from that dancer, in
 * step with the moves (both start at the dance's own start time). Fetched the first time anyone dances it.
 */
let otbBuf: Promise<AudioBuffer | null> | null = null
let otbReady: AudioBuffer | null = null
const loadOtb = () => (otbBuf ??= fetch(otbUrl).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((b) => (otbReady = b)).catch(() => null))
const OTB_HEAR = 38
const otbPlaying = new Map<string, { src: AudioBufferSourceNode; pan: PannerNode; at: number }>()
export interface Dancer { pos: THREE.Vector3; since: number; /** 0.8 when left out. */ loud?: number }
/** Called every frame with everyone doing the OTB dance now. `now` is the server clock, like `since`. */
export function otbMusic(dancers: Map<string, Dancer>, listener: THREE.Vector3, now: number) {
  if (!ctx || ctx.state !== 'running') return
  if (dancers.size && !otbReady) { void loadOtb(); return }
  for (const [id, p] of otbPlaying) {
    const d = dancers.get(id)
    if (!d || d.since !== p.at || d.pos.distanceTo(listener) > OTB_HEAR + 4) {
      try { p.src.stop() } catch { /* already stopped */ }
      p.pan.disconnect()
      otbPlaying.delete(id)
    }
  }
  for (const [id, d] of dancers) {
    let p = otbPlaying.get(id)
    if (!p) {
      if (d.pos.distanceTo(listener) > OTB_HEAR) continue
      const pan = panner(d.pos.x, d.pos.y + 1.4, d.pos.z, 3)
      pan.rolloffFactor = 1.3
      const src = ctx.createBufferSource()
      src.buffer = otbReady
      src.loop = true
      const g = ctx.createGain()
      g.gain.value = d.loud ?? 0.8
      src.connect(g).connect(pan)
      src.start(0, Math.max(0, (now - d.since) / 1000) % otbReady!.duration)
      p = { src, pan, at: d.since }
      otbPlaying.set(id, p)
    }
    p.pan.positionX.value = d.pos.x
    p.pan.positionY.value = d.pos.y + 1.4
    p.pan.positionZ.value = d.pos.z
  }
}

/** Eight seconds of disco at 120 beats a minute, made once: drums, a walking bass and a few plucked notes. */
function floorLoop(): AudioBuffer {
  const rate = 22050
  const beat = rate / 2
  const buf = ctx!.createBuffer(1, beat * 16, rate)
  const d = buf.getChannelData(0)
  const add = (at: number, len: number, f: (t: number) => number) => { for (let i = 0, k = Math.round(at * beat); i < len * rate; i++) d[(k + i) % d.length] += f(i / rate) }
  const tone = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t)
  // A minor, F, C, G
  const roots = [55, 43.65, 65.41, 49]
  for (let b = 0; b < 16; b++) {
    const root = roots[b >> 2]
    add(b, 0.22, (t) => Math.sin(2 * Math.PI * (48 * t + 5.5 * (1 - Math.exp(-t * 32)))) * Math.exp(-t * 15) * 0.85)
    add(b + 0.5, 0.06, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 70) * 0.2)
    if (b % 2) add(b, 0.13, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 32) * 0.34)
    ;[1, 2, 1, 1.5].forEach((m, i) => add(b + i / 4, 0.12, (t) => (tone(root * m, t) + 0.4 * tone(root * m * 2, t)) * Math.exp(-t * 14) * 0.34))
    const third = b >> 2 === 0 ? 1.2 : 1.25
    if (b % 4 !== 3) add(b + 0.5, 0.3, (t) => [4, 4 * third, 6].reduce((a, m) => a + tone(root * m, t) + 0.3 * tone(root * m * 2, t), 0) * Math.exp(-t * 11) * 0.07)
  }
  return buf
}
let floorPlaying: { src: AudioBufferSourceNode; pan: PannerNode; buf: AudioBuffer } | null = null
let floorBuf: AudioBuffer | null = null
const FLOOR_HEAR = 26
/** The dance floor in Ramhlun North, called every frame. Soft enough to talk over, and the same beat for everybody. */
export function floorMusic(on: boolean, pos: THREE.Vector3, listener: THREE.Vector3, now: number) {
  if (!ctx || ctx.state !== 'running') return
  const far = pos.distanceTo(listener)
  if (floorPlaying && (!on || far > FLOOR_HEAR + 4)) {
    floorPlaying.src.stop()
    floorPlaying.pan.disconnect()
    floorPlaying = null
  }
  if (!on || (!floorPlaying && far > FLOOR_HEAR)) return
  if (!floorPlaying) {
    const buf = (floorBuf ??= floorLoop())
    const pan = panner(pos.x, pos.y + 1.4, pos.z, 3)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const g = ctx.createGain()
    g.gain.value = 0.3
    src.connect(g).connect(pan)
    src.start(0, (now / 1000) % buf.duration)
    floorPlaying = { src, pan, buf }
  }
  const p = floorPlaying.pan
  p.positionX.value = pos.x
  p.positionY.value = pos.y + 1.4
  p.positionZ.value = pos.z
}

/** A firework going up from somewhere: a rising whistle. */
export function whistleAt(x: number, y: number, z: number, len: number) {
  if (ctx?.state !== 'running') return
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(900, t)
  o.frequency.exponentialRampToValueAtTime(2600, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(0.05, t + 0.05)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(panner(x, y, z, 10))
  o.start(t)
  o.stop(t + len + 0.05)
}
/** Its burst: a deep boom, then crackle. */
export function boomAt(x: number, y: number, z: number, crackle: boolean) {
  if (ctx?.state !== 'running') return
  const out = panner(x, y, z, 18)
  const t = ctx.currentTime
  burst(out, t, 0.7, 140, 1.4)
  burst(out, t, 0.25, 700, 0.6)
  if (crackle) for (let i = 0; i < 14; i++) burst(out, t + 0.5 + Math.random() * 0.9, 0.03, 2500 + Math.random() * 2500, 0.25)
}

/** OTB's track from the stage speakers, while their show is on the big screen. Loud in the pit, like the stream. */
let stageOtb: { src: AudioBufferSourceNode; gain: GainNode; start: number } | null = null
export function otbStageMusic(start: number | null, now: number, loud: number) {
  if (!ctx || ctx.state !== 'running') return
  if (start === null || (stageOtb && stageOtb.start !== start)) {
    if (stageOtb) {
      const old = stageOtb
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3)
      setTimeout(() => { try { old.src.stop() } catch { /* already stopped */ } old.gain.disconnect() }, 1500)
      stageOtb = null
    }
    if (start === null) return
  }
  if (!otbReady) { void loadOtb(); return }
  if (!stageOtb) {
    const src = ctx.createBufferSource()
    src.buffer = otbReady
    src.loop = true
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(gain).connect(stage)
    src.start(0, Math.max(0, (now - start) / 1000) % otbReady.duration)
    stageOtb = { src, gain, start }
  }
  stageOtb.gain.gain.setTargetAtTime(loud * 0.9, ctx.currentTime, 0.2)
}

const meows = new Map<number, AudioBuffer[]>()
const purrs = new Map<number, AudioBuffer>()
const toBuffer = (d: Float32Array) => {
  const b = ctx!.createBuffer(1, d.length, ctx!.sampleRate)
  b.getChannelData(0).set(d)
  return b
}
/**
 * A cat's meow (see catVoice.ts). Each voice keeps a few takes, from a short "mrrp" to a long
 * "meeeoow", and plays one a touch higher or lower each time.
 */
export function meowAt(x: number, y: number, z: number, voice = 1, vol = 0.22, mood = Math.random()) {
  if (ctx?.state !== 'running') return
  const key = Math.round(voice * 100)
  let takes = meows.get(key)
  if (!takes) meows.set(key, (takes = []))
  const want = Math.min(4, Math.floor(mood * 4))
  takes[want] ??= toBuffer(meowSamples(ctx.sampleRate, voice, (want + Math.random()) / 4))
  const s = ctx.createBufferSource()
  s.buffer = takes[want]
  s.playbackRate.value = 0.95 + Math.random() * 0.1
  const g = ctx.createGain()
  g.gain.value = vol * 1.6
  s.connect(g).connect(panner(x, y, z, 3))
  s.start()
}
/** A purr, `secs` long, from a few seconds of purring made once for each voice. */
export function purrAt(x: number, y: number, z: number, secs = 3, vol = 0.32, voice = 1) {
  if (ctx?.state !== 'running') return
  const key = Math.round(voice * 100)
  let buf = purrs.get(key)
  if (!buf) purrs.set(key, (buf = toBuffer(purrSamples(ctx.sampleRate, 7, voice))))
  const t = ctx.currentTime
  const s = ctx.createBufferSource()
  s.buffer = buf
  s.loop = true
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol * 1.5, t + 0.3)
  g.gain.setValueAtTime(vol * 1.5, t + Math.max(0.3, secs - 0.4))
  g.gain.exponentialRampToValueAtTime(0.0001, t + secs)
  s.connect(g).connect(panner(x, y, z, 2))
  s.start(t, Math.random() * 5)
  s.stop(t + secs + 0.05)
}
/** Small crunchy bites, for a cat at its bowl. */
export function munchAt(x: number, y: number, z: number, secs = 3) {
  if (ctx?.state !== 'running') return
  const out = panner(x, y, z, 2)
  for (let b = 0; b < secs; b += 0.28 + Math.random() * 0.2) burst(out, ctx.currentTime + b, 0.05, 2400 + Math.random() * 1200, 0.12)
}

/** A fountain cracker burning: a steady hiss with pops, for `secs`. */
export function fizzAt(x: number, y: number, z: number, secs: number) {
  if (ctx?.state !== 'running') return
  const out = panner(x, y, z, 10)
  const t = ctx.currentTime
  for (let i = 0; i < secs * 6; i++) burst(out, t + i / 6, 0.32, 5200 + Math.random() * 1800, 0.16)
  for (let i = 0; i < secs * 4; i++) burst(out, t + Math.random() * secs, 0.03, 2600 + Math.random() * 2000, 0.22)
}
/** A bomb going off close by: a heavy thump, a crack and debris. */
export function bangAt(x: number, y: number, z: number) {
  if (ctx?.state !== 'running') return
  const out = panner(x, y, z, 16)
  const t = ctx.currentTime
  burst(out, t, 0.06, 2400, 1.2)
  burst(out, t, 1.1, 90, 2)
  burst(out, t + 0.02, 0.45, 420, 0.9)
  for (let i = 0; i < 18; i++) burst(out, t + 0.15 + Math.random() * 1.2, 0.04, 1800 + Math.random() * 3000, 0.18)
}

/** Sounds made sample by sample in the background and kept here, by name (see hillVoice.ts). Until one is there, it is not heard. */
const made = new Map<string, AudioBuffer>()
export function keepSound(name: string, d: Float32Array, rate: number) {
  if (!ctx) return
  const b = ctx.createBuffer(1, d.length, rate)
  b.getChannelData(0).set(d)
  made.set(name, b)
}
/** Plays one of them at a place. `ref` is how near it is at its full loudness, `dull` cuts off everything above so many Hz, and `hills` lets the hillsides answer, 0 to 1. */
export function playAt(name: string, x: number, y: number, z: number, { vol = 1, ref = 7, pace = 1, dull = 0, hills = 0 } = {}) {
  const buffer = made.get(name)
  if (ctx?.state !== 'running' || !buffer) return
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = pace
  const g = ctx.createGain()
  g.gain.value = vol
  let out: AudioNode = panner(x, y, z, ref)
  if (hills) out = echo(out, 0.46, 0.62 * hills, 0.8 * hills)
  if (dull) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = dull
    f.connect(out)
    out = f
  }
  src.connect(g).connect(out)
  src.start()
}
/** Loops that lie under everything, like crickets: how loud each is right now. One that has been silent for a while stops. */
const beds = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; quiet: number }>()
export function bed(name: string, vol: number) {
  if (ctx?.state !== 'running') return
  let b = beds.get(name)
  if (!b) {
    const buffer = made.get(name)
    if (vol < 0.001 || !buffer) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(gain).connect(master)
    src.start()
    b = { src, gain, quiet: 0 }
    beds.set(name, b)
  }
  b.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.8)
  if (vol >= 0.001) b.quiet = 0
  else if (!b.quiet) b.quiet = ctx.currentTime
  else if (ctx.currentTime - b.quiet > 6) { b.src.stop(); b.gain.disconnect(); beds.delete(name) }
}

/** Two seconds of four small motors, made once. Every tone fits in a whole number of times, so it goes round without a click. */
function motorLoop(): AudioBuffer {
  const secs = 2
  const rate = ctx!.sampleRate
  const n = rate * secs
  const buf = ctx!.createBuffer(1, n, rate)
  const d = buf.getChannelData(0)
  // Never quite in step with each other, which is what makes it buzz
  const motors = [186, 189.5, 193, 198.5]
  const parts = [1, 0.75, 0.5, 0.42, 0.26, 0.2, 0.12, 0.08]
  for (const [m, hz] of motors.entries()) for (const [k, vol] of parts.entries()) {
    const w = (2 * Math.PI * hz * (k + 1)) / rate
    for (let i = 0; i < n; i++) d[i] += Math.sin(i * w + m * 1.7 + k * k) * vol * 0.075
  }
  // The air the propellers push: noise with the lowest and highest taken off, its end faded into its start
  const fade = Math.round(rate * 0.1)
  let low = 0, slow = 0
  const air = new Float32Array(n + fade)
  for (let i = 0; i < air.length; i++) {
    low += (Math.random() * 2 - 1 - low) * 0.32
    slow += (low - slow) * 0.06
    air[i] = (low - slow) * 0.22
  }
  for (let i = 0; i < n; i++) d[i] += i < fade ? air[i] * (i / fade) + air[n + i] * (1 - i / fade) : air[i]
  return buf
}
let motorBuf: AudioBuffer | null = null
const MOTOR_HEAR = 40
/** Most drones heard at once: the nearest. */
const MOTORS = 4
const motors = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; pan: PannerNode }>()
/** The motors of the drones in the air, each from where it flies. `push` from 0, hovering, to 1. Your own one is quieter and stays out of videos. */
export function droneMotors(all: { id: string; pos: THREE.Vector3; push: number; loud: number; own: boolean }[], listener: THREE.Vector3) {
  if (ctx?.state !== 'running') return
  const near = all.filter((d) => d.pos.distanceTo(listener) < MOTOR_HEAR + (motors.has(d.id) ? 4 : 0)).sort((a, b) => a.pos.distanceTo(listener) - b.pos.distanceTo(listener)).slice(0, MOTORS)
  const t = ctx.currentTime
  for (const [id, m] of motors) if (!near.some((d) => d.id === id)) {
    m.gain.gain.setTargetAtTime(0, t, 0.08)
    m.src.stop(t + 0.5)
    m.src.onended = () => m.pan.disconnect()
    motors.delete(id)
  }
  for (const d of near) {
    let m = motors.get(d.id)
    if (!m) {
      const src = ctx.createBufferSource()
      src.buffer = motorBuf ??= motorLoop()
      src.loop = true
      const gain = ctx.createGain()
      gain.gain.value = 0
      const pan = panner(d.pos.x, d.pos.y, d.pos.z, 4.5, d.own ? aside : master)
      src.connect(gain).connect(pan)
      src.playbackRate.value = 0.7
      src.start(0, Math.random() * 2)
      motors.set(d.id, (m = { src, gain, pan }))
    }
    // It fades to nothing by the edge, so none starts or stops within earshot
    const edge = Math.min(1, Math.max(0, (MOTOR_HEAR - d.pos.distanceTo(listener)) / 12))
    m.gain.gain.setTargetAtTime((d.own ? 0.16 : 0.42) * d.loud * edge * (0.85 + 0.3 * d.push), t, 0.12)
    m.src.playbackRate.setTargetAtTime(0.96 + 0.26 * d.push, t, 0.18)
    m.pan.positionX.value = d.pos.x
    m.pan.positionY.value = d.pos.y
    m.pan.positionZ.value = d.pos.z
  }
}
