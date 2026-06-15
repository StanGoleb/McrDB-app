"use client"

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

type CollectionEntry = {
  id: string
  name: string
  createdAt: number
  filters?: { families?: string[]; subfamilies?: string[]; hosts?: string[] }
  ids?: string[]
  count?: number
}

export default function CollectionsPage() {
  const [collections, setCollections] = useState<CollectionEntry[]>([])
  const [counts, setCounts] = useState<Record<string, number | null>>({})
  const fetchedRef = React.useRef(new Set<string>())
  const router = useRouter()

  useEffect(() => {
    try {
      const c = document.cookie.split('; ').find((s) => s.startsWith('mcr_collections='))
      const arr = c ? JSON.parse(decodeURIComponent(c.split('=')[1] || '')) : []
      setCollections(Array.isArray(arr) ? arr : [])
    } catch (e) {
      setCollections([])
    }
  }, [])

  // Populate counts for collections using stored ids or count metadata
  useEffect(() => {
    for (const entry of collections) {
      if (fetchedRef.current.has(entry.id)) continue
      fetchedRef.current.add(entry.id)
      const ids = Array.isArray(entry.ids) ? entry.ids : null
      if (ids) {
        setCounts((p) => ({ ...p, [entry.id]: ids.length }))
      } else if (typeof entry.count === 'number') {
        setCounts((p) => ({ ...p, [entry.id]: Number(entry.count) }))
      } else {
        setCounts((p) => ({ ...p, [entry.id]: null }))
      }
    }
  }, [collections])

  const persist = (arr: CollectionEntry[]) => {
    document.cookie = `mcr_collections=${encodeURIComponent(JSON.stringify(arr))}; path=/; max-age=${60 * 60 * 24 * 30}`
    setCollections(arr)
  }

  const [deleteCandidate, setDeleteCandidate] = useState<{ id: string; name: string } | null>(null)
  const [renameCandidate, setRenameCandidate] = useState<{ id: string; name: string } | null>(null)
  const [renameInput, setRenameInput] = useState<string>('')
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  function showToast(type: 'success' | 'error' | 'info', message: string) {
    setToast({ type, message })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  const handleDelete = (id: string) => {
    const c = collections.find((x) => x.id === id)
    setDeleteCandidate({ id, name: c ? c.name : '' })
  }

  const confirmDelete = () => {
    if (!deleteCandidate) return
    persist(collections.filter((c) => c.id !== deleteCandidate.id))
    showToast('success', 'Collection deleted')
    setDeleteCandidate(null)
  }

  const cancelDelete = () => setDeleteCandidate(null)

  const handleRename = (id: string) => {
    const c = collections.find((x) => x.id === id)
    setRenameCandidate({ id, name: c ? c.name : '' })
    setRenameInput(c ? c.name : '')
  }

  const confirmRename = () => {
    if (!renameCandidate) return
    const name = (renameInput || '').trim()
    if (!name) { showToast('info', 'Name cannot be empty'); return }
    persist(collections.map((c) => (c.id === renameCandidate.id ? { ...c, name } : c)))
    showToast('success', 'Collection renamed')
    setRenameCandidate(null)
    setRenameInput('')
  }

  const cancelRename = () => {
    setRenameCandidate(null)
    setRenameInput('')
  }

  const handleApply = (filters?: any) => {
    const params = new URLSearchParams()
    if (filters?.families && filters.families.length) params.set('family', filters.families.join(','))
    if (filters?.subfamilies && filters.subfamilies.length) params.set('subfamily', filters.subfamilies.join(','))
    if (filters?.hosts && filters.hosts.length) params.set('host', filters.hosts.join(','))
    router.push(`/table?${params.toString()}`)
  }

  const handleExport = async (entry: CollectionEntry) => {
    try {
      if (!entry.ids || !Array.isArray(entry.ids) || entry.ids.length === 0) {
        showToast('info', 'No rows to export')
        return
      }
      const r = await fetch('/api/proteins/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targets: entry.ids }),
      })
      if (!r.ok) {
        showToast('error', 'Export failed')
        return
      }
      const blob = await r.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const safeName = entry.name.replace(/[^a-z0-9_.-]+/gi, '_')
      a.download = `${safeName}_export.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error(e)
        showToast('error', 'Export failed')
    }
  }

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
        <h1 className="text-2xl font-bold">Collections</h1>
        <div className="flex items-center gap-2">
          <Link href="/table" className="px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm">
            Back to table
          </Link>
        </div>
      </div>

      {collections.length === 0 ? (
        <div className="text-sm text-muted-foreground">No saved collections.</div>
      ) : (
        <ul className="space-y-3">
          {collections.map((c) => (
            <li key={c.id} className="p-3 border rounded bg-card flex items-center justify-between">
              <div>
                <div className="font-medium"><Link href={`/table?collection=${encodeURIComponent(c.id)}`}>{c.name}</Link></div>
                <div className="text-sm text-muted-foreground">Saved {new Date(c.createdAt).toLocaleString()}</div>
                {c.filters && (c.filters.families || c.filters.subfamilies) && (
                  <div className="text-sm text-muted-foreground mt-1">{(c.filters.families || []).join(', ')}{(c.filters.subfamilies && c.filters.subfamilies.length) ? ` / ${c.filters.subfamilies.join(', ')}` : ''}</div>
                )}
                <div className="text-sm text-muted-foreground mt-1">{counts[c.id] != null ? `${counts[c.id]} rows saved` : 'Counting...'}</div>
              </div>

              <div className="flex items-center gap-2">
                <button className="px-3 py-1 rounded bg-primary text-primary-foreground text-sm" onClick={() => router.push(`/table?collection=${encodeURIComponent(c.id)}`)}>Show</button>
                <button className="px-3 py-1 rounded bg-primary text-primary-foreground text-sm" onClick={() => handleExport(c)}>Export</button>
                <button className="px-3 py-1 rounded bg-primary text-primary-foreground text-sm" onClick={() => handleRename(c.id)}>Rename</button>
                <button className="px-3 py-1 rounded bg-primary text-primary-foreground text-sm" onClick={() => handleDelete(c.id)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={cancelDelete} />
          <div className="bg-card p-4 rounded shadow-lg z-10 max-w-lg w-full">
            <div className="text-lg font-medium mb-2">Delete collection</div>
            <div className="text-sm text-muted-foreground mb-4">Are you sure you want to delete '{deleteCandidate.name}'? This cannot be undone.</div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={cancelDelete}>Cancel</Button>
              <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
            </div>
          </div>
        </div>
      )}

      {renameCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={cancelRename} />
          <div className="bg-card p-4 rounded shadow-lg z-10 max-w-lg w-full">
            <div className="text-lg font-medium mb-2">Rename collection</div>
            <input
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmRename() }}
              placeholder="New collection name"
              className="w-full px-2 py-2 border rounded mb-4"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={cancelRename}>Cancel</Button>
              <Button onClick={confirmRename}>Save</Button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
