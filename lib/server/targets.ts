import { promises as fsp } from 'fs'
import path from 'path'
import { tmpdir } from 'os'
import { randomUUID } from 'crypto'

export const TEMP_DIR = path.join(tmpdir(), 'mcr_targets')
export const TTL_MS = 1000 * 60 * 60 * 6 // 6 hours
export const DIRECT_LIMIT = 2000
export const MAX_TARGETS = 50000

export async function ensureTempDir() {
  try {
    await fsp.mkdir(TEMP_DIR, { recursive: true })
  } catch (e) {
    // ignore
  }
}

export async function cleanupExpired() {
  try {
    await ensureTempDir()
    const files = await fsp.readdir(TEMP_DIR)
    const now = Date.now()
    await Promise.all(files.map(async (f) => {
      const p = path.join(TEMP_DIR, f)
      try {
        const s = await fsp.stat(p)
        if (!s.isFile()) return
        const raw = await fsp.readFile(p, 'utf8')
        const parsed = JSON.parse(raw)
        if (parsed?.expireAt && Number(parsed.expireAt) < now) await fsp.unlink(p)
      } catch (e) {
        try { await fsp.unlink(p) } catch (e) {}
      }
    }))
  } catch (e) {
    // ignore errors
  }
}

export async function saveTargetsToken(ts: string[]) {
  try {
    await ensureTempDir()
    const token = randomUUID()
    const tmpFile = path.join(TEMP_DIR, `${token}.json.tmp`)
    const finalFile = path.join(TEMP_DIR, `${token}.json`)
    const payload = { targets: ts, createdAt: Date.now(), expireAt: Date.now() + TTL_MS }
    await fsp.writeFile(tmpFile, JSON.stringify(payload), 'utf8')
    await fsp.rename(tmpFile, finalFile)
    return token
  } catch (e) {
    return null
  }
}

// Tokens are minted by randomUUID(); anything else is rejected before the
// value is used to build a filesystem path.
const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function loadTargetsToken(token: string) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null
  try {
    await ensureTempDir()
    const file = path.join(TEMP_DIR, `${token}.json`)
    let raw: string
    try {
      raw = await fsp.readFile(file, 'utf8')
    } catch (e) {
      return null
    }
    const parsed = JSON.parse(raw)
    const now = Date.now()
    if (parsed?.expireAt && Number(parsed.expireAt) < now) {
      try { await fsp.unlink(file) } catch (e) {}
      return null
    }
    return Array.isArray(parsed.targets) ? parsed.targets.map((t: any) => String(t).trim()).filter(Boolean) : null
  } catch (e) {
    return null
  }
}
