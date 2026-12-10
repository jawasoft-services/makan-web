import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

// Security audit 10 Dec 2026, W1: the bot check on the contact, partner and Android-waitlist forms must not
// pass everyone when its secret is missing on a deployed site. Runs the real lib/turnstile.ts with a
// controlled environment and a fake verifier; nothing here reaches Cloudflare.
const SOURCE = ts.transpileModule(readFileSync('lib/turnstile.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function load(env, verifier = null) {
  const exports = {}
  const calls = []
  const logs = { warn: [], error: [] }
  runInNewContext(SOURCE, {
    exports,
    process: { env },
    URLSearchParams,
    console: { warn: (...args) => logs.warn.push(args.join(' ')), error: (...args) => logs.error.push(args.join(' ')) },
    fetch: async (url, options) => {
      calls.push({ url: String(url), body: new URLSearchParams(String(options.body)) })
      if (!verifier) throw new Error('verifier must not be called')
      return verifier()
    },
    require(id) {
      if (id === 'server-only') return {}
      if (id === '@/lib/website-fixtures') return { WEBSITE_FIXTURES: false }
      throw new Error(`unexpected import: ${id}`)
    },
  })
  return { turnstilePassed: exports.turnstilePassed, calls, logs }
}

const answers = success => async () => ({ json: async () => ({ success }) })

test('production without the secret refuses every submission and never calls the verifier', async () => {
  const run = load({ NODE_ENV: 'production' })
  assert.equal(await run.turnstilePassed('any-token', '203.0.113.7'), false)
  assert.equal(await run.turnstilePassed(undefined, 'unknown'), false)
  assert.deepEqual(run.calls, [])
  // Said once per instance, as an error, so a missing variable shows in the logs.
  assert.equal(run.logs.error.length, 1)
  assert.match(run.logs.error[0], /TURNSTILE_SECRET_KEY not set in production/)
  assert.deepEqual(run.logs.warn, [])
})

test('local development without the secret still lets forms work', async () => {
  for (const NODE_ENV of ['development', 'test', undefined]) {
    const run = load({ NODE_ENV })
    assert.equal(await run.turnstilePassed(undefined, 'unknown'), true)
    assert.deepEqual(run.calls, [])
    assert.equal(run.logs.warn.length, 1)
    assert.deepEqual(run.logs.error, [])
  }
})

test('production with the secret passes a token the verifier accepts', async () => {
  const run = load({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'test-secret' }, answers(true))
  assert.equal(await run.turnstilePassed('good-token', '203.0.113.7'), true)
  assert.equal(run.calls.length, 1)
  assert.equal(run.calls[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
  assert.equal(run.calls[0].body.get('response'), 'good-token')
  assert.equal(run.calls[0].body.get('secret'), 'test-secret')
  assert.equal(run.calls[0].body.get('remoteip'), '203.0.113.7')
})

test('production with the secret refuses a rejected, missing or oversized token and an unreachable verifier', async () => {
  const rejected = load({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'test-secret' }, answers(false))
  assert.equal(await rejected.turnstilePassed('forged-token', 'unknown'), false)
  assert.equal(rejected.calls.length, 1)
  assert.equal(rejected.calls[0].body.has('remoteip'), false)

  const missing = load({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'test-secret' })
  for (const token of [undefined, '', 42, 'x'.repeat(2049)]) assert.equal(await missing.turnstilePassed(token, 'unknown'), false)
  assert.deepEqual(missing.calls, [])

  const down = load({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'test-secret' }, async () => { throw new Error('network') })
  assert.equal(await down.turnstilePassed('good-token', 'unknown'), false)
})
