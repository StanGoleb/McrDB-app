"use client"

import * as React from "react"
import Link from "next/link"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

type BreadcrumbsProps = {
  family?: string | null
  subfamily?: string | null
}

export default function TableBreadcrumb({ family = null, subfamily = null }: BreadcrumbsProps) {
  // Breadcrumb is driven entirely by the `family` / `subfamily` props.

  // build crumbs: Home -> Browse -> Family -> Subfamily
  const crumbs: { label: string; href?: string }[] = [
    { label: "Home", href: "/" },
    { label: "Browse", href: "/" }
  ]

  if (family) {
    const familyHref = `/table?family=${encodeURIComponent(family)}`
    crumbs.push({ label: family.toUpperCase(), href: familyHref })
  }

  if (subfamily) {
    const subHref = `/table?family=${encodeURIComponent(family || "")}&subfamily=${encodeURIComponent(subfamily)}`
    crumbs.push({ label: subfamily, href: subHref })
  }

  return (
    <Breadcrumb className="mb-4">
      <BreadcrumbList>
        {crumbs.map((c, i) => (
          <React.Fragment key={i}>
            <BreadcrumbItem>
              {c.href ? (
                <BreadcrumbLink asChild>
                  <Link href={c.href}>{c.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{c.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {i < crumbs.length - 1 && <BreadcrumbSeparator />}
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
