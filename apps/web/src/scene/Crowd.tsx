import { useFrame } from '@react-three/fiber'
import { poseOf, Anim, WORK_ITEM, type AvatarLook, type ItemId, PhoneBit, type PlayerInfo, RIDES, FOODS, FOOD_ITEMS, sizeOf, tallOf, worn } from '@winter-fest/shared'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Ent, ents } from '../lib/runtime.ts'
import { outOfShot } from '../lib/pod.ts'
import { useStore } from '../lib/store.ts'
import { HELMET } from './wardrobe.ts'
import { blobs, shadowTex } from './prims.tsx'

/**
 * Everybody who is not close enough for a full <Avatar>, in two draw calls: one for the bodies, one
 * for the shadows. The graphics card moves the limbs, so a person costs a position per frame.
 */
const START = 256
const PART = { body: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5, item: 6 } as const
const COLOR = { skin: 0, top: 1, sleeve: 2, leg: 3, hair: 4, hat: 5, item: 6, dark: 7, shoe: 8, shin: 9 } as const
const PAINTS = ['skin', 'top', 'sleeve', 'leg', 'hair', 'hat', 'item', 'shoe', 'shin'] as const
/** What the item box looks like: nothing, a stick, something in the hand, a phone light, a board under the feet. */
const ITEM = { none: 0, stick: 1, thing: 2, light: 3, board: 4 } as const

type V3 = [number, number, number]
const tag = (g: THREE.BufferGeometry, at: V3, part: number, color: number, size: V3 = [1, 1, 1]) => {
  g.scale(...size).translate(...at)
  g.deleteAttribute('uv')
  const n = g.attributes.position.count
  g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? color : part)), 2))
  return g
}
const box = (s: V3, at: V3, part: number, color: number) => tag(new THREE.BoxGeometry(...s), at, part, color)
const tube = (r0: number, r1: number, h: number, sides: number, at: V3, part: number, color: number, deep = 1) => tag(new THREE.CylinderGeometry(r0, r1, h, sides, 1, true), at, part, color, [1, 1, deep])
const ball = (size: V3, at: V3, part: number, color: number, down = Math.PI, sides = 9) => tag(new THREE.SphereGeometry(1, sides, down < 3 ? 4 : 6, 0, Math.PI * 2, 0, down), at, part, color, size)
/** Same proportions as wardrobe.ts, with far fewer corners. Limbs are drawn around their joint. */
const BODY = mergeGeometries([
  ...([PART.legL, PART.legR] as const).flatMap((p) => [tube(0.1, 0.098, 0.4, 6, [0, -0.16, 0], p, COLOR.leg), tube(0.092, 0.085, 0.34, 6, [0, -0.5, 0], p, COLOR.shin), box([0.13, 0.1, 0.27], [0, -0.69, 0.035], p, COLOR.shoe)]),
  tube(0.11, 0.175, 0.16, 8, [0, 1.17, 0], PART.body, COLOR.top, 0.76),
  tube(0.175, 0.18, 0.28, 8, [0, 0.95, 0], PART.body, COLOR.top, 0.8),
  tube(0.178, 0.16, 0.16, 8, [0, 0.74, 0], PART.body, COLOR.leg, 0.8),
  ...([PART.armL, PART.armR] as const).flatMap((p) => [tube(0.05, 0.078, 0.43, 5, [0, -0.17, 0], p, COLOR.sleeve), ball([0.04, 0.052, 0.045], [0, -0.44, 0], p, COLOR.skin, Math.PI, 5)]),
  ball([0.236, 0.25, 0.224], [0, 0.252, 0], PART.head, COLOR.skin),
  box([0.07, 0.085, 0.02], [0.087, 0.215, 0.205], PART.head, COLOR.dark),
  box([0.07, 0.085, 0.02], [-0.087, 0.215, 0.205], PART.head, COLOR.dark),
  ball([0.265, 0.275, 0.255], [0, 0.262, -0.022], PART.head, COLOR.hair, 1.35),
  box([0.46, 0.3, 0.13], [0, 0.22, -0.17], PART.head, COLOR.hair),
  ball([0.285, 0.27, 0.275], [0, 0.3, -0.01], PART.head, COLOR.hat, 1.3),
  box([1, 1, 1], [0, 0, 0], PART.item, COLOR.item),
])

const HEAD = /* glsl */ `
attribute vec2 kind;
attribute vec4 who;   // x, y, z, heading
attribute vec4 act;   // animation, time offset, item kind, shown
${PAINTS.map((p) => `attribute vec4 ${p};`).join('\n')}
uniform float now;
varying vec3 paint;
varying float shine;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`
const MOVE = /* glsl */ `
float t = now + act.y;
int a = int(act.x + .5);
// Left and right arm, left and right leg, hop, sway. The same numbers as in Avatar.tsx.
float aL = sin(t * 1.6) * .04, aR = -aL, zL = .06, zR = -.06, lL = 0., lR = 0., hop = 0., sway = 0.;
if (a == ${Anim.walk}) { float w = sin(t * 10.); aL = w * .8; aR = -aL; lL = -w * .8; lR = -lL; hop = abs(cos(t * 10.)) * .05; }
else if (a == ${Anim.jump}) { aL = aR = -2.7; lL = .4; lR = -.3; }
else if (a == ${Anim.wave}) { aL = 0.; aR = -2.8; zR = -.35 + sin(t * 9.) * .35; }
else if (a == ${Anim.cheer}) { aL = -2.8 + sin(t * 11.) * .25; aR = -5.6 - aL; zL = .25; zR = -.25; hop = abs(sin(t * 7.)) * .22; }
else if (a == ${Anim.dance}) { float b = sin(t * 7.); aL = -1.2 + b * .7; aR = -1.2 - b * .7; zL = .3; zR = -.3; lL = b * .3; lR = -lL; hop = abs(b) * .1; sway = sin(t * 3.5) * .5; }
else if (a == ${Anim.bounce}) { float b = abs(sin(t * 6.)); aL = aR = -2.6 + b * .3; zL = .5; zR = -.5; hop = b * .16 - .04; }
else if (a == ${Anim.twirl}) { aL = -.6; aR = -3.; zL = .6; sway = t * 7.; }
else if (a == ${Anim.duet} || a == ${Anim.dip}) { float b = sin(t * 2.6); aL = aR = -1.25; zL = .22; zR = -.22; sway = b * .2; }
else if ((a >= ${Anim.shuffle} && a <= ${Anim.salsa}) || (a >= ${Anim.otb} && a <= ${Anim.airGuitar}) || (a >= ${Anim.cheraw} && a <= ${Anim.dab})) { float b = sin(t * 8.); aL = -.8 + b * .5; aR = -.8 - b * .5; zL = .3; zR = -.3; lL = b * .4; lR = -lL; hop = abs(b) * .07; sway = sin(t * 4.) * .4; }
else if (a == ${Anim.paddle}) { float w = sin(t * 3.1); aL = -1.12 - w * .4; aR = -1.12 + w * .4; lL = lR = -1.45; hop = -.62; }
else if (a == ${Anim.fish}) { aL = -.95; aR = -1.15; zL = -.5; zR = .14; }
else if (a == ${Anim.swim}) { float w = sin(t * 3.4); aL = aR = -2.2 + w * .7; zL = .75 + w * .6; zR = -zL; lL = .6 + sin(t * 7.) * .2; lR = 1.2 - lL; }
else if (a == ${Anim.sit}) { aL = aR = -.5; lL = lR = -1.5; hop = -.64; }
else if (a == ${Anim.lie}) { aL = aR = -2.9; zL = -.35; zR = .35; }
else if (a == ${Anim.point}) { aL = -2.9; zL = -.35; aR = -1.6; zR = 0.; }
else if (a == ${Anim.sorry}) { aL = aR = -1.8 + sin(t * 5.) * .14; zL = -.4; zR = .4; lL = lR = 1.45; hop = -.6; }
else if (a == ${Anim.ride}) { aL = aR = -.25; zL = .75; zR = -.75; hop = .12; sway = -1.25; }
else if (a == ${Anim.fly}) { aL = .3; aR = -2.85; lL = .7; lR = .85; }
else if (a == ${Anim.float}) { aL = aR = -.12; zL = .72; zR = -.72; lL = .16; lR = .3; hop = .34 + sin(t * 1.7) * .09; }
else if (a == ${Anim.conjure}) { aL = -1.55 + sin(t * 3.2) * .5; aR = -3.1 - aL; hop = .14; }
else if (a == ${Anim.horn}) { aL = -1.75; zL = -.6; aR = -2.; zR = .7; }
else if (a == ${Anim.cast}) { aR = -1.6; zL = .4; }
else if (a == ${Anim.bow}) { aL = aR = -1.1; zL = -.12; zR = .12; hop = -.12; }
else if (a == ${Anim.cower}) { aL = aR = -2.42; zL = -.5; zR = .5; sway = sin(t * 41.) * .07; }
else if (a == ${Anim.roar}) { aL = aR = -2.15; zL = .95; zR = -.95; sway = sin(t * 40.) * .05; }
else if (a == ${Anim.call}) { aL = aR = -1.9; zL = .1; zR = -.1; }
else if (a == ${Anim.lifted}) { float b = sin(t * 3.4); aL = -.6 + b * .35; aR = -.6 - b * .35; zL = 1.05; zR = -1.05; lL = b * .42; lR = -lL; }
else if (a == ${Anim.sip}) { aL = 0.; aR = -1.7; zR = .5; }
else if (a == ${Anim.strum}) { aL = -.95; aR = -.75 + sin(t * 14.) * .25; zL = -.35; zR = .45; }
else if (a == ${Anim.hug}) { aL = aR = -1.3; zL = -.62; zR = .62; sway = sin(t * 2.4) * .25; }
else if (a == ${Anim.offer}) { aL = .05; aR = -1.45; }
else if (a >= ${Anim.heart} && a <= ${Anim.hairTouch}) { aL = -2.6; zL = -.5; aR = -1.7; }
int held = int(act.z + .5);
if (held > 0 && held < ${ITEM.board} && a <= ${Anim.walk}) aR = -1.1 + aR * .2;
int part = int(kind.x + .5);
int col = int(kind.y + .5);
vec3 body = position;
vec3 facing = normal;
float bob = hop;
if (part == ${PART.item}) {
  if (held == ${ITEM.stick}) body *= vec3(.08, .6, .08);
  else if (held == ${ITEM.light}) body *= vec3(.2, .26, .12);
  else if (held == ${ITEM.board}) body *= vec3(.3, .06, .95);
  else body *= held == 0 ? 0. : .26;
  if (held == ${ITEM.board}) { body.y += .1; bob = 0.; sway = 0.; }
  else body.y += .25;
}
if (part == ${PART.armL}) { body.yz = turn(aL) * body.yz; body.xy = turn(zL) * body.xy; body += vec3(.2, 1.18, 0.); }
if (part == ${PART.armR}) { body.yz = turn(aR) * body.yz; body.xy = turn(zR) * body.xy; body += vec3(-.2, 1.18, 0.); }
if (part == ${PART.item} && held != ${ITEM.board}) {
  // It stays upright in the hand
  vec3 hand = vec3(0., -.47, 0.);
  hand.yz = turn(aR) * hand.yz; hand.xy = turn(zR) * hand.xy;
  body += hand + vec3(-.2, 1.18, 0.);
}
if (part == ${PART.legL}) { body.yz = turn(lL) * body.yz; body += vec3(.088, .74, 0.); }
if (part == ${PART.legR}) { body.yz = turn(lR) * body.yz; body += vec3(-.088, .74, 0.); }
if (part == ${PART.head}) {
  // Long hair is the same block, pulled down to the shoulders
  if (col == ${COLOR.hair} && hair.a > .8 && body.y < .1) body.y -= .3;
  body.y += 1.28;
}
vec4 c = col == ${COLOR.skin} ? skin : col == ${COLOR.top} ? top : col == ${COLOR.sleeve} ? sleeve : col == ${COLOR.leg} ? leg : col == ${COLOR.hair} ? hair : col == ${COLOR.hat} ? hat : col == ${COLOR.item} ? item : col == ${COLOR.shoe} ? shoe : col == ${COLOR.shin} ? shin : vec4(.07, .08, .1, 0.);
// Hair and hats that are not there have no size
if ((col == ${COLOR.hair} || col == ${COLOR.hat}) && c.a < .3) body = vec3(0.);
paint = c.rgb * c.rgb;
shine = col == ${COLOR.item} ? c.a : 0.;
float heading = who.w + sway;
body.y += bob;
// On the back, under the sky or asleep in a tent
if (a == ${Anim.lie} || a == ${Anim.point} || a == ${Anim.sleep} || a == ${Anim.doze}) { body = vec3(body.x, body.z + .16, -body.y); facing = vec3(facing.x, facing.z, -facing.y); }
body.xz = turn(-heading) * body.xz;
facing.xz = turn(-heading) * facing.xz;
body = body * act.w + who.xyz;
`
const now = { value: 0 }
export const bodyMat = new THREE.MeshLambertMaterial()
bodyMat.onBeforeCompile = (s) => {
  s.uniforms.now = now
  s.vertexShader = s.vertexShader.replace('void main() {', `${HEAD}void main() {\n${MOVE}`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = facing;').replace('#include <begin_vertex>', 'vec3 transformed = body;')
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 paint;\nvarying float shine;\nvoid main() {')
    .replace('#include <color_fragment>', 'diffuseColor.rgb = paint * (1. - shine);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += paint * shine;')
}
/** Their shadow at the Realistic level. */
export const bodyDepth = new THREE.MeshDepthMaterial()
bodyDepth.onBeforeCompile = (s) => {
  s.uniforms.now = now
  s.vertexShader = s.vertexShader.replace('void main() {', `${HEAD}void main() {\n${MOVE}`).replace('#include <begin_vertex>', 'vec3 transformed = body;')
}
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
blobs.add(shadowMat)
shadowMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 who;\nattribute vec4 act;\nvoid main() {')
    .replace('#include <begin_vertex>', `vec3 transformed = position * act.w * (abs(act.x - ${Anim.fly + 0.5}) < .9 ? 0. : 1.) + vec3(who.x, who.y + .03, who.z);`)
}
const SHADOW = new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2)

const copyOf = (g: THREE.BufferGeometry) => {
  const out = new THREE.InstancedBufferGeometry()
  out.index = g.index
  for (const [k, v] of Object.entries(g.attributes)) out.setAttribute(k, v)
  return out
}
const c3 = new THREE.Color()
/** What of somebody shows from afar. */
export type Dressed = Pick<PlayerInfo, 'look' | 'hold' | 'phone'>

export class Field {
  size = 0
  top = 0
  who!: THREE.InstancedBufferAttribute
  act!: THREE.InstancedBufferAttribute
  paint = {} as Record<(typeof PAINTS)[number], THREE.InstancedBufferAttribute>
  body = new THREE.Mesh(copyOf(BODY), bodyMat)
  shadow = new THREE.Mesh(copyOf(SHADOW), shadowMat)
  /** What each place was last painted with. */
  drawn: (Dressed | undefined)[] = []

  constructor() {
    for (const m of [this.body, this.shadow]) {
      // Their real size is only known to the graphics card
      m.frustumCulled = false
      m.raycast = () => {}
    }
    this.grow(START)
  }
  grow(size: number) {
    this.size = size
    this.drawn = []
    for (const m of [this.body, this.shadow]) {
      const old = m.geometry as THREE.InstancedBufferGeometry
      m.geometry = copyOf(old)
      old.dispose()
    }
    const make = (a: Float32Array | Uint8Array, norm: boolean) => new THREE.InstancedBufferAttribute(a, 4, norm).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute
    this.who = make(new Float32Array(size * 4), false)
    this.act = make(new Float32Array(size * 4), false)
    for (const m of [this.body, this.shadow]) m.geometry.setAttribute('who', this.who).setAttribute('act', this.act)
    for (const p of PAINTS) this.body.geometry.setAttribute(p, (this.paint[p] = make(new Uint8Array(size * 4), true)))
  }
  color(p: (typeof PAINTS)[number], n: number, hex: string | null, a = 1) {
    const { r, g, b } = c3.set(hex ?? '#000000')
    // Stored as square roots, so dark colors keep their steps
    this.paint[p].setXYZW(n, Math.sqrt(r), Math.sqrt(g), Math.sqrt(b), hex ? a : 0)
    this.paint[p].needsUpdate = true
  }
  dress(n: number, info: Dressed) {
    this.drawn[n] = info
    const { skin, top, outer, bottom, legs, hair, hat, legend, colors: c }: AvatarLook = worn(info.look)
    const coat = outer !== 'none'
    const short = bottom === 'shorts' || bottom === 'mini' || bottom === 'tartan' || bottom === 'bike' || bottom === 'tutu' || bottom === 'tiered' || bottom === 'petals' || bottom === 'soundbars'
    this.color('skin', n, skin)
    this.color('top', n, outer === 'aurora' ? '#57b8ff' : coat ? c.outer! : top === 'shirt' || top === 'dots' ? '#f6f4ee' : c.top!)
    this.color('sleeve', n, outer === 'aurora' ? '#8a7bff' : outer === 'varsity' ? '#f1e7d0' : coat && outer !== 'vest' ? c.outer! : BARE_ARMS.has(top) ? skin : top === 'shirt' ? '#f6f4ee' : c.top!)
    this.color('leg', n, outer === 'fur' || outer === 'coat' ? c.outer! : c.bottom!)
    this.color('shin', n, !short ? c.bottom! : legs === 'none' || legs === 'socks' ? skin : c.legs!)
    this.color('shoe', n, c.shoes!)
    this.color('hair', n, hair === 'none' ? null : c.hair!, LONG.has(hair) || (legend && legend !== 'vanapa' && legend !== 'lal') ? 1 : 0.5)
    this.color('hat', n, info.hold === WORK_ITEM ? HELMET : legend === 'vanapa' || legend === 'lalruanga' ? c.hat! : hat === 'santa' ? '#c81e2b' : HATS.has(hat) ? c.hat! : null)
    const [kind, hex, glow] = itemOf(info)
    this.color('item', n, hex, glow)
    this.act.setZ(n, kind)
  }
}
const BARE_ARMS = new Set<string>(['bare', 'tank', 'tee', 'dots', 'sequin', 'halter', 'tiedye', 'holiday', 'corset', 'kawrchei', 'uniform', 'cometdress', 'soundtop'])
const LONG = new Set<string>(['bob', 'straight', 'waves', 'wolf', 'ribbon', 'pony', 'braids', 'twists', 'manbun', 'twintails', 'princess', 'longbraid', 'fadebob'])
const HATS = new Set<string>(['cap', 'beanie', 'pom', 'bucket', 'wide', 'muffs', 'back', 'flat', 'trapper', 'fedora', 'band', 'headscarf', 'bandana', 'chullo', 'catbeanie', 'frog', 'elf', 'tophat', 'stormhood', 'tricorn', 'mechahelm'])
const LOOKS: Record<ItemId, [number, string, number]> = {
  glowstick: [ITEM.stick, '#5ff0b0', 1], sparkler: [ITEM.stick, '#ffe9a8', 1], candyCane: [ITEM.stick, '#e5383b', 0.2], snowball: [ITEM.thing, '#f4fbff', 0.4], cocoa: [ITEM.thing, '#d4202e', 0], foamHand: [ITEM.thing, '#ffb84d', 0.25],
  gift: [ITEM.thing, '#2fb58a', 0], guitar: [ITEM.thing, '#e5383b', 0], gelBlaster: [ITEM.thing, '#2f6fed', 0.1], gelPistol: [ITEM.thing, '#c8742a', 0.1], gelViper: [ITEM.thing, '#1d2330', 0.2], gelLongshot: [ITEM.thing, '#6b7a88', 0.1], gelFrost: [ITEM.thing, '#5fc8ff', 0.3], gelRepeater: [ITEM.thing, '#8a7bff', 0.3], gelScatter: [ITEM.thing, '#cfeeff', 0.3], gelComet: [ITEM.thing, '#c83313', 0.2], skateboard: [ITEM.none, '#e5383b', 0], scooter: [ITEM.none, '#2f6fed', 0],
  balloon: [ITEM.stick, '#ff3b6b', 0.2], plush: [ITEM.thing, '#b98e62', 0], cottonCandy: [ITEM.stick, '#ff9fd6', 0.15], popcorn: [ITEM.thing, '#e5383b', 0], pinwheel: [ITEM.stick, '#5fd3ff', 0.2], skates: [ITEM.none, '#ff5dc8', 0], bike: [ITEM.none, HELMET, 0], hoverboard: [ITEM.none, '#8a7bff', 0.4], cityBike: [ITEM.none, '#e45b4b', 0], miniCar: [ITEM.none, '#f2b544', 0], car: [ITEM.none, '#d6e0e7', 0], sedan: [ITEM.none, '#5d87b8', 0], convertible: [ITEM.none, '#d65355', 0], suv: [ITEM.none, '#397c68', 0],
  tent: [ITEM.thing, '#e0692e', 0], tent2: [ITEM.thing, '#2f7f86', 0], tent4: [ITEM.thing, '#d9a62e', 0], fireStarter: [ITEM.thing, '#c83313', 0], rawChicken: [ITEM.thing, '#f0b9a4', 0], sticks: [ITEM.thing, '#6b4a30', 0], bamboo: [ITEM.thing, '#8fa84a', 0], leaves: [ITEM.thing, '#3f8a35', 0], vine: [ITEM.thing, '#4f7a30', 0], campChair: [ITEM.thing, '#2f6f86', 0], lantern: [ITEM.thing, '#ffd98a', 1], sleepingBag: [ITEM.thing, '#3f6d9a', 0], fairyLights: [ITEM.thing, '#ffdf9a', 0.8], bunting: [ITEM.thing, '#e5533b', 0], tentStar: [ITEM.thing, '#ffd166', 0.8], puanThrow: [ITEM.thing, '#a8202e', 0], doorRug: [ITEM.thing, '#b5533c', 0], flowerPots: [ITEM.thing, '#c8693a', 0], kettle: [ITEM.thing, '#2f7f86', 0], teaLeaves: [ITEM.thing, '#3f7a3a', 0], mug: [ITEM.thing, '#2f7f86', 0], paperCup: [ITEM.thing, '#f4efe4', 0],
  coffeeTable: [ITEM.thing, '#b98a55', 0], grinder: [ITEM.thing, '#8a5a34', 0], pourOver: [ITEM.thing, '#f4efe4', 0], frenchPress: [ITEM.thing, '#4a2a18', 0], mokaPot: [ITEM.thing, '#aab4be', 0], coffeeBeans: [ITEM.thing, '#8a5a34', 0],
  zupui5: [ITEM.thing, '#8f4d2e', 0], zupui10: [ITEM.thing, '#8f4d2e', 0],
  rod: [ITEM.stick, '#c9a25a', 0], rod2: [ITEM.stick, '#2f6f86', 0], rod3: [ITEM.stick, '#1d2330', 0], scoopNet: [ITEM.stick, '#cfe6e2', 0], bucket: [ITEM.thing, '#4f8fc0', 0], bigBucket: [ITEM.thing, '#3a8f6a', 0], lifeJacket: [ITEM.thing, '#ff7a1f', 0], snorkel: [ITEM.thing, '#7fd6e8', 0], divingGear: [ITEM.thing, '#f2b632', 0], gasTank: [ITEM.thing, '#f2b632', 0], kayak: [ITEM.thing, '#e5533b', 0], kayak2: [ITEM.thing, '#2fa08a', 0], floaty: [ITEM.thing, '#ff6f91', 0], floaty2: [ITEM.thing, '#28b5c4', 0], floaty4: [ITEM.thing, '#ffb347', 0],
  daisy: [ITEM.stick, '#fdfdf8', 0], carnation: [ITEM.stick, '#ef7fa4', 0], tulip: [ITEM.stick, '#a355c9', 0], sunflower: [ITEM.stick, '#f7b916', 0], rose: [ITEM.stick, '#c9182f', 0], lily: [ITEM.stick, '#fbf7f2', 0], senhri: [ITEM.stick, '#d92b1c', 0],
  posy: [ITEM.thing, '#f9a9c3', 0], tulipBunch: [ITEM.thing, '#e23b4e', 0], sunflowerBunch: [ITEM.thing, '#f7b916', 0], mixedBouquet: [ITEM.thing, '#f58ab0', 0], lilyBouquet: [ITEM.thing, '#f7d9e3', 0], roseBouquet: [ITEM.thing, '#c9182f', 0],
  kite: [ITEM.thing, '#ff5d8f', 0.1], ruai: [ITEM.thing, '#f4f2ec', 0], thleng: [ITEM.thing, '#e9c877', 0], proCamera: [ITEM.thing, '#1d2330', 0], speaker: [ITEM.thing, '#ff7a3d', 0], projector: [ITEM.thing, '#e8edf2', 0], knife: [ITEM.thing, '#dfe9f2', 0.1], bat: [ITEM.stick, '#f4fbff', 0.2], sword: [ITEM.stick, '#bfefff', 0.4], zopaChem: [ITEM.stick, '#cfd8e0', 0.2], firework: [ITEM.thing, '#e63e6d', 0.3], fountain: [ITEM.thing, '#2fb58a', 0.3], bomb: [ITEM.thing, '#273347', 0.4],
  ...Object.fromEntries(FOOD_ITEMS.map((f) => [f, [ITEM.thing, FOODS[f].c, 0]])) as Record<(typeof FOOD_ITEMS)[number], [number, string, number]>,
}
/** Alpha of zero would mean no color, so nothing glows by a hair. */
function itemOf({ hold, phone }: Dressed): [number, string, number] {
  if (phone & PhoneBit.light && (!hold || phone & 3)) return [ITEM.light, '#ffffff', 1]
  return hold ? LOOKS[hold] : [ITEM.none, '#000000', 0]
}

const field = new Field()
export function Crowd() {
  const players = useStore((s) => s.players)
  const blocked = useStore((s) => s.blocked)
  const hidden = useMemo(() => new Set(blocked), [blocked])
  useFrame(({ clock, camera }) => {
    now.value = clock.elapsedTime
    const f = field
    let top = 0
    let shown = 0
    for (const e of ents.values()) top = Math.max(top, e.n + 1)
    if (top > f.size) f.grow(Math.max(top, f.size * 2))
    const act = f.act.array as Float32Array
    for (let i = 0; i < Math.max(top, f.top); i++) act[i * 4 + 3] = 0
    for (const e of ents.values()) {
      const info = players[e.id]
      // Full avatars draw themselves
      if (!info || e.obj || hidden.has(e.id) || outOfShot(e.id)) continue
      if (Math.hypot(camera.position.x - e.pos.x, camera.position.y - e.pos.y - 1.2, camera.position.z - e.pos.z) < 1.7) continue
      if (f.drawn[e.n] !== info) f.dress(e.n, info)
      shown++
      place(f, e, info)
    }
    f.top = top
    f.body.visible = f.shadow.visible = shown > 0
    for (const m of [f.body, f.shadow]) (m.geometry as THREE.InstancedBufferGeometry).instanceCount = top
    if (shown) f.who.needsUpdate = f.act.needsUpdate = true
  }, -2)
  useEffect(() => () => { field.drawn = [] }, [])
  return <><primitive object={field.body} dispose={null} /><primitive object={field.shadow} dispose={null} /></>
}
function place(f: Field, e: Ent, info: PlayerInfo) {
  f.who.setXYZW(e.n, e.pos.x, e.pos.y, e.pos.z, e.ry)
  const a = f.act.array as Float32Array
  // Someone on another's shoulders keeps the standing pose far away: sitting would sink them into the carrier
  a[e.n * 4] = (e.anim === Anim.idle && poseOf(info.phone)) || e.anim
  a[e.n * 4 + 1] = (e.n * 0.618) % 10
  a[e.n * 4 + 2] = e.anim === Anim.ride && info.hold && RIDES[info.hold] ? ITEM.board : itemOf(info)[0]
  // Legends keep their own size, so a Phung towers over the crowd from afar too
  a[e.n * 4 + 3] = info.look.legend ? sizeOf(tallOf(info.look)) : 1
}
