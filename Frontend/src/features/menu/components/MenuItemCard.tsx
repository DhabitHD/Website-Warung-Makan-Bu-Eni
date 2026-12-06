import { useState } from 'react'
import { ImageOff, Plus } from 'lucide-react'
import { apakahTersedia } from '@/features/menu/store/menu-store'
import { formatRupiah } from '@/lib/currency'
import { cn } from '@/lib/utils'
import type { MenuItem } from '@/types/menu'

interface MenuItemCardProps {
  menu: MenuItem
  onTambah: (menu: MenuItem) => void
  className?: string
}

/** Card makanan: foto, nama, harga, dan tombol "+ Tambah". */
export function MenuItemCard({ menu, onTambah, className }: MenuItemCardProps) {
  const tersedia = apakahTersedia(menu)
  const [fotoGagal, setFotoGagal] = useState(false)

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card',
        !tersedia && 'opacity-70',
        className,
      )}
    >
      {/* Area foto — gambar asli UMKM; placeholder bila gagal dimuat */}
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-placeholder">
        <div
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-border/40"
        />
        <div
          aria-hidden="true"
          className={cn(
            'relative flex flex-col items-center gap-1.5 text-muted-foreground',
            !fotoGagal && 'opacity-0',
          )}
        >
          <ImageOff className="size-6" aria-hidden="true" />
          <span className="text-xs font-medium">Foto menu</span>
        </div>
        {!fotoGagal && (
          <img
            src={`/foto-menu/${menu.foto}`}
            alt={`Foto ${menu.nama}`}
            loading="lazy"
            onError={() => setFotoGagal(true)}
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-semibold text-ink">{menu.nama}</h3>
            {!tersedia && (
              <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[0.7rem] font-semibold tracking-wide text-muted-foreground uppercase">
                Habis
              </span>
            )}
          </div>
          <p className="mt-1 text-sm font-medium text-ink">
            <span className="text-ink/75">Rp</span>
            {formatRupiah(menu.harga)}
          </p>
          {menu.porsi && (
            <p className="text-xs text-muted-foreground">{menu.porsi}</p>
          )}
          {menu.keteranganRasa && (
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {menu.keteranganRasa}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onTambah(menu)}
          disabled={!tersedia}
          className="btn-outline mt-auto"
          aria-label={tersedia ? `Tambah ${menu.nama} ke pesanan` : `${menu.nama} sedang habis`}
        >
          {tersedia ? (
            <>
              <Plus className="size-4" aria-hidden="true" />
              Tambah
            </>
          ) : (
            'Habis'
          )}
        </button>
      </div>
    </article>
  )
}
