import assert from 'node:assert/strict'
import test from 'node:test'

import { canonicalThumbQuery, THUMB_MAX_BYTES, thumbUpstreamOk, thumbUrl } from './thumb.ts'

test('images and generic uploads within the byte limit are resized; known non-images are not', () => {
  assert.equal(thumbUpstreamOk('image/jpeg', '2400000'), true)
  assert.equal(thumbUpstreamOk('image/webp', null), true)          // no length: the streamed read enforces the cap
  // photos uploaded before RM20283 carry a generic type
  assert.equal(thumbUpstreamOk('application/octet-stream', '100'), true)
  assert.equal(thumbUpstreamOk('binary/octet-stream', '100'), true)
  assert.equal(thumbUpstreamOk(null, '100'), true)
  assert.equal(thumbUpstreamOk('video/mp4', '100'), false)
  assert.equal(thumbUpstreamOk('text/html', '100'), false)
  assert.equal(thumbUpstreamOk('application/json', '100'), false)
  assert.equal(thumbUpstreamOk('image/png', String(THUMB_MAX_BYTES + 1)), false)
  assert.equal(thumbUpstreamOk('image/png', 'lots'), false)
})

test('a thumbnail has one address: extra parameters are sent to it', () => {
  const src = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2Fa.jpg?alt=media&token=t'
  const own = new URL('https://x.test' + thumbUrl(src, 240))
  assert.equal(canonicalThumbQuery(own.searchParams), null)        // the links the site makes are already canonical
  const busted = new URL(own.href + '&x=123')
  const again = canonicalThumbQuery(busted.searchParams)
  assert.ok(again)
  assert.equal(new URLSearchParams(again).get('u'), src)
  assert.equal(canonicalThumbQuery(new URLSearchParams('u=a&w=96')), 'w=96&u=a')   // order matters for the cache key
  assert.equal(canonicalThumbQuery(new URLSearchParams('w=96')), null)            // missing u: the route's own 400
})
