import assert from 'node:assert/strict'
import test from 'node:test'

import { CARD_WIDTH, HOST_PHOTO_KINDS, INVITE_PUBLIC_ID, PHOTO_CACHE_CONTROL, PHOTO_CACHE_SECONDS, PHOTO_MAX_BYTES, PHOTO_WIDTHS, PREVIEW_WIDTH, SUBJECT_PHOTO_KINDS, cardPhotoPath, isOwnPhoto, isStoryCard, parseCardFile, mealPhotoJpegPath, mealPhotoUrl, parsePhotoWidth, photoUpstreamOk, storageSource, subjectPhotoJpegPath, subjectPhotoUrl } from './photo.ts'

// Website photo protection (Devon, 2 Dec 2026): the addresses pages use for photos, and what the route accepts.

test('a photo address names the meal and a size, never a file', () => {
  assert.equal(mealPhotoUrl('AbC123xyz_-9', 480), '/api/photo/AbC123xyz_-9/480')
  assert.equal(mealPhotoJpegPath('AbC123xyz_-9'), '/api/photo/AbC123xyz_-9/720.jpg')
  assert.equal(subjectPhotoUrl('holder', 'ChIJknownplace01', 192), '/api/photo/x/holder/ChIJknownplace01/192')
  assert.equal(subjectPhotoJpegPath('place', 'ChIJknownplace01'), '/api/photo/x/place/ChIJknownplace01/720.jpg')
  for (const address of [mealPhotoUrl('AbC123xyz_-9', 720), subjectPhotoUrl('crown', 'ChIJknownplace01', 720)]) assert.doesNotMatch(address, /https?:|firebasestorage|token|[?&=]/)
})

test('the largest photo served is 720 wide; 960 is gone', () => {
  assert.deepEqual([...PHOTO_WIDTHS], [96, 192, 240, 480, 720])
  assert.equal(Math.max(...PHOTO_WIDTHS), 720); assert.equal(PREVIEW_WIDTH, 720)
  for (const width of PHOTO_WIDTHS) assert.deepEqual(parsePhotoWidth(String(width)), { width, jpeg: false })
  assert.deepEqual(parsePhotoWidth('720.jpg'), { width: 720, jpeg: true })
  for (const bad of ['960', '1080', '721', '48', '0', '', '480.jpg', '96.jpg', '720.png', '720.webp', '720.JPG', ' 720', '720 ', '7e2', '0720', '-720', '720/..']) assert.equal(parsePhotoWidth(bad), null, bad)
})

test('a served photo is kept for up to 29 days, not a year', () => {
  assert.equal(PHOTO_CACHE_SECONDS, 28 * 86400)
  assert.equal(PHOTO_CACHE_CONTROL, 'public, max-age=2419200, stale-while-revalidate=86400')
  // Devon, 3 Dec 2026 (30 days): 29 days in all, so a deleted account's photo is gone inside the policy's 30.
  assert.equal(PHOTO_CACHE_SECONDS + 86400, 29 * 86400)
  // s-maxage would forbid a shared cache from serving the stale copy at all; a year and `immutable` are what this replaces.
  assert.doesNotMatch(PHOTO_CACHE_CONTROL, /immutable|31536000|s-maxage/)
})

test('images and generic uploads within the byte limit are resized; known non-images are not', () => {
  assert.equal(photoUpstreamOk('image/jpeg', '2400000'), true)
  assert.equal(photoUpstreamOk('image/webp', null), true)          // no length: the streamed read enforces the cap
  // photos uploaded before RM20283 carry a generic type
  assert.equal(photoUpstreamOk('application/octet-stream', '100'), true)
  assert.equal(photoUpstreamOk('binary/octet-stream', '100'), true)
  assert.equal(photoUpstreamOk(null, '100'), true)
  assert.equal(photoUpstreamOk('video/mp4', '100'), false)
  assert.equal(photoUpstreamOk('text/html', '100'), false)
  assert.equal(photoUpstreamOk('application/json', '100'), false)
  assert.equal(photoUpstreamOk('image/png', String(PHOTO_MAX_BYTES + 1)), false)
  assert.equal(photoUpstreamOk('image/png', 'lots'), false)
})

test('the file the server fetches is only ever an object in this project\'s own bucket', () => {
  const own = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2Fa.jpg?alt=media&token=t'
  assert.equal(storageSource(own), own)
  assert.equal(storageSource(`${own}&x=1`), own)
  for (const bad of ['', '/redesign/prawns.jpg', own.replace('https://', 'http://'), own.replace('munchies-expo', 'other-project'), own.replace('.com/', '.com.evil.test/'), 'https://example.com/a.jpg']) assert.equal(storageSource(bad), null, bad)
})

// 3 Dec 2026: share cards and invite hosts' photos.
test('a card address names its subject and a language, never a file; only a meal has a story card', () => {
  assert.equal(cardPhotoPath('meal', 'AbC123xyz_-9', 'en'), '/api/photo/card/meal/AbC123xyz_-9/en.jpg')
  assert.equal(cardPhotoPath('place', 'ChIJknownplace01', 'id'), '/api/photo/card/place/ChIJknownplace01/id.jpg')
  assert.equal(cardPhotoPath('meal', 'AbC123xyz_-9', 'story'), '/api/photo/card/meal/AbC123xyz_-9/story.jpg')
  for (const address of [cardPhotoPath('profile', 'k3f9q2x7', 'en'), subjectPhotoUrl('table-host', 'AbCdEfGhIjKl', 240), subjectPhotoUrl('taste-host', 'AbCdEfGhIjKl', 192)]) assert.doesNotMatch(address, /https?:|firebasestorage|token|[?&=#]/)
  assert.equal(CARD_WIDTH, 1200)
  for (const kind of ['meal', 'place', 'profile']) { assert.equal(parseCardFile(kind, 'en.jpg'), 'en'); assert.equal(parseCardFile(kind, 'id.jpg'), 'id') }
  assert.equal(parseCardFile('meal', 'story.jpg'), 'story')
  for (const [kind, file] of [['place', 'story.jpg'], ['profile', 'story.jpg'], ['user', 'en.jpg'], ['', 'en.jpg'], ['meal', 'en'], ['meal', 'EN.jpg'], ['meal', 'en.png'], ['meal', 'de.jpg'], ['meal', '720.jpg'], ['meal', 'en.jpg/..'], ['meal', ' en.jpg'], ['meal', '']]) assert.equal(parseCardFile(kind, file), null, `${kind} ${file}`)
})

test('an invite host photo is named by the invite\'s 12-character public id; a secret cannot ride along', () => {
  assert.deepEqual([...HOST_PHOTO_KINDS], ['table-host', 'taste-host'])
  for (const kind of HOST_PHOTO_KINDS) assert.ok(SUBJECT_PHOTO_KINDS.includes(kind))
  assert.ok(INVITE_PUBLIC_ID.test('AbCdEfGh_-12'))
  for (const id of ['short', 'AbCdEfGhIjKlM', `AbCdEfGhIjKl.${'s'.repeat(43)}`, `AbCdEfGhIjKl/${'s'.repeat(43)}`, 'AbCdEfGhIjK#', '']) assert.equal(INVITE_PUBLIC_ID.test(id), false, id)
})

test('a page links a subject\'s photo or card only when the stored address is one of Makan\'s own files', () => {
  const own = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2Fa.jpg?alt=media&token=t'
  assert.equal(isOwnPhoto(own, false), true)
  for (const bad of ['', undefined, null, 7, {}, '/redesign/prawns.jpg', own.replace('https://', 'http://'), own.replace('munchies-expo', 'other-project'), 'https://example.com/a.jpg', 'https://lh3.googleusercontent.com/a/photo']) assert.equal(isOwnPhoto(bad, false), false, String(bad))
  // The fixture lane's bundled files stand in for the bucket, and nothing else does.
  assert.equal(isOwnPhoto('/redesign/prawns.jpg', true), true)
  for (const bad of [own, '/redesign/../secret.jpg', '/public/x.jpg', '']) assert.equal(isOwnPhoto(bad, true), false, bad)
})

test('a story card is one of Makan\'s own files and never the meal\'s own photo under another name', () => {
  const photo = 'https://firebasestorage.googleapis.com/v0/b/munchies-expo.firebasestorage.app/o/Meals%2Fa.jpg?alt=media&token=t'
  const card = photo.replace('Meals%2Fa.jpg', 'ShareCards%2Fa.jpg')
  assert.equal(isStoryCard(card, photo, false), true)
  assert.equal(isStoryCard(card, undefined, false), true, 'a meal with no photo can still have a card')
  // the photo's own file is not a card, whatever token or extra parameter the record gives it
  for (const same of [photo, photo.replace('token=t', 'token=other'), `${photo}&v=2`, photo.replace('?alt=media&token=t', '')]) assert.equal(isStoryCard(same, photo, false), false, same)
  for (const bad of ['', undefined, 7, 'https://example.com/card.jpg', card.replace('munchies-expo', 'other-project')]) assert.equal(isStoryCard(bad, photo, false), false, String(bad))
  assert.equal(isStoryCard('/redesign/tiramisu.jpg', '/redesign/roast.jpg', true), true)
  assert.equal(isStoryCard('/redesign/roast.jpg', '/redesign/roast.jpg', true), false)
})
