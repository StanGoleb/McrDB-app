"use client"

import Link from "next/link"
import { ThemeToggle } from "@/components/ui/theme-toggle"

export default function Navbar() {
    return (
        <nav className="px-4 py-3 text-2xl flex justify-between items-center bg-card shadow-sm border-b border-border"> 
            <ul className="flex gap-6">
                <li>
                    <Link href="/">MCRDb</Link>
                </li>
                <li>
                    <Link href="/table">Proteins</Link>
                </li>
                <li>
                    <Link href="/genomes">Genomes</Link>
                </li>
                <li>
                    <Link href="/neighborhoods">Neighbourhoods</Link>
                </li>
                <li>
                    <Link href="/blast">Sequence search</Link>
                </li>
                <li>
                    <Link href="/table/collections">Collections</Link>
                </li>
                <li>
                    <Link href="/download">Download</Link>
                </li>
                <li>
                    <Link href="/docs">Docs</Link>
                </li>
                <li>
                    <Link href="/contact">Contact</Link>
                </li>
            </ul>
            <div className="mr-2">
                <ThemeToggle />
            </div>
        </nav>
    )
}