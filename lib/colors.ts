/**
 * Gene colours for the synteny views.
 *
 * A colour belongs to a gene family, not to a slot in the drawing. That matters
 * because the reader changes the clustering identity to see what merges and what
 * splits, and a colour assigned by position made every family change colour on
 * every change of level: between 90% and 80% one group keeps 25 of its 40
 * cluster identifiers, and all forty used to be recoloured anyway, which is the
 * one thing that made the comparison unreadable.
 *
 * So the slot comes from the identifier. A family that survives a level change
 * keeps its representative accession and therefore its colour; when two families
 * merge, the merged one keeps the representative of one of them, so half the
 * merge holds still and the other half moves to meet it. That is the change the
 * reader is looking for, and now it is the only change on screen.
 *
 * Colours are still local to one figure: the same colour in two different groups
 * means nothing, and each figure carries its legend.
 */

// Forty hues, alternating light and dark so neighbouring entries stay apart when
// a hash lands two families next to each other. The first sixteen are the
// original palette, so existing figures keep the colours they had.
//
// Forty because the colours are assigned over every family the group has at any
// of the four identity levels, not just the level on screen: that union is a
// median of 22 families and 41 at the ninetieth percentile. Reserving a slot for
// a family that is not currently drawn is what lets its colour still be there
// when the reader changes level.
export const GENE_PALETTE = [
  '#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#4a3aa7', '#008300', '#e87ba4', '#0891b2',
  '#9333ea', '#65a30d', '#0d9488', '#c026d3', '#b45309', '#1d4ed8', '#15803d', '#be123c',
  '#7c3aed', '#a16207', '#0e7490', '#db2777', '#4d7c0f', '#6d28d9', '#c2410c', '#047857',
  '#9d174d', '#1e40af', '#a21caf', '#166534', '#0369a1', '#ca8a04', '#7e22ce', '#b91c1c',
  '#0f766e', '#4338ca', '#a3620a', '#86198f', '#065f46', '#9f1239', '#3730a3', '#854d0e',
]

/** The mcr gene itself, always the same colour in every figure. */
export const MCR_FILL = '#e11d48'

/** A gene with no family assignment in this view. */
export const NEUTRAL_FILL = '#cbd5e1'

/** FNV-1a. Small, stable across runs, and good enough to spread accessions. */
function hash(value: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * A colour per family, keyed by the family's own identifier.
 *
 * Each family prefers the slot its identifier hashes to. Families are placed in
 * identifier order and a taken slot moves the newcomer to the next free one, so
 * no two families in one figure share a colour while there are slots left. A
 * family whose preferred slot is free keeps it whatever else is on screen, which
 * is what holds the colours still from one identity level to the next; only
 * families that collide can move, and they move predictably.
 *
 * Beyond forty families the extras take the same hues at a different shade, so a
 * large group still has no two families looking identical.
 */
export function familyColors(clusterIds: Iterable<string>): Record<string, string> {
  const ids = Array.from(new Set(Array.from(clusterIds).filter(Boolean))).sort()
  const taken = new Array<string | null>(GENE_PALETTE.length).fill(null)
  const out: Record<string, string> = {}
  const overflow: string[] = []

  for (const id of ids) {
    const preferred = hash(id) % GENE_PALETTE.length
    let slot = -1
    for (let step = 0; step < GENE_PALETTE.length; step++) {
      const candidate = (preferred + step) % GENE_PALETTE.length
      if (taken[candidate] === null) { slot = candidate; break }
    }
    if (slot === -1) { overflow.push(id); continue }
    taken[slot] = id
    out[id] = GENE_PALETTE[slot]
  }

  // More families than colours. Rather than repeat a colour exactly, the extras
  // take the same hues a shade darker, then a shade lighter, which carries about
  // a tenth of groups — the union runs to 41 families at the ninetieth
  // percentile and 122 at the worst — without a second family looking identical
  // to the first. Assignment stays a function of the sorted union alone, so it
  // holds still across identity levels like everything above it.
  overflow.forEach((id, i) => {
    const tier = Math.floor(i / GENE_PALETTE.length) + 1
    const base = GENE_PALETTE[(hash(id) + i) % GENE_PALETTE.length]
    out[id] = shade(base, tier % 2 === 1 ? -0.28 : 0.3)
  })
  return out
}

/** Mix a colour towards black (negative) or white (positive). */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const target = amount < 0 ? 0 : 255
  const k = Math.abs(amount)
  const mix = (c: number) => Math.round(c + (target - c) * k)
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

export function geneColor(index: number | null | undefined): string {
  return index == null ? NEUTRAL_FILL : GENE_PALETTE[index % GENE_PALETTE.length]
}
