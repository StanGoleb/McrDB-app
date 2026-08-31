/**
 * How completely the source annotated a record, and what to call it.
 *
 * Every record in the database was found by the same search, so every one is an
 * mcr candidate. What differs is how much the depositor said about it, and that
 * is worth showing rather than flattening: a locus labelled mcr-1.1 by its
 * submitter and one we placed next to mcr-9.1 ourselves are not the same kind of
 * statement.
 *
 * Four states, in decreasing order of what the source tells us. The label puts a
 * question mark where a level is missing, and the dash marks the slot a family
 * would occupy, so "mcr-1.?" reads as a known family with an unresolved
 * subfamily and "mcr-?" as mcr with no family named at all.
 */

export type AnnotationStatus = 'named' | 'family' | 'unnamed' | 'candidate'

export const ANNOTATION_STATUS: Record<AnnotationStatus, { label: string; description: string }> = {
  named: {
    label: 'Named subfamily',
    description: 'The source names both the family and the subfamily.',
  },
  family: {
    label: 'Family only',
    description: 'The source names the family; the subfamily is unresolved.',
  },
  unnamed: {
    label: 'mcr, family unnamed',
    description: 'The source calls the protein mcr but names no family.',
  },
  candidate: {
    label: 'Candidate',
    description: 'The source does not call the protein mcr; it was found by the reference search, and the closest reference is our own call.',
  },
}

const missing = (v: unknown) => v == null || v === '' || v === 'missing' || v === 'None'

/** The gene name in the source product string, if it mentions mcr at all. */
const SAYS_MCR = /\bmcr\b|\bmcr[-\s]?\d/i

export function annotationStatus(row: {
  src_mcr_family?: string | null
  src_mcr_subfamily?: string | null
  src_product_name?: string | null
}): AnnotationStatus {
  const hasFamily = !missing(row.src_mcr_family)
  const hasSubfamily = !missing(row.src_mcr_subfamily)
  if (hasFamily && hasSubfamily) return 'named'
  if (hasFamily) return 'family'
  return SAYS_MCR.test(row.src_product_name ?? '') ? 'unnamed' : 'candidate'
}

/**
 * What to print for the gene.
 *
 * Always built from what the SOURCE said, never from our own call, so the label
 * never passes our inference off as the depositor's annotation. The closest
 * reference travels beside it in its own field.
 */
export function annotationLabel(row: {
  src_mcr_family?: string | null
  src_mcr_subfamily?: string | null
  src_product_name?: string | null
}): string {
  switch (annotationStatus(row)) {
    case 'named': return String(row.src_mcr_subfamily)
    case 'family': return `${row.src_mcr_family}.?`
    case 'unnamed': return 'mcr-?'
    case 'candidate': return 'mcr?'
  }
}
