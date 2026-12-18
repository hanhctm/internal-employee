'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Command } from 'cmdk'
import { Search } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Avatar } from '@/components/ui/avatar'

type Hit = { id: string; code: string; fullName: string; avatarFileId: string | null; unit: string }

/** App Flow 9.1 — ô tìm nhân viên (Ctrl+K): ≥ 2 ký tự, debounce 300 ms, tối đa 8 kết quả, Enter → hồ sơ. */
export function EmployeeSearch() {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [q, setQ] = React.useState('')
  const [hits, setHits] = React.useState<Hit[]>([])
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  React.useEffect(() => {
    const term = q.trim()
    if (term.length < 2) return
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await fetch(`/api/employees/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        if (r.ok) setHits(await r.json())
      } catch {
        /* bỏ qua khi hủy */
      } finally {
        setLoading(false)
      }
    }, 300)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  const go = (id: string) => {
    setOpen(false)
    setQ('')
    setHits([])
    router.push(`/employees/${id}`)
  }
  const shown = q.trim().length >= 2 ? hits : []

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-sm items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-muted-foreground hover:bg-accent"
        aria-keyshortcuts="Control+K"
      >
        <Search className="size-4" strokeWidth={1.75} aria-hidden />
        <span className="flex-1 text-left">Tìm nhân viên…</span>
        <kbd className="hidden rounded border border-border px-1.5 text-[11px] sm:inline" aria-hidden>
          Ctrl K
        </kbd>
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setQ('')
        }}
      >
        <DialogContent className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Tìm nhân viên</DialogTitle>
          <Command shouldFilter={false} label="Tìm nhân viên">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
              <Command.Input value={q} onValueChange={setQ} placeholder="Họ tên (không dấu cũng được), mã NV, SĐT…" className="h-12 flex-1 bg-transparent text-sm outline-none" />
            </div>
            <Command.List className="max-h-80 overflow-y-auto p-1">
              {q.trim().length < 2 ? <p className="px-3 py-6 text-center text-sm text-muted-foreground">Gõ ít nhất 2 ký tự.</p> : null}
              {q.trim().length >= 2 && !loading && shown.length === 0 ? <Command.Empty className="px-3 py-6 text-center text-sm text-muted-foreground">Không tìm thấy nhân viên phù hợp.</Command.Empty> : null}
              {shown.map((h) => (
                <Command.Item key={h.id} value={h.id} onSelect={() => go(h.id)} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
                  <Avatar name={h.fullName} src={h.avatarFileId ? `/api/files/${h.avatarFileId}` : null} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{h.fullName}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {h.code} · {h.unit}
                    </span>
                  </span>
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
