/**
 * Copies logins, businesses, products and pictures from Supabase to Cloudflare, then reads them back and compares.
 * It only reads from Supabase. See docs/accounts.md for when to run it.
 *
 *   SUPABASE_DB_URL='postgresql://…' npm run copy -w @winter-fest/server -- --to trial
 *
 * --to is local, trial or live. A copy replaces what is there, so once people use the new logins it refuses:
 * running it then would undo their sign-ups and new passwords. --replace does it anyway.
 *
 * --pictures later leaves the pictures out, for when Supabase does not hand them over (402, over its download limit).
 * --pictures only brings just them, and touches no table, so it is fine while people use the new logins.
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import pg from 'pg'

const { values: opt } = parseArgs({ options: { to: { type: 'string' }, replace: { type: 'boolean' }, pictures: { type: 'string' }, 'persist-to': { type: 'string' } } })
const TO: Record<string, { flags: string[]; bucket: string }> = {
  local: { flags: ['--local', ...(opt['persist-to'] ? ['--persist-to', opt['persist-to']] : [])], bucket: 'winter-fest-pics' },
  trial: { flags: ['--remote', '--env', 'trial'], bucket: 'winter-fest-pics-trial' },
  live: { flags: ['--remote', '--env='], bucket: 'winter-fest-pics' },
}
const to = TO[opt.to ?? '']
const from = process.env.SUPABASE_DB_URL
if (!to || !from || ![undefined, 'later', 'only'].includes(opt.pictures)) {
  console.error('Say where to with --to local, trial or live, and set SUPABASE_DB_URL to the connection string from Supabase (Connect, Session pooler). --pictures can be later or only.')
  process.exit(1)
}
const pictures = `${process.env.SUPABASE_URL ?? 'https://pxfajbngketspvacskeu.supabase.co'}/storage/v1/object/public/business`

/** What goes where. Every value becomes text, a number or null; times become ISO text. */
const TABLES: { table: string; key: string; query: string }[] = [
  { table: 'user', key: 'id', query: `SELECT id, '' AS name, lower(email) AS email, (email_confirmed_at IS NOT NULL) AS "emailVerified", created_at AS "createdAt", updated_at AS "updatedAt", raw_user_meta_data->>'claim' AS claim FROM auth.users` },
  // Better Auth keeps the password on an "account" of the kind "credential"
  { table: 'account', key: 'id', query: `SELECT id, id AS "accountId", 'credential' AS "providerId", id AS "userId", encrypted_password AS password, created_at AS "createdAt", updated_at AS "updatedAt" FROM auth.users WHERE encrypted_password <> ''` },
  { table: 'admins', key: 'user_id', query: 'SELECT user_id FROM public.admins' },
  { table: 'businesses', key: 'id', query: 'SELECT id, owner, name, tagline, about, color, category, logo_path, phone, email, website, instagram, contact_name, address, status, stall, note, created_at, updated_at FROM public.businesses' },
  { table: 'products', key: 'id', query: 'SELECT id, business, name, about, price_paise, image_path, available, cta_kind, cta_label, cta_url, created_at FROM public.products' },
  { table: 'telegram_business_reviews', key: 'id', query: 'SELECT id, business_id, owner, previous_status, new_status, stall, reviewer_telegram_id, created_at FROM public.telegram_business_reviews' },
]
type Value = string | number | null
type Row = Record<string, Value>
const plain = (v: unknown): Value => (v === null || typeof v === 'number' ? (v as number | null) : v instanceof Date ? v.toISOString() : typeof v === 'boolean' ? Number(v) : String(v))
// char(10) and char(13) keep every statement on one line, whatever people typed
const quote = (v: Value) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''").replaceAll('\r', "'||char(13)||'").replaceAll('\n', "'||char(10)||'")}'`)

const run = promisify(execFile)
const wrangler = async (...args: string[]) => (await run('wrangler', [...args, ...to.flags], { maxBuffer: 256 * 1024 * 1024, env: { ...process.env, CI: '1' } })).stdout
const ask = async (q: string) => (JSON.parse(await wrangler('d1', 'execute', 'DB', '--json', '--command', q)) as { results: Row[] }[])[0].results

// Emails and scrambled passwords pass through here, so it is for this user only and goes away at the end
const dir = mkdtempSync(join(tmpdir(), 'wf-copy-'))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))

// bigint columns here are small ids
pg.types.setTypeParser(20, Number)
const db = new pg.Client({ connectionString: from, ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(from) ? false : { rejectUnauthorized: false } })
await db.connect()
// One moment in time for all tables, and no way to change anything
await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
const data: Record<string, Row[]> = {}
for (const { table, query } of TABLES) data[table] = (await db.query(query)).rows.map((r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, plain(v)])))
const paths = (await db.query(`SELECT name FROM storage.objects WHERE bucket_id = 'business'`)).rows.map((r: { name: string }) => r.name)
await db.end()
console.log(`Supabase has ${TABLES.map((t) => `${data[t.table].length} ${t.table}`).join(', ')}, ${paths.length} pictures`)
const have = new Set(paths)
const missing = [...data.businesses.map((b) => b.logo_path), ...data.products.map((p) => p.image_path)].filter((p) => p !== null && !have.has(String(p)))
if (missing.length) console.warn(`${missing.length} pictures in use are already gone from Supabase: ${missing.join(', ')}`)

if (opt.pictures !== 'only') {
  const known = new Set(data.user.map((u) => u.id))
  const there = await ask(`SELECT id FROM "user"`)
  const strangers = there.filter((u) => !known.has(u.id)).length
  const [{ n: sessions }] = await ask('SELECT count(*) AS n FROM session')
  if ((strangers || Number(sessions)) && !opt.replace) {
    console.error(`Stopped, nothing was changed: ${opt.to} is already in use (${sessions} sign-ins, ${strangers} people who are not in Supabase). Copying again would lose what they did there. Add --replace if that is what you want.`)
    process.exit(1)
  }

  const sql = [
    ...[...TABLES].reverse().map((t) => `DELETE FROM "${t.table}";`), 'DELETE FROM session;', 'DELETE FROM verification;',
    ...TABLES.flatMap(({ table }) => data[table].map((r) => `INSERT INTO "${table}" (${Object.keys(r).map((k) => `"${k}"`).join(', ')}) VALUES (${Object.values(r).map(quote).join(', ')});`)),
  ]
  const file = join(dir, 'data.sql')
  writeFileSync(file, sql.join('\n'), { mode: 0o600 })
  await wrangler('d1', 'execute', 'DB', '--yes', '--file', file)

  for (const { table, key, query: _ } of TABLES) {
    const cols = Object.keys(data[table][0] ?? { [key]: null })
    const got = await ask(`SELECT ${cols.map((c) => `"${c}"`).join(', ')} FROM "${table}"`)
    const sorted = (rows: Row[]) => rows.map((r) => cols.map((c) => r[c])).sort((a, b) => (String(a[cols.indexOf(key)]) < String(b[cols.indexOf(key)]) ? -1 : 1))
    // Without the rows themselves, which would print people's emails
    assert.ok(JSON.stringify(sorted(got)) === JSON.stringify(sorted(data[table])), `${table} came out different. Do not switch over; run this again.`)
    console.log(`ok ${got.length} ${table}, the same on both sides`)
  }
}
if (opt.pictures === 'later') {
  console.log(`All copied to ${opt.to} except the ${paths.length} pictures. Bring them with --pictures only. Supabase was only read.`)
  process.exit(0)
}

let done = 0
const queue = [...paths]
await Promise.all(Array.from({ length: 4 }, async (_, w) => {
  for (let path = queue.pop(); path; path = queue.pop()) {
    const r = await fetch(`${pictures}/${path}`)
    if (!r.ok) throw new Error(`Supabase said ${r.status} for ${path}`)
    const at = join(dir, `${w}.jpg`)
    writeFileSync(at, new Uint8Array(await r.arrayBuffer()))
    await wrangler('r2', 'object', 'put', `${to.bucket}/${path}`, '--file', at, '--content-type', 'image/jpeg')
    if (++done % 20 === 0) console.log(`${done} of ${paths.length} pictures`)
  }
}))
console.log(`ok ${done} pictures\n${opt.pictures ? 'Pictures' : 'All'} copied to ${opt.to}. Supabase was only read.`)
