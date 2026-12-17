'use client'

import * as React from 'react'
import Link from 'next/link'
import { BookOpen, KeyRound, LogOut, Menu, UserRound } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Logo, LogoMark } from '@/components/logo'
import { signOutAction } from '@/server/actions/auth'
import { SidebarNav } from './sidebar'

export type ShellUser = { name: string; code: string | null; unit: string | null; avatarUrl: string | null; hasEmployee: boolean }

export function TopBar({
  user,
  keys,
  counts,
  search,
  bell,
  forceMode,
}: {
  user: ShellUser
  keys: string[]
  counts: Record<string, number>
  search?: React.ReactNode
  bell?: React.ReactNode
  forceMode?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:px-6">
      {!forceMode ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Mở menu">
              <Menu className="size-5" strokeWidth={1.75} />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[280px] p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div className="flex h-14 items-center px-5">
              <Logo />
            </div>
            <SidebarNav keys={keys} counts={counts} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      ) : null}
      <Link href="/dashboard" className="flex items-center gap-2 lg:hidden" aria-label="Về Tổng quan">
        <LogoMark className="size-7" />
      </Link>
      <div className="flex flex-1 items-center justify-center lg:justify-start">{forceMode ? null : search}</div>
      <div className="flex items-center gap-1">
        {forceMode ? null : bell}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex size-9 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label="Menu tài khoản"
            >
              <Avatar name={user.name} src={user.avatarUrl} size={32} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64">
            <DropdownMenuLabel className="space-y-0.5">
              <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
              {user.code || user.unit ? (
                <p className="truncate text-xs font-normal text-muted-foreground">{[user.code, user.unit].filter(Boolean).join(' · ')}</p>
              ) : null}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {user.hasEmployee && !forceMode ? (
              <DropdownMenuItem asChild>
                <Link href="/me/profile">
                  <UserRound className="size-4" strokeWidth={1.75} /> Hồ sơ của tôi
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem asChild>
              <Link href="/account">
                <KeyRound className="size-4" strokeWidth={1.75} /> Tài khoản
              </Link>
            </DropdownMenuItem>
            {!forceMode ? (
              <DropdownMenuItem asChild>
                <Link href="/help">
                  <BookOpen className="size-4" strokeWidth={1.75} /> Hướng dẫn sử dụng
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOutAction()}>
              <LogOut className="size-4" strokeWidth={1.75} /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
