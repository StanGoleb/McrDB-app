"use client"

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import MapWrapper from '@/app/components/MapWrapper'
import TableBreadcrumb from '@/app/components/TableBreadcrumb'
import { TableWithColumnSelector } from './TableWithColumnSelector'
import FiltersPanel from './FiltersPanel'
import SearchBuilder from './SearchBuilder'
import CooccurrenceHeatmap from './CooccurrenceHeatmap'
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

type MmseqsHitRow = { target: string; [k: string]: any }

type CollectionEntry = {
  id: string
  name: string
  createdAt: number
  filters?: { families?: string[]; subfamilies?: string[]; hosts?: string[] }
  ids?: string[]
  count?: number
}

export default function TablePage() {
  // Read initial query params on the client to avoid using `useSearchParams` in build-time prerender.
  const initialFamilies: string[] = []
  const initialSubfamilies: string[] = []
  const [mapOpen, setMapOpen] = useState(false)
  const [data, setData] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [filters, setFilters] = useState<{ families?: string[]; subfamilies?: string[]; hosts?: string[]; hostGroups?: string[]; environments?: string[]; yearMin?: number | null; yearMax?: number | null; pidentMin?: number; qcovMin?: number; annotatedOnly?: boolean; similarityEnabled?: boolean }>({ families: initialFamilies, subfamilies: initialSubfamilies, hosts: [], hostGroups: [], environments: [], yearMin: null, yearMax: null, pidentMin: 90, qcovMin: 95, annotatedOnly: true, similarityEnabled: false })
  const [selectedColumns, setSelectedColumns] = useState<string[]>([])
  const [sorting, setSorting] = useState<any[]>([])
  const [targetsSnapshot, setTargetsSnapshot] = useState<string[] | null>(null)
  const [searchActive, setSearchActive] = useState<{ label: string; count: number } | null>(null)
  const [selectedTargets, setSelectedTargets] = useState<string[]>([])
  const [collectionsList, setCollectionsList] = useState<CollectionEntry[]>([])
  const [newCollectionName, setNewCollectionName] = useState<string>('')
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function showToast(type: 'success' | 'error' | 'info', message: string) {
    setToast({ type, message })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }

  // Clear any pending toast timer on unmount.
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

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
      const f = sp.get('family')
      const s = sp.get('subfamily')
      const h = sp.get('host')
      const col = sp.get('collection')

      // try to read persisted filters from cookie
      let persisted: any = null
      try {
        const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_filters='))
        if (c) persisted = JSON.parse(decodeURIComponent(c.split('=')[1] || ''))
      } catch (e) {}

      // Lineage (family + subfamily) is one unit: if the URL specifies EITHER
      // (e.g. clicking a family tile -> ?family=mcr-1), take only the URL's
      // lineage so a previously-remembered subfamily doesn't stick to a newly
      // chosen family. Fall back to the saved cookie only when the URL has none.
      const urlLineage = !!(f || s)
      const fams = urlLineage
        ? (f ? f.split(',').map((x) => x.trim()).filter(Boolean) : [])
        : (persisted?.families ?? [])
      const subs = urlLineage
        ? (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : [])
        : (persisted?.subfamilies ?? [])
      const hosts = h ? h.split(',').map((x) => x.trim()).filter(Boolean) : (persisted?.hosts ?? [])

      setFilters((prev) => {
        const pident = persisted?.pidentMin ?? prev.pidentMin ?? 90
        const qcov = persisted?.qcovMin ?? prev.qcovMin ?? 95
        const annotated = persisted?.annotatedOnly ?? prev.annotatedOnly ?? true
        const similarity = persisted?.similarityEnabled ?? prev.similarityEnabled ?? false
        // Facet filters (host group / environment / year range) are persisted too
        // but were previously dropped here, so they did not survive a reload.
        const hostGroups = persisted?.hostGroups ?? prev.hostGroups ?? []
        const environments = persisted?.environments ?? prev.environments ?? []
        const yearMin = persisted?.yearMin ?? prev.yearMin ?? null
        const yearMax = persisted?.yearMax ?? prev.yearMax ?? null
        const base = { ...prev, families: fams, subfamilies: subs, hosts, hostGroups, environments, yearMin, yearMax, pidentMin: pident, qcovMin: qcov, annotatedOnly: annotated, similarityEnabled: similarity }
        // If a collection id is present, try to apply stored filters and any saved ids
        try {
          if (col) {
            const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections='))
            const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []
            const list = Array.isArray(arr) ? arr : []
            const match = list.find((x: any) => x.id === col)
            if (match) {
              if (match.filters) {
                base.families = match.filters.families ?? base.families
                base.subfamilies = match.filters.subfamilies ?? base.subfamilies
                base.hosts = match.filters.hosts ?? base.hosts
              }
              if (match.ids && Array.isArray(match.ids) && match.ids.length > 0) {
                if (!arraysEqual(targetsSnapshot, match.ids)) setTargetsSnapshot(match.ids)
              }
            }
          }
        } catch (e) {}
        return base
      })
    } catch (e) {}
  }, [])

  useEffect(() => {
    try {
      const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections='))
      const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []
      setCollectionsList(Array.isArray(arr) ? arr : [])
    } catch (e) {
      setCollectionsList([])
    }
  }, [])

  function refreshCollections() {
    try {
      const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections='))
      const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []
      setCollectionsList(Array.isArray(arr) ? arr : [])
    } catch (e) {
      setCollectionsList([])
    }
  }

  function persistCollections(arr: CollectionEntry[]) {
    document.cookie = `mcr_collections=${encodeURIComponent(JSON.stringify(arr))}; path=/; max-age=${60 * 60 * 24 * 30}`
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

      const existing = (() => { try { const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections=')); const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []; return Array.isArray(arr) ? arr : [] } catch (e) { return [] } })()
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
      const all = (() => { try { const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections=')); const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []; return Array.isArray(arr) ? arr : [] } catch (e) { return [] } })()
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

  // Translate the (minimized) filter panel into query conditions - used to
  // resolve "all filtered" ids for bulk actions when nothing is hand-selected.
  const filtersToConditions = (f: any): any[] => {
    const annotated = f.annotatedOnly !== false
    const c: any[] = []
    if (f.families?.length) c.push({ field: 'family', op: 'in', value: f.families.join(','), closest: !annotated })
    if (f.subfamilies?.length) c.push({ field: 'subfamily', op: 'in', value: f.subfamilies.join(','), closest: !annotated })
    if (f.hostGroups?.length) c.push({ field: 'host_group', value: f.hostGroups.join(',') })
    if (f.environments?.length) c.push({ field: 'environment', value: f.environments.join(',') })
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
    if (!r.ok) return { items: [], total: 0 }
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
        q.set('pident_min', String(filters.pidentMin ?? 90))
        q.set('qcov_min', String(filters.qcovMin ?? 95))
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

    ;(async () => {
      try {
        // shared facet querystring (host, host_group, environment, year range)
        const facetQS = () => {
          const p = new URLSearchParams()
          if (filters.hosts?.length) p.set('host', filters.hosts.join(','))
          if (filters.hostGroups?.length) p.set('host_group', filters.hostGroups.join(','))
          if (filters.environments?.length) p.set('environment', filters.environments.join(','))
          if (filters.yearMin != null) p.set('year_min', String(filters.yearMin))
          if (filters.yearMax != null) p.set('year_max', String(filters.yearMax))
          const s = p.toString()
          return s ? `&${s}` : ''
        }

        const hasLineageFilters = !!(
          (filters.families && filters.families.length > 0) ||
          (filters.subfamilies && filters.subfamilies.length > 0)
        )

        // If no family/subfamily selection and no saved snapshot -> default listing (with facets)
        if (!hasLineageFilters && !(targetsSnapshot && targetsSnapshot.length > 0)) {
          const sortBy = sorting && sorting.length > 0 ? sorting[0].id : null
          const sortDir = sorting && sorting.length > 0 && sorting[0].desc ? 'desc' : 'asc'
          const proteinsUrl = `/api/proteins?page=${pageIndex + 1}&pageSize=${pageSize}${facetQS()}` + (sortBy ? `&sortBy=${encodeURIComponent(sortBy)}&sortDir=${sortDir}` : '')
          const d = await fetchProteinsGET(proteinsUrl, signal)
          if (signal.aborted) return
          setData(d.items)
          setTotal(d.total)
          return
        }

        // If a collection snapshot is present (via ?collection=...), use it as the source
        if (!hasLineageFilters && (targetsSnapshot && targetsSnapshot.length > 0)) {
          const targetIds = targetsSnapshot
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
            if (signal.aborted) return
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
          if (signal.aborted) return
          setData((d as any).items || [])
          setTotal(targetIds ? targetIds.length : (d as any).total || 0)
          return
        }

        const params = new URLSearchParams()
        if (filters.families && filters.families.length > 0) params.set('family', filters.families.join(','))
        if (filters.subfamilies && filters.subfamilies.length > 0) params.set('subfamily', filters.subfamilies.join(','))
        if (filters.hosts && filters.hosts.length > 0) params.set('host', filters.hosts.join(','))
        if (filters.hostGroups && filters.hostGroups.length > 0) params.set('host_group', filters.hostGroups.join(','))
        if (filters.environments && filters.environments.length > 0) params.set('environment', filters.environments.join(','))
        if (filters.yearMin != null) params.set('year_min', String(filters.yearMin))
        if (filters.yearMax != null) params.set('year_max', String(filters.yearMax))
        if (filters.annotatedOnly === false) params.set('annotatedOnly', 'false')
        if (filters.similarityEnabled) {
          params.set('pident_min', String(filters.pidentMin ?? 90))
          params.set('qcov_min', String(filters.qcovMin ?? 95))
        }

        const sortBy = sorting && sorting.length > 0 ? sorting[0].id : null
        const sortDir = sorting && sorting.length > 0 && sorting[0].desc ? 'desc' : 'asc'
        const proteinsUrl = `/api/proteins?page=${pageIndex + 1}&pageSize=${pageSize}&${params.toString()}` + (sortBy ? `&sortBy=${encodeURIComponent(sortBy)}&sortDir=${sortDir}` : '')
        const d = await fetchProteinsGET(proteinsUrl, signal)
        if (signal.aborted) return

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
          if (signal.aborted) return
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
      }
    })()

    return () => controller.abort()
  }, [pageIndex, pageSize, filters, sorting, targetsSnapshot])

  const handleApplyFilters = (newFilters: any) => {
    setFilters((prev) => ({ ...prev, ...(newFilters as any) }))
    setTargetsSnapshot(null)
    setSearchActive(null)
    setPageIndex(0)
  }

  // Advanced search: compile conditions -> matching mcrdb_id list, load via the
  // snapshot path (search takes over from the panel's family/subfamily filters).
  const runSearch = async (conditions: any[], label: string) => {
    if (!conditions || conditions.length === 0) { setTargetsSnapshot(null); setSearchActive(null); setPageIndex(0); return }
    try {
      const r = await fetch('/api/proteins/query', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conditions, idsOnly: true }),
      })
      if (!r.ok) { showToast('error', 'Search failed'); return }
      const d = await r.json()
      const ids: string[] = Array.isArray(d.ids) ? d.ids : []
      setFilters((prev) => ({ ...prev, families: [], subfamilies: [] }))
      setTargetsSnapshot(ids)
      setSearchActive({ label, count: ids.length })
      setPageIndex(0)
      if (ids.length === 0) showToast('info', 'No matches found')
    } catch (e) {
      showToast('error', 'Search failed')
    }
  }
  const clearSearch = () => { setTargetsSnapshot(null); setSearchActive(null); setPageIndex(0) }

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

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Protein table</h1>

        <div className="flex items-center gap-2">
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

          <div className="flex items-center gap-2">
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

      <TableBreadcrumb
        family={filters.families && filters.families.length > 0 ? filters.families[0] : null}
        subfamily={filters.subfamilies && filters.subfamilies.length > 0 ? filters.subfamilies[0] : null}
      />

      <div className="flex flex-col gap-4">
        <SearchBuilder onRun={runSearch} onClear={clearSearch} activeCount={searchActive ? searchActive.count : null} />

        <div className="w-full flex items-center justify-between">
          <FiltersPanel
            initialFamilies={filters.families}
            initialSubfamilies={filters.subfamilies}
            initialHosts={filters.hosts}
            initialHostGroups={filters.hostGroups}
            initialEnvironments={filters.environments}
            initialYearMin={filters.yearMin}
            initialYearMax={filters.yearMax}
            initialAnnotatedOnly={filters.annotatedOnly}
            initialSimilarityEnabled={filters.similarityEnabled}
            initialPidentMin={filters.pidentMin}
            initialQcovMin={filters.qcovMin}
            onApplyAction={handleApplyFilters}
          />
        </div>

        <div className="w-full">
          <Accordion type="single" collapsible value={mapOpen ? "map" : ""} onValueChange={(v) => setMapOpen(v === "map")}>{/* Map accordion */}
            <AccordionItem value="map">
              <AccordionTrigger className="rounded-md border border-primary/20 bg-card px-3 py-1">Map</AccordionTrigger>
              <AccordionContent className="bg-card rounded border border-primary/20 p-3">
                <MapWrapper
                  family={filters.families && filters.families.length > 0 ? filters.families[0] : null}
                  subfamily={filters.subfamilies && filters.subfamilies.length > 0 ? filters.subfamilies[0] : null}
                />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        <div className="w-full">
          <Accordion type="single" collapsible>
            <AccordionItem value="cooc">
              <AccordionTrigger className="rounded-md border border-primary/20 bg-card px-3 py-1">Family co-occurrence</AccordionTrigger>
              <AccordionContent className="bg-card rounded border border-primary/20 p-3">
                <CooccurrenceHeatmap />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        <div className="w-full min-w-0">
          {/* Only render the table, not the column selector here */}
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
          />
        </div>
      </div>
    </main>
  )
}
