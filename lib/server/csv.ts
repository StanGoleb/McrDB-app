/**
 * Streaming CSV writer.
 *
 * A full export is around 47 MB. Building that as one string holds the whole
 * file in memory and, because better-sqlite3 and string concatenation are both
 * synchronous, occupies the single event loop for as long as it takes: during a
 * few concurrent exports every other request simply waits. Emitting the file in
 * batches, with a yield between them, keeps peak memory flat and lets other
 * requests interleave.
 */

const BATCH_ROWS = 500

function esc(v: any): string {
  if (v === null || v === undefined) return ''
  const s = String(v)
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"'
  }
  return s
}

export function csvStream(rows: Iterable<any>, columns: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const iterator = rows[Symbol.iterator]()

  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(columns.join(',')))
    },
    async pull(controller) {
      const batch: string[] = []
      for (let i = 0; i < BATCH_ROWS; i++) {
        const next = iterator.next()
        if (next.done) {
          if (batch.length > 0) controller.enqueue(encoder.encode('\n' + batch.join('\n')))
          controller.close()
          return
        }
        batch.push(columns.map((c) => esc(next.value[c])).join(','))
      }
      controller.enqueue(encoder.encode('\n' + batch.join('\n')))
      // Hand the event loop back between batches so a long export cannot
      // monopolise the server.
      await new Promise((resolve) => setTimeout(resolve, 0))
    },
    cancel() {
      // The client went away: stop pulling rows out of SQLite.
      if (typeof (iterator as any).return === 'function') (iterator as any).return()
    },
  })
}

export function csvResponse(rows: Iterable<any>, columns: string[], filename = 'mcrdb.csv'): Response {
  return new Response(csvStream(rows, columns), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
