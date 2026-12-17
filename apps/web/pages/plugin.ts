import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { missingBusiness } from '@winter-fest/shared'
import type { Plugin } from 'vite'
import { PAGES, renderInvoice, renderPage } from './content.ts'

const font = () => readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/rubik/files/rubik-latin-wght-normal.woff2'))

/** Serves the policy pages in dev and writes them as <slug>.html, which Cloudflare serves at /<slug>. */
export function pages(): Plugin {
  return {
    name: 'policy-pages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const slug = (req.url ?? '').split('?')[0].slice(1)
        if (slug === 'fonts/rubik.woff2') return void res.setHeader('content-type', 'font/woff2').end(font())
        const html = Object.hasOwn(PAGES, slug) ? renderPage(slug) : slug === 'sample-invoice' ? renderInvoice() : null
        if (html === null) return next()
        res.setHeader('content-type', 'text/html; charset=utf-8').end(html)
      })
    },
    generateBundle() {
      for (const slug of Object.keys(PAGES)) this.emitFile({ type: 'asset', fileName: `${slug}.html`, source: renderPage(slug) })
      this.emitFile({ type: 'asset', fileName: 'fonts/rubik.woff2', source: font() })
      const left = missingBusiness()
      if (left.length) this.warn(`Policy pages still show placeholders for: ${left.join(', ')}. Fill them in packages/shared/src/business.ts before applying to Razorpay.`)
    },
  }
}
