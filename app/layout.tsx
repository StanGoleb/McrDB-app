import "./globals.css";
import type { Metadata } from "next"
import type { RootLayoutProps } from "@/app/types"
import { ThemeProvider } from "next-themes"
import Navbar from "@/app/components/Navbar"
import Footer from "@/app/components/Footer"

export const metadata: Metadata = {
  title: {
    default: "MCRDB — mobile colistin resistance database",
    template: "%s — MCRDB",
  },
  description:
    "A curated database of mcr (mobile colistin resistance) genes: protein records, carrier genomes and contigs, genomic neighbourhoods, and sequence search.",
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <Navbar />
          <section className="flex-1 mx-4 sm:mx-8 xl:mx-20 mt-6 mb-8">
            {children}
          </section>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}
