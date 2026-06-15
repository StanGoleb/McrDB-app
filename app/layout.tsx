import "./globals.css";
import type { RootLayoutProps } from "@/app/types"
import { ThemeProvider } from "next-themes"
import Navbar from "@/app/components/Navbar"
import Footer from "@/app/components/Footer"
export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <Navbar />
          <section className="flex-1 mx-20 mt-6 mb-8">
            {children}
          </section>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}
