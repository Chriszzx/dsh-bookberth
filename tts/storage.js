import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'

const folders = { cache: 'BookBerth Cache', audiobooks: 'BookBerth Audiobooks' }
const marker = '.bookberth-audio'

export function isAudioDirectory(path, kind) {
  return typeof path === 'string' && isAbsolute(path) && basename(path) === folders[kind]
}

// Do not recreate missing external drives, follow a replaced directory, or
// adopt an unrelated folder just because its name matches our convention.
export async function checkAudioDirectory(path, kind) {
  if (!isAudioDirectory(path, kind) || !(await fs.lstat(path)).isDirectory() ||
      !(await fs.lstat(join(path, marker))).isFile() || await fs.readFile(join(path, marker), 'utf8') !== kind) {
    throw new Error('Invalid BookBerth audio directory')
  }
}

export async function prepareAudioDirectory(parent, kind) {
  if (!Object.hasOwn(folders, kind) || !isAbsolute(parent)) throw new Error('Invalid audio folder')
  const directory = isAudioDirectory(parent, kind) ? parent : join(parent, folders[kind])
  try {
    await fs.mkdir(directory, { mode: 0o700 })
    await fs.writeFile(join(directory, marker), kind, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  await checkAudioDirectory(directory, kind)
  const probe = join(directory, randomUUID() + '.probe')
  await fs.writeFile(probe, '', { flag: 'wx' })
  await fs.unlink(probe)
  return directory
}
