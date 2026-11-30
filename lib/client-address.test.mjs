import assert from 'node:assert/strict'
import test from 'node:test'

import { clientAddressFrom } from './client-address.ts'

const h = (o) => new Headers(o)

test('on App Hosting the platform header wins over anything the client wrote', () => {
  const env = { FIREBASE_CONFIG: '{}' }
  assert.equal(clientAddressFrom(h({ 'x-fah-client-ip': '203.0.113.9', 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), env), '203.0.113.9')
})

test('without the platform header it falls back to the first forwarded entry, as before', () => {
  assert.equal(clientAddressFrom(h({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), { FIREBASE_CONFIG: '{}' }), '1.2.3.4')
  // off App Hosting a client-sent platform header is ignored
  assert.equal(clientAddressFrom(h({ 'x-fah-client-ip': '9.9.9.9', 'x-forwarded-for': '1.2.3.4' }), {}), '1.2.3.4')
  assert.equal(clientAddressFrom(h({}), {}), 'unknown')
})
