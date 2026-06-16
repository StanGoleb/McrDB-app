"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Slider } from '@/components/ui/slider'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'

type FiltersPayload = {
  families?: string[]
  subfamilies?: string[]
  hosts?: string[]
  hostGroups?: string[]
  environments?: string[]
  yearMin?: number | null
  yearMax?: number | null
  pidentMin?: number
  qcovMin?: number
  annotatedOnly?: boolean
  similarityEnabled?: boolean
}

type Props = {
  initialFamilies?: string[] | null
  initialSubfamilies?: string[] | null
  initialHosts?: string[] | null
  initialHostGroups?: string[] | null
  initialEnvironments?: string[] | null
  initialYearMin?: number | null
  initialYearMax?: number | null
  initialAnnotatedOnly?: boolean
  initialSimilarityEnabled?: boolean
  initialPidentMin?: number
  initialQcovMin?: number
  onApplyAction?: (filters: FiltersPayload) => void
}
export default function FiltersPanel({ initialFamilies = null, initialSubfamilies = null, initialHosts = null, initialHostGroups = null, initialEnvironments = null, initialYearMin = null, initialYearMax = null, initialAnnotatedOnly = true, initialSimilarityEnabled = false, initialPidentMin = 90, initialQcovMin = 95, onApplyAction }: Props) {
  const [indexMap, setIndexMap] = useState<Record<string, string[]>>({})
  const [families, setFamilies] = useState<string[]>([])
  const [selectedFamilies, setSelectedFamilies] = useState<string[]>(initialFamilies ?? [])
  const [selectedSubfamilies, setSelectedSubfamilies] = useState<string[]>(initialSubfamilies ?? [])
  const [hosts, setHosts] = useState<string[]>([])
  const [selectedHosts, setSelectedHosts] = useState<string[]>(initialHosts ?? [])
  const [hostGroups, setHostGroups] = useState<string[]>([])
  const [selectedHostGroups, setSelectedHostGroups] = useState<string[]>(initialHostGroups ?? [])
  const [environments, setEnvironments] = useState<string[]>([])
  const [selectedEnvironments, setSelectedEnvironments] = useState<string[]>(initialEnvironments ?? [])
  const [yearMin, setYearMin] = useState<number | null>(initialYearMin)
  const [yearMax, setYearMax] = useState<number | null>(initialYearMax)
  const [yearRange, setYearRange] = useState<{ min: number | null; max: number | null }>({ min: null, max: null })
  const [pidentMin, setPidentMin] = useState<number>(initialPidentMin)
  const [qcovMin, setQcovMin] = useState<number>(initialQcovMin)
  const [annotatedOnly, setAnnotatedOnly] = useState<boolean>(initialAnnotatedOnly)
  const [similarityEnabled, setSimilarityEnabled] = useState<boolean>(initialSimilarityEnabled)
  const router = useRouter()

  // load facet values (host groups, environments, year range)
  useEffect(() => {
    let mounted = true
    fetch('/api/metadata/facets', { cache: 'no-store' })
      .then(r => r.json())
      .then((d: any) => {
        if (!mounted) return
        setHostGroups(Array.isArray(d?.host_groups) ? d.host_groups.map((x: any) => x.value) : [])
        setEnvironments(Array.isArray(d?.environments) ? d.environments.map((x: any) => x.value) : [])
        setYearRange({ min: d?.year_min ?? null, max: d?.year_max ?? null })
      })
      .catch(() => {})
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    let mounted = true
    fetch('/api/metadata/filters', { cache: 'no-store' })
      .then(r => r.json())
      .then((idx: Record<string, string[]>) => {
        if (!mounted) return
        const map: Record<string, string[]> = {}
        const fams = Object.keys(idx).sort((a, b) => {
          if (a === 'missing') return 1
          if (b === 'missing') return -1
          const aNum = parseInt(a.replace('mcr-', ''))
          const bNum = parseInt(b.replace('mcr-', ''))
          return aNum - bNum
        })
        for (const f of fams) {
          map[f] = Array.isArray(idx[f]) ? idx[f].slice().sort((a, b) => a.localeCompare(b)) : []
        }
        setIndexMap(map)
        setFamilies(fams)
      })
      .catch(() => {
        if (!mounted) return
        setIndexMap({})
        setFamilies([])
      })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const r = await fetch('/api/proteins/hosts')
        if (!r.ok) return
        const d = await r.json()
        if (!mounted) return
        if (Array.isArray(d)) setHosts(d)
      } catch (e) {}
    })()
    return () => { mounted = false }
  }, [])

  // derived subfamilies for the selected families — always visible
  const subfamilies = (() => {
    const s = new Set<string>()
    if (selectedFamilies.length === 0) {
      // show all subfamilies when no family is selected
      for (const f of Object.keys(indexMap)) {
        for (const sub of indexMap[f] || []) s.add(sub)
      }
    } else {
      for (const f of selectedFamilies) {
        for (const sub of indexMap[f] || []) s.add(sub)
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b))
  })()

  // Sync from the parent's filters when their *content* changes. We key on the
  // joined string values rather than the array references because the parent
  // hands down a fresh array on every render — depending on the references
  // directly would re-run this effect on unrelated re-renders and wipe any
  // in-progress (not-yet-applied) selection the user is making.
  const initFamiliesKey = (initialFamilies ?? []).join('|')
  const initSubfamiliesKey = (initialSubfamilies ?? []).join('|')
  const initHostsKey = (initialHosts ?? []).join('|')
  const initHostGroupsKey = (initialHostGroups ?? []).join('|')
  const initEnvironmentsKey = (initialEnvironments ?? []).join('|')
  useEffect(() => {
    setSelectedFamilies(initialFamilies ?? [])
    setSelectedSubfamilies(initialSubfamilies ?? [])
    setSelectedHosts(initialHosts ?? [])
    setSelectedHostGroups(initialHostGroups ?? [])
    setSelectedEnvironments(initialEnvironments ?? [])
    setYearMin(initialYearMin ?? null)
    setYearMax(initialYearMax ?? null)
    setAnnotatedOnly(initialAnnotatedOnly)
    setSimilarityEnabled(initialSimilarityEnabled)
    setPidentMin(initialPidentMin)
    setQcovMin(initialQcovMin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initFamiliesKey, initSubfamiliesKey, initHostsKey, initHostGroupsKey, initEnvironmentsKey, initialYearMin, initialYearMax, initialAnnotatedOnly, initialSimilarityEnabled, initialPidentMin, initialQcovMin])

  // when family/subfamily selection changes, fetch slider defaults
  useEffect(() => {
    let mounted = true
    if (selectedFamilies.length === 0 && selectedSubfamilies.length === 0) return
    ;(async () => {
      try {
        const params = new URLSearchParams()
        if (selectedFamilies.length > 0) params.set('family', selectedFamilies.join(','))
        if (selectedSubfamilies.length > 0) params.set('subfamily', selectedSubfamilies.join(','))
        const r = await fetch(`/api/proteins/stats?${params.toString()}`)
        if (!r.ok) return
        const d = await r.json()
        if (!mounted) return
        if (d?.min_pident != null) setPidentMin(Number(d.min_pident))
        if (d?.min_qcov != null) setQcovMin(Number(d.min_qcov))
      } catch (e) {
        // ignore
      }
    })()
    return () => { mounted = false }
  }, [selectedFamilies, selectedSubfamilies])

  // if annotated-only is enabled, force similarity off (also catches the user
  // trying to turn similarity on while annotated-only is already active)
  useEffect(() => {
    if (annotatedOnly && similarityEnabled) setSimilarityEnabled(false)
  }, [annotatedOnly, similarityEnabled])

  function toggle(arr: string[], set: (s: string[]) => void, val: string, on: boolean) {
    set(on ? Array.from(new Set([...arr, val])) : arr.filter(x => x !== val))
  }

  function apply() {
    const finalSimilarity = annotatedOnly ? false : similarityEnabled
    const payload: FiltersPayload = {
      families: selectedFamilies,
      subfamilies: selectedSubfamilies,
      hosts: selectedHosts,
      hostGroups: selectedHostGroups,
      environments: selectedEnvironments,
      yearMin,
      yearMax,
      pidentMin,
      qcovMin,
      annotatedOnly,
      similarityEnabled: finalSimilarity,
    }
    if (onApplyAction) {
      onApplyAction(payload)
      try {
        document.cookie = `mcr_filters=${encodeURIComponent(JSON.stringify(payload))}; path=/; max-age=${60 * 60 * 24 * 30}`
      } catch (e) {}
      return
    }
    const qs = new URLSearchParams()
    if (selectedFamilies.length > 0) qs.set('family', selectedFamilies.join(','))
    if (selectedSubfamilies.length > 0) qs.set('subfamily', selectedSubfamilies.join(','))
    if (selectedHosts.length > 0) qs.set('host', selectedHosts.join(','))
    if (finalSimilarity) {
      qs.set('pident_min', String(pidentMin))
      qs.set('qcov_min', String(qcovMin))
    }
    router.push(`/table?${qs.toString()}`)
  }

  function clear() {
    setSelectedFamilies([])
    setSelectedSubfamilies([])
    setSelectedHosts([])
    setSelectedHostGroups([])
    setSelectedEnvironments([])
    setYearMin(null)
    setYearMax(null)
    setAnnotatedOnly(true)
    setSimilarityEnabled(false)
    setPidentMin(90)
    setQcovMin(95)
    try { document.cookie = `mcr_filters=; path=/; max-age=0` } catch (e) {}
    if (onApplyAction) {
      const payload: FiltersPayload = { families: [], subfamilies: [], hosts: [], hostGroups: [], environments: [], yearMin: null, yearMax: null, pidentMin: 90, qcovMin: 95, annotatedOnly: true, similarityEnabled: false }
      onApplyAction(payload)
      try { document.cookie = `mcr_filters=; path=/; max-age=0` } catch (e) {}
      return
    }
    router.push('/table')
  }

  return (
    <div className="w-full bg-card rounded border border-primary/20 p-3">
      <div className="flex gap-6">
        <div className="flex flex-col w-56">
          <div className="flex items-center gap-2 mb-2">
            <Checkbox checked={annotatedOnly} onCheckedChange={(v: any) => setAnnotatedOnly(Boolean(v))} />
            <div className="text-sm text-muted-foreground">Show only annotated</div>
          </div>

          <label className="text-sm text-muted-foreground mb-1">Family</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-56 flex items-center justify-between">
                <div className="truncate">{selectedFamilies.length ? selectedFamilies.join(', ') : '— any —'}</div>
                <div className="text-muted-foreground">▾</div>
              </div>
            </PopoverTrigger>
            <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-56">
              {families.map((f) => (
                <label key={f} className="flex items-center gap-2 py-1">
                  <Checkbox checked={selectedFamilies.includes(f)} onCheckedChange={(v: any) => toggle(selectedFamilies, setSelectedFamilies, f, Boolean(v))} />
                  <span className="text-sm">{f}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          <label className="text-sm text-muted-foreground mt-3 mb-1">Subfamily</label>
          {subfamilies.length === 0 ? (
            <div className="text-xs text-muted-foreground">No subfamilies</div>
          ) : (
            <Popover>
              <PopoverTrigger>
                <div className="border-input rounded-md border px-3 py-2 text-sm w-56 flex items-center justify-between">
                  <div className="truncate">{selectedSubfamilies.length ? selectedSubfamilies.join(', ') : '— any —'}</div>
                  <div className="text-muted-foreground">▾</div>
                </div>
              </PopoverTrigger>
              <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-56">
                {subfamilies.map((s) => (
                  <label key={s} className="flex items-center gap-2 py-1">
                    <Checkbox checked={selectedSubfamilies.includes(s)} onCheckedChange={(v: any) => toggle(selectedSubfamilies, setSelectedSubfamilies, s, Boolean(v))} />
                    <span className="text-sm">{s}</span>
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          )}
        </div>

        <div className="flex flex-col w-56">
          <label className="text-sm text-muted-foreground mb-1">Host</label>
          {hosts.length === 0 ? (
            <div className="text-xs text-muted-foreground">Loading hosts…</div>
          ) : (
            <Popover>
              <PopoverTrigger>
                <div className="border-input rounded-md border px-3 py-2 text-sm w-56 flex items-center justify-between">
                  <div className="truncate">{selectedHosts.length ? selectedHosts.join(', ') : '— any —'}</div>
                  <div className="text-muted-foreground">▾</div>
                </div>
              </PopoverTrigger>
              <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-56">
                {hosts.map((h) => (
                  <label key={h} className="flex items-center gap-2 py-1">
                    <Checkbox checked={selectedHosts.includes(h)} onCheckedChange={(v: any) => toggle(selectedHosts, setSelectedHosts, h, Boolean(v))} />
                    <span className="text-sm">{h}</span>
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          )}
        </div>

        <div className="flex flex-col w-56">
          <label className="text-sm text-muted-foreground mb-1">Host group</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-56 flex items-center justify-between">
                <div className="truncate">{selectedHostGroups.length ? selectedHostGroups.join(', ') : '— any —'}</div>
                <div className="text-muted-foreground">▾</div>
              </div>
            </PopoverTrigger>
            <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-56">
              {hostGroups.map((g) => (
                <label key={g} className="flex items-center gap-2 py-1">
                  <Checkbox checked={selectedHostGroups.includes(g)} onCheckedChange={(v: any) => toggle(selectedHostGroups, setSelectedHostGroups, g, Boolean(v))} />
                  <span className="text-sm">{g}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          <label className="text-sm text-muted-foreground mt-3 mb-1">Environment</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-56 flex items-center justify-between">
                <div className="truncate">{selectedEnvironments.length ? selectedEnvironments.join(', ') : '— any —'}</div>
                <div className="text-muted-foreground">▾</div>
              </div>
            </PopoverTrigger>
            <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-72">
              {environments.map((e) => (
                <label key={e} className="flex items-center gap-2 py-1">
                  <Checkbox checked={selectedEnvironments.includes(e)} onCheckedChange={(v: any) => toggle(selectedEnvironments, setSelectedEnvironments, e, Boolean(v))} />
                  <span className="text-sm">{e}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          <label className="text-sm text-muted-foreground mt-3 mb-1">Collection year</label>
          <div className="flex items-center gap-2">
            <input type="number" inputMode="numeric" placeholder={yearRange.min != null ? String(yearRange.min) : 'from'}
              value={yearMin ?? ''} onChange={(e) => setYearMin(e.target.value ? Number(e.target.value) : null)}
              className="h-9 w-24 px-2 rounded border bg-background text-sm" />
            <span className="text-muted-foreground">–</span>
            <input type="number" inputMode="numeric" placeholder={yearRange.max != null ? String(yearRange.max) : 'to'}
              value={yearMax ?? ''} onChange={(e) => setYearMax(e.target.value ? Number(e.target.value) : null)}
              className="h-9 w-24 px-2 rounded border bg-background text-sm" />
          </div>
        </div>

        <div className="flex flex-col w-56">
          <div className="flex items-center gap-2">
            <Checkbox checked={similarityEnabled} onCheckedChange={(v: any) => setSimilarityEnabled(Boolean(v))} />
            <label className="text-sm text-muted-foreground">Enable similarity filters on closest ref (pident / qcov)</label>
          </div>
          <div className={`${(similarityEnabled && !annotatedOnly) ? '' : 'opacity-60 pointer-events-none'} mt-2`}>
            <label className="text-sm text-muted-foreground mb-1">Pident min</label>
            <Slider min={0} max={100} step={0.1} value={pidentMin} onValueChange={(v: any) => setPidentMin(Array.isArray(v) ? v[0] : v)} />
            <label className="text-sm text-muted-foreground mb-1 mt-3">Qcov min</label>
            <Slider min={0} max={100} step={0.1} value={qcovMin} onValueChange={(v: any) => setQcovMin(Array.isArray(v) ? v[0] : v)} />
          </div>
        </div>

        <div className="ml-auto flex flex-col justify-start gap-2">
          <Button onClick={apply}>Apply</Button>
          <Button variant="outline" className="dark:bg-slate-700 dark:text-slate-200" onClick={clear}>Clear</Button>
        </div>
      </div>

      <div className="w-full text-xs text-muted-foreground mt-3">Selected: {selectedFamilies.length ? selectedFamilies.join(', ') : 'any'} / {selectedSubfamilies.length ? selectedSubfamilies.join(', ') : 'any'}</div>
    </div>
  )
}
