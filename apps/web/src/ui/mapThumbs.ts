import { ARENA, ARENA_MAPS, type CoverKind, TEAMS } from '@winter-fest/shared'
import * as THREE from 'three'

/**
 * Small 3D pictures of the three Gel Blaster maps, for the map cards. They are drawn once, from
 * the same cover the arena is built from, so a new map gets its picture by itself.
 */
const W = 480
const H = 300
const COLOR: Record<CoverKind, string> = {
  wall: '#e8eef2', crate: '#c98d52', deck: '#8fb2c4', step: '#b7cfdb', stall: '#d4574a', ice: '#bfefff', bridge: '#d6eef8', rail: '#7d95a3',
}
let urls: string[] | null = null

function floorTex(i: number) {
  const c = document.createElement('canvas')
  c.width = 500
  c.height = 360
  const g = c.getContext('2d')!
  const [a, b] = ARENA_MAPS[i].floor
  const grad = g.createLinearGradient(0, 0, 500, 360)
  grad.addColorStop(0, a)
  grad.addColorStop(1, b)
  g.fillStyle = grad
  g.fillRect(0, 0, 500, 360)
  // A faint grid, and each team's base at its end
  g.strokeStyle = '#ffffff12'
  g.lineWidth = 2
  for (let x = 0; x <= 500; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 360); g.stroke() }
  for (let y = 0; y <= 360; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(500, y); g.stroke() }
  const left = TEAMS.findIndex((t) => t.x < 0)
  g.fillStyle = `${TEAMS[left].color}66`
  g.fillRect(0, 0, 34, 360)
  g.fillStyle = `${TEAMS[1 - left].color}66`
  g.fillRect(466, 0, 34, 360)
  g.fillStyle = '#ffffff22'
  g.fillRect(248, 0, 4, 360)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function drawAll(): string[] {
  const out: string[] = []
  let r: THREE.WebGLRenderer
  try {
    r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  } catch {
    return ARENA_MAPS.map(() => '')
  }
  r.setPixelRatio(1)
  r.setSize(W, H, false)
  r.shadowMap.enabled = true
  r.outputColorSpace = THREE.SRGBColorSpace
  const cx = (ARENA.x0 + ARENA.x1) / 2
  const cz = (ARENA.z0 + ARENA.z1) / 2
  const cam = new THREE.PerspectiveCamera(30, W / H, 1, 300)
  cam.position.set(cx, 44, cz + 52)
  cam.lookAt(cx, -2, cz)
  for (let i = 0; i < ARENA_MAPS.length; i++) {
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0b1d19')
    scene.add(new THREE.HemisphereLight('#eaf4ff', '#28342f', 1.9))
    const sun = new THREE.DirectionalLight('#fff1dc', 2.4)
    sun.position.set(cx - 18, 40, cz + 22)
    sun.target.position.set(cx, 0, cz)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 1, far: 120 })
    scene.add(sun, sun.target)
    const tex = floorTex(i)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.x1 - ARENA.x0, ARENA.z1 - ARENA.z0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(cx, 0, cz)
    floor.receiveShadow = true
    scene.add(floor)
    const mats = new Map<CoverKind, THREE.Material>()
    for (const c of ARENA_MAPS[i].covers) {
      const bottom = c.bottom ?? 0
      const m = mats.get(c.kind) ?? new THREE.MeshStandardMaterial({ color: COLOR[c.kind], roughness: c.kind === 'ice' || c.kind === 'bridge' ? 0.3 : 0.8 })
      mats.set(c.kind, m)
      const box = new THREE.Mesh(new THREE.BoxGeometry(c.x1 - c.x0, Math.max(0.05, c.top - bottom), c.z1 - c.z0), m)
      box.position.set((c.x0 + c.x1) / 2, (c.top + bottom) / 2, (c.z0 + c.z1) / 2)
      box.castShadow = true
      box.receiveShadow = true
      scene.add(box)
    }
    r.render(scene, cam)
    out.push(r.domElement.toDataURL('image/jpeg', 0.82))
    scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    for (const m of mats.values()) m.dispose()
    tex.dispose()
  }
  r.dispose()
  r.forceContextLoss()
  return out
}

/** The picture of map `i`, as an image URL. Empty if this device could not draw it. */
export function mapThumb(i: number): string {
  urls ??= drawAll()
  return urls[i] ?? ''
}
