/**
 * Where an element is on the screen, in the same pixels as a finger's clientX and clientY.
 *
 * Safari before 26.4 leaves the CSS zoom (the UI size) out of getBoundingClientRect: at size .86 it says
 * a button is further right and further down than it is, more so the closer it is to the bottom of the
 * screen. The joystick then took a pull straight down for a weak one, or for one going up.
 */
let leavesOut: boolean | null = null

function safariLeavesZoomOut() {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:0;top:0;width:100px;height:1px;zoom:.5;visibility:hidden;pointer-events:none'
  document.body.append(box)
  const { width } = box.getBoundingClientRect()
  box.remove()
  return width > 75
}

export function rectOf(el: Element) {
  const r = el.getBoundingClientRect()
  leavesOut ??= safariLeavesZoomOut()
  if (!leavesOut) return r
  let zoom = 1
  for (let e: Element | null = el; e; e = e.parentElement) zoom *= Number(getComputedStyle(e).zoom) || 1
  return new DOMRect(r.x * zoom, r.y * zoom, r.width * zoom, r.height * zoom)
}
