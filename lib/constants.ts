/**
 * Values that describe the data rather than the layout, kept in one place so
 * the interface, the API and the documentation cannot drift apart.
 *
 * The flank window mirrors `FLANK_BP` in the pipeline's `config.sh`: change it
 * there and here together, or a locus stops meaning the same thing in the
 * application as it does in the analysis.
 */

/** How far either side of an mcr gene counts as its neighbourhood. */
export const NEIGHBOURHOOD_FLANK_BP = 10_000

/** The span the application's CDS table stores around an mcr gene, for drawing. */
export const CDS_WINDOW_BP = 25_000

/** Default similarity thresholds for the identity and coverage sliders. */
export const DEFAULT_PIDENT_MIN = 90
export const DEFAULT_QCOV_MIN = 95

/** Render a base-pair count the way the interface labels a window. */
export function kb(bp: number): string {
  return `${bp / 1000} kb`
}
