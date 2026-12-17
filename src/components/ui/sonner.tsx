'use client'
import { Toaster as Sonner } from 'sonner'

export function Toaster() {
  return <Sonner position="bottom-right" duration={4000} richColors closeButton toastOptions={{ classNames: { toast: 'font-sans' } }} />
}
