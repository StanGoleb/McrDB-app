"use client"

import { useState } from "react"
import Link from "next/link"
import { Menu, X, Download, FileText, PenLine } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/ui/theme-toggle"

// Data sections stay as text links; utility pages are icon buttons on the
// right, styled like the theme toggle, to keep the header uncluttered.
const SECTIONS: Array<[href: string, label: string]> = [
    ["/table", "Proteins"],
    ["/genomes", "Genomes"],
    ["/neighborhoods", "Neighbourhoods"],
    ["/blast", "Sequence search"],
    ["/table/collections", "Collections"],
]

const UTILITIES: Array<[href: string, label: string, Icon: typeof Download]> = [
    ["/download", "Download", Download],
    ["/docs", "Documentation", FileText],
    ["/contact", "Contact", PenLine],
]

export default function Navbar() {
    const [open, setOpen] = useState(false)
    return (
        <nav className="bg-card shadow-sm border-b border-border">
            <div className="px-4 py-3 flex items-center justify-between gap-4">
                <Link href="/" className="text-2xl shrink-0" onClick={() => setOpen(false)}>MCRDb</Link>
                <ul className="hidden lg:flex gap-6 text-2xl">
                    {SECTIONS.map(([href, label]) => (
                        <li key={href}>
                            <Link href={href}>{label}</Link>
                        </li>
                    ))}
                </ul>
                <div className="flex items-center gap-2">
                    <span className="hidden lg:flex items-center gap-2">
                        {UTILITIES.map(([href, label, Icon]) => (
                            <Button key={href} variant="outline" size="icon" asChild title={label}>
                                <Link href={href} aria-label={label}>
                                    <Icon className="h-[1.2rem] w-[1.2rem]" />
                                </Link>
                            </Button>
                        ))}
                    </span>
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
                    {SECTIONS.map(([href, label]) => (
                        <li key={href}>
                            <Link href={href} className="block py-2" onClick={() => setOpen(false)}>{label}</Link>
                        </li>
                    ))}
                    <li aria-hidden className="my-1 border-t" />
                    {UTILITIES.map(([href, label, Icon]) => (
                        <li key={href}>
                            <Link href={href} className="flex items-center gap-2 py-2" onClick={() => setOpen(false)}>
                                <Icon className="size-4 text-muted-foreground" />
                                {label}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </nav>
    )
}
