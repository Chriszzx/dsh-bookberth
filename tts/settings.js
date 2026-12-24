import { PRESETS } from '../assets/lib/tts-local-form.mjs'

// Read-aloud settings: provider identifiers, voice catalogs, the built-in local
// engine presets and the sanitiser that keeps a hand-edited tts.json from
// making the reader unusable. Provider transports live in providers.js, the
// audio cache in cache.js and the composition root in service.js; tts.js
// re-exports the public surface.

export const TTS_PROVIDERS = Object.freeze(['macos', 'windows', 'edge', 'deepseek', 'openai', 'local', 'moss'])

export const MOSS_VOICES = [
  ['Lingyu', '女声 · 深夜电台'], ['Weiguo', '男声 · 说书'],
  ['Xiaoyu', '女声 · 小雨'], ['Junhao', '男声 · 俊豪'],
  ['Yuewen', '女声 · 悦文'], ['Zhiming', '男声 · 京味闲聊'],
].map(([id, label]) => ({ id, name: id, label: id + ' · ' + label, lang: 'zh-CN' }))

export function mossVoice(id) {
  return MOSS_VOICES.some(item => item.id === id) ? id : 'Lingyu'
}

export const TTS_LIMITS = Object.freeze({
  maxTextChars: 1000,
  maxCacheBytes: 512 * 1024 * 1024,
  maxVoiceLength: 64,
  maxUrlLength: 500,
  maxModelLength: 120,
  // Server-side reference audio accepts a file path or URL.
  maxPathLength: 500,
  maxLanguageLength: 32,
  // Timeout bounds: the floor only rejects a hand-edited 0/negative value; the
  // ceiling keeps a busy loop from looking like a local engine.
  minTimeoutMs: 250,
  maxTimeoutMs: 300_000,
  maxFirstRequestTimeoutMs: 600_000,
})

const DEFAULT_TIMEOUT_MS = 60_000
const DEFAULT_FIRST_REQUEST_TIMEOUT_MS = 120_000

/**
 * Built-in local engines (release decision 3). Every field is a default the
 * settings form pre-fills; the Host never rewrites saved values from a preset,
 * so a port that moved in a community project can be overridden by the user.
 * `pcm`/`sampleRate` describe what the engine streams when it ignores
 * `response_format`; the Host wraps that raw PCM into a WAV container.
 */
const engineLabels = {
  'kokoro-fastapi': 'Kokoro-FastAPI',
  'vllm-omni-qwen3': 'vLLM-Omni (Qwen3-TTS CustomVoice)',
  'vllm-omni-qwen3-base': 'vLLM-Omni (Qwen3-TTS Base)',
  'xinference-cosyvoice2': 'Xinference (CosyVoice2)',
  custom: 'Custom OpenAI-compatible endpoint',
}

export const LOCAL_TTS_PRESETS = Object.freeze(PRESETS.map((preset) => Object.freeze({
  ...preset,
  label: engineLabels[preset.id],
  pcm: preset.id === 'kokoro-fastapi',
  sampleRate: 24000,
})))

/**
 * An unknown preset id (hand-edited tts.json) falls back to "custom" so the
 * fields the user actually saved keep working instead of being replaced.
 */
export function findLocalPreset(id) {
  return LOCAL_TTS_PRESETS.find((preset) => preset.id === id) || LOCAL_TTS_PRESETS[LOCAL_TTS_PRESETS.length - 1]
}

export const DEEPSEEK_VOICES = Object.freeze([
  { id: 'stella', label: '海星 · 女声', lang: 'zh-CN' },
  { id: 'tide', label: '暗潮 · 男声', lang: 'zh-CN' },
])

const DEFAULT_SETTINGS = Object.freeze({
  provider: 'macos',
  // Empty means "let the provider pick", which is what automatic language
  // selection relies on.
  voice: '',
  speed: 1,
  autoPageTurn: true,
  autoVoice: true,
})

const OPENAI_FORMATS = new Set(['mp3', 'wav'])
const LOCAL_FORMATS = new Set(['wav', 'mp3'])

function clampNumber(value, minimum, maximum, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(maximum, Math.max(minimum, number))
}

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit)
}

function cleanUrl(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim().slice(0, TTS_LIMITS.maxUrlLength)
  if (trimmed === '') return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return trimmed.replace(/\/+$/, '')
  } catch {
    return ''
  }
}

/**
 * Sanitised read-aloud settings. Anything unrecognised falls back to defaults so
 * a hand-edited or older file cannot make the reader unusable.
 */
export function sanitizeTtsSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const openai = source.openai && typeof source.openai === 'object' && !Array.isArray(source.openai) ? source.openai : {}
  const deepseek = source.deepseek && typeof source.deepseek === 'object' && !Array.isArray(source.deepseek) ? source.deepseek : {}
  const edge = source.edge && typeof source.edge === 'object' && !Array.isArray(source.edge) ? source.edge : {}
  const local = source.local && typeof source.local === 'object' && !Array.isArray(source.local) ? source.local : {}
  // Older versions offered a single Qwen preset for both checkpoints.
  const preset = local.preset === 'vllm-omni-qwen3' && /Qwen3-TTS-.*-Base$/i.test(String(local.model).trim())
    ? 'vllm-omni-qwen3-base' : findLocalPreset(local.preset).id
  // Old versions filled an unused API form even when no endpoint existed.
  // Match only that exact legacy pair. Keep real endpoints and custom drafts.
  const unusedExample = !openai.baseUrl && openai.model === 'FunAudioLLM/CosyVoice2-0.5B' && openai.voice === 'anna'
  const provider = TTS_PROVIDERS.includes(source.provider) ? source.provider : DEFAULT_SETTINGS.provider
  return {
    provider,
    voice: cleanText(source.voice, TTS_LIMITS.maxVoiceLength),
    speed: Math.round(clampNumber(source.speed, 0.5, 2, DEFAULT_SETTINGS.speed) * 100) / 100,
    autoPageTurn: source.autoPageTurn !== false,
    autoVoice: source.autoVoice !== false,
    moss: { voice: mossVoice(source.moss?.voice) },
    deepseek: {
      voice: DEEPSEEK_VOICES.some((voice) => voice.id === deepseek.voice) ? deepseek.voice : 'stella',
    },
    openai: {
      baseUrl: cleanUrl(openai.baseUrl),
      model: unusedExample ? '' : cleanText(openai.model, TTS_LIMITS.maxModelLength),
      voice: unusedExample ? '' : cleanText(openai.voice, TTS_LIMITS.maxVoiceLength),
      format: OPENAI_FORMATS.has(openai.format) ? openai.format : 'mp3',
    },
    edge: {
      voice: cleanText(edge.voice, TTS_LIMITS.maxVoiceLength),
      pitch: Math.round(clampNumber(edge.pitch, -50, 50, 0)),
    },
    // Local OpenAI-compatible engine. `endpoint`/`device` are pre-0.7.0 names:
    // they are read here for migration and deliberately never written back
    // (updateSettings persists this sanitised object).
    local: {
      preset,
      baseUrl: cleanUrl(local.baseUrl) || cleanUrl(local.endpoint),
      model: cleanText(local.model, TTS_LIMITS.maxModelLength),
      voice: preset === 'vllm-omni-qwen3-base' ? '' : cleanText(local.voice, TTS_LIMITS.maxVoiceLength),
      format: LOCAL_FORMATS.has(local.format) ? local.format : 'wav',
      refAudio: cleanText(local.refAudio, TTS_LIMITS.maxPathLength),
      refText: cleanText(local.refText, TTS_LIMITS.maxTextChars),
      language: cleanText(local.language, TTS_LIMITS.maxLanguageLength),
      timeoutMs: Math.round(
        clampNumber(local.timeoutMs, TTS_LIMITS.minTimeoutMs, TTS_LIMITS.maxTimeoutMs, DEFAULT_TIMEOUT_MS),
      ),
      firstRequestTimeoutMs: Math.round(
        clampNumber(
          local.firstRequestTimeoutMs,
          TTS_LIMITS.minTimeoutMs,
          TTS_LIMITS.maxFirstRequestTimeoutMs,
          DEFAULT_FIRST_REQUEST_TIMEOUT_MS,
        ),
      ),
    },
  }
}

export { clampNumber, cleanText }
