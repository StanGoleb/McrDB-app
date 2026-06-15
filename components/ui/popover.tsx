"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

type PopoverContextValue = {
  open: boolean
  setOpen: (v: boolean) => void
  triggerRef: React.RefObject<HTMLElement | null>
  contentRef: React.RefObject<HTMLDivElement | null>
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null)

export function Popover({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const triggerRef = React.useRef<HTMLElement | null>(null)
  const contentRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      if (contentRef.current && contentRef.current.contains(target)) return
      if (triggerRef.current && triggerRef.current.contains(target)) return
      setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  return (
    <PopoverContext.Provider value={{ open, setOpen, triggerRef, contentRef }}>
      <div style={{ position: 'relative', display: 'inline-block' }}>{children}</div>
    </PopoverContext.Provider>
  )
}

export function PopoverTrigger({ children }: { children: React.ReactNode }) {
  const ctx = React.useContext(PopoverContext)
  if (!ctx) return <>{children}</>
  return (
    <span
      ref={ctx.triggerRef as any}
      onClick={() => ctx.setOpen(!ctx.open)}
      style={{ cursor: 'pointer' }}
    >
      {children}
    </span>
  )
}
PopoverTrigger.displayName = 'PopoverTrigger'

export function PopoverContent({ className, children }: { className?: string; children: React.ReactNode }) {
  const ctx = React.useContext(PopoverContext)
  if (!ctx) return null
  if (!ctx.open) return null
  return (
    <div ref={ctx.contentRef} className={cn(className)} style={{ position: 'absolute', zIndex: 100 }}>
      {children}
    </div>
  )
}
PopoverContent.displayName = 'PopoverContent'
