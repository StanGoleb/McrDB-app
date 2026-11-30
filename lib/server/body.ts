import { NextResponse } from 'next/server'

// Request bodies are small JSON documents (search conditions, up to MAX_TARGETS
// ids, one sequence). Reading is capped so an oversized upload is refused
// before it is buffered and parsed in memory.
export const MAX_BODY_BYTES = 4 * 1024 * 1024

export class BodyTooLargeError extends Error {}

// Drop-in for `request.json().catch(() => ({}))`: unparsable input still reads
// as an empty object, only an oversized body throws.
export async function readJsonBody(request: Request, maxBytes = MAX_BODY_BYTES): Promise<any> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError()
  if (!request.body) return {}
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw new BodyTooLargeError()
    }
    chunks.push(value)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {}
  } catch {
    return {}
  }
}

export function bodyTooLarge() {
  return NextResponse.json({ error: 'Request is too large.' }, { status: 413 })
}
