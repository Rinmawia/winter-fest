/** A stand-in for Supabase on 127.0.0.1:9999, for trying stall ads and charity gifts locally: run it, then `wrangler dev --var SUPABASE_URL:http://127.0.0.1:9999 --var SUPABASE_KEY:x`. The token tok-owner signs in as the owner of two businesses, at stalls 5 and 9; tok-new as a business without a stall. */
import http from 'node:http'
const user = { id: 'u-owner', aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const biz = { id: '00000000-0000-4000-8000-0000000000b1', owner: 'u-owner', stall: 5, status: 'approved', name: 'Momo Hut', category: 'momo', tagline: 'Hot', about: '', color: '#e5383b', logo_path: null, phone: '', email: '', website: '', instagram: '', contact_name: '', address: '', note: '', created_at: '2026-01-01' }
const biz2 = { ...biz, id: '00000000-0000-4000-8000-0000000000b2', stall: 9, name: 'Puan Corner', color: '#38a3ff', created_at: '2026-01-02' }
http.createServer((q, r) => {
  r.setHeader('access-control-allow-origin', '*'); r.setHeader('access-control-allow-headers', '*'); r.setHeader('access-control-allow-methods', '*'); r.setHeader('access-control-expose-headers', '*')
  if (q.method === 'OPTIONS') return r.end()
  const u = new URL(q.url, 'http://x')
  console.log(q.method, u.pathname, u.search.slice(0, 80))
  r.setHeader('content-type', 'application/json')
  if (u.pathname === '/rest/v1/businesses') {
    if ((q.headers.accept || '').includes('vnd.pgrst.object')) return r.end(JSON.stringify(biz))
    // One product with a button (needs the 20261223190000 columns, asked for as cta_kind)
    const goods = u.searchParams.get('select')?.includes('cta_kind') ? [{ id: 'p1', name: 'Pork momo', about: 'Ten pieces, steamed', price_paise: 12000, image_path: null, created_at: '2026-12-01', cta_kind: 'whatsapp', cta_label: 'Order on WhatsApp', cta_url: '+91 98765 43210' }] : []
    if (u.searchParams.get('select')?.startsWith('owner,')) return r.end(JSON.stringify([biz, biz2].map((b, i) => ({ ...b, products: i ? [] : goods }))))
    if (u.searchParams.get('owner')) return r.end(JSON.stringify([biz, biz2]))
    return r.end(JSON.stringify([biz, biz2].map((b) => ({ ...b, owner: undefined, products: [] }))))
  }
  if (u.pathname === '/rest/v1/products') return r.end('[]')
  if (u.pathname === '/auth/v1/user') {
    const t = (q.headers.authorization || '').replace('Bearer ', '')
    if (t === 'tok-owner') return r.end(JSON.stringify(user))
    if (t === 'tok-new') return r.end(JSON.stringify({ ...user, id: 'u-new', email: 'new@example.com' }))
    r.statusCode = 401; return r.end('{}')
  }
  if (u.pathname.startsWith('/rest/v1/rpc')) return r.end('false')
  r.statusCode = 404; r.end('[]')
}).listen(9999)
