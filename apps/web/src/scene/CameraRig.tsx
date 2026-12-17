import { useFrame, useThree } from '@react-three/fiber'
import { solidAt } from '@winter-fest/shared'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { cam, me } from '../lib/runtime.ts'

const eye = new THREE.Vector3()
const dir = new THREE.Vector3()

/** Third person orbit, pulled in by walls. Photo mode is first person or a selfie stick. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const dist = useRef(cam.dist)
  useEffect(() => {
    // Keep a useful horizontal view on tall phones
    camera.fov = size.width < size.height ? 72 : 58
    camera.near = 0.1
    camera.far = 400
    camera.updateProjectionMatrix()
  }, [camera, size])
  useFrame((_, dt) => {
    const cp = Math.cos(cam.pitch)
    dir.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp)
    eye.set(me.pos.x, me.pos.y + 1.65, me.pos.z)
    if (cam.photo) {
      if (cam.selfie) {
        // In front of the avatar, looking back at it
        camera.position.copy(eye).addScaledVector(dir, -2.3)
        camera.position.y = Math.max(0.4, camera.position.y)
        me.ry = cam.yaw + Math.PI
        camera.lookAt(eye)
      } else {
        camera.position.copy(eye)
        camera.lookAt(eye.sub(dir))
      }
      return
    }
    let free = cam.dist
    for (let d = 0.6; d <= cam.dist; d += 0.35) {
      if (solidAt(eye.x + dir.x * d, eye.y + dir.y * d, eye.z + dir.z * d)) {
        free = Math.max(0.6, d - 0.4)
        break
      }
    }
    // Snap in, ease out
    dist.current = free < dist.current ? free : dist.current + (free - dist.current) * (1 - Math.exp(-6 * dt))
    camera.position.copy(eye).addScaledVector(dir, dist.current)
    camera.position.y = Math.max(0.25, camera.position.y)
    camera.lookAt(eye)
  }, -2)
  return null
}
