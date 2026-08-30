/**
 * Identity level at which two neighbourhood genes count as the same gene.
 *
 * The drawings colour genes by orthologue cluster, and the clustering exists at
 * four identity thresholds (pipeline stage 37). Which one is right depends on
 * the comparison: at 60% a cluster can hold genes of different function, at 90%
 * one gene splits across variants of the same locus. The reader chooses, so the
 * level arrives as a request parameter.
 */

export const CLUSTER_LEVELS = ['90', '80', '70', '60'] as const
export type ClusterLevel = (typeof CLUSTER_LEVELS)[number]

// 80% keeps close homologues together without merging distinct functions.
export const DEFAULT_CLUSTER_LEVEL: ClusterLevel = '80'

/** The requested level, or the default. Never returns an unvalidated string. */
export function clusterLevel(value: string | null | undefined): ClusterLevel {
  const v = String(value ?? '').replace('%', '').trim()
  return (CLUSTER_LEVELS as readonly string[]).includes(v) ? (v as ClusterLevel) : DEFAULT_CLUSTER_LEVEL
}

/** Column holding the cluster at that level. Safe to interpolate: validated above. */
export function clusterColumn(level: ClusterLevel): string {
  return `cluster${level}`
}
