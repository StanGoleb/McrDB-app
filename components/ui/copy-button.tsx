"use client"

import * as React from "react"
import { Check, Copy, X } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Copy a value to the clipboard, with one behaviour everywhere in the site.
 *
 * `navigator.clipboard` exists only in a secure context: HTTPS, or localhost.
 * Served over plain HTTP on any other host -- a LAN address, a machine name --
 * it is simply `undefined`, and the copy button did nothing at all, with the
 * failure swallowed by a catch. That is the likely reason a button that works
 * for whoever is developing it does not work for whoever is using it. The
 * selection-based fallback below is the pre-clipboard-API way of doing this and
 * has no such requirement, so the button works wherever the page is served
 * from.
 *
 * Failure is shown rather than swallowed: if both routes fail there is a cross
 * and a title saying to select the text by hand, because a button that silently
 * does nothing is worse than no button.
 */
async function writeToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to the selection-based route */
  }

  try {
    const area = document.createElement("textarea")
    area.value = text
    // Off-screen but still selectable; `readOnly` stops a keyboard appearing on
    // a touch device, and the fixed position stops the page from scrolling to it.
    area.setAttribute("readonly", "")
    area.style.position = "fixed"
    area.style.top = "-1000px"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    area.setSelectionRange(0, text.length)
    const ok = document.execCommand("copy")
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function CopyButton({
  value,
  label = "Copy",
  title,
  iconOnly = false,
  className,
}: {
  value: string
  label?: string
  title?: string
  iconOnly?: boolean
  className?: string
}) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">("idle")

  const onClick = React.useCallback(async () => {
    const ok = await writeToClipboard(value)
    setState(ok ? "copied" : "failed")
    window.setTimeout(() => setState("idle"), ok ? 1800 : 4000)
  }, [value])

  const Icon = state === "copied" ? Check : state === "failed" ? X : Copy

  return (
    <button
      type="button"
      onClick={onClick}
      aria-live="polite"
      title={state === "failed" ? "Could not reach the clipboard - select the text and copy it by hand" : (title ?? label)}
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded border border-border px-2 py-1 text-xs transition-colors",
        state === "copied" && "border-green-600/40 text-green-700 dark:text-green-400",
        state === "failed" && "border-rose-500/40 text-rose-700 dark:text-rose-400",
        state === "idle" && "text-muted-foreground hover:border-primary hover:text-primary",
        iconOnly && "size-8 px-0 py-0",
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      {iconOnly ? <span className="sr-only">{label}</span> : (state === "copied" ? "Copied" : state === "failed" ? "Failed" : label)}
    </button>
  )
}
