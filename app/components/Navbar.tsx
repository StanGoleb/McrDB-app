"use client"

import { useState } from "react"
import Link from "next/link"
import { Menu, X } from "lucide-react"
import { ThemeToggle } from "@/components/ui/theme-toggle"

const LINKS: Array<[href: string, label: string]> = [
    ["/table", "Proteins"],
    ["/genomes", "Genomes"],
    ["/neighborhoods", "Neighbourhoods"],
    ["/blast", "Sequence search"],
    ["/table/collections", "Collections"],
    ["/download", "Download"],
    ["/docs", "Docs"],
    ["/contact", "Contact"],
]

export default function Navbar() {
    const [open, setOpen] = useState(false)
    return (
        <nav className="bg-card shadow-sm border-b border-border">
            <div className="px-4 py-3 flex items-center justify-between gap-4">
                <Link href="/" className="text-2xl shrink-0" onClick={() => setOpen(false)}>MCRDb</Link>
                <ul className="hidden lg:flex gap-6 text-2xl">
                    {LINKS.map(([href, label]) => (
                        <li key={href}>
                            <Link href={href}>{label}</Link>
                        </li>
                    ))}
                </ul>
                <div className="flex items-center gap-2">
                    <ThemeToggle />
                    <button
                        type="button"
                        className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded border bg-background hover:bg-muted"
                        aria-label={open ? "Close menu" : "Open menu"}
                        aria-expanded={open}
                        onClick={() => setOpen((o) => !o)}
                    >
                        {open ? <X className="size-5" /> : <Menu className="size-5" />}
                    </button>
                </div>
            </div>
            {open && (
                <ul className="lg:hidden border-t px-4 py-2 text-lg">
                    {LINKS.map(([href, label]) => (
                        <li key={href}>
                            <Link href={href} className="block py-2" onClick={() => setOpen(false)}>{label}</Link>
                        </li>
                    ))}
                </ul>
            )}
        </nav>
    )
}
