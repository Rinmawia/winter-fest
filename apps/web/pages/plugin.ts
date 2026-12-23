import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { missingBusiness } from '@winter-fest/shared'
import type { Plugin } from 'vite'
import { PAGES, renderInvoice, renderPage } from './content.ts'

const font = () => readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'))

/** Short links that open an app on the phone in the game. Sign-up emails use /business. */
const LINKS: Record<string, string> = { business: '/?open=shop', admin: '/?open=admin' }

/** Serves the policy pages in dev and writes them as <slug>.html, which Cloudflare serves at /<slug>. */
export function pages(): Plugin {
  return {
    name: 'policy-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const slug = (req.url ?? '').split('?')[0].slice(1)
        if (slug === 'fonts/inter.woff2') return void res.setHeader('content-type', 'font/woff2').end(font())
        if (Object.hasOwn(LINKS, slug)) return void res.writeHead(302, { location: LINKS[slug] }).end()
        const html = Object.hasOwn(PAGES, slug) ? renderPage(slug) : slug === 'sample-invoice' ? renderInvoice() : null
        if (html === null) return next()
        res.setHeader('content-type', 'text/html; charset=utf-8').end(html)
      })
    },
    generateBundle() {
      for (const slug of Object.keys(PAGES)) this.emitFile({ type: 'asset', fileName: `${slug}.html`, source: renderPage(slug) })
      this.emitFile({ type: 'asset', fileName: '_redirects', source: Object.entries(LINKS).map(([from, to]) => `/${from} ${to} 302\n`).join('') })
      // These files have a new name whenever they change, so a browser never has to ask for one again
      this.emitFile({ type: 'asset', fileName: '_headers', source: '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n' })
      this.emitFile({ type: 'asset', fileName: 'fonts/inter.woff2', source: font() })
      const left = missingBusiness()
      if (left.length) this.warn(`Policy pages still show placeholders for: ${left.join(', ')}. Fill them in packages/shared/src/business.ts before applying to Razorpay.`)
    },
  }
}
