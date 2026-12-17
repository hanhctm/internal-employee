import { NextResponse, type NextRequest } from 'next/server'
import { getSessionCookie } from 'better-auth/cookies'

/** Route không cần đăng nhập. */
const PUBLIC_PREFIXES = ['/login', '/forgot-password', '/reset-password', '/activate', '/api/auth', '/api/health', '/403', '/404', '/500']

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

/**
 * Proxy (Middleware của Next 16): kiểm tra nhanh cookie phiên.
 * Kiểm tra đầy đủ (phiên còn hiệu lực, khóa tài khoản, phải đổi mật khẩu, vai trò) nằm ở requirePageActor()/getActor().
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-pathname', pathname + search)

  if (!isPublic(pathname) && !getSessionCookie(request)) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 })
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = pathname === '/' ? '' : `?callbackUrl=${encodeURIComponent(pathname + search)}`
    return NextResponse.redirect(url)
  }
  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)'],
}
