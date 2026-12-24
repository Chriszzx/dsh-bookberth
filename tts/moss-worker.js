// Inference runs in a worker so native sessions and per-frame tensor work
// never block the Host. Terminating the idle worker releases the model.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { mossTokenizer, mossChunks } from './moss-tokenizer.js'

const { folder } = workerData
const ort = createRequire(import.meta.url)(join(folder, 'runtime/node_modules/onnxruntime-node'))
const manifest = JSON.parse(await readFile(join(folder, 'browser_poc_manifest.json'), 'utf8'))
const encode = mossTokenizer(await readFile(join(folder, 'tokenizer.model')))
const { tts_config: config, prompt_templates: template } = manifest
const width = config.n_vq + 1
const options = { intraOpNumThreads: 4, interOpNumThreads: 1, executionProviders: ['cpu'], enableCpuMemArena: false }
const session = name => ort.InferenceSession.create(join(folder, name + '.onnx'), options)
const prefill = await session('moss_tts_prefill')
const decode = await session('moss_tts_decode_step')
const sample = await session('moss_tts_local_fixed_sampled_frame')
const codec = await session('moss_audio_tokenizer_decode_full')
const ints = (data, dims) => new ort.Tensor('int32', Int32Array.from(data), dims)
const floats = (data, dims) => new ort.Tensor('float32', data, dims)
const random = n => Float32Array.from({ length: n }, () => Math.min(0.99999994, Math.random()))

function prompt(ids, voice) {
  const codes = manifest.builtin_voices.find(v => v.voice === voice)?.prompt_audio_codes
  if (!codes) throw new Error('Unknown MOSS voice')
  const prefix = [...template.user_prompt_prefix_token_ids, config.audio_start_token_id]
  const suffix = [config.audio_end_token_id, ...template.user_prompt_after_reference_token_ids,
    ...ids, ...template.assistant_prompt_prefix_token_ids, config.audio_start_token_id]
  const length = prefix.length + codes.length + suffix.length
  const rows = new Int32Array(length * width).fill(config.audio_pad_token_id)
  let pos = 0
  for (const id of prefix) rows[pos++ * width] = id
  for (const code of codes) {
    rows[pos * width] = config.audio_user_slot_token_id
    rows.set(code, pos++ * width + 1)
  }
  for (const id of suffix) rows[pos++ * width] = id
  return { length, rows }
}

// OpenMOSS Nano ONNX fixed-sampling protocol. A frame contains 16 parallel
// codebook indices. Feed the last hidden state and accumulated KV cache back.
async function generate(ids, voice, retry = true) {
  const { rows, length } = prompt(ids, voice)
  let state = await prefill.run({
    input_ids: ints(rows, [1, length, width]),
    attention_mask: ints(new Int32Array(length).fill(1), [1, length]),
  })
  const frames = []
  const n = config.n_vq
  const size = config.audio_codebook_sizes[0]
  const seen = ints(new Int32Array(n * size), [1, n, size])
  const limit = manifest.generation_defaults.max_new_frames
  for (let step = 0; step < limit; step++) {
    const hidden = state.global_hidden
    const dim = hidden.dims.at(-1)
    const frame = await sample.run({
      global_hidden: floats(hidden.data.slice(-dim), [1, dim]),
      repetition_seen_mask: seen,
      assistant_random_u: floats(random(1), [1]),
      audio_random_u: floats(random(n), [1, n]),
    })
    if (!Number(frame.should_continue.data[0])) break
    const tokens = Array.from(frame.frame_token_ids.data, Number)
    for (let k = 0; k < n; k++) seen.data[k * size + tokens[k]] = 1
    frames.push(...tokens)
    const feeds = {
      input_ids: ints([config.audio_assistant_slot_token_id, ...tokens], [1, 1, width]),
      past_valid_lengths: ints([length + step], [1]),
    }
    for (const key of decode.inputNames.slice(2)) feeds[key] = state[key.replace(/^past_/, 'present_')]
    state = await decode.run(feeds)
  }
  const count = frames.length / n
  // Nano samples at 12.5 frames/s. A short line occasionally degenerates
  // into a long repetition. Resample once before decoding or caching it.
  if (retry && (!count || count >= limit || count > 12.5 * (3 + 0.8 * ids.length))) {
    return generate(ids, voice, false)
  }
  if (!count || count >= limit) throw new Error('MOSS could not finish this sentence')
  const result = await codec.run({
    audio_codes: ints(frames, [1, count, n]),
    audio_code_lengths: ints([count], [1]),
  })
  const lengthSamples = Number(result.audio_lengths.data[0])
  const stride = result.audio.dims.at(-1)
  const pcm = new Float32Array(lengthSamples)
  for (let i = 0; i < lengthSamples; i++) pcm[i] = (result.audio.data[i] + result.audio.data[i + stride]) / 2
  return pcm
}

// Overlap short, waveform-aligned windows to change tempo without shifting pitch.
function tempo(data, speed) {
  const hop = 1440
  const fade = 480
  if (speed === 1 || data.length < 2 * hop) return data
  const output = new Float32Array(Math.round(data.length / speed))
  output.set(data.subarray(0, Math.min(hop + fade, output.length)))
  for (let pos = hop; pos < output.length; pos += hop) {
    const length = Math.min(hop + fade, output.length - pos)
    const center = Math.min(Math.round(pos * speed), data.length - length)
    let best = center
    let score = Infinity
    for (let start = Math.max(0, center - fade); start <= Math.min(center + fade, data.length - length); start += 4) {
      let error = 0
      for (let j = 0; j < Math.min(fade, length); j += 4) error += (output[pos + j] - data[start + j]) ** 2
      if (error < score) { best = start; score = error }
    }
    for (let j = 0; j < length; j++) {
      const fraction = Math.min(1, j / fade)
      output[pos + j] += fraction * (data[best + j] - output[pos + j])
    }
  }
  return output
}

async function synthesize({ text, voice, speed }) {
  const buffers = []
  for (const ids of mossChunks(text, encode)) {
    if (buffers.length) buffers.push(Buffer.alloc(48000 * 2 * 0.24))
    const samples = tempo(await generate(ids, voice), speed)
    const pcm = Buffer.alloc(samples.length * 2)
    for (let i = 0; i < samples.length; i++) {
      pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2)
    }
    buffers.push(pcm)
  }
  return Buffer.concat(buffers)
}

parentPort.on('message', async request => {
  try {
    const pcm = await synthesize(request)
    parentPort.postMessage({ pcm }, [pcm.buffer])
  } catch (error) {
    parentPort.postMessage({ error: error.message })
  }
})
parentPort.postMessage({ ready: true })
