import type { FilterKategori } from '@/types/menu'
import { cn } from '@/lib/utils'

interface CategoryChipProps {
  kategori: FilterKategori
  aktif: boolean
  onSelect: (kategori: FilterKategori) => void
}

const LABEL: Record<FilterKategori, string> = {
  rekomendasi: 'Rekomendasi',
  semua: 'Semua',
  lauk: 'Lauk',
  sayur: 'Sayur',
}

/** Chip filter kategori: Semua | Lauk | Sayur | Rekomendasi. */
export function CategoryChip({ kategori, aktif, onSelect }: CategoryChipProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(kategori)}
      aria-pressed={aktif}
      className={cn(
        'h-11 shrink-0 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4',
        aktif ? 'bg-brand text-surface' : 'text-ink hover:bg-secondary',
      )}
    >
      {LABEL[kategori]}
    </button>
  )
}
