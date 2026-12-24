import { splitSentences } from '../assets/tts-sentences.mjs'

// This pinned SentencePiece BPE vocabulary has 16,384 pieces in score order,
// 256 byte fallbacks and NFKC normalization. Read only the repeated piece field.
export function mossTokenizer(bytes) {
  let pos = 0
  function uint() {
    let n = 0
    for (let shift = 0; shift < 32 && pos < bytes.length; shift += 7) {
      const b = bytes[pos++]
      n |= (b & 127) << shift
      if (b < 128) return n
    }
    throw new Error('Invalid MOSS vocabulary')
  }
  const vocab = new Map()
  for (let id = 0; id < 16384; id++) {
    if (uint() !== 10) throw new Error('Missing MOSS piece')
    const end = uint() + pos
    if (uint() !== 10) throw new Error('Invalid MOSS piece')
    const length = uint()
    vocab.set(bytes.toString('utf8', pos, pos + length), id)
    pos = end
  }
  const byteBase = vocab.get('<0x00>')
  return (text) => {
    const pieces = Array.from('▁' + text.normalize('NFKC').trim().replace(/\s+/gu, '▁'))
    while (pieces.length > 1) {
      let best = Infinity
      let index = -1
      for (let i = 0; i < pieces.length - 1; i++) {
        const id = vocab.get(pieces[i] + pieces[i + 1])
        if (id < best && id >= byteBase + 256) {
          best = id
          index = i
        }
      }
      if (index < 0) break
      pieces.splice(index, 2, pieces[index] + pieces[index + 1])
    }
    return pieces.flatMap(piece => vocab.get(piece) ?? Array.from(Buffer.from(piece), b => byteBase + b))
  }
}

// Keep paragraphs below Nano's frame limit. Prefer complete clauses, then
// spaces, then Unicode code point boundaries for unpunctuated runs.
export function mossChunks(text, encode) {
  const parts = []
  function append(group) {
    if (!group.trim()) return
    if (group.length > 150 || encode(group).length > 72) {
      const chars = Array.from(group)
      let cut = Math.floor(chars.length / 2)
      for (let i = cut; i > cut / 2; i--) {
        if (/[\s，、,：:]/u.test(chars[i])) { cut = i + 1; break }
      }
      append(chars.slice(0, cut).join(''))
      append(chars.slice(cut).join(''))
      return
    }
    parts.push(encode(group))
  }
  // The model can emit an end token at the first full stop in a paragraph.
  for (const sentence of splitSentences(text)) append(sentence)
  return parts
}
