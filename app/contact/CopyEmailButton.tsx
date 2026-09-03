"use client"

import { CopyButton } from "@/components/ui/copy-button"

/**
 * Kept as its own component because the contact page passes no props and the
 * address lives here. The behaviour -- and the failure behaviour -- is the
 * shared one, so copying an address and copying a sequence look and act alike.
 */
export default function CopyEmailButton({ email = "stanislawgoleb@gmail.com" }: { email?: string }) {
  return <CopyButton value={email} label="Copy email" title="Copy email" iconOnly />
}
