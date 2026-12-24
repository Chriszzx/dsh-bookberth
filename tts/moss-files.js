import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { get } from 'node:https'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'

import { replaceFile } from '../assets/atomic-file.mjs'

// OpenMOSS Nano ONNX, fixed sampling with built-in prompts. No encoder, Python,
// training checkpoints or executable model repository code is required.
const repositories = [
  { name: 'MOSS-TTS-Nano-100M-ONNX', modelscope: '0badeaff90722f01b5c727d991d750531cb802e0', huggingface: '1a901c370ea95b087bb36ed0b6e227c51c9801ef' },
  { name: 'MOSS-Audio-Tokenizer-Nano-ONNX', modelscope: '82a897035d9ff72803df10a06c1a5aa6691be0f8', huggingface: 'ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae' },
]
const models = [
  [0, 'browser_poc_manifest.json', 470720, '803716e58b71fe2a770af1495ca74797d38c181b41cfeeaf9e524adc15910a20'],
  [0, 'moss_tts_decode_step.onnx', 291483, '698cbc2fc1c2feca16e5895614ed52bbb32ded10f236c076f477b2e69abf32d8'],
  [0, 'moss_tts_global_shared.data', 440813568, 'bce8312c3df6a44545302cae229b61054fe0672e0b252ba59cba47adeed831dc'],
  [0, 'moss_tts_local_fixed_sampled_frame.onnx', 471262, '40cdb00efc171c450cf91468e01429caa41b0252222cd308e978f58fe354afa8'],
  [0, 'moss_tts_local_shared.data', 229678080, 'bae7782032c0fb12490ab42afe009f87ae6c75a0f0596fc7b5c08e4d5ee93916'],
  [0, 'moss_tts_prefill.onnx', 283305, 'd56126dcd0574c2f15d98fc6b35eda68d0386b5bd9c5e38e28548d6f2ea8f3db'],
  [0, 'tokenizer.model', 470897, 'c353ee1479b536bf414c1b247f5542b6607fb8ae91320e5af1781fee200fddff'],
  [1, 'moss_audio_tokenizer_decode_full.onnx', 681902, '0fbbafe3fd4afa2a019af5c5ced204af6e2d1db044fa40f021525d2aee95b4ac'],
  [1, 'moss_audio_tokenizer_decode_shared.data', 44198912, 'e69d52e0f4e84ca27850557ee54face46632d3a5a16c89bd246c7c408466dcad'],
]

// 1.23.2 includes both Intel and Apple Silicon as well as both Windows ABIs.
const runtime = [
  ['onnxruntime-node', 97134627, 'OBTsG0W8ddBVOeVVVychpVBS87A9YV5sa2hJ6lc025T97Le+J4v++PwSC4XFs1C62SWyNdof0Mh4KvnZgtt4aw=='],
  ['onnxruntime-common', 65554, '5LFsC9Dukzp2WV6kNHYLNzp8sT6V02IubLCbzw2Xd6X5GOlr65gAX6xiJwyi2URJol/s71gaQLC5F2C25AAR2w=='],
]

export const MOSS_VERSION = 'nano-onnx-1-ort-1.23.2'
export function mossFiles(source) {
  if (source !== 'modelscope' && source !== 'huggingface') throw new Error('Unknown download source')
  const cn = source === 'modelscope'
  const host = cn ? 'www.modelscope.cn/models/openmoss' : 'huggingface.co/OpenMOSS-Team'
  const files = models.map(([index, name, size, digest]) => {
    const repo = repositories[index]
    // Same JSON, different line endings in the two repositories.
    if (!cn && name === 'browser_poc_manifest.json') {
      size = 503354
      digest = '097d80e993dc29f0bae427590b4f77084a161cb578b50d82c29f455d5faa9eee'
    }
    return { name, size, digest, url: `https://${host}/${repo.name}/resolve/${repo[source]}/${name}` }
  })
  const registry = cn ? 'registry.npmmirror.com' : 'registry.npmjs.org'
  for (const [pkg, size, digest] of runtime) {
    files.push({ name: pkg + '.tgz', size, digest, package: pkg,
      url: `https://${registry}/${pkg}/-/${pkg}-1.23.2.tgz` })
  }
  return files
}

async function length(path) {
  try {
    const stat = await fs.lstat(path)
    if (!stat.isFile()) throw new Error('Unexpected path in model directory')
    return stat.size
  } catch (error) {
    if (error.code === 'ENOENT') return 0
    throw error
  }
}

export async function verified(path, file, signal) {
  if (await length(path) !== file.size) return false
  const hash = createHash(file.package ? 'sha512' : 'sha256')
  for await (const data of createReadStream(path, { signal })) hash.update(data)
  return hash.digest(file.package ? 'base64' : 'hex') === file.digest
}

// Some dual-stack networks time out while Node races addresses. Retry only
// this download over IPv4 without changing network defaults for the DSH host.
async function retryIPv4(url, options, hops = 0) {
  if (hops > 8 || new URL(url).protocol !== 'https:') throw new Error('Invalid download redirect')
  const res = await new Promise((resolve, reject) => {
    get(url, { ...options, family: 4 }, resolve).on('error', reject)
  })
  if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
    res.destroy()
    return retryIPv4(new URL(res.headers.location, url), options, hops + 1)
  }
  return { status: res.statusCode, headers: new Headers(res.headers), body: res }
}

// Keep a partial download on cancellation or network failure. Never append a
// full response from an endpoint that ignored Range, or accept an oversized body.
async function transfer(path, file, offset, fetchImpl, signal, progress) {
  const timeout = new AbortController()
  let timer
  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(() => timeout.abort(), 90_000)
  }
  reset()
  try {
    const headers = { 'accept-encoding': 'identity', 'user-agent': 'DSH-Bookberth/1' }
    if (offset) headers.range = `bytes=${offset}-`
    const options = { headers, signal: AbortSignal.any([signal, timeout.signal]) }
    let response
    try {
      response = await fetchImpl(file.url, options)
    } catch (error) {
      if (fetchImpl !== globalThis.fetch || options.signal.aborted || error.cause?.code !== 'UND_ERR_CONNECT_TIMEOUT') throw error
      response = await retryIPv4(file.url, options)
    }
    if (response.status === 200) offset = 0
    else if (response.status !== 206 || !response.headers.get('content-range')?.startsWith(`bytes ${offset}-`)) {
      if (response.body?.destroy) response.body.destroy()
      else await response.body?.cancel()
      throw new Error(`HTTP ${response.status}`)
    }
    const handle = await fs.open(path, offset ? 'a' : 'w', 0o600)
    try {
      for await (const chunk of response.body) {
        signal.throwIfAborted()
        reset()
        if (offset + chunk.length > file.size) throw new Error('Invalid file length')
        await handle.writeFile(chunk)
        offset += chunk.length
        progress(offset)
      }
    } finally {
      await handle.close()
    }
    if (offset !== file.size) throw new Error('Incomplete download')
  } finally {
    clearTimeout(timer)
    timeout.abort()
  }
}

export async function obtainFile(folder, file, fetchImpl, signal, progress) {
  const target = join(folder, file.name)
  const partial = target + '.part'
  if (await verified(target, file, signal)) return progress(file.size)
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    try {
      let offset = await length(partial)
      if (offset > file.size) offset = 0
      progress(offset)
      if (offset < file.size) await transfer(partial, file, offset, fetchImpl, signal, progress)
      if (!await verified(partial, file, signal)) {
        await fs.unlink(partial)
        throw new Error('Checksum mismatch')
      }
      signal.throwIfAborted()
      await replaceFile(partial, target)
      return
    } catch (error) {
      if (signal.aborted || attempt >= 2 || ['ENOSPC', 'EACCES', 'EPERM'].includes(error.code)) throw error
      await delay(1000 * 2 ** attempt, undefined, { signal })
    }
  }
}

// Read only regular files from the pinned Microsoft packages. Do not run npm,
// install scripts or external archive utilities. Keep only this machine's CPU ABI.
export async function unpackRuntime(folder, file, platform, arch) {
  const archive = await fs.readFile(join(folder, file.name))
  if (createHash('sha512').update(archive).digest('base64') !== file.digest) throw new Error('Runtime checksum mismatch')
  const tar = await promisify(gunzip)(archive, { maxOutputLength: 320_000_000 })
  const native = `bin/napi-v6/${platform}/${arch}/`
  const root = join(folder, 'runtime', 'node_modules', file.package)
  const common = file.package === 'onnxruntime-common'
  let binding = false
  for (let offset = 0; offset + 512 <= tar.length && tar[offset];) {
    const header = tar.subarray(offset, offset + 512)
    const name = header.toString('utf8', 0, 100).split('\0')[0].replace(/^package\//, '')
    const size = parseInt(header.toString('ascii', 124, 136), 8)
    if (!Number.isSafeInteger(size) || size < 0 || offset + 512 + size > tar.length) throw new Error('Invalid runtime package')
    const start = offset + 512
    offset = start + Math.ceil(size / 512) * 512
    if (header[156] !== 48 && header[156] !== 0) continue
    const library = !common && name.startsWith(native) && /^[\w.-]+\.(node|dll|dylib)$/.test(name.slice(native.length))
    if (!library && !/^(package\.json|LICENSE|dist\/(cjs\/)?[\w.-]+\.(js|json))$/.test(name)) continue
    if (name === native + 'onnxruntime_binding.node') binding = true
    const path = join(root, name)
    await fs.mkdir(dirname(path), { recursive: true })
    await fs.writeFile(path, tar.subarray(start, start + size), { mode: 0o600 })
  }
  if (!common && !binding) throw new Error(`No runtime for ${platform}/${arch}`)
}
