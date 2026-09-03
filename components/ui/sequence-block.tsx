"use client"

import * as React from "react"

import { CopyButton } from "@/components/ui/copy-button"

/**
 * A protein sequence, in full, with a way to take it away.
 *
 * The page used to print the first 120 residues and an ellipsis, which is
 * exactly the part of a sequence nobody needs: the reason to open a record is
 * usually to BLAST the sequence or paste it somewhere, and neither is possible
 * from a truncated one. It is shown whole, in a box that scrolls once it passes
 * a few lines so a 541-residue protein does not push the rest of the page off
 * screen, with its length stated beside the label.
 *
 * What the button copies is the sequence and nothing else. It briefly wrapped it
 * in a FASTA header, which is a format choice the reader did not ask for; every
 * search box that takes a sequence takes a bare one, and anyone who wants a
 * header can type it faster than they can strip one.
 */
export function SequenceBlock({
  label,
  sequence,
}: {
  label: string
  sequence: string | null | undefined
}) {
  const seq = (sequence ?? "").trim()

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
        <CopyButton value={seq} title={`Copy the ${label.toLowerCase()}`} />
      </div>
      <div className="max-h-44 overflow-y-auto rounded bg-muted/30 p-2 font-mono text-xs leading-5 break-all whitespace-pre-wrap select-all">
        {seq}
      </div>
    </div>
  )
}
