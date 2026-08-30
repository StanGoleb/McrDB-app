'use client'

/**
 * Picks how similar two genes must be to be drawn as the same gene.
 *
 * The neighbourhood proteins are clustered at four amino-acid identity
 * thresholds. A lower threshold merges homologues into one colour and makes the
 * shared backbone of a locus obvious; a higher one separates close variants and
 * shows where the loci genuinely differ. Neither is the right answer on its own,
 * so the reader picks.
 */

export const CLUSTER_LEVELS = ['90', '80', '70', '60'] as const
export type ClusterLevel = (typeof CLUSTER_LEVELS)[number]
export const DEFAULT_CLUSTER_LEVEL: ClusterLevel = '80'

export function ClusterLevelPicker({
  value,
  onChange,
  className = '',
}: {
  value: ClusterLevel
  onChange: (level: ClusterLevel) => void
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-sm text-muted-foreground">Colour genes shared at</span>
      <div className="inline-flex overflow-hidden rounded-md border border-input" role="group" aria-label="Identity threshold for gene colouring">
        {CLUSTER_LEVELS.map((lv) => (
          <button
            key={lv}
            type="button"
            onClick={() => onChange(lv)}
            aria-pressed={value === lv}
            className={`px-3 py-1 text-sm transition-colors ${
              value === lv
                ? 'bg-primary text-primary-foreground'
                : 'bg-background text-foreground hover:bg-muted'
            } ${lv === '90' ? '' : 'border-l border-input'}`}
          >
            {lv}%
          </button>
        ))}
      </div>
      <span className="text-xs text-muted-foreground">amino-acid identity</span>
    </div>
  )
}
