import { ExternalLink as ExternalLinkIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * A link that leaves the site.
 *
 * Every off-site destination is marked the same way, so a reader can tell before
 * clicking whether they stay in MCRDB or land on NCBI. The icon carries a title
 * for screen readers; the visual marker alone is not the accessible signal.
 */
export function ExternalLink({
  href,
  children,
  className,
  title,
}: {
  href: string
  children: React.ReactNode
  className?: string
  title?: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={title ?? "Opens on an external site"}
      className={cn(
        "inline-flex items-baseline gap-1 text-primary underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
      <ExternalLinkIcon
        aria-label="opens on an external site"
        className="size-3 shrink-0 self-center opacity-60"
      />
    </a>
  )
}
