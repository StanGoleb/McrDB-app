"use client"

import * as React from "react"
import Link from "next/link"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/**
 * A small "?" that explains a control on hover, instead of a line of prose.
 *
 * The filter panel had grown a sentence under every third control, which pushes
 * the controls apart and makes the panel read as documentation rather than as a
 * set of switches. The explanations still have to be somewhere -- a filter whose
 * meaning is not obvious is a filter that gets used wrongly -- so they move one
 * gesture away instead of being always on screen.
 *
 * The trigger is a real button, so it is reachable from the keyboard and a tap
 * opens it on a touch screen, where there is no hover at all.
 *
 * `href` adds a "Read more" link for anything that needs a paragraph rather than
 * a sentence. That is the case for pointing at /docs, not for restating the
 * tooltip: if the whole explanation fits here, it does not need a link.
 */
export function Hint({
  children,
  href,
  className,
  side = "bottom",
}: {
  children: React.ReactNode
  href?: string
  className?: string
  side?: "top" | "right" | "bottom" | "left"
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label="What this means"
        className={cn(
          "flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border text-[10px] leading-none font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:border-primary focus-visible:text-primary focus-visible:outline-none",
          className,
        )}
      >
        ?
      </TooltipTrigger>
      <TooltipContent side={side}>
        {children}
        {href ? (
          <>
            {" "}
            <Link href={href} className="text-primary underline underline-offset-2">
              Read more
            </Link>
          </>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
}
