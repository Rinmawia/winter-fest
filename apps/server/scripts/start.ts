/** Starts a server of its own with an empty database, for tests that need one. It stops with the test. */
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const quote = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`)
const PAST = '2026-01-01T00:00:00.000Z'

export async function start(port: number, vars: Record<string, string>, file?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'wf-test-'))
  const d1 = (...args: string[]) => execFileSync('wrangler', ['d1', ...args, '--local', '--persist-to', dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } })
  d1('migrations', 'apply', 'DB')
  if (file) d1('execute', 'DB', '--file', file)
  const all = { ADMIN_TOKEN: 'dev', SITE_URL: `http://localhost:${port}`, AUTH_SECRET: 'only-for-tests-0123456789abcdefgh', ...vars }
  const run = () => spawn('wrangler', ['dev', '--port', String(port), '--inspector-port', '0', '--infer-origin-from-routes=false', '--persist-to', dir, ...Object.entries(all).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: process.env.LOGS ? 'inherit' : 'ignore', detached: true })
  let srv = run()
  process.on('exit', () => {
    try { process.kill(-srv.pid!) } catch { /* already gone */ }
    rmSync(dir, { recursive: true, force: true })
  })
  const base = `http://localhost:${port}`
  const up = async () => {
    for (let i = 0; i < 100; i++) {
      if (await fetch(`${base}/api/keep`).then((r) => r.status === 204, () => false)) break
      await wait(300)
    }
  }
  await up()
  /** Stops the server and starts it again with everything it had kept, like a deploy. */
  const again = async () => {
    const gone = new Promise((r) => srv.once('exit', r))
    process.kill(-srv.pid!)
    await gone
    await wait(500)
    srv = run()
    await up()
  }
  /** Reads or changes the database behind the server's back. */
  const sql = <T = Record<string, unknown>>(q: string): T[] => {
    const at = join(dir, 'q.sql')
    writeFileSync(at, q)
    return (JSON.parse(d1('execute', 'DB', '--json', '--file', at)) as { results: T[] }[]).at(-1)!.results
  }
  /** SQL for people who are signed in: `token` is what they hand the game and the shop. */
  const people = (list: { id: string; token: string; email: string; claim?: string; verified?: boolean }[]) => list.map((u) => `INSERT INTO "user" (id, name, email, emailVerified, claim, createdAt, updatedAt) VALUES (${[u.id, '', u.email, u.verified === false ? 0 : 1, u.claim ?? null, PAST, PAST].map(quote)});
INSERT INTO session (id, userId, token, expiresAt, createdAt, updatedAt) VALUES (${[`s-${u.id}`, u.id, u.token, '2099-01-01T00:00:00.000Z', PAST, PAST].map(quote)});`).join('\n')
  return { base, sql, people, again }
}
