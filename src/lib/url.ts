/** Tạo href giữ nguyên query hiện tại, ghi đè các khóa trong patch. */
export function hrefWith(path: string, current: Record<string, string | string[] | undefined>, patch: Record<string, string | number | null | undefined>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(current)) if (typeof v === 'string' && v !== '') sp.set(k, v)
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') sp.delete(k)
    else sp.set(k, String(v))
  }
  const qs = sp.toString()
  return qs ? `${path}?${qs}` : path
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>

export function str(v: string | string[] | undefined): string | undefined {
  return typeof v === 'string' && v !== '' ? v : undefined
}

export function pageOf(v: string | string[] | undefined): number {
  const n = Number(str(v) ?? 1)
  return Number.isInteger(n) && n > 0 ? n : 1
}
