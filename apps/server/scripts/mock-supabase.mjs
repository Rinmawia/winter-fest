/** A stand-in for Supabase on 127.0.0.1:9999, for trying stall ads and charity gifts locally: run it, then `wrangler dev --var SUPABASE_URL:http://127.0.0.1:9999 --var SUPABASE_KEY:x`. The token tok-owner signs in as the owner of stall 5, tok-new as a business without a stall. */
import http from 'node:http'
const user = { id: 'u-owner', aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const biz = { id: 'b1', owner: 'u-owner', stall: 5, status: 'approved', name: 'Momo Hut', tagline: 'Hot', about: '', color: '#e5383b', logo_path: null, phone: '', email: '', website: '', instagram: '', contact_name: '', address: '', note: '', created_at: '2026-01-01' }
http.createServer((q, r) => {
  r.setHeader('access-control-allow-origin', '*'); r.setHeader('access-control-allow-headers', '*'); r.setHeader('access-control-allow-methods', '*'); r.setHeader('access-control-expose-headers', '*')
  if (q.method === 'OPTIONS') return r.end()
  const u = new URL(q.url, 'http://x')
  console.log(q.method, u.pathname, u.search.slice(0, 80))
  r.setHeader('content-type', 'application/json')
  if (u.pathname === '/rest/v1/businesses') {
    if ((q.headers.accept || '').includes('vnd.pgrst.object')) return r.end(JSON.stringify(biz))
    if (u.searchParams.get('select')?.startsWith('owner,')) return r.end(JSON.stringify([{ ...biz, products: [] }]))
    if (u.searchParams.get('owner')) return r.end(JSON.stringify([biz]))
    return r.end(JSON.stringify([{ ...biz, owner: undefined, products: [] }]))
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
