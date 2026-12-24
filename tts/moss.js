import { promises as fs } from 'node:fs'
import { join, resolve } from 'node:path'
import { Worker } from 'node:worker_threads'

import { mossFiles, MOSS_VERSION, obtainFile, unpackRuntime } from './moss-files.js'
import { MOSS_VOICES, mossVoice } from './settings.js'
import { TtsError, pcmToWav } from './providers.js'

// Serialise playback, prefetch and whole-book jobs onto one model instance.
export function createMossEngine(folder) {
  let worker
  let idle
  let request
  let generation = 0
  let queue = Promise.resolve()
  function close(reason = new Error('MOSS stopped')) {
    generation++
    clearTimeout(idle)
    const old = worker
    worker = null
    request?.reject(reason)
    request = null
    return old?.terminate()
  }
  function wait() {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => void close(new Error('MOSS timeout')), 180_000)
      request = {
        resolve(data) { clearTimeout(timeout); resolve(data) },
        reject(error) { clearTimeout(timeout); reject(error) },
      }
    })
  }
  async function run(input) {
    clearTimeout(idle)
    if (!worker) {
      const instance = new Worker(new URL('./moss-worker.js', import.meta.url), {
        workerData: { folder }, execArgv: [],
      })
      worker = instance
      instance.on('error', error => { if (worker === instance) void close(error) })
      instance.on('exit', () => { if (worker === instance) void close() })
      instance.on('message', data => {
        if (worker !== instance || !request) return
        if (data.error) request.reject(new Error(data.error))
        else request.resolve(data)
        request = null
      })
      await wait()
    }
    try {
      worker.postMessage(input)
      const { pcm } = await wait()
      if (!pcm?.length) throw new Error('No MOSS audio')
      return { audio: pcmToWav(Buffer.from(pcm), 48000), mime: 'audio/wav', ext: '.wav' }
    } finally {
      if (worker) {
        idle = setTimeout(() => void close(), 120_000)
        idle.unref()
      }
    }
  }
  return {
    close,
    synthesize(input) {
      const current = generation
      const task = queue.then(() => {
        if (generation !== current) throw new Error('MOSS stopped')
        return run(input)
      })
      queue = task.catch(() => {})
      return task
    },
  }
}

export function createMossProvider({
  rootDir, platform, arch = process.arch, fetchImpl, getSettings, activate, logger,
  engineFactory = createMossEngine, filesFor = mossFiles, unpack = unpackRuntime,
}) {
  const supported = ['win32', 'darwin'].includes(platform) && ['arm64', 'x64'].includes(arch)
  const folder = resolve(rootDir, 'tts-models', MOSS_VERSION)
  const pendingFile = join(folder, 'download.json')
  const marker = join(folder, 'installed.json')
  const engine = engineFactory(folder)
  let phase = 'idle'
  let source = 'modelscope'
  let voice = 'Lingyu'
  let bytes = 0
  let total = 0
  let failure = ''
  let task
  let controller
  let disposed = false
  const status = () => ({
    phase: phase === 'ready' && task ? 'checking' : phase,
    source, bytes, total, failure, supported,
    // The model is usable while activation is still saving the selected voice.
    // Never publish the previous setting during that window.
    voice: phase === 'ready' && !task ? getSettings().moss.voice : voice,
    active: getSettings().provider === 'moss',
  })

  async function load() {
    if (!supported) return
    try {
      const saved = JSON.parse(await fs.readFile(pendingFile, 'utf8'))
      const files = filesFor(saved.source)
      source = saved.source
      voice = mossVoice(saved.voice)
      total = files.reduce((n, item) => n + item.size, 0)
      for (const file of files) {
        const path = join(folder, file.name)
        const size = await fs.stat(path).catch(() => fs.stat(path + '.part')).then(s => s.size, () => 0)
        bytes += Math.min(file.size, size)
      }
      phase = 'paused'
    } catch (error) {
      if (error.code !== 'ENOENT') logger.warn?.('MOSS download: ' + error.message)
    }
    try {
      const saved = JSON.parse(await fs.readFile(marker, 'utf8'))
      if (saved.platform !== platform || saved.arch !== arch) return
      const files = filesFor(saved.source)
      for (const file of files) {
        if (file.package) continue
        if ((await fs.stat(join(folder, file.name))).size !== file.size) return
      }
      await fs.access(join(folder, 'runtime/node_modules/onnxruntime-node/dist/index.js'))
      source = saved.source
      total = bytes = files.reduce((n, item) => n + item.size, 0)
      phase = 'ready'
    } catch (error) {
      if (error.code !== 'ENOENT') logger.warn?.('MOSS installation: ' + error.message)
    }
  }

  async function install(files, signal, baseline) {
    await fs.mkdir(folder, { recursive: true, mode: 0o700 })
    await fs.writeFile(pendingFile, JSON.stringify({ source, voice }), { mode: 0o600 })
    const amounts = new Map()
    const pending = files.slice()
    const jobs = Array.from({ length: 3 }, async () => {
      while (pending.length) {
        signal.throwIfAborted()
        const file = pending.shift()
        await obtainFile(folder, file, fetchImpl, signal, value => {
          amounts.set(file.name, value)
          bytes = [...amounts.values()].reduce((n, size) => n + size, 0)
        })
      }
    })
    try {
      await Promise.all(jobs)
    } catch (error) {
      controller.abort(error)
      await Promise.allSettled(jobs)
      throw error
    }
    phase = 'checking'
    signal.throwIfAborted()
    await fs.rm(join(folder, 'runtime'), { recursive: true, force: true })
    for (const file of files.filter(item => item.package)) {
      await unpack(folder, file, platform, arch)
      signal.throwIfAborted()
    }
    // Don't switch the user's working provider until real inference succeeds.
    await engine.synthesize({ text: '你好。', voice, speed: 1 })
    signal.throwIfAborted()
    await fs.writeFile(marker, JSON.stringify({ platform, arch, source }), { mode: 0o600 })
    await fs.unlink(pendingFile).catch(() => {})
    for (const file of files.filter(item => item.package)) await fs.unlink(join(folder, file.name)).catch(() => {})
    signal.throwIfAborted()
    phase = 'ready'
    if (getSettings().provider === baseline) await activate(voice)
  }

  function start(options) {
    if (!supported || disposed) throw new TtsError(400, '当前设备无法使用 MOSS')
    if (!['huggingface', 'modelscope'].includes(options.source)) throw new TtsError(400, '请选择下载源')
    if (task || phase === 'ready' || phase === 'removing') return status()
    source = options.source
    voice = mossVoice(options.voice)
    const files = filesFor(source)
    total = files.reduce((n, file) => n + file.size, 0)
    bytes = 0
    failure = ''
    phase = 'downloading'
    controller = new AbortController()
    task = install(files, controller.signal, getSettings().provider).catch(async error => {
      await engine.close()
      if (error.name === 'AbortError' || disposed) phase = 'paused'
      else {
        failure = error.code === 'ENOSPC' ? 'space' : phase === 'checking' ? 'runtime' : 'network'
        phase = 'failed'
        logger.warn?.('MOSS: ' + error.message)
      }
    }).finally(() => { task = null })
    return status()
  }

  return {
    id: 'moss', label: 'MOSS · 离线朗读', supported, status, start, load,
    configured: async () => phase === 'ready',
    voices: async () => MOSS_VOICES,
    async pause() {
      if (phase === 'downloading') controller.abort()
      await task
      return status()
    },
    async remove() {
      if (task || phase === 'removing') throw new TtsError(409, '请先暂停下载')
      const previous = phase
      phase = 'removing'
      try {
        if (getSettings().provider === 'moss') await activate(null)
        await engine.close()
        await fs.rm(folder, { recursive: true, force: true, maxRetries: 3 })
      } catch (error) {
        phase = previous
        throw error
      }
      phase = 'idle'
      bytes = total = 0
      failure = ''
      return status()
    },
    async synthesize({ voice: selected, text, speed }) {
      if (phase !== 'ready') throw new TtsError(409, '请先在朗读设置中下载 MOSS 离线语音')
      try {
        return await engine.synthesize({ voice: mossVoice(selected), text, speed })
      } catch (error) {
        logger.warn?.('MOSS: ' + error.message)
        throw new TtsError(502, 'MOSS 合成失败，请重试或重新安装离线语音')
      }
    },
    async dispose() {
      disposed = true
      controller?.abort()
      await engine.close()
      await task
    },
  }
}
