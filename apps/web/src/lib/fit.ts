/**
 * Fits the chosen UI size to the screen.
 *
 * The layout was tuned at the small size. Above it, two things keep every control on screen and
 * apart: the size is capped so the screen is never narrower than 360 or shorter than 380 UI pixels,
 * and every width and height breakpoint in the style sheets grows by the same factor, so a bigger UI
 * switches to the compact arrangement exactly as a smaller screen would.
 */
const BASE = 0.86
const original = new WeakMap<CSSMediaRule, string>()
let factor = 1

/** The size actually used for a chosen one, on this screen. */
export function fitUi(chosen: number) {
  if (chosen <= BASE) return chosen
  const cap = Math.min(innerWidth / 360, innerHeight / 380)
  return Math.max(BASE, Math.min(chosen, cap))
}

function scaleRules(rules: CSSRuleList) {
  for (const r of Array.from(rules)) {
    if (r instanceof CSSMediaRule) {
      if (!original.has(r)) original.set(r, r.media.mediaText)
      const text = original.get(r)!
      const next = factor === 1 ? text : text.replace(/(\d+(?:\.\d+)?)px/g, (_, n: string) => `${Math.round(Number(n) * factor)}px`)
      if (r.media.mediaText !== next) r.media.mediaText = next
    }
    if ('cssRules' in r && (r as CSSGroupingRule).cssRules) scaleRules((r as CSSGroupingRule).cssRules)
  }
}

function apply() {
  for (const sheet of Array.from(document.styleSheets)) {
    try { scaleRules(sheet.cssRules) } catch { /* another origin's sheet */ }
  }
}

let watching = false
/** Sets the UI size on the page, now and whenever the window changes. */
export function setUi(chosen: number) {
  const root = document.documentElement
  const run = () => {
    const ui = fitUi(chosen)
    root.style.setProperty('--ui', String(ui))
    factor = Math.max(1, ui / BASE)
    apply()
  }
  run()
  onResize = run
  if (watching) return
  watching = true
  addEventListener('resize', () => onResize())
  // Style sheets that load later (with a lazy part of the app) get the same treatment
  new MutationObserver(() => apply()).observe(document.head, { childList: true })
}
let onResize = () => {}
