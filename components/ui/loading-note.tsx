/**
 * A quiet "this is fetching" line.
 *
 * Without one, a page that is still loading looks identical to a page that has
 * loaded and found nothing, which reads as the application having stalled.
 */
export function LoadingNote({ children = "Loading" }: { children?: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="size-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      {children}
    </div>
  )
}
