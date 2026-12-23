import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type ReviewBody = {
  action?: string
  owner?: string
  businessId?: string
  status?: string
  stall?: number | null
  reviewerTelegramId?: number
}

/** What can be rented: market stalls 1 to 29, and 31 to 56 for the stores in Ramhlun North. 30 is the cafe. */
const PLOTS = Array.from({ length: 56 }, (_, i) => i + 1).filter((n) => n !== 30)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const expected = Deno.env.get('TELEGRAM_APPROVAL_SECRET')
  const supplied = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!expected || !supplied || supplied !== expected) return new Response('Unauthorized', { status: 401 })

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return json({ error: 'Approval endpoint is not configured.' }, 503)
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const body = await req.json().catch(() => null) as ReviewBody | null
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400)

  if (body.action === 'lookup') {
    if (!body.owner || !uuid.test(body.owner)) return json({ error: 'Invalid business owner.' }, 400)
    // One owner can run several businesses: the one named, or else their newest pending one
    const mine = db.from('businesses').select('id, owner, name, status, stall').eq('owner', body.owner)
    const { data: business, error } = await (body.businessId && uuid.test(body.businessId)
      ? mine.eq('id', body.businessId)
      : mine.eq('status', 'pending').order('created_at', { ascending: false })).limit(1).maybeSingle()
    if (error) return json({ error: 'Could not load the business profile.' }, 500)
    if (!business) return json({ business: null, availableStalls: [] })
    const { data: allocated, error: slotsError } = await db.from('businesses').select('stall').not('stall', 'is', null).neq('id', business.id)
    if (slotsError) return json({ error: 'Could not load available stalls.' }, 500)
    const taken = new Set((allocated ?? []).map((x) => x.stall))
    const availableStalls = business.status === 'pending' ? PLOTS.filter((n) => !taken.has(n)) : []
    return json({ business, availableStalls })
  }

  if (body.action !== 'review' || !body.businessId || !uuid.test(body.businessId) || !Number.isSafeInteger(body.reviewerTelegramId)) {
    return json({ error: 'Invalid review request.' }, 400)
  }
  if (body.status !== 'approved' && body.status !== 'rejected') return json({ error: 'Choose approve or reject.' }, 400)
  if (body.status === 'approved' && !PLOTS.includes(Number(body.stall))) {
    return json({ error: 'Choose an available stall or store.' }, 400)
  }

  const { data: current, error: readError } = await db.from('businesses').select('id, owner, name, status, stall').eq('id', body.businessId).maybeSingle()
  if (readError || !current) return json({ error: 'This business profile could not be found.' }, 404)
  if (current.status === body.status && (body.status !== 'approved' || current.stall === body.stall)) return json({ business: current, unchanged: true })
  if (current.status !== 'pending') return json({ error: `This profile is already ${current.status}.` }, 409)

  if (body.status === 'approved') {
    const { data: taken, error: slotError } = await db.from('businesses').select('id').eq('stall', body.stall).neq('id', current.id).maybeSingle()
    if (slotError) return json({ error: 'Could not check whether that stall is free.' }, 500)
    if (taken) return json({ error: `Number ${body.stall} has just been taken. Choose another available stall.` }, 409)
  }
  const { data: updated, error: updateError } = await db.from('businesses').update({
    status: body.status,
    stall: body.status === 'approved' ? body.stall : null,
    note: 'Reviewed via Telegram',
  }).eq('id', current.id).eq('status', 'pending').select('id, owner, name, status, stall').maybeSingle()
  if (updateError) return json({ error: updateError.code === '23505' ? `Number ${body.stall} has just been taken. Choose another available stall.` : 'The business profile could not be updated.' }, updateError.code === '23505' ? 409 : 500)
  if (!updated) return json({ error: 'This profile was already reviewed.' }, 409)

  const { error: auditError } = await db.from('telegram_business_reviews').insert({
    business_id: current.id, owner: current.owner, previous_status: current.status,
    new_status: body.status, stall: body.status === 'approved' ? body.stall : null,
    reviewer_telegram_id: body.reviewerTelegramId,
  })
  if (auditError) console.error('Could not audit Telegram business review', auditError.message)
  return json({ business: updated })
})
