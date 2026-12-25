import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, writeFile, mkdir, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createReadingTime } from '../host/reading-time.js'

async function fixture(t, end = Date.now()) {
  const root = await mkdtemp(join(tmpdir(), 'reading-time-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const clock = { now: end }
  const open = () => {
    const store = createReadingTime(root, id => assert.ok(id === 'a' || id === 'b'), () => clock.now)
    t.after(store.dispose)
    return store
  }
  return { root, clock, open, store: open() }
}

const span = (from, to, session = 'one', sequence = 1) => ({ session, sequence, from, to })

test('two windows, reverse delivery, retries and reopening only credit the union per book', async t => {
  const { store, clock, open } = await fixture(t)
  const end = clock.now
  const minute = 60000
  const first = span(end - 45 * minute, end - 15 * minute)
  const second = span(end - 25 * minute, end, 'two')
  await Promise.all([store.update('a', second), store.update('a', first), store.update('a', first), store.update('b', first)])
  store.dispose()
  const reopened = open()
  const summary = await reopened.summaries()
  assert.deepEqual(summary('a'), { totalMs: 45 * minute, recentMs: 45 * minute, lastAt: end })
  assert.equal(summary('b').totalMs, 30 * minute)
  clock.now += 10000
  assert.equal((await reopened.update('a', span(end + 5000, clock.now))).previous, end)
  assert.equal((await reopened.summaries())('a').totalMs, 45 * minute + 5000)
  await reopened.update('a')
  assert.equal((await reopened.summaries())('a'), undefined)
})

test('local midnight splits a session and expired intervals are compacted once', async t => {
  const midnight = new Date(2026, 0, 2).getTime()
  const { store, clock, open, root } = await fixture(t, midnight + 60000)
  const interval = span(midnight - 60000, midnight + 60000)
  await store.update('a', interval)
  store.dispose()
  clock.now = new Date(2026, 0, 15, 12).getTime()
  const next = open()
  await next.update('a', interval)
  const summary = (await next.summaries())('a')
  assert.equal(summary.totalMs, 120000)
  assert.equal(summary.recentMs, 60000)
  const saved = JSON.parse(await readFile(join(root, 'reading-time.json'), 'utf8'))
  assert.equal(saved.a.past, 60000)
  assert.deepEqual(saved.a.ranges, [[midnight, midnight + 60000]])
})

test('Host suspension is excluded, renderer throttling alone is not', async t => {
  const { store, clock } = await fixture(t)
  const start = clock.now
  for (let i = 0; i < 6; i++) {
    clock.now += 10000
    await store.update('b', span(clock.now - 1, clock.now))
  }
  clock.now += 600000
  await store.update('b', span(clock.now, clock.now))
  clock.now += 5000
  const result = await store.update('a', span(start, clock.now))
  assert.equal(result.elapsed, 65000)
  assert.equal(result.readingTime.totalMs, 65000)
})

test('invalid reports and failed disk writes leave the queue usable without crediting unconfirmed time', async t => {
  const { store, clock, root } = await fixture(t)
  const end = clock.now
  for (const data of [null, {}, span(end, end - 5), span(end, end + 60000), span(end - 100, end, '', 0)]) {
    await assert.rejects(store.update('a', data), /invalid reading interval/)
  }
  const data = span(end - 10000, end)
  const block = join(root, 'reading-time.json.tmp')
  await mkdir(block)
  await assert.rejects(store.update('a', data))
  assert.equal((await store.summaries())('a'), undefined)
  await rmdir(block)
  await store.update('a', data)
  assert.equal((await store.summaries())('a').totalMs, 10000)
})

test('a damaged book record neither breaks the shelf nor gets silently overwritten', async t => {
  const { root, clock, store } = await fixture(t)
  const path = join(root, 'reading-time.json')
  const broken = { past: 0, lastAt: clock.now, ranges: [null] }
  await writeFile(path, JSON.stringify({ a: broken }))
  const data = span(clock.now - 5000, clock.now)
  await assert.rejects(store.update('a', data), /invalid stored reading time/)
  await store.update('b', data)
  const summary = await store.summaries()
  assert.equal(summary('a'), undefined)
  assert.equal(summary('b').totalMs, 5000)
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).a, broken)
})
