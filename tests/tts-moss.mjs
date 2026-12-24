import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { createTtsService } from '../tts.js'
import { createMossProvider } from '../tts/moss.js'
import { mossFiles, MOSS_VERSION, obtainFile } from '../tts/moss-files.js'
import { mossChunks } from '../tts/moss-tokenizer.js'

const data = Buffer.from('model bytes')
const file = { name: 'weights', size: data.length, digest: createHash('sha256').update(data).digest('hex') }
const filesFor = source => [{ ...file, url: 'https://' + source }]
async function fixture(t, platform = 'darwin', fetchImpl = async () => new Response(data), fail = false) {
  const rootDir = await fs.mkdtemp(join(tmpdir(), 'moss-'))
  t.after(() => fs.rm(rootDir, { recursive: true, force: true }))
  const voices = []
  const options = {
    rootDir, platform, fetchImpl, logger: { warn() {} },
    mossOptions: { arch: 'x64', filesFor, engineFactory: folder => ({
      close() {},
      async synthesize({ voice }) {
        voices.push(voice)
        if (fail) throw new Error('bad runtime')
        const dist = join(folder, 'runtime/node_modules/onnxruntime-node/dist')
        await fs.mkdir(dist, { recursive: true })
        await fs.writeFile(join(dist, 'index.js'), '')
        return { audio: Buffer.from('RIFFwav'), mime: 'audio/wav', ext: '.wav' }
      },
    }) },
  }
  const open = async () => {
    const service = createTtsService(options)
    await service.load()
    return service
  }
  return { service: await open(), open, voices, rootDir }
}
async function until(fn) {
  for (let i = 0; i < 500; i++) {
    if (fn()) return
    await delay(10)
  }
  assert.fail('MOSS status did not settle')
}

test('MOSS pins the same ONNX model and runtime for both sources', () => {
  assert.throws(() => mossFiles('https://example.com'))
  const cn = mossFiles('modelscope')
  const hf = mossFiles('huggingface')
  assert.equal(cn.length, 11)
  for (const [i, item] of cn.entries()) {
    assert.equal(item.name, hf[i].name)
    assert.equal(new URL(item.url).hostname, item.package ? 'registry.npmmirror.com' : 'www.modelscope.cn')
    assert.equal(new URL(hf[i].url).hostname, item.package ? 'registry.npmjs.org' : 'huggingface.co')
    if (item.name !== 'browser_poc_manifest.json') assert.equal(item.digest, hf[i].digest)
  }
  const text = '在🌙下读书，慢慢地读。'.repeat(40)
  const chunks = mossChunks(text, s => Array.from(s))
  assert.deepEqual(mossChunks('她说：“雨停了。”我们走吧！', s => [s]), [['她说：“雨停了。”'], ['我们走吧！']])
  assert.ok(chunks.every(c => c.length <= 72))
  assert.equal(chunks.flat().join(''), text)
})

for (const platform of ['darwin', 'win32']) {
  test('MOSS installs, remembers a voice, caches separately and removes on ' + platform, async t => {
    const { service, open, voices, rootDir } = await fixture(t, platform)
    const original = service.getSettings().provider
    assert.equal(original, platform === 'darwin' ? 'macos' : 'windows')
    await assert.rejects(service.updateSettings({ provider: 'moss' }), { status: 409 })
    const start = service.moss.start({ source: 'huggingface', voice: 'Weiguo' })
    assert.equal(start.phase, 'downloading')
    assert.deepEqual(service.moss.start({ source: 'modelscope' }), start)
    await until(() => service.moss.status().phase === 'ready')
    assert.equal(service.getSettings().provider, 'moss')
    assert.deepEqual(voices, ['Weiguo'])
    await service.moss.dispose()
    const reopened = await open()
    assert.equal(reopened.getSettings().moss.voice, 'Weiguo')
    const sentence = { text: '我们去读书。' }
    assert.equal((await reopened.synthesize(sentence)).cached, false)
    assert.equal((await reopened.synthesize(sentence)).cached, true)
    assert.equal((await reopened.synthesize({ ...sentence, voice: 'Lingyu' })).cached, false)
    assert.deepEqual(voices, ['Weiguo', 'Weiguo', 'Lingyu'])
    await fs.writeFile(join(rootDir, 'book.wav'), 'audio')
    await reopened.moss.remove()
    assert.equal(reopened.getSettings().provider, original)
    assert.equal(await fs.readFile(join(rootDir, 'book.wav'), 'utf8'), 'audio')
    await assert.rejects(fs.access(join(rootDir, 'tts-models', MOSS_VERSION)))
  })
}

test('MOSS reports the chosen voice while activation is still writing settings', async t => {
  const rootDir = await fs.mkdtemp(join(tmpdir(), 'moss-'))
  t.after(() => fs.rm(rootDir, { recursive: true, force: true }))
  const settings = { provider: 'macos', moss: { voice: 'Lingyu' } }
  let whileSaving
  const moss = createMossProvider({
    rootDir, platform: 'darwin', arch: 'arm64', getSettings: () => settings, logger: console,
    filesFor: () => [], engineFactory: () => ({ close() {}, async synthesize() {} }),
    async activate(voice) {
      whileSaving = moss.status()
      settings.provider = 'moss'
      settings.moss.voice = voice
    },
  })
  moss.start({ source: 'huggingface', voice: 'Weiguo' })
  await until(() => moss.status().phase === 'ready')
  assert.equal(whileSaving.phase, 'checking')
  assert.equal(whileSaving.voice, 'Weiguo')
  assert.equal(moss.status().voice, 'Weiguo')
  await moss.dispose()
})

test('an interrupted installation survives a restart and resumes across sources', async t => {
  const { service, open } = await fixture(t, 'win32', async (url, { signal, headers }) => {
    if (url === 'https://modelscope') return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(data.subarray(0, 4))
        signal.addEventListener('abort', () => controller.error(signal.reason), { once: true })
      },
    }))
    assert.equal(headers.range, 'bytes=4-')
    return new Response(data.subarray(4), { status: 206, headers: { 'content-range': 'bytes 4-10/11' } })
  })
  service.moss.start({ source: 'modelscope', voice: 'Weiguo' })
  await until(() => service.moss.status().bytes === 4)
  assert.equal((await service.moss.pause()).phase, 'paused')
  const reopened = await open()
  assert.equal(reopened.moss.status().bytes, 4)
  assert.equal(reopened.moss.status().voice, 'Weiguo')
  reopened.moss.start({ source: 'huggingface' })
  await until(() => reopened.moss.status().phase === 'ready')
})

test('a failed voice check or unsupported platform never replaces the current voice', async t => {
  const { service } = await fixture(t, 'darwin', undefined, true)
  service.moss.start({ source: 'modelscope' })
  await until(() => service.moss.status().phase === 'failed')
  assert.equal(service.moss.status().failure, 'runtime')
  assert.equal(service.getSettings().provider, 'macos')
  const other = await fixture(t, 'linux')
  assert.throws(() => other.service.moss.start({ source: 'modelscope' }), { status: 400 })
})

test('MOSS discards corrupt partials and accepts a full response to a range request', async t => {
  const { rootDir } = await fixture(t)
  const path = join(rootDir, file.name)
  await fs.writeFile(path + '.part', data.subarray(0, 4))
  let count = 0
  await obtainFile(rootDir, file, async (_, { headers }) => {
    assert.equal(headers.range, count ? undefined : 'bytes=4-')
    return new Response(count++ ? data : Buffer.alloc(data.length))
  }, new AbortController().signal, () => {})
  assert.equal(count, 2)
  assert.deepEqual(await fs.readFile(path), data)
})
