import * as THREE from 'three'

const frustum = new THREE.Frustum()
const m = new THREE.Matrix4()

/**
 * For something long that one stands in the middle of: draws only the stretch the camera sees, still in one draw call.
 * The triangles are sorted along `axis` into `parts`, and from the first part in view to the last one they are drawn.
 */
export function stretched(geo: THREE.BufferGeometry, axis: 'x' | 'z', parts: number): THREE.BufferGeometry {
  const pos = geo.attributes.position
  const old = geo.index
  const n = (old ? old.count : pos.count) / 3
  const at = (i: number) => (old ? old.getX(i) : i)
  const get = (i: number) => (axis === 'x' ? pos.getX(i) : pos.getZ(i))
  const mid = Float32Array.from({ length: n }, (_, t) => get(at(t * 3)) + get(at(t * 3 + 1)) + get(at(t * 3 + 2)))
  const order = Array.from(mid.keys()).sort((a, b) => mid[a] - mid[b])
  const idx = new Uint32Array(n * 3)
  const v = new THREE.Vector3()
  const boxes = Array.from({ length: parts }, () => new THREE.Box3())
  const starts = Array.from({ length: parts + 1 }, (_, p) => Math.round((p * n) / parts) * 3)
  let p = 0
  order.forEach((t, k) => {
    while (k * 3 >= starts[p + 1]) p++
    for (let c = 0; c < 3; c++) {
      idx[k * 3 + c] = at(t * 3 + c)
      boxes[p].expandByPoint(v.fromBufferAttribute(pos, idx[k * 3 + c]))
    }
  })
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.userData.stretch = { boxes, starts }
  return geo
}

/** Give this to the mesh as `onBeforeRender`. It is asked again for every camera, the stage cam's and a photo's too. */
export function showStretch(this: THREE.Mesh, _r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera, geo: THREE.BufferGeometry) {
  const { boxes, starts } = geo.userData.stretch as { boxes: THREE.Box3[]; starts: number[] }
  frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld))
  let a = 0
  let b = boxes.length
  while (a < b && !frustum.intersectsBox(boxes[a])) a++
  while (b > a && !frustum.intersectsBox(boxes[b - 1])) b--
  geo.setDrawRange(starts[a], starts[b] - starts[a])
}

const ray = new THREE.Vector3()
const ahead = new THREE.Vector3()
/** Which way a camera looks, round from north by way of east, and how far to either side it sees. In turns, 0 to 1. Half a turn when it looks steeply up or down. */
export function lookRound(camera: THREE.Camera): [way: number, side: number] {
  camera.getWorldDirection(ahead)
  const way = Math.atan2(ahead.x, -ahead.z) / (Math.PI * 2)
  let side = 0
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    ray.set(x, y, 0.5).applyMatrix4(camera.projectionMatrixInverse).transformDirection(camera.matrixWorld)
    if (ray.x * ahead.x + ray.z * ahead.z < 0.05) return [way, 0.5]
    let d = Math.atan2(ray.x, -ray.z) / (Math.PI * 2) - way
    d -= Math.round(d)
    side = Math.max(side, Math.abs(d))
  }
  return [way, side]
}
