// Opt-in release check. Supply extracted official v0.7.1 and candidate .tgz
// package roots; the test never reads the user's actual Harness profile.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'

const [oldRoot, newRoot] = process.argv.slice(2)
if (!oldRoot || !newRoot) throw new Error('Usage: node tests/rename-host-compat.mjs OLD_PACKAGE_ROOT NEW_PACKAGE_ROOT')

async function loadHost(root, name, version) {
  const path = resolve(root)
  const pkg = JSON.parse(await readFile(join(path, 'package.json'), 'utf8'))
  assert.equal(pkg.name, name)
  assert.equal(pkg.version, version)
  return (await import(pathToFileURL(join(path, pkg.main)).href)).apply
}

async function withShelf(apply, exercise) {
  let route
  apply({
    effect: run => run(),
    connection: { admit: () => ({ peer: { principal: { kind: 'owner' } } }) },
    webServer: { register(value) { assert.equal(route, undefined); route = value; return () => {} } },
    logger: { info() {}, warn() {}, error() {} },
  })
  assert.equal(route.path, '/bookshelf')
  const server = createServer(route.handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const api = `http://127.0.0.1:${server.address().port}/bookshelf/api`
  try {
    return await exercise(async (path, options, expectedStatus = 200) => {
      const response = await fetch(api + path, options)
      const payload = await response.json()
      assert.equal(response.status, expectedStatus, JSON.stringify(payload))
      return payload
    })
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

const write = data => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })

test('the packaged old Host, renamed Host, restart and rollback use the same shelf', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reading-shelf-rename-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(dir, { recursive: true, force: true })
  })
  const old = await loadHost(oldRoot, 'dsh-bookshelf', '0.7.1')
  const renamed = await loadHost(newRoot, 'dsh-reading-shelf', '0.7.2')
  const epub = await readFile(new URL('./fixtures/epub-0.6.5.epub', import.meta.url))
  const { id, baseline } = await withShelf(old, async json => {
    const { book } = await json('/books?name=rename-test.epub&format=epub', { method: 'POST', body: epub }, 201)
    const { state } = await json(`/books/${book.id}/state`, write({
      progress: { chapterIndex: 1, percent: 0.25 },
      bookmarks: [{ id: 'bm_rename01', label: 'Rename test', format: 'epub', chapterIndex: 1 }],
      annotations: [{ id: 'an_rename01', type: 'highlight', chapterIndex: 1, start: 0, end: 7, quote: 'Fixture' }],
      settings: { fontSize: 21 },
    }))
    assert.equal(state.bookmarks[0].id, 'bm_rename01')
    assert.equal(state.annotations[0].id, 'an_rename01')
    assert.equal(state.progress.percent, 0.25)
    return { id: book.id, baseline: state }
  })
  const statePath = `/books/${id}/state`
  const check = async (json, expected) => {
    assert.deepEqual((await json('/books')).books.map(b => b.id), [id])
    assert.deepEqual((await json(statePath)).state, expected)
  }
  const updated = await withShelf(renamed, async json => {
    await check(json, baseline)
    const { state } = await json(statePath, write({ progress: { chapterIndex: 2, percent: 0.5 } }))
    assert.equal(state.progress.percent, 0.5)
    assert.deepEqual(state.bookmarks, baseline.bookmarks)
    assert.deepEqual(state.annotations, baseline.annotations)
    return state
  })
  await withShelf(renamed, json => check(json, updated))
  await withShelf(old, json => check(json, updated))
})
