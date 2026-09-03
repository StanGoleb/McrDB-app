"use client"

import * as React from "react"
import { Check, Copy } from "lucide-react"

/**
 * A protein sequence, in full, with a way to take it away.
 *
 * The page used to print the first 120 residues and an ellipsis, which is
 * exactly the part of a sequence nobody needs: the reason to open a record is
 * usually to BLAST the sequence or paste it somewhere, and neither is possible
 * from a truncated one. It is shown whole, in a box that scrolls once it passes
 * a few lines so a 541-residue protein does not push the rest of the page off
 * screen, with its length stated and a button that copies it as FASTA.
 *
 * The FASTA header carries the accession, so a copied sequence still says what
 * it is once it is out of here and in a terminal.
 */
export function SequenceBlock({
  label,
  sequence,
  accession,
}: {
  label: string
  sequence: string | null | undefined
  accession?: string
}) {
  const [copied, setCopied] = React.useState(false)
  const seq = (sequence ?? "").trim()

  const copy = React.useCallback(async () => {
    const header = accession ? `>${accession} ${label}` : `>${label}`
    // 60 residues a line, the width FASTA has used since it was a terminal format.
    const wrapped = seq.replace(/(.{60})/g, "$1\n")
    try {
      await navigator.clipboard.writeText(`${header}\n${wrapped}\n`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard blocked: the sequence is on screen and selectable anyway */
    }
  }, [seq, accession, label])

  if (!seq) {
    return (
      <div className="rounded border border-border p-4">
        <div className="text-xs tracking-wide text-muted-foreground uppercase">{label}</div>
        <div className="mt-2 text-sm text-muted-foreground italic">Not recorded for this protein.</div>
      </div>
    )
  }

  return (
    <div className="rounded border border-border p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="text-xs tracking-wide text-muted-foreground uppercase">
          {label} <span className="tabular-nums normal-case">· {seq.length} aa</span>
        </div>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy FASTA"}
        </button>
      </div>
      <div className="max-h-44 overflow-y-auto rounded bg-muted/30 p-2 font-mono text-xs leading-5 break-all whitespace-pre-wrap select-all">
        {seq}
      </div>
    </div>
  )
}
