import { AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface KeadaanPesananProps {
  jenis: 'memuat' | 'galat'
  pesan?: string
  onCobaLagi?: () => void
}

/**
 * Keadaan muat/galat untuk halaman pesanan admin.
 * Dipakai agar halaman tidak menampilkan statistik nol saat data belum siap.
 */
export function KeadaanPesanan({ jenis, pesan, onCobaLagi }: KeadaanPesananProps) {
  if (jenis === 'memuat') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-4 text-sm text-muted-foreground"
      >
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Memuat pesanan...
      </div>
    )
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {pesan ?? 'Gagal memuat pesanan.'}
      </span>
      {onCobaLagi && (
        <Button type="button" variant="outline" size="sm" onClick={onCobaLagi}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Coba lagi
        </Button>
      )}
    </div>
  )
}
