"use client"

import { DEFAULT_PIDENT_MIN, DEFAULT_QCOV_MIN } from '@/lib/constants'
import { useEffect, useState } from "react"
import { ChevronDown } from 'lucide-react'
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
  genera?: string[]
  species?: string[]
  countries?: string[]
  locations?: string[]
  replicons?: string[]
  yearMin?: number | null
  yearMax?: number | null
  pidentMin?: number
  qcovMin?: number
  annotatedOnly?: boolean
  annotation?: string[]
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
// The four states a record's source annotation can be in, most complete first.
const ANNOTATION_OPTIONS = [
  { value: 'named', label: 'Named subfamily', example: 'mcr-1.1', hint: 'The source names both the family and the subfamily.' },
  { value: 'family', label: 'Family only', example: 'mcr-1.?', hint: 'The source names the family; the subfamily is unresolved.' },
  { value: 'unnamed', label: 'mcr, family unnamed', example: 'mcr-?', hint: 'The source calls the protein mcr but names no family.' },
  { value: 'candidate', label: 'Candidate', example: 'mcr?', hint: 'The source does not call it mcr; it was found by the reference search.' },
]

export default function FiltersPanel({ initialFamilies = null, initialSubfamilies = null, initialHosts = null, initialHostGroups = null, initialEnvironments = null, initialYearMin = null, initialYearMax = null, initialAnnotatedOnly = true, initialSimilarityEnabled = false, initialPidentMin = DEFAULT_PIDENT_MIN, initialQcovMin = DEFAULT_QCOV_MIN, onApplyAction }: Props) {
  const [indexMap, setIndexMap] = useState<Record<string, string[]>>({})
  const [families, setFamilies] = useState<string[]>([])
  const [selectedFamilies, setSelectedFamilies] = useState<string[]>(initialFamilies ?? [])
  const [selectedSubfamilies, setSelectedSubfamilies] = useState<string[]>(initialSubfamilies ?? [])
  const [hosts, setHosts] = useState<string[]>([])
  const [hostsFailed, setHostsFailed] = useState(false)
  const [selectedHosts, setSelectedHosts] = useState<string[]>(initialHosts ?? [])
  const [hostGroups, setHostGroups] = useState<string[]>([])
  const [selectedHostGroups, setSelectedHostGroups] = useState<string[]>(initialHostGroups ?? [])
  const [environments, setEnvironments] = useState<string[]>([])
  const [genera, setGenera] = useState<string[]>([])
  const [selectedGenera, setSelectedGenera] = useState<string[]>([])
  const [speciesList, setSpeciesList] = useState<string[]>([])
  const [selectedSpecies, setSelectedSpecies] = useState<string[]>([])
  const [countries, setCountries] = useState<string[]>([])
  const [selectedCountries, setSelectedCountries] = useState<string[]>([])
  const [locations, setLocations] = useState<string[]>([])
  const [selectedLocations, setSelectedLocations] = useState<string[]>([])
  const [replicons, setReplicons] = useState<string[]>([])
  const [selectedReplicons, setSelectedReplicons] = useState<string[]>([])
  // Location and replicon are useful but niche; keeping them folded away stops
  // the panel from turning into a wall of controls.
  const [showAll, setShowAll] = useState(false)
  const [genusQuery, setGenusQuery] = useState('')
  const [speciesQuery, setSpeciesQuery] = useState('')
  const [countryQuery, setCountryQuery] = useState('')
  const [selectedEnvironments, setSelectedEnvironments] = useState<string[]>(initialEnvironments ?? [])
  const [yearMin, setYearMin] = useState<number | null>(initialYearMin)
  const [yearMax, setYearMax] = useState<number | null>(initialYearMax)
  const [yearRange, setYearRange] = useState<{ min: number | null; max: number | null }>({ min: null, max: null })
  const [pidentMin, setPidentMin] = useState<number>(initialPidentMin)
  const [qcovMin, setQcovMin] = useState<number>(initialQcovMin)
  const [annotatedOnly, setAnnotatedOnly] = useState<boolean>(initialAnnotatedOnly)
  // Which of the four annotation states to show. Empty means all of them.
  const [annotation, setAnnotation] = useState<string[]>([])
  const [similarityEnabled, setSimilarityEnabled] = useState<boolean>(initialSimilarityEnabled)
  const router = useRouter()

  // load facet values (host groups, environments, year range)
  useEffect(() => {
    let mounted = true
    fetch('/api/metadata/facets', { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(`facets ${r.status}`); return r.json() })
      .then((d: any) => {
        if (!mounted) return
        setHostGroups(Array.isArray(d?.host_groups) ? d.host_groups.map((x: any) => x.value) : [])
        setEnvironments(Array.isArray(d?.environments) ? d.environments.map((x: any) => x.value) : [])
        const vals = (k: string) => (Array.isArray(d?.[k]) ? d[k].map((x: any) => x.value) : [])
        setGenera(vals('genera'))
        setSpeciesList(vals('species'))
        setCountries(vals('countries'))
        setLocations(vals('locations'))
        setReplicons(vals('replicons'))
        setYearRange({ min: d?.year_min ?? null, max: d?.year_max ?? null })
      })
      .catch(() => {})
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    let mounted = true
    fetch('/api/metadata/filters', { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(`filters ${r.status}`); return r.json() })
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
        if (!r.ok) { setHostsFailed(true); return }
        const d = await r.json()
        if (!mounted) return
        if (Array.isArray(d)) setHosts(d)
      } catch (e) {}
    })()
    return () => { mounted = false }
  }, [])

  // derived subfamilies for the selected families - always visible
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
  // hands down a fresh array on every render - depending on the references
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
        // The sliders bound the rows the list will show, and enabling similarity
        // turns the annotated filter off, so the bounds must be measured the
        // same way.
        if (!annotatedOnly) params.set('annotatedOnly', 'false')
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
  }, [selectedFamilies, selectedSubfamilies, annotatedOnly])

  // Enabling similarity implies you're no longer restricting to the depositor's
  // annotation, so it auto-unchecks "show only annotated". The reverse is NOT
  // coupled: toggling annotated never re-checks similarity.
  function enableSimilarity() {
    setSimilarityEnabled((v) => {
      const next = !v
      if (next) setAnnotatedOnly(false)
      return next
    })
  }

  function toggle(arr: string[], set: (s: string[]) => void, val: string, on: boolean) {
    set(on ? Array.from(new Set([...arr, val])) : arr.filter(x => x !== val))
  }

  // Selecting a subfamily implies its family (e.g. mcr-1.1 -> mcr-1); family=any
  // with an exact subfamily makes no sense.
  function toggleSubfamily(sub: string, on: boolean) {
    setSelectedSubfamilies((prev) => on ? Array.from(new Set([...prev, sub])) : prev.filter((x) => x !== sub))
    if (on) {
      const fam = sub.split('.')[0]
      setSelectedFamilies((prev) => (prev.includes(fam) ? prev : [...prev, fam]))
    }
  }

  function apply() {
    const finalSimilarity = annotatedOnly ? false : similarityEnabled
    const payload: FiltersPayload = {
      families: selectedFamilies,
      subfamilies: selectedSubfamilies,
      hosts: selectedHosts,
      hostGroups: selectedHostGroups,
      environments: selectedEnvironments,
      genera: selectedGenera,
      species: selectedSpecies,
      countries: selectedCountries,
      locations: selectedLocations,
      replicons: selectedReplicons,
      yearMin,
      yearMax,
      pidentMin,
      qcovMin,
      annotatedOnly,
      annotation,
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
    setAnnotation([])
    setSimilarityEnabled(false)
    setPidentMin(90)
    setQcovMin(95)
    try { document.cookie = `mcr_filters=; path=/; max-age=0` } catch (e) {}
    if (onApplyAction) {
      setSelectedGenera([]); setSelectedSpecies([]); setSelectedCountries([])
      setSelectedLocations([]); setSelectedReplicons([])
      const payload: FiltersPayload = { families: [], subfamilies: [], hosts: [], hostGroups: [], environments: [], genera: [], species: [], countries: [], locations: [], replicons: [], yearMin: null, yearMax: null, pidentMin: DEFAULT_PIDENT_MIN, qcovMin: DEFAULT_QCOV_MIN, annotatedOnly: true, annotation: [], similarityEnabled: false }
      onApplyAction(payload)
      try { document.cookie = `mcr_filters=; path=/; max-age=0` } catch (e) {}
      return
    }
    router.push('/table')
  }

  return (
    <div className="w-full bg-card rounded border border-primary/20 p-3">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col w-full">
          <label className="text-sm text-muted-foreground mb-1">Family</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                <div className="truncate">{selectedFamilies.length ? selectedFamilies.join(', ') : 'any'}</div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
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
                <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                  <div className="truncate">{selectedSubfamilies.length ? selectedSubfamilies.join(', ') : 'any'}</div>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </div>
              </PopoverTrigger>
              <PopoverContent className="rounded border bg-background p-2 max-h-56 overflow-auto w-56">
                {subfamilies.map((s) => (
                  <label key={s} className="flex items-center gap-2 py-1">
                    <Checkbox checked={selectedSubfamilies.includes(s)} onCheckedChange={(v: any) => toggleSubfamily(s, Boolean(v))} />
                    <span className="text-sm">{s}</span>
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          )}

          <button
            type="button"
            onClick={() => setAnnotatedOnly((v) => !v)}
            className="mt-3 flex items-center gap-2 text-left"
          >
            <Checkbox checked={annotatedOnly} tabIndex={-1} className="pointer-events-none" />
            <span className="text-sm text-muted-foreground">Match the family on the source annotation only</span>
          </button>

          <label className="text-sm text-muted-foreground mt-3 mb-1">Annotation status</label>
          <div className="flex flex-col gap-1">
            {ANNOTATION_OPTIONS.map((o) => (
              <label key={o.value} className="flex items-start gap-2" title={o.hint}>
                <Checkbox
                  checked={annotation.includes(o.value)}
                  onCheckedChange={(v: any) => toggle(annotation, setAnnotation, o.value, Boolean(v))}
                />
                <span className="text-sm leading-tight">
                  {o.label} <span className="font-mono text-xs text-muted-foreground">{o.example}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Nothing ticked shows every record.</p>
        </div>


        <div className="flex flex-col w-full">
          <label className="text-sm text-muted-foreground mb-1">Bacterial genus</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                <div className="truncate">{selectedGenera.length ? selectedGenera.join(', ') : 'any'}</div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </div>
            </PopoverTrigger>
            <PopoverContent className="rounded border bg-background p-2 max-h-64 overflow-auto w-64">
              <input
                value={genusQuery}
                onChange={(e) => setGenusQuery(e.target.value)}
                placeholder="Find a genus"
                className="border-input mb-2 w-full rounded-md border px-2 py-1 text-sm"
              />
              {genera.filter((g) => g.toLowerCase().includes(genusQuery.toLowerCase())).map((g) => (
                <label key={g} className="flex items-center gap-2 py-1">
                  <Checkbox checked={selectedGenera.includes(g)} onCheckedChange={(v: any) => toggle(selectedGenera, setSelectedGenera, g, Boolean(v))} />
                  <span className="text-sm italic">{g}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          <label className="text-sm text-muted-foreground mt-3 mb-1">Country</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                <div className="truncate">{selectedCountries.length ? selectedCountries.join(', ') : 'any'}</div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </div>
            </PopoverTrigger>
            <PopoverContent className="rounded border bg-background p-2 max-h-64 overflow-auto w-64">
              <input
                value={countryQuery}
                onChange={(e) => setCountryQuery(e.target.value)}
                placeholder="Find a country"
                className="border-input mb-2 w-full rounded-md border px-2 py-1 text-sm"
              />
              {countries.filter((c) => c.toLowerCase().includes(countryQuery.toLowerCase())).map((c) => (
                <label key={c} className="flex items-center gap-2 py-1">
                  <Checkbox checked={selectedCountries.includes(c)} onCheckedChange={(v: any) => toggle(selectedCountries, setSelectedCountries, c, Boolean(v))} />
                  <span className="text-sm">{c}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={() => setShowAll((s) => !s)}
            className="mt-3 flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
          >
            <ChevronDown className={`size-4 transition-transform ${showAll ? 'rotate-180' : ''}`} />
            {showAll ? 'Fewer filters' : 'All filters'}
          </button>

          {showAll && (
            <div className="mt-2 flex flex-col">
              <label className="text-sm text-muted-foreground mb-1">Bacterial species</label>
              <Popover>
                <PopoverTrigger>
                  <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                    <div className="truncate">{selectedSpecies.length ? selectedSpecies.join(', ') : 'any'}</div>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  </div>
                </PopoverTrigger>
                <PopoverContent className="rounded border bg-background p-2 max-h-64 overflow-auto w-72">
                  <input
                    value={speciesQuery}
                    onChange={(e) => setSpeciesQuery(e.target.value)}
                    placeholder="Find a species"
                    className="border-input mb-2 w-full rounded-md border px-2 py-1 text-sm"
                  />
                  {speciesList.filter((s) => s.toLowerCase().includes(speciesQuery.toLowerCase())).map((s) => (
                    <label key={s} className="flex items-center gap-2 py-1">
                      <Checkbox checked={selectedSpecies.includes(s)} onCheckedChange={(v: any) => toggle(selectedSpecies, setSelectedSpecies, s, Boolean(v))} />
                      <span className="text-sm italic">{s}</span>
                    </label>
                  ))}
                </PopoverContent>
              </Popover>

              <label className="text-sm text-muted-foreground mt-3 mb-1">Location</label>
              <div className="flex flex-col gap-1">
                {locations.map((l) => (
                  <label key={l} className="flex items-center gap-2">
                    <Checkbox checked={selectedLocations.includes(l)} onCheckedChange={(v: any) => toggle(selectedLocations, setSelectedLocations, l, Boolean(v))} />
                    <span className="text-sm">{l}</span>
                  </label>
                ))}
              </div>

              <label className="text-sm text-muted-foreground mt-3 mb-1">Replicon type</label>
              <Popover>
                <PopoverTrigger>
                  <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                    <div className="truncate">{selectedReplicons.length ? selectedReplicons.join(', ') : 'any'}</div>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  </div>
                </PopoverTrigger>
                <PopoverContent className="rounded border bg-background p-2 max-h-64 overflow-auto w-56">
                  {replicons.map((r) => (
                    <label key={r} className="flex items-center gap-2 py-1">
                      <Checkbox checked={selectedReplicons.includes(r)} onCheckedChange={(v: any) => toggle(selectedReplicons, setSelectedReplicons, r, Boolean(v))} />
                      <span className="text-sm">{r}</span>
                    </label>
                  ))}
                </PopoverContent>
              </Popover>
            </div>
          )}
        </div>

        <div className="flex flex-col w-full">
          <label className="text-sm text-muted-foreground mb-1">Host group</label>
          <Popover>
            <PopoverTrigger>
              <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                <div className="truncate">{selectedHostGroups.length ? selectedHostGroups.join(', ') : 'any'}</div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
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
              <div className="border-input rounded-md border px-3 py-2 text-sm w-full flex items-center justify-between">
                <div className="truncate">{selectedEnvironments.length ? selectedEnvironments.join(', ') : 'any'}</div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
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
        </div>

        <div className="flex flex-col w-full">
          <label className="text-sm text-muted-foreground mb-1">Collection year</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={yearRange.min ?? undefined}
              max={yearRange.max ?? undefined}
              value={yearMin ?? ''}
              onChange={(e) => setYearMin(e.target.value === '' ? null : Number(e.target.value))}
              placeholder={yearRange.min != null ? String(yearRange.min) : 'from'}
              aria-label="Earliest collection year"
              className="border-input w-full rounded-md border px-3 py-2 text-sm"
            />
            <span className="text-sm text-muted-foreground">to</span>
            <input
              type="number"
              inputMode="numeric"
              min={yearRange.min ?? undefined}
              max={yearRange.max ?? undefined}
              value={yearMax ?? ''}
              onChange={(e) => setYearMax(e.target.value === '' ? null : Number(e.target.value))}
              placeholder={yearRange.max != null ? String(yearRange.max) : 'to'}
              aria-label="Latest collection year"
              className="border-input w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Records with no collection year are excluded once a year is set.
          </p>
        </div>

        <div className="flex flex-col w-full">
          <button
            type="button"
            onClick={enableSimilarity}
            className="flex items-center gap-2 text-left"
          >
            <Checkbox checked={similarityEnabled} tabIndex={-1} className="pointer-events-none" />
            <span className="text-sm text-foreground">Enable similarity filters on closest ref (pident / qcov)</span>
          </button>
          <div className={`${similarityEnabled ? '' : 'opacity-60 pointer-events-none'} mt-2`}>
            <label className="text-sm text-muted-foreground mb-1">Pident min</label>
            <Slider min={0} max={100} step={0.1} value={pidentMin} onValueChange={(v: any) => setPidentMin(Array.isArray(v) ? v[0] : v)} />
            <label className="text-sm text-muted-foreground mb-1 mt-3">Qcov min</label>
            <Slider min={0} max={100} step={0.1} value={qcovMin} onValueChange={(v: any) => setQcovMin(Array.isArray(v) ? v[0] : v)} />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <Button className="flex-1" onClick={apply}>Apply</Button>
          <Button variant="outline" className="flex-1 dark:bg-slate-700 dark:text-slate-200" onClick={clear}>Clear</Button>
        </div>
      </div>
    </div>
  )
}
