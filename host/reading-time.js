import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { replaceFile } from '../assets/atomic-file.mjs'
import { HttpError } from './http.js'

function cutoff(now) {
  const date = new Date(now)
  date.setHours(0, 0, 0, 0)
  return date.setDate(date.getDate() - 13)
}

function duration(ranges, since = 0) {
  return ranges.reduce((sum, [from, to]) => sum + Math.max(0, to - Math.max(from, since)), 0)
}

function validRecord(record) {
  if (!Number.isSafeInteger(record?.past) || record.past < 0 ||
      !Number.isSafeInteger(record.lastAt) || record.lastAt < 0 || !Array.isArray(record.ranges)) return false
  let end = 0
  for (const range of record.ranges) {
    if (!Array.isArray(range) || range.length !== 2) return false
    const [from, to] = range
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
        from < end || from >= to || to > record.lastAt) return false
    end = to
  }
  return true
}

function summary(record, now) {
  // One damaged time record must not block loading the rest of the shelf.
  if (!validRecord(record)) return undefined
  return {
    totalMs: record.past + duration(record.ranges),
    recentMs: duration(record.ranges, cutoff(now)),
    lastAt: record.lastAt,
  }
}

// Keep only the union, so retries, out-of-order writes and other windows
// all have the same semantics. Compact old history at local midnight.
function merge(previous, additions, since) {
  let { past = 0, ranges = [], lastAt = 0 } = previous || {}
  const result = []
  for (let [from, to] of [...ranges, ...additions].sort((a, b) => a[0] - b[0])) {
    lastAt = Math.max(lastAt, to)
    past += Math.max(0, Math.min(to, since) - from)
    from = Math.max(since, from)
    if (from >= to) continue
    const last = result.at(-1)
    if (last && last[1] >= from) last[1] = Math.max(last[1], to)
    else result.push([from, to])
  }
  return { past, ranges: result, lastAt }
}

export function createReadingTime(root, findBook, now = Date.now) {
  const path = join(root, 'reading-time.json')
  let queue = Promise.resolve()
  let records
  async function read() {
    if (!records) {
      try {
        const data = JSON.parse(await fs.readFile(path, 'utf8'))
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid reading time data')
        records ??= data
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        records ??= {}
      }
    }
    return records
  }

  // Renderer timers may be throttled for minutes when minimized. Only
  // discount gaps observed by the local Host itself, never client inactivity.
  let sampled = now()
  const gaps = []
  function sample() {
    const time = now()
    if (time - sampled > 20000) gaps.push([sampled, time])
    sampled = time
    while (gaps.length && gaps[0][1] < cutoff(time)) gaps.shift()
    return time
  }
  const timer = setInterval(sample, 5000)
  timer.unref()

  function update(id, data) {
    const pending = queue.then(async () => {
      if (data !== undefined) await findBook(id)
      const current = await read()
      const next = { ...current }
      const time = sample()
      let elapsed = 0
      if (data === undefined) {
        if (!current[id]) return
        delete next[id]
      } else {
        if (Object.hasOwn(current, id) && !validRecord(current[id])) {
          throw new HttpError(500, 'invalid stored reading time')
        }
        const { session, sequence, from, to } = data || {}
        if (typeof session !== 'string' || !/^[\w-]{1,80}$/.test(session) ||
            !Number.isSafeInteger(sequence) || sequence < 1 ||
            !Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
            from < 0 || to < from || to > time + 1000) {
          throw new HttpError(400, 'invalid reading interval')
        }
        const since = cutoff(time)
        let start = Math.max(since, from)
        const end = Math.min(time, to)
        const additions = []
        for (const [left, right] of gaps) {
          if (left >= end) break
          if (start < left) additions.push([start, left])
          start = Math.max(start, right)
        }
        if (start < end) additions.push([start, end])
        elapsed = duration(additions)
        if (!elapsed) return { readingTime: summary(current[id], time), elapsed, previous: current[id]?.lastAt }
        next[id] = merge(current[id], additions, since)
      }
      await fs.mkdir(root, { recursive: true })
      await fs.writeFile(path + '.tmp', JSON.stringify(next))
      await replaceFile(path + '.tmp', path)
      records = next
      return { readingTime: summary(next[id], time), elapsed, previous: current[id]?.lastAt }
    })
    queue = pending.catch(() => undefined)
    return pending
  }

  return {
    update,
    async summaries() {
      await queue
      const data = await read()
      const time = now()
      return id => summary(data[id], time)
    },
    dispose: () => clearInterval(timer),
  }
}
