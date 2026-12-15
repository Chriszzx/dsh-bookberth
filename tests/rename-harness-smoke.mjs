// Native Harness acceptance: a dedicated GitHub Actions runner, synthetic books,
// no provider credentials, and two independent install lanes.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { browserLaunchArgs, findBrowser } from './helpers/browser-env.mjs'

const base = '0b02e541de5fb4707d67c489ede5b80122b37a33'
const legacyRepo = 'github:Chriszzx/dsh-bookshelf'
const candidateRepo = 'github:Chriszzx/dsh-bookberth'
const old = 'dsh-bookshelf'
const next = 'dsh-bookberth'
const lane = process.env.BOOKSHELF_INSTALL_SOURCE
assert.ok(lane === 'github' || lane === 'archive')
assert.ok(process.env.CI && process.env.RUNNER_TEMP, 'only run on a disposable CI runner')
const root = await mkdtemp(join(process.env.RUNNER_TEMP, 'shelf-harness-'))
const home = join(root, 'harness')
const cli = join(process.env.RUNNER_TEMP, 'dsh-cli', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
const env = { ...process.env, DSH_HOME: home, CI: 'true' }
const fixture = await readFile(new URL('./fixtures/epub-0.6.5.epub', import.meta.url))
const title = 'Bookberth Migration Fixture'
const sensitive = (s) => s.replace(/https?:\/\/[^\s"'<>]+/g, '[url omitted]')

function run(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env, timeout: 180_000, maxBuffer: 20 * 1024 * 1024, windowsHide: true })
  assert.equal(result.status, 0, sensitive((result.stderr || result.error?.message || '').slice(-2600)))
  return result.stdout
}
const plugin = (...args) => run('plugin', '--profile', 'web', ...args)

async function specifiers() {
  if (lane === 'github') return [`${legacyRepo}#v0.7.1`, `${candidateRepo}#${base}`]
  const legacyFile = `${old}-0.7.1.tgz`
  const endpoint = 'https://github.com/Chriszzx/dsh-bookshelf/releases/download/v0.7.1/'
  const [response, sidecar] = await Promise.all([fetch(endpoint + legacyFile), fetch(endpoint + legacyFile + '.sha256')])
  assert.ok(response.ok && sidecar.ok, 'official v0.7.1 archive and checksum available')
  const contents = Buffer.from(await response.arrayBuffer())
  const expected = (await sidecar.text()).trim().split(/\s+/)[0]
  assert.equal(createHash('sha256').update(contents).digest('hex'), expected)
  const archive = join(root, legacyFile)
  await writeFile(archive, contents)
  const candidate = resolve('.native-candidate/.local/release/v0.7.2/dsh-bookberth-0.7.2.tgz')
  assert.equal(createHash('sha256').update(await readFile(candidate)).digest('hex'),
    (await readFile(candidate + '.sha256', 'utf8')).trim().split(/\s+/)[0])
  return [archive, candidate]
}

async function assertInstalled(name) {
  const profile = JSON.parse(await readFile(join(home, 'profiles', 'web', 'package.json'), 'utf8'))
  assert.deepEqual(profile.dsh.profile.bundles.filter(v => v === old || v === next), [name])
  const other = name === old ? next : old
  assert.ok(profile.dependencies?.[name], 'the selected bundle dependency was installed')
  assert.equal(profile.dependencies?.[other], undefined, 'old and new must not coexist')
  assert.match(run('--profile', 'web', '--dump-config'), /\bui-bookshelf\b/, 'the profile composes the shelf Host row')
}

function launch(command, args, streamName, regex, message) {
  const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let log = ''
  const ready = new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(Error(message + ': ' + sensitive(log.slice(-2500)))), 55_000)
    child.on('error', error => { clearTimeout(timer); reject(error) })
    child.on('exit', code => { clearTimeout(timer); reject(Error(`${message}: exited ${code}; ${sensitive(log.slice(-2500))}`)) })
    child[streamName].on('data', chunk => {
      log = (log + chunk).slice(-24000).replace(/\x1b\[[0-9;]*m/g, '')
      const match = log.match(regex)
      if (match) { clearTimeout(timer); resolveReady(match[1]) }
    })
    child[streamName === 'stdout' ? 'stderr' : 'stdout'].resume()
  })
  return { child, ready }
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  await Promise.race([new Promise(resolveExit => {
    child.once('exit', resolveExit)
    child.kill()
  }), delay(5_000).then(() => child.kill('SIGKILL'))])
}

async function withHarness(label, check) {
  console.log(`${lane}: ${label}`)
  const dsh = launch(process.execPath, [cli, '--profile', 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'],
    'stdout', /dsh web:\s*(http:\/\/127\.0\.0\.1:\d+\/[^\s]*)/, 'Harness did not advertise a loopback login URL')
  let chrome, socket
  try {
    const login = await dsh.ready
    assert.equal(new URL(login).hostname, '127.0.0.1')
    const browserHome = await mkdtemp(join(root, 'chrome-'))
    chrome = launch(await findBrowser(), [...browserLaunchArgs(), '--headless=new', '--disable-gpu', '--no-first-run',
      `--user-data-dir=${browserHome}`, '--remote-debugging-port=0', '--window-size=1240,900', 'about:blank'],
      'stderr', /DevTools listening on (ws:\/\/127\.0\.0\.1:[^\s]+)/, 'Chrome did not start')
    const debug = 'http://' + new URL(await chrome.ready).host
    const targets = await (await fetch(debug + '/json/list')).json()
    const page = targets.find(t => t.type === 'page' && t.url === 'about:blank')
    assert.ok(page, 'Chrome started on a fresh blank page')
    socket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((done, reject) => {
      const timer = setTimeout(() => reject(Error('DevTools connection timeout')), 10_000)
      socket.addEventListener('open', () => { clearTimeout(timer); done() }, { once: true })
      socket.addEventListener('error', () => { clearTimeout(timer); reject(Error('DevTools connection failed')) }, { once: true })
    })
    let id = 0
    function cdp(method, params = {}) {
      return new Promise((done, reject) => {
        const messageId = ++id
        const timer = setTimeout(() => { socket.removeEventListener('message', take); reject(Error(method + ' timeout')) }, 12_000)
        function take(event) {
          const data = JSON.parse(event.data)
          if (data.id !== messageId) return
          clearTimeout(timer)
          socket.removeEventListener('message', take)
          if (data.error) reject(Error(method + ' failed'))
          else done(data.result)
        }
        socket.addEventListener('message', take)
        socket.send(JSON.stringify({ id: messageId, method, params }))
      })
    }
    const evaluate = async expression => {
      const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (result.exceptionDetails) throw Error('test browser expression failed')
      return result.result.value
    }
    const waitFor = async (expression, reason) => {
      const until = Date.now() + 45_000
      while (Date.now() < until) {
        try { if (await evaluate(expression)) return } catch { /* document may be navigating */ }
        await delay(350)
      }
      throw Error(reason)
    }
    // Use the app's documented launch URL for its short-lived, local login;
    // do not log it or bypass its normal session authentication.
    const navigation = await cdp('Page.navigate', { url: login })
    assert.ok(!navigation.errorText, 'could not load Harness Web GUI')
    const matches = `Array.from(document.querySelectorAll('button,[role="button"],a')).filter(e =>
      [e.getAttribute('aria-label'), e.getAttribute('title'), e.innerText].some(value => /^(Bookshelf|Books|书架|图书)$/i.test(value?.trim() || '')) &&
      e.getClientRects().length > 0)`
    try {
      await waitFor(matches + '.length > 0', 'the shelf entry did not appear in the actual Harness sidebar')
    } catch (error) {
      // Output only disposable-run UI labels and a status, never the launch URL or cookies.
      const diagnostic = await evaluate(`(async () => ({
        pathname: location.pathname,
        state: document.readyState,
        title: document.title,
        headings: Array.from(document.querySelectorAll('h1,h2')).slice(0, 12).map(e => e.innerText.trim().slice(0, 100)),
        controls: Array.from(document.querySelectorAll('button,[role="button"]')).filter(e => e.getClientRects().length).slice(0, 24)
          .map(e => [e.getAttribute('aria-label'), e.getAttribute('title'), e.innerText.trim().slice(0, 80)]),
        shelfStatus: await fetch('/bookshelf/api/books').then(r => r.status).catch(() => 0),
      }))()`).catch(() => null)
      console.log(sensitive(JSON.stringify(diagnostic)))
      throw error
    }
    assert.equal(await evaluate(matches + '.length'), 1, 'exactly one shelf entry')
    await evaluate(matches + '[0].click()')
    await waitFor("Boolean(document.querySelector('.bs-root'))", 'the shelf panel did not mount')
    const json = async (path, { method = 'GET', binary, body } = {}, expected = 200) => {
      const expression = `(async () => {
        const r = await fetch(${JSON.stringify('/bookshelf/api' + path)}, {
          method: ${JSON.stringify(method)},
          ${binary ? `body: Uint8Array.from(atob(${JSON.stringify(binary.toString('base64'))}), c => c.charCodeAt(0)),` :
            body ? `body: ${JSON.stringify(JSON.stringify(body))}, headers: {'content-type':'application/json'},` : ''}
        });
        const text = await r.text();
        let value; try { value = JSON.parse(text); } catch { value = null; }
        return { status: r.status, value };
      })()`
      const result = await evaluate(expression)
      assert.equal(result.status, expected, path)
      assert.ok(result.value, 'expected a JSON response')
      return result.value
    }
    return await check(json)
  } finally {
    socket?.close()
    await stop(chrome?.child)
    await stop(dsh.child)
  }
}

try {
  await mkdir(home)
  const [oldSpec, newSpec] = await specifiers()
  plugin('add', oldSpec)
  await assertInstalled(old)
  const { id, baseline } = await withHarness('install v0.7.1 and seed a book', async json => {
    const { book } = await json('/books?name=migration.epub&format=epub&title=' + encodeURIComponent(title),
      { method: 'POST', binary: fixture }, 201)
    const { state } = await json(`/books/${book.id}/state`, { method: 'PUT', body: {
      progress: { chapterIndex: 1, percent: 0.25 },
      bookmarks: [{ id: 'bm_rename01', label: 'Test', format: 'epub', chapterIndex: 1 }],
      annotations: [{ id: 'an_rename01', type: 'highlight', chapterIndex: 1, start: 0, end: 7, quote: 'Fixture' }],
    } })
    assert.equal(state.bookmarks[0].id, 'bm_rename01')
    assert.equal(state.annotations[0].id, 'an_rename01')
    assert.equal(state.progress.percent, 0.25)
    return { id: book.id, baseline: state }
  })
  const statePath = `/books/${id}/state`
  const verify = async (json, expected) => {
    assert.deepEqual((await json('/books')).books.map(b => b.id), [id])
    assert.deepEqual((await json(statePath)).state, expected)
  }
  plugin('remove', old)
  plugin('add', newSpec)
  await assertInstalled(next)
  const updated = await withHarness('upgrade and continue reading', async json => {
    await verify(json, baseline)
    const { state } = await json(statePath, { method: 'PUT', body: { progress: { chapterIndex: 2, percent: 0.5 } } })
    assert.equal(state.progress.percent, 0.5)
    assert.deepEqual(state.bookmarks, baseline.bookmarks)
    assert.deepEqual(state.annotations, baseline.annotations)
    return state
  })
  await withHarness('restart renamed plugin', json => verify(json, updated))
  plugin('remove', next)
  plugin('add', oldSpec)
  await assertInstalled(old)
  await withHarness('roll back to v0.7.1', json => verify(json, updated))
  console.log(`${lane}: native install, sidebar, persisted state, restart and rollback passed`)
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 500 })
}
