import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PROJECTOR, type Speaker, notForProjector, notForSpeaker, plantedId, plantedKind, soundOf, ownList, youtubeId, youtubeList } from '../src/index.ts'

const v = (title: string, category?: string, more = {}) => ({ id: 'x', title, ...(category && { category }), ...more })
test('a projector shows films, shows and songs', () => {
  for (const f of [v('The Haunted Hill', '1'), v('Scary Night | Full Horror Movie', '24'), v('Goodbye', '30'), v('Khawnglung Run Mizo film', '22'), v('Official trailer', '44'), v('Hla thar (Official Video)', '10'), v('Night of the Living Dead full movie')]) assert.equal(notForProjector(f), null, f.title)
  for (const f of [v('My lunch today', '22'), v('Funny prank movie', '1'), v('Match highlights', '17'), v('Full movie', '1', { adult: true }), v('Never gonna give you up movie', '1'), v('Something')]) assert.ok(notForProjector(f), f.title)
})
test('it sounds only through its own owner\'s speaker close by', () => {
  const at = (id: string, x: number): Speaker => ({ id, name: '', p: [x, 0, 0], ry: 0, vol: 70, song: null, at: 0 })
  const p = at(plantedId('projector', 'me'), 0)
  assert.deepEqual([plantedKind(p.id), plantedKind('me')], ['projector', 'speaker'])
  assert.equal(soundOf(p, [p, at('you', 1), at('me', PROJECTOR.link + 1)]), null)
  assert.equal(soundOf(p, [at('you', 1), at('me', PROJECTOR.link)])?.id, 'me')
})

test('a speaker plays any kind of video but age-restricted and lewd ones', () => {
  const v = (title: string, more = {}) => ({ id: 'x0000000000', title, ...more })
  for (const f of [v('Zonet News 7 PM', { category: '25' }), v('The scariest horror stories compilation'), v('Podcast episode 12'), v('Full movie', { category: '1' }), v('Funny memes'), v('Nudes of the desert'), v('Match highlights', { category: '17' })]) assert.equal(notForSpeaker(f), null, f.title)
  for (const f of [v('NSFW clip'), v('Stories 18+ only'), v('EARRAPE remix'), v('A film', { adult: true })]) assert.ok(notForSpeaker(f), f.title)
})

test('a playlist is read from links of YouTube and YouTube Music only', () => {
  assert.equal(youtubeList('https://www.youtube.com/playlist?list=PLabc_-123&si=x'), 'PLabc_-123')
  assert.equal(youtubeList('music.youtube.com/playlist?list=OLAK5uy_k'), 'OLAK5uy_k')
  const both = 'https://youtu.be/abcdefghijk?list=PLabc'
  assert.deepEqual([youtubeId(both), youtubeList(both)], ['abcdefghijk', 'PLabc'])
  for (const no of ['https://example.com/?list=PLabc', 'https://youtube.com/watch?v=abcdefghijk', 'PLabc', '', 'https://youtube.com/playlist?list=<b>']) assert.equal(youtubeList(no), null, no)
  assert.ok(ownList('RDabc') && ownList('WL') && !ownList('PLabc'))
})
