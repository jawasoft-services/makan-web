import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// RM20934: a service-account key left in the environment must never be used.
const STRAY_KEYS = {
  FIREBASE_PROJECT_ID: 'munchies-expo',
  FIREBASE_CLIENT_EMAIL: 'old@example.test', FIREBASE_PRIVATE_KEY: 'old-key',
  GOOGLE_SHEETS_CLIENT_EMAIL: 'old-sheets@example.test', GOOGLE_SHEETS_PRIVATE_KEY: 'old-sheets-key',
}

function load(file) {
  const seen = []
  const exports = {}
  class GoogleAuth {
    constructor(options) { this.options = options; seen.push(options) }
    async getClient() { return { getAccessToken: async () => 'adc-token' } }
  }
  const modules = {
    'server-only': {},
    '@/lib/website-fixtures': { WEBSITE_FIXTURES: false },
    'next/cache': { unstable_cache: (fn) => fn },
    '@/lib/data/place-cities.json': { default: {} },
    '@/lib/firebase-admin': { getDb: () => null },
    'google-auth-library': { GoogleAuth, Impersonated: class {} },
    googleapis: { google: { auth: { GoogleAuth } } },
    'firebase-admin/app': {
      getApps: () => [],
      applicationDefault: () => 'adc',
      initializeApp: (options) => { seen.push(options); return 'app' },
    },
    'firebase-admin/firestore': { getFirestore: (app) => ({ app }), Timestamp: class {} },
  }
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  runInNewContext(code, {
    exports, console, process: { env: STRAY_KEYS },
    require(id) {
      if (id in modules) return modules[id]
      throw new Error(`Unexpected import: ${id}`)
    },
  })
  return { api: exports, seen }
}

test('Firestore signs in with ADC when a stored key is present', () => {
  const { api, seen } = load('lib/firebase-admin.ts')
  assert.equal(api.getDb().app, 'app')
  assert.deepEqual(seen.map((o) => ({ ...o })), [{ credential: 'adc', projectId: 'munchies-expo' }])
})

test('Places signs in with ADC when a stored key is present', async () => {
  const { api, seen } = load('lib/place-city.ts')
  assert.equal(await api.accessToken(), 'adc-token')
  assert.deepEqual(seen.map((o) => Object.keys(o)), [['scopes']])
})

test('Sheets signs in with ADC when a stored key is present', () => {
  const { api, seen } = load('lib/sheets-auth.ts')
  assert.deepEqual([...api.getSheetsAuth().options.scopes], ['https://www.googleapis.com/auth/spreadsheets'])
  assert.deepEqual(seen.map((o) => Object.keys(o)), [['scopes']])
})
