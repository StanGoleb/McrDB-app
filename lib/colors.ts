/**
 * Gene colours for the synteny views.
 *
 * Colours are assigned per view, by the order in which gene families appear
 * relative to the mcr gene, so the same colour does not mean the same family
 * across two different pages. Each figure carries its own legend for that
 * reason. What is shared is the vocabulary: one list, so the two viewers cannot
 * drift into using different colours for the same position.
 */
export const GENE_PALETTE = [
  '#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#4a3aa7', '#008300', '#e87ba4', '#0891b2',
  '#9333ea', '#65a30d', '#0d9488', '#c026d3', '#b45309', '#1d4ed8', '#15803d', '#be123c',
]

/** The mcr gene itself, always the same colour in every figure. */
export const MCR_FILL = '#e11d48'

/** A gene with no family assignment in this view. */
export const NEUTRAL_FILL = '#cbd5e1'

export function geneColor(index: number | null | undefined): string {
  return index == null ? NEUTRAL_FILL : GENE_PALETTE[index % GENE_PALETTE.length]
}
