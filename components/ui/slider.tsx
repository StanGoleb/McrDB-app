import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"

export interface SliderProps {
  label?: string
  min?: number
  max?: number
  step?: number
  value: number
  onValueChange: (value: number) => void
}

export function Slider({ label, min = 0, max = 100, step = 0.5, value, onValueChange }: SliderProps) {
  const lastRef = React.useRef<number>(Number(value ?? 0))
  // Keep lastRef in sync synchronously to avoid races where Radix invokes
  // onValueChange before effects run (which can cause a loop when we
  // programmatically update the value). Assign directly during render.
  lastRef.current = Number(value ?? 0)

  const precision = React.useMemo(() => {
    try {
      const s = String(step)
      const idx = s.indexOf('.')
      return idx === -1 ? 0 : s.length - idx - 1
    } catch (e) {
      return 1
    }
  }, [step])

  const handleChange = React.useCallback((vals: number[]) => {
    let v = Number(vals?.[0] ?? 0)
    if (!Number.isFinite(v)) return
    // round to step precision to avoid tiny floating diffs
    const rounded = Number(v.toFixed(precision))
    if (Number.isNaN(rounded)) return
    if (rounded === lastRef.current) return
    lastRef.current = rounded
    onValueChange(rounded)
  }, [onValueChange, precision])

  const controlled = React.useMemo(() => [Number(value ?? 0)], [value])

  const display = Number.isFinite(Number(value)) ? Number(value) : 0

  return (
    <div className="flex flex-col w-48">
      {label && (
        <label className="text-sm text-muted-foreground mb-1">
          {label}: <span className="font-mono">{display.toFixed(1)}</span>
        </label>
      )}
      <div className="relative flex w-full flex-col items-center">
        <SliderPrimitive.Root
          className="relative flex w-full touch-none select-none items-center h-8"
          min={min}
          max={max}
          step={step}
          value={controlled}
          onValueChange={handleChange}
        >
          <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
            <SliderPrimitive.Range className="absolute h-full bg-primary" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50">
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 -translate-y-1/2 px-2 py-1 bg-primary text-primary-foreground rounded text-xs shadow">
              {display.toFixed(1)}
            </div>
          </SliderPrimitive.Thumb>
        </SliderPrimitive.Root>
      </div>
    </div>
  )
}
