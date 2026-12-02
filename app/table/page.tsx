"use client"

import { DEFAULT_PIDENT_MIN, DEFAULT_QCOV_MIN } from '@/lib/constants'
import { SlidersHorizontal } from 'lucide-react'
import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import MapWrapper from '@/app/components/MapWrapper'
import { TableWithColumnSelector } from './TableWithColumnSelector'
import FiltersPanel from './FiltersPanel'
import SearchBuilder from './SearchBuilder'
import { parseSmartQuery } from '@/lib/server/query'
import FamilyUpset from './FamilyUpset'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { readCollections, writeCollections } from '@/lib/collections'

type MmseqsHitRow = { target: string; [k: string]: any }

type CollectionEntry = {
  id: string
  name: string
  createdAt: number
  filters?: { families?: string[]; subfamilies?: string[]; hosts?: string[] }
  ids?: string[]
  count?: number
}

// Every filter the panel can set, as it is spelled in a shareable /table URL.
const URL_LISTS: Array<[param: string, key: string]> = [
  ['family', 'families'], ['subfamily', 'subfamilies'], ['host', 'hosts'],
  ['environment', 'environments'], ['genus', 'genera'], ['species', 'species'],
  ['country', 'countries'], ['location', 'locations'], ['replicon', 'replicons'],
  ['annotation', 'annotation'],
]
const URL_SCALARS = ['year_min', 'year_max', 'pident_min', 'qcov_min', 'annotatedOnly', 'similarity']

// The table's state as a URL, so a copied link reopens the same view: the
// panel filters plus the search line (q). Defaults are left out.
function tableUrl(f: any, q: string | null): string {
  const sp = new URLSearchParams()
  for (const [param, key] of URL_LISTS) {
    const v: string[] = f?.[key] ?? []
    if (v.length) sp.set(param, v.join(','))
  }
  if (f?.yearMin != null) sp.set('year_min', String(f.yearMin))
  if (f?.yearMax != null) sp.set('year_max', String(f.yearMax))
  if (f?.pidentMin != null && f.pidentMin !== DEFAULT_PIDENT_MIN) sp.set('pident_min', String(f.pidentMin))
  if (f?.qcovMin != null && f.qcovMin !== DEFAULT_QCOV_MIN) sp.set('qcov_min', String(f.qcovMin))
  if (f?.annotatedOnly === false) sp.set('annotatedOnly', 'false')
  if (f?.similarityEnabled) sp.set('similarity', 'true')
  if (q) sp.set('q', q)
  const qs = sp.toString()
  return qs ? `/table?${qs}` : '/table'
}

export default function TablePage() {
  const [mapOpen, setMapOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(true)
  const [data, setData] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  // A request is in flight. Without this the table sits on its previous rows
  // while a filter is being applied, which reads as the filter having done
  // nothing rather than as work in progress.
  const [pending, setPending] = useState(false)
  // A failed listing must not render as "0 results": on a research table that
  // reads as a finding about the data rather than about the request.
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [filters, setFilters] = useState<{ families?: string[]; subfamilies?: string[]; hosts?: string[]; environments?: string[]; genera?: string[]; species?: string[]; countries?: string[]; locations?: string[]; replicons?: string[]; yearMin?: number | null; yearMax?: number | null; pidentMin?: number; qcovMin?: number; annotatedOnly?: boolean; annotation?: string[]; similarityEnabled?: boolean }>({ families: [], subfamilies: [], hosts: [], environments: [], yearMin: null, yearMax: null, pidentMin: DEFAULT_PIDENT_MIN, qcovMin: DEFAULT_QCOV_MIN, annotatedOnly: true, similarityEnabled: false })
  const [selectedColumns, setSelectedColumns] = useState<string[]>([])
  const [sorting, setSorting] = useState<any[]>([])
  const [targetsSnapshot, setTargetsSnapshot] = useState<string[] | null>(null)
  const [searchActive, setSearchActive] = useState<{ label: string; count: number } | null>(null)
  const [selectedTargets, setSelectedTargets] = useState<string[]>([])
  const [collectionsList, setCollectionsList] = useState<CollectionEntry[]>([])
  const [newCollectionName, setNewCollectionName] = useState<string>('')
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null)
  // Immutable full id set of the open collection; filters narrow a copy of this.
  const [collectionBaseIds, setCollectionBaseIds] = useState<string[]>([])
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Monotonic request id: only the newest fetch is allowed to write state, so a
  // slower in-flight request (e.g. right after changing rows-per-page) can never
  // overwrite the current page with stale data.
  const reqSeqRef = useRef(0)

  function showToast(type: 'success' | 'error' | 'info', message: string) {
    setToast({ type, message })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }

  // Clear any pending toast timer on unmount.
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  // Remember the chosen column set across reloads. An empty array is the
  // "default view" sentinel and is intentionally not persisted.
  const columnsLoaded = useRef(false)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('mcrdb_columns')
      if (raw) {
        const arr = JSON.parse(raw)
        if (Array.isArray(arr) && arr.length > 0 && arr.every((x: any) => typeof x === 'string')) {
          setSelectedColumns(arr)
        }
      }
    } catch (e) {}
    columnsLoaded.current = true
  }, [])
  useEffect(() => {
    if (!columnsLoaded.current) return
    if (!selectedColumns || selectedColumns.length === 0) return
    try { localStorage.setItem('mcrdb_columns', JSON.stringify(selectedColumns)) } catch (e) {}
  }, [selectedColumns])

  function arraysEqual(a: string[] | null | undefined, b: string[] | null | undefined) {
    if (a === b) return true
    if (!a || !b) return false
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }

  // Initialize filters from cookie and URL once on mount.
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      const col = sp.get('collection')

      // ?accession=WP_… lands here from a protein page or the table, where a
      // RefSeq accession can stand for thousands of records. Run it as a search
      // rather than as a filter: the accession is not one of the faceted
      // columns, and a search already knows how to hold an arbitrary set.
      const acc = sp.get('accession')
      if (acc) {
        // Exactly this protein accession, so the list is the one the record
        // page counts ("N records here carry this same protein").
        runSearch([{ field: 'id', value: acc }], `accession ${acc}`, undefined, `/table?accession=${encodeURIComponent(acc)}`)
      }
      // ?q= is the search line, as written by runSearch below.
      const q = sp.get('q')
      if (q && !acc) {
        setSearchText(q)
        runSearch(parseSmartQuery(q), q, q)
      }

      // try to read persisted filters from cookie
      let persisted: any = null
      try {
        const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_filters='))
        if (c) persisted = JSON.parse(decodeURIComponent(c.split('=')[1] || ''))
      } catch (e) {}

      // A URL that names any filter is a shared or bookmarked view and is taken
      // as a whole, and so is a shared search; the filters remembered in the
      // cookie apply only to a bare /table. Mixing the two showed the recipient of a link a different set.
      const fromUrl = !!(q || acc) || URL_LISTS.some(([p]) => sp.has(p)) || URL_SCALARS.some((p) => sp.has(p))
      const list = (p: string) => (sp.get(p) ?? '').split(',').map((x) => x.trim()).filter(Boolean)
      const num = (p: string) => { const v = sp.get(p); const n = v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null }
      const urlFilters: any = {}
      if (fromUrl) {
        for (const [param, key] of URL_LISTS) urlFilters[key] = list(param)
        urlFilters.yearMin = num('year_min')
        urlFilters.yearMax = num('year_max')
        urlFilters.pidentMin = num('pident_min') ?? DEFAULT_PIDENT_MIN
        urlFilters.qcovMin = num('qcov_min') ?? DEFAULT_QCOV_MIN
        urlFilters.annotatedOnly = sp.get('annotatedOnly') !== 'false'
        urlFilters.similarityEnabled = sp.get('similarity') === 'true'
      }
      const source: any = fromUrl ? urlFilters : (persisted ?? {})

      setFilters((prev) => {
        const pick = (key: string, fallback: any) => source[key] ?? (prev as any)[key] ?? fallback
        const base = {
          ...prev,
          families: pick('families', []), subfamilies: pick('subfamilies', []), hosts: pick('hosts', []),
          environments: pick('environments', []), genera: pick('genera', []), species: pick('species', []),
          countries: pick('countries', []), locations: pick('locations', []), replicons: pick('replicons', []),
          annotation: pick('annotation', []),
          yearMin: pick('yearMin', null), yearMax: pick('yearMax', null),
          pidentMin: pick('pidentMin', DEFAULT_PIDENT_MIN), qcovMin: pick('qcovMin', DEFAULT_QCOV_MIN),
          annotatedOnly: pick('annotatedOnly', true), similarityEnabled: pick('similarityEnabled', false),
        }
        // If a collection id is present, show exactly its saved ids. A collection
        // is an explicit set of records, so clear any lineage/host filter that
        // would otherwise route the fetch through the family/subfamily path and
        // hide part of the set (the "only some elements show up" bug).
        try {
          if (col) {
            const list = readCollections()
            const match = list.find((x: any) => x.id === col)
            if (match && Array.isArray(match.ids) && match.ids.length > 0) {
              base.families = []
              base.subfamilies = []
              base.hosts = []
              setActiveCollectionId(col)
              setCollectionBaseIds(match.ids)
              if (!arraysEqual(targetsSnapshot, match.ids)) setTargetsSnapshot(match.ids)
            }
          }
        } catch (e) {}
        return base
      })
    } catch (e) {}
  }, [])

  useEffect(() => {
    setCollectionsList(readCollections())
  }, [])

  function refreshCollections() {
    setCollectionsList(readCollections())
  }

  function persistCollections(arr: CollectionEntry[]) {
    // A collection of the whole table is around 400 kB of ids, so the browser
    // can refuse to store it. Say so rather than showing it as saved.
    if (!writeCollections(arr)) {
      showToast('error', 'Could not save: the browser refused to store a collection this large')
      return
    }
    setCollectionsList(arr)
  }

  const handleSelectionChange = useCallback((sel: string[]) => {
    setSelectedTargets(sel)
  }, [setSelectedTargets])

  // Create a new collection and immediately add targets (append semantics)
  async function createNewCollectionAndAdd(name: string, targetsToAdd: string[], includeFilters: boolean = false) {
    try {
      if (!targetsToAdd || targetsToAdd.length === 0) {
        showToast('info', 'Select rows to add to a collection')
        return
      }
      const id = (typeof crypto !== 'undefined' && (crypto as any).randomUUID) ? (crypto as any).randomUUID() : String(Date.now())
      const entry: any = { id, name, createdAt: Date.now(), ids: targetsToAdd.slice() }
      if (includeFilters) entry.filters = filters
      entry.count = targetsToAdd.length

      const existing = readCollections()
      existing.unshift(entry)
      persistCollections(existing)
      setNewCollectionName('')
      showToast('success', 'Collection created')
      refreshCollections()
    } catch (e) {
      console.error('create collection failed', e)
      showToast('error', 'Failed to create collection')
    }
  }

  // Append targets to an existing collection (dedupe)
  async function appendToCollectionById(id: string, targetsToAdd: string[]) {
    try {
      const all = readCollections()
      const idx = all.findIndex((c) => c.id === id)
      if (idx === -1) { showToast('error', 'Selected collection not found'); return }
      const entry = all[idx]

      let existingIds: string[] = []
      try { existingIds = Array.isArray(entry.ids) ? entry.ids.slice() : [] } catch (e) { existingIds = [] }

      if (!targetsToAdd || targetsToAdd.length === 0) {
        showToast('info', 'Select rows to add to a collection')
        return
      }

      const union = Array.from(new Set([...(existingIds || []), ...targetsToAdd]))
      entry.ids = union
      entry.count = union.length
      all[idx] = { ...entry }
      persistCollections(all)
      refreshCollections()
      showToast('success', 'Added to collection')
      return
    } catch (e) {
      console.error('append failed', e)
      showToast('error', 'Failed to add to collection')
    }
  }

  // Remove the currently-selected rows from the collection being viewed.
  function removeSelectedFromCollection() {
    if (!activeCollectionId) return
    const sel = selectedTargets ?? []
    if (sel.length === 0) { showToast('info', 'Select rows to remove'); return }
    const all = readCollections()
    const idx = all.findIndex((c) => c.id === activeCollectionId)
    if (idx === -1) { showToast('error', 'Collection not found'); return }
    const removeSet = new Set(sel)
    const kept = (all[idx].ids ?? []).filter((id) => !removeSet.has(id))
    all[idx] = { ...all[idx], ids: kept, count: kept.length }
    persistCollections(all)
    setCollectionBaseIds(kept)
    setTargetsSnapshot(kept)
    setPageIndex(0)
    showToast('success', `Removed ${sel.length} from collection`)
  }

  // Translate the (minimized) filter panel into query conditions - used to
  // resolve "all filtered" ids for bulk actions when nothing is hand-selected.
  const filtersToConditions = (f: any): any[] => {
    const annotated = f.annotatedOnly !== false
    const c: any[] = []
    if (f.families?.length) c.push({ field: 'family', op: 'in', value: f.families.join(','), closest: !annotated })
    if (f.subfamilies?.length) c.push({ field: 'subfamily', op: 'in', value: f.subfamilies.join(','), closest: !annotated })
    if (f.hosts?.length) c.push({ field: 'host', op: 'in', value: f.hosts.join(',') })
    if (f.environments?.length) c.push({ field: 'environment', value: f.environments.join(',') })
    if (f.countries?.length) c.push({ field: 'country', value: f.countries.join(',') })
    if (f.genera?.length) c.push({ field: 'genus', value: f.genera.join(',') })
    if (f.species?.length) c.push({ field: 'species', value: f.species.join(',') })
    if (f.yearMin != null && f.yearMax != null) c.push({ field: 'year', op: 'range', value: String(f.yearMin), value2: String(f.yearMax) })
    else if (f.yearMin != null) c.push({ field: 'year', op: 'gte', value: String(f.yearMin) })
    else if (f.yearMax != null) c.push({ field: 'year', op: 'lte', value: String(f.yearMax) })
    if (f.similarityEnabled && !annotated) {
      if (f.pidentMin != null) c.push({ field: 'closest_pident', op: 'gte', value: String(f.pidentMin) })
      if (f.qcovMin != null) c.push({ field: 'closest_qcov', op: 'gte', value: String(f.qcovMin) })
    }
    return c
  }

  // Target ids for a bulk action: the explicit row selection if any, else ALL
  // ids in the current view (the active search/collection snapshot, or - for a
  // plain panel-filtered listing - every id matching those filters).
  const resolveTargets = async (): Promise<string[]> => {
    if (selectedTargets && selectedTargets.length > 0) return selectedTargets
    if (targetsSnapshot && targetsSnapshot.length > 0) return targetsSnapshot
    try {
      const r = await fetch('/api/proteins/query', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conditions: filtersToConditions(filters), idsOnly: true }),
      })
      if (!r.ok) return []
      const d = await r.json()
      return Array.isArray(d.ids) ? d.ids : []
    } catch { return [] }
  }

  const handleCreateFromMenu = async () => {
    const name = newCollectionName && newCollectionName.trim() ? newCollectionName.trim() : null
    if (!name) { showToast('info', 'Enter a name for the new collection'); return }
    const targetsToAdd = await resolveTargets()
    if (!targetsToAdd.length) { showToast('info', 'Nothing to add - no matching records'); return }
    await createNewCollectionAndAdd(name, targetsToAdd, false)
  }

  const handleAppendFromMenu = async (id: string) => {
    const targetsToAdd = await resolveTargets()
    if (!targetsToAdd.length) { showToast('info', 'Nothing to add - no matching records'); return }
    await appendToCollectionById(id, targetsToAdd)
  }

  // Helper functions to simplify the data-loading logic and avoid a single large effect body.
  async function fetchProteinsGET(url: string, signal: AbortSignal) {
    const r = await fetch(url, { signal })
    if (!r.ok) throw new Error(`Request failed (${r.status})`)
    const d = await r.json()
    return { items: d.items || [], total: d.total || 0 }
  }

  async function postProteins(body: any, signal: AbortSignal) {
    const r = await fetch('/api/proteins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
    if (!r.ok) return { error: true }
    const d = await r.json()
    return d
  }

  async function fetchMmseqsHits(requests: Array<{ family: string; subfamily?: string }>, signal: AbortSignal) {
    const hitPromises = requests.map(async (req) => {
      const q = new URLSearchParams()
      q.set('family', req.family)
      if (req.subfamily) q.set('subfamily', req.subfamily)
      if (filters.similarityEnabled) {
        q.set('pident_min', String(filters.pidentMin ?? DEFAULT_PIDENT_MIN))
        q.set('qcov_min', String(filters.qcovMin ?? DEFAULT_QCOV_MIN))
      }
      const r = await fetch(`/api/mmseqs-hits?${q.toString()}`, { signal })
      if (!r.ok) return [] as MmseqsHitRow[]
      return (await r.json()) as MmseqsHitRow[]
    })
    const hitsArrays = await Promise.all(hitPromises)
    return hitsArrays.flat()
  }

  function buildTargetMaps(hits: MmseqsHitRow[]) {
    const targetIdToQueryCols: Record<string, any> = {}
    const seen = new Set<string>()
    const targetIds: string[] = []
    for (const t of hits) {
      if (t?.target) targetIdToQueryCols[t.target] = Object.assign(targetIdToQueryCols[t.target] || {}, t)
    }
    for (const t of hits) {
      const id = t?.target
      if (!id || seen.has(id)) continue
      seen.add(id)
      targetIds.push(id)
    }
    return { targetIdToQueryCols, targetIds }
  }

  function mergeExtraCols(items: any[], targetIdToQueryCols: Record<string, any>) {
    return (items || []).map((row: any) => {
      const joinKey = row.src_protein_accession ?? row.mcrdb_id
      const extraRaw = targetIdToQueryCols[joinKey]
      if (!extraRaw) return row
      const { target, ...extra } = extraRaw
      const { pident, qcov, ...rowRest } = row
      const keys = Object.keys(rowRest)
      const idx = Math.max(keys.indexOf('mcrdb_closest_qcov'), keys.indexOf('mcrdb_closest_pident'))
      const before = keys.slice(0, idx + 1)
      const after = keys.slice(idx + 1)
      return Object.assign(
        {},
        before.reduce((acc: Record<string, any>, k: string) => { acc[k] = (rowRest as any)[k]; return acc }, {} as Record<string, any>),
        extra,
        after.reduce((acc: Record<string, any>, k: string) => { acc[k] = (rowRest as any)[k]; return acc }, {} as Record<string, any>)
      )
    })
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const mySeq = ++reqSeqRef.current
    const stale = () => signal.aborted || mySeq !== reqSeqRef.current

    setPending(true)
    setLoadError(null)
    ;(async () => {
      try {
        // shared facet querystring (host, environment, year range)
        const facetQS = () => {
          const p = new URLSearchParams()
          if (filters.hosts?.length) p.set('host', filters.hosts.join(','))
          if (filters.environments?.length) p.set('environment', filters.environments.join(','))
          if (filters.genera?.length) p.set('genus', filters.genera.join(','))
          if (filters.species?.length) p.set('species', filters.species.join(','))
          if (filters.countries?.length) p.set('country', filters.countries.join(','))
          if (filters.locations?.length) p.set('location', filters.locations.join(','))
          if (filters.replicons?.length) p.set('replicon', filters.replicons.join(','))
          if (filters.annotation?.length) p.set('annotation', filters.annotation.join(','))
          if (filters.yearMin != null) p.set('year_min', String(filters.yearMin))
          if (filters.yearMax != null) p.set('year_max', String(filters.yearMax))
          const s = p.toString()
          return s ? `&${s}` : ''
        }

        const hasLineageFilters = !!(
          (filters.families && filters.families.length > 0) ||
          (filters.subfamilies && filters.subfamilies.length > 0)
        )

        // If no family/subfamily selection and no saved snapshot -> default listing (with facets).
        // Never fall here while a collection is open: filters stay scoped to it.
        if (!activeCollectionId && !hasLineageFilters && !(targetsSnapshot && targetsSnapshot.length > 0)) {
          const sortBy = sorting && sorting.length > 0 ? sorting[0].id : null
          const sortDir = sorting && sorting.length > 0 && sorting[0].desc ? 'desc' : 'asc'
          const proteinsUrl = `/api/proteins?page=${pageIndex + 1}&pageSize=${pageSize}${facetQS()}` + (sortBy ? `&sortBy=${encodeURIComponent(sortBy)}&sortDir=${sortDir}` : '')
          const d = await fetchProteinsGET(proteinsUrl, signal)
          if (stale()) return
          setData(d.items)
          setTotal(d.total)
          return
        }

        // If a collection snapshot is present (via ?collection=...), use it as the source.
        // When a collection is open this ALWAYS wins, so filters narrow within it.
        if (activeCollectionId || (!hasLineageFilters && targetsSnapshot && targetsSnapshot.length > 0)) {
          const targetIds = targetsSnapshot ?? []
          const sortBy = sorting && sorting.length > 0 ? sorting[0].id : null
          const sortDir = sorting && sorting.length > 0 && sorting[0].desc ? 'desc' : 'asc'

          // Sorting requested -> ask server to sort by providing the full targets list
          if (sortBy) {
            const body = {
              page: pageIndex + 1,
              pageSize,
              targets: targetIds,
              sortBy: String(sortBy),
              sortDir,
            }

            const d = await postProteins(body, signal)
            if ((d as any)?.error) {
              setData([])
              setTotal(0)
              return
            }
            if (stale()) return
            setData((d as any).items || [])
            setTotal(targetIds ? targetIds.length : (d as any).total || 0)
            return
          }

          // No global sort -> paginate client-side over saved targets
          const start = pageIndex * pageSize
          const end = Math.min(start + pageSize, (targetIds ? targetIds.length : 0))
          const pageTargetIds = targetIds ? targetIds.slice(start, end) : []

          if (pageTargetIds.length === 0) {
            setData([])
            setTotal(targetIds ? targetIds.length : 0)
            return
          }

          const body = {
            page: pageIndex + 1,
            pageSize,
            targets: pageTargetIds,
          }

          const d = await postProteins(body, signal)
          if ((d as any)?.error) {
            setData([])
            setTotal(0)
            return
          }
          if (stale()) return
          setData((d as any).items || [])
          setTotal(targetIds ? targetIds.length : (d as any).total || 0)
          return
        }

        const params = new URLSearchParams()
        if (filters.families && filters.families.length > 0) params.set('family', filters.families.join(','))
        if (filters.subfamilies && filters.subfamilies.length > 0) params.set('subfamily', filters.subfamilies.join(','))
        if (filters.hosts && filters.hosts.length > 0) params.set('host', filters.hosts.join(','))
        if (filters.environments && filters.environments.length > 0) params.set('environment', filters.environments.join(','))
        // The facet filters have to be applied here too. This branch used to
        // build its parameters from scratch and omit them, so choosing a family
        // silently widened a country or genus selection back to everything.
        if (filters.genera?.length) params.set('genus', filters.genera.join(','))
        if (filters.species?.length) params.set('species', filters.species.join(','))
        if (filters.countries?.length) params.set('country', filters.countries.join(','))
        if (filters.locations?.length) params.set('location', filters.locations.join(','))
        if (filters.replicons?.length) params.set('replicon', filters.replicons.join(','))
        if (filters.yearMin != null) params.set('year_min', String(filters.yearMin))
        if (filters.yearMax != null) params.set('year_max', String(filters.yearMax))
        if (filters.annotatedOnly === false) params.set('annotatedOnly', 'false')
        if (filters.annotation?.length) params.set('annotation', filters.annotation.join(','))
        if (filters.similarityEnabled) {
          params.set('pident_min', String(filters.pidentMin ?? DEFAULT_PIDENT_MIN))
          params.set('qcov_min', String(filters.qcovMin ?? DEFAULT_QCOV_MIN))
        }

        const sortBy = sorting && sorting.length > 0 ? sorting[0].id : null
        const sortDir = sorting && sorting.length > 0 && sorting[0].desc ? 'desc' : 'asc'
        const proteinsUrl = `/api/proteins?page=${pageIndex + 1}&pageSize=${pageSize}&${params.toString()}` + (sortBy ? `&sortBy=${encodeURIComponent(sortBy)}&sortDir=${sortDir}` : '')
        const d = await fetchProteinsGET(proteinsUrl, signal)
        if (stale()) return

        let items = d.items || []
        if (filters.annotatedOnly === false) {
          const requests: Array<{ family: string; subfamily?: string }> = []
          const seenFamilyFromSub = new Set<string>()
          for (const s of filters.subfamilies || []) {
            const fam = s.split('.')[0]
            seenFamilyFromSub.add(fam)
            requests.push({ family: fam, subfamily: s })
          }
          for (const f of filters.families || []) {
            if (!seenFamilyFromSub.has(f)) requests.push({ family: f })
          }

          const hits = await fetchMmseqsHits(requests, signal)
          if (stale()) return
          const { targetIdToQueryCols } = buildTargetMaps(hits)
          items = mergeExtraCols(items, targetIdToQueryCols)
        }

        setData(items)
        setTotal(d.total)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        console.error(err)
        setData([])
        setTotal(0)
        setLoadError(String(err?.message || err))
      } finally {
        // Only the newest request clears the flag; an aborted older one must not
        // signal that the current fetch has finished.
        if (mySeq === reqSeqRef.current) setPending(false)
      }
    })()

    return () => controller.abort()
  }, [pageIndex, pageSize, filters, sorting, targetsSnapshot, activeCollectionId])

  // Identifies the current result set. Any change to it invalidates a hand-made
  // row selection, so DataTable drops the selection when this value changes.
  const selectionResetKey = JSON.stringify([filters, targetsSnapshot?.length ?? null, activeCollectionId])

  const handleApplyFilters = async (newFilters: any) => {
    const merged = { ...filters, ...(newFilters as any) }
    setFilters(merged)
    setSearchActive(null)
    setPageIndex(0)

    // Inside an open collection, filters narrow the collection's own subset; they
    // must NOT fall back to the whole database. Intersect the filter matches with
    // the collection's ids and keep the collection snapshot active.
    if (activeCollectionId && collectionBaseIds.length > 0) {
      try {
        const conditions = filtersToConditions(merged)
        if (conditions.length === 0) {
          setTargetsSnapshot(collectionBaseIds)
        } else {
          const r = await fetch('/api/proteins/query', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conditions, idsOnly: true }),
          })
          const d = r.ok ? await r.json() : { ids: [] }
          const matchSet = new Set<string>((Array.isArray(d.ids) ? d.ids : []).map((x: any) => String(x)))
          const inter = collectionBaseIds.filter((id) => matchSet.has(String(id)))
          setTargetsSnapshot(inter)
          if (inter.length === 0) showToast('info', 'No records in this collection match the filters')
        }
      } catch (e) {
        showToast('error', 'Filtering the collection failed')
      }
      return
    }

    setTargetsSnapshot(null)
    // Reflect the filters in the URL (read back on load) so the link can be
    // copied to restore the same view. Applying filters ends a search.
    try { window.history.replaceState(null, '', tableUrl(merged, null)) } catch (e) {}
  }

  // Advanced search: compile conditions -> matching mcrdb_id list, load via the
  // snapshot path (search takes over from the panel's family/subfamily filters).
  // `line` is the search-line text, kept in the URL as ?q= so the search can be
  // shared; searches from the query builder have no such text.
  const runSearch = async (conditions: any[], label: string, line?: string, url?: string) => {
    if (!conditions || conditions.length === 0) { clearSearch(); return }
    try {
      const r = await fetch('/api/proteins/query', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conditions, idsOnly: true }),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => null)
        showToast('error', typeof d?.error === 'string' ? d.error : 'Search failed')
        return
      }
      const d = await r.json()
      const ids: string[] = Array.isArray(d.ids) ? d.ids : []
      setFilters((prev) => {
        const next = { ...prev, families: [], subfamilies: [] }
        try { window.history.replaceState(null, '', url ?? tableUrl(next, line || null)) } catch (e) {}
        return next
      })
      setTargetsSnapshot(ids)
      setSearchActive({ label, count: ids.length })
      setPageIndex(0)
      if (ids.length === 0) showToast('info', 'No matches found')
    } catch (e) {
      showToast('error', 'Search failed')
    }
  }
  function clearSearch() {
    setTargetsSnapshot(null); setSearchActive(null); setPageIndex(0); setSearchText('')
    try { window.history.replaceState(null, '', tableUrl(filters, null)) } catch (e) {}
  }

  // Bulk-action target count: explicit selection, else the whole filtered view.
  const bulkSelected = (selectedTargets?.length ?? 0) > 0
  const bulkCount = bulkSelected ? selectedTargets.length : total
  const bulkLabel = bulkSelected ? bulkCount.toLocaleString() : `all ${bulkCount.toLocaleString()}`

  return (
    <main className="w-full mx-auto px-4">
      {toast && (
        <div className="fixed top-4 right-4 z-50">
          <div className={`${toast.type === 'success' ? 'bg-emerald-600 text-white' : toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-yellow-500 text-black'} px-4 py-2 rounded shadow-md flex items-center gap-3`}> 
            <div className="text-sm">{toast.message}</div>
            <button onClick={() => setToast(null)} className="text-xs opacity-80">✕</button>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold mr-1">Protein table</h1>
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className="inline-flex h-8 items-center rounded border bg-background px-3 text-sm hover:bg-muted"
        >
          <SlidersHorizontal className="mr-1.5 size-3.5" />
          {filtersOpen ? 'Hide filters' : 'Filters'}
        </button>
        <span className="text-sm text-muted-foreground tabular-nums">{total.toLocaleString()} results</span>

        <div className="ml-auto flex items-center gap-2">
          {activeCollectionId && (
            <button
              type="button"
              onClick={removeSelectedFromCollection}
              disabled={(selectedTargets?.length ?? 0) === 0}
              className="inline-flex h-8 items-center rounded border border-rose-500/40 bg-background px-3 text-sm text-rose-600 hover:bg-rose-500/10 disabled:opacity-40 disabled:pointer-events-none dark:text-rose-400"
            >
              Remove{selectedTargets.length ? ` ${selectedTargets.length}` : ''} from collection
            </button>
          )}
          <TableWithColumnSelector
            data={data}
            total={total}
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPaginationChangeAction={(updater: any) => {
              const newState = typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater
              setPageIndex(newState.pageIndex)
              setPageSize(newState.pageSize)
            }}
            showColumnSelectorOnly={true}
            selectedColumns={selectedColumns}
            setSelectedColumns={setSelectedColumns}
            sorting={sorting}
            onSortingChange={setSorting}
          />

          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="text-xs px-2 py-1">Add {bulkLabel} to collection</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-72 p-2">
                <div className="px-1 py-1">
                  <div className="flex gap-2 items-center">
                    <input
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { handleCreateFromMenu() } }}
                      placeholder="New collection name (Enter to create)"
                      className="h-9 px-2 rounded border bg-background text-sm flex-1"
                    />
                    <Button size="sm" onClick={() => handleCreateFromMenu()}>Create</Button>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Collections</DropdownMenuLabel>
                {collectionsList.length === 0 ? (
                  <div className="px-2 py-1 text-sm text-muted-foreground">No collections</div>
                ) : (
                  collectionsList.map((c) => (
                    <DropdownMenuItem key={c.id} onClick={() => handleAppendFromMenu(c.id)}>{c.name}</DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              className="px-4 py-2 rounded bg-primary text-primary-foreground hover:bg-primary/80 border border-primary/40 transition-colors text-sm"
              onClick={async () => {
                const targets = await resolveTargets()
                if (!targets.length) { showToast('info', 'Nothing to export - no matching records'); return }
                try {
                  const body: any = { targets }
                  if (selectedColumns.length > 0) body.columns = selectedColumns
                  const r = await fetch('/api/proteins/export', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                  })
                  if (!r.ok) { console.error('export failed', r.status); showToast('error', 'Export failed'); return }
                  const blob = await r.blob()
                  const url = URL.createObjectURL(blob)
                  const link = document.createElement('a')
                  link.href = url
                  link.download = 'proteins_export.csv'
                  document.body.appendChild(link)
                  link.click()
                  document.body.removeChild(link)
                  URL.revokeObjectURL(url)
                } catch (e) {
                  console.error('export error', e)
                  showToast('error', 'Export failed')
                }
              }}
            >
              Download {bulkLabel} CSV
            </button>
          </div>
        </div>
      </div>

      {/* The search line is always shown: finding one record by its id or
          accession is the commonest reason to open this page. */}
      <div className="mb-4">
        <SearchBuilder initialText={searchText} onRun={runSearch} onClear={clearSearch} activeCount={searchActive ? searchActive.count : null} />
      </div>

      <div className="mb-4 space-y-3">
        <Accordion type="single" collapsible value={mapOpen ? "map" : ""} onValueChange={(v) => setMapOpen(v === "map")}>
          <AccordionItem value="map">
            <AccordionTrigger className="rounded-md border border-primary/20 bg-card px-3 py-1">Map</AccordionTrigger>
            <AccordionContent className="bg-card rounded border border-primary/20 p-3">
              <MapWrapper families={filters.families ?? []} subfamilies={filters.subfamilies ?? []} onCountryClick={(countries) => handleApplyFilters({ countries })} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <Accordion type="single" collapsible>
          <AccordionItem value="cooc">
            <AccordionTrigger className="rounded-md border border-primary/20 bg-card px-3 py-1">Family combinations (UpSet)</AccordionTrigger>
            <AccordionContent className="bg-card rounded border border-primary/20 p-3">
              <FamilyUpset families={filters.families ?? []} subfamilies={filters.subfamilies ?? []} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      {loadError && (
        <div className="mb-2 rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          The table could not be loaded, so it is not showing a result. {loadError}
        </div>
      )}

      {pending && (
        <div
          role="status"
          aria-live="polite"
          className="mb-2 flex items-center gap-2 text-xs text-muted-foreground"
        >
          <span className="size-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
          Updating the table
        </div>
      )}

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        {filtersOpen && (
          <aside className="w-full lg:w-72 lg:shrink-0">
            <div className="lg:sticky lg:top-4">
              <FiltersPanel
                initialFamilies={filters.families}
                initialSubfamilies={filters.subfamilies}
                initialHosts={filters.hosts}
                initialCountries={filters.countries}
                initialEnvironments={filters.environments}
                initialGenera={filters.genera}
                initialSpecies={filters.species}
                initialLocations={filters.locations}
                initialReplicons={filters.replicons}
                initialAnnotation={filters.annotation}
                initialYearMin={filters.yearMin}
                initialYearMax={filters.yearMax}
                initialAnnotatedOnly={filters.annotatedOnly}
                initialSimilarityEnabled={filters.similarityEnabled}
                initialPidentMin={filters.pidentMin}
                initialQcovMin={filters.qcovMin}
                onApplyAction={handleApplyFilters}
              />
            </div>
          </aside>
        )}

        <div className="min-w-0 w-full flex-1">
          <TableWithColumnSelector
            data={data}
            total={total}
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPaginationChangeAction={(updater: any) => {
              const newState = typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater
              setPageIndex(newState.pageIndex)
              setPageSize(newState.pageSize)
            }}
            showColumnSelectorOnly={false}
            selectedColumns={selectedColumns}
            setSelectedColumns={setSelectedColumns}
            sorting={sorting}
            onSortingChange={setSorting}
            onSelectionChange={handleSelectionChange}
            selectionResetKey={selectionResetKey}
          />
        </div>
      </div>

    </main>
  )
}
