import { useFrame } from '@react-three/fiber'
import { Anim, type AvatarLook, type ItemId, PhoneBit, type PlayerInfo, RIDES } from '@winter-fest/shared'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Ent, ents } from '../lib/runtime.ts'
import { useStore } from '../lib/store.ts'
import { shadowTex } from './prims.tsx'

/**
 * Everybody who is not close enough for a full <Avatar>, in two draw calls: one for the bodies, one
 * for the shadows. The graphics card moves the limbs, so a person costs a position per frame.
 */
const START = 256
const PART = { body: 0, head: 1, armL: 2, armR: 3, legL: 4, legR: 5, item: 6 } as const
const COLOR = { skin: 0, top: 1, sleeve: 2, leg: 3, hair: 4, hat: 5, item: 6, dark: 7 } as const
const PAINTS = ['skin', 'top', 'sleeve', 'leg', 'hair', 'hat', 'item'] as const
/** What the item box looks like: nothing, a stick, something in the hand, a phone light, a board under the feet. */
const ITEM = { none: 0, stick: 1, thing: 2, light: 3, board: 4 } as const

type V3 = [number, number, number]
const box = (s: V3, at: V3, part: number, color: number) => {
  const g = new THREE.BoxGeometry(...s).translate(...at)
  g.deleteAttribute('uv')
  const n = g.attributes.position.count
  g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? color : part)), 2))
  return g
}
/** Same proportions as Avatar.tsx. Limbs are drawn around their joint, see `joint` in the shader. */
const BODY = mergeGeometries([
  box([0.23, 0.73, 0.27], [0, -0.355, 0.01], PART.legL, COLOR.leg),
  box([0.23, 0.73, 0.27], [0, -0.355, 0.01], PART.legR, COLOR.leg),
  box([0.55, 0.68, 0.33], [0, 1.05, 0], PART.body, COLOR.top),
  box([0.19, 0.46, 0.23], [0, -0.2, 0], PART.armL, COLOR.sleeve),
  box([0.19, 0.46, 0.23], [0, -0.2, 0], PART.armR, COLOR.sleeve),
  box([0.16, 0.16, 0.19], [0, -0.51, 0], PART.armL, COLOR.skin),
  box([0.16, 0.16, 0.19], [0, -0.51, 0], PART.armR, COLOR.skin),
  box([0.42, 0.42, 0.4], [0, 0.22, 0], PART.head, COLOR.skin),
  box([0.06, 0.09, 0.02], [0.1, 0.25, 0.205], PART.head, COLOR.dark),
  box([0.06, 0.09, 0.02], [-0.1, 0.25, 0.205], PART.head, COLOR.dark),
  box([0.47, 0.16, 0.45], [0, 0.42, -0.01], PART.head, COLOR.hair),
  box([0.47, 0.3, 0.1], [0, 0.28, -0.19], PART.head, COLOR.hair),
  box([0.49, 0.2, 0.47], [0, 0.47, 0], PART.head, COLOR.hat),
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
else if (a == ${Anim.sit}) { aL = aR = -.5; lL = lR = -1.5; hop = -.62; }
else if (a == ${Anim.ride}) { aL = aR = -.25; zL = .75; zR = -.75; hop = .12; sway = -1.25; }
else if (a == ${Anim.sip}) { aL = 0.; aR = -1.7; zR = .5; }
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
if (part == ${PART.armL}) { body.yz = turn(aL) * body.yz; body.xy = turn(zL) * body.xy; body += vec3(.35, 1.34, 0.); }
if (part == ${PART.armR}) { body.yz = turn(aR) * body.yz; body.xy = turn(zR) * body.xy; body += vec3(-.35, 1.34, 0.); }
if (part == ${PART.item} && held != ${ITEM.board}) {
  // It stays upright in the hand
  vec3 hand = vec3(0., -.55, 0.);
  hand.yz = turn(aR) * hand.yz; hand.xy = turn(zR) * hand.xy;
  body += hand + vec3(-.35, 1.34, 0.);
}
if (part == ${PART.legL}) { body.yz = turn(lL) * body.yz; body += vec3(.13, .72, 0.); }
if (part == ${PART.legR}) { body.yz = turn(lR) * body.yz; body += vec3(-.13, .72, 0.); }
if (part == ${PART.head}) body.y += 1.4;
vec4 c = col == ${COLOR.skin} ? skin : col == ${COLOR.top} ? top : col == ${COLOR.sleeve} ? sleeve : col == ${COLOR.leg} ? leg : col == ${COLOR.hair} ? hair : col == ${COLOR.hat} ? hat : col == ${COLOR.item} ? item : vec4(.07, .08, .1, 0.);
// Hair and hats that are not there have no size
if ((col == ${COLOR.hair} || col == ${COLOR.hat}) && c.a < .5) body = vec3(0.);
paint = c.rgb * c.rgb;
shine = col == ${COLOR.item} ? c.a : 0.;
float heading = who.w + sway;
body.y += bob;
body.xz = turn(-heading) * body.xz;
facing.xz = turn(-heading) * facing.xz;
body = body * act.w + who.xyz;
`
const now = { value: 0 }
const bodyMat = new THREE.MeshLambertMaterial()
bodyMat.onBeforeCompile = (s) => {
  s.uniforms.now = now
  s.vertexShader = s.vertexShader.replace('void main() {', `${HEAD}void main() {\n${MOVE}`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = facing;').replace('#include <begin_vertex>', 'vec3 transformed = body;')
  s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 paint;\nvarying float shine;\nvoid main() {')
    .replace('#include <color_fragment>', 'diffuseColor.rgb = paint * (1. - shine);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += paint * shine;')
}
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
shadowMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 who;\nattribute vec4 act;\nvoid main() {')
    .replace('#include <begin_vertex>', 'vec3 transformed = position * act.w + vec3(who.x, who.y + .03, who.z);')
}
const SHADOW = new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2)

const copyOf = (g: THREE.BufferGeometry) => {
  const out = new THREE.InstancedBufferGeometry()
  out.index = g.index
  for (const [k, v] of Object.entries(g.attributes)) out.setAttribute(k, v)
  return out
}
const c3 = new THREE.Color()

class Field {
  size = 0
  top = 0
  who!: THREE.InstancedBufferAttribute
  act!: THREE.InstancedBufferAttribute
  paint = {} as Record<(typeof PAINTS)[number], THREE.InstancedBufferAttribute>
  body = new THREE.Mesh(copyOf(BODY), bodyMat)
  shadow = new THREE.Mesh(copyOf(SHADOW), shadowMat)
  /** What each place was last painted with. */
  drawn: (PlayerInfo | undefined)[] = []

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
  dress(n: number, info: PlayerInfo) {
    this.drawn[n] = info
    const { outfit, skin, top, bottom, accessories: on, hair, hairColor }: AvatarLook = info.look
    const coat = outfit === 'santa' ? '#c81e2b' : outfit === 'suit' ? '#1b2230' : top
    this.color('skin', n, skin)
    this.color('top', n, coat)
    this.color('sleeve', n, outfit === 'tee' || outfit === 'dress' ? skin : coat)
    this.color('leg', n, outfit === 'santa' || outfit === 'suit' ? coat : bottom)
    this.color('hair', n, hair === 'none' ? null : hairColor)
    this.color('hat', n, on.includes('santaHat') ? '#d4202e' : on.includes('beanie') ? top : on.includes('antlers') ? '#8a5535' : on.includes('headphones') ? '#1d2530' : null)
    const [kind, hex, glow] = itemOf(info)
    this.color('item', n, hex, glow)
    this.act.setZ(n, kind)
  }
}
const LOOKS: Record<ItemId, [number, string, number]> = {
  glowstick: [ITEM.stick, '#5ff0b0', 1], sparkler: [ITEM.stick, '#ffe9a8', 1], candyCane: [ITEM.stick, '#e5383b', 0.2], snowball: [ITEM.thing, '#f4fbff', 0.4], cocoa: [ITEM.thing, '#d4202e', 0], foamHand: [ITEM.thing, '#ffb84d', 0.25],
  gift: [ITEM.thing, '#2fb58a', 0], guitar: [ITEM.thing, '#e5383b', 0], gelBlaster: [ITEM.thing, '#2f6fed', 0.1], skateboard: [ITEM.none, '#e5383b', 0], scooter: [ITEM.none, '#2f6fed', 0],
}
/** Alpha of zero would mean no color, so nothing glows by a hair. */
function itemOf({ hold, phone }: PlayerInfo): [number, string, number] {
  if (phone & PhoneBit.light) return [ITEM.light, '#ffffff', 1]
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
      if (!info || e.obj || hidden.has(e.id)) continue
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
  a[e.n * 4] = e.pose.link === 'carried' ? Anim.sit : e.anim
  a[e.n * 4 + 1] = (e.n * 0.618) % 10
  a[e.n * 4 + 2] = e.anim === Anim.ride && info.hold && RIDES[info.hold] ? ITEM.board : itemOf(info)[0]
  a[e.n * 4 + 3] = 1
}
