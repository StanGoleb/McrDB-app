import fs from 'fs'
import path from 'path'
import { Readable } from 'node:stream'

// Streams a whitelisted database bundle straight from the read-only data volume
// (MCRDB_DATA_DIR, mounted at /data). The files are NOT in public/, so this is
// the only way to offer them for download. Readable.toWeb keeps memory flat via
// backpressure even for the multi-GB files.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DATA_DIR = process.env.MCRDB_DATA_DIR
  ? path.resolve(process.env.MCRDB_DATA_DIR)
  : path.resolve(process.cwd(), 'public', 'data', 'api')

// What the site distributes: the two databases it is built on and the protein
// sequences. Intermediate analysis outputs, the alignment index among them, are
// regenerated from the pipeline rather than served here.
const ALLOWED: Record<string, string> = {
  proteins: 'proteins.sqlite',
  genomes: 'genomes.sqlite',
  fasta: 'mcrdb_proteins.fasta',
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('file') ?? ''
  // hasOwn: a key like "constructor" must not resolve through the prototype.
  const filename = Object.hasOwn(ALLOWED, key) ? ALLOWED[key] : undefined
  if (!filename) return new Response('Unknown file', { status: 404 })

  const filePath = path.join(DATA_DIR, filename)
  if (!fs.existsSync(filePath)) return new Response('File not available', { status: 404 })

  const { size } = fs.statSync(filePath)
  const webStream = Readable.toWeb(fs.createReadStream(filePath)) as unknown as ReadableStream

  return new Response(webStream, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(size),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
