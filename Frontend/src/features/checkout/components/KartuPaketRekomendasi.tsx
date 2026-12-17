import { Check, ImageOff, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useCartStore } from '@/features/cart/store/cart-store'
import { useDaftarMenu } from '@/features/menu/hooks/useMenu'
import { formatRupiah, formatRupiahFull } from '@/lib/currency'
import { cn } from '@/lib/utils'
import type { PaketRekomendasi } from '../types'

interface KartuPaketRekomendasiProps {
  daftarPaket: PaketRekomendasi[]
  kolomKelas?: string
}

/** Menampilkan daftar kombinasi paket hasil rekomendasi beserta alasan dan tombol tambah. */
export function KartuPaketRekomendasi({
  daftarPaket,
  kolomKelas = 'grid gap-4 md:grid-cols-3',
}: KartuPaketRekomendasiProps) {
  const { data: menuData } = useDaftarMenu()
  const menu = menuData ?? []
  const tambah = useCartStore((state) => state.tambah)
  const [ditambahkan, setDitambahkan] = useState<string[]>([])
  const [fotoGagal, setFotoGagal] = useState<string[]>([])

  function tambahKeKeranjang(kunciItem: string, id: string) {
    const ditemukan = menu.find((item) => item.id === id)
    if (!ditemukan) return
    tambah(ditemukan)
    setDitambahkan((daftar) => (daftar.includes(kunciItem) ? daftar : [...daftar, kunciItem]))
  }

  function tambahSatuPaket(indeksPaket: number, paket: PaketRekomendasi) {
    const kunciBaru: string[] = []
    for (const item of paket.items) {
      const kunci = `${indeksPaket}:${item.menuId}`
      if (ditambahkan.includes(kunci)) continue
      const ditemukan = menu.find((m) => m.id === item.menuId)
      if (!ditemukan) continue
      tambah(ditemukan)
      kunciBaru.push(kunci)
    }
    if (kunciBaru.length > 0) {
      setDitambahkan((daftar) => [...daftar, ...kunciBaru])
    }
  }

  return (
    <div className={cn(kolomKelas)}>
      {daftarPaket.map((paket, indeksPaket) => {
        const semuaSudahDitambahkan = paket.items.every((item) =>
          ditambahkan.includes(`${indeksPaket}:${item.menuId}`),
        )
        return (
          <article
            key={`${indeksPaket}-${paket.items.map((item) => item.menuId).join('-')}`}
            className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-card"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">
                  Pilihan {indeksPaket + 1}
                </span>
                <span className="font-display text-lg font-medium text-ink">
                  {formatRupiahFull(paket.totalHarga)}
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{paket.alasan}</p>

              <ul className="mt-3 divide-y divide-border border-t border-border">
                {paket.items.map((item) => {
                  const kunciItem = `${indeksPaket}:${item.menuId}`
                  const sudahDitambahkan = ditambahkan.includes(kunciItem)
                  const infoMenu = menu.find((m) => m.id === item.menuId)
                  const gagalFoto = !infoMenu?.foto || fotoGagal.includes(item.menuId)

                  return (
                    <li
                      key={kunciItem}
                      className="flex items-center justify-between gap-2.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-placeholder">
                          {gagalFoto ? (
                            <ImageOff
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          ) : (
                            <img
                              src={`/foto-menu/${infoMenu.foto}`}
                              alt={item.nama}
                              loading="lazy"
                              onError={() =>
                                setFotoGagal((daftar) =>
                                  daftar.includes(item.menuId) ? daftar : [...daftar, item.menuId],
                                )
                              }
                              className="size-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{item.nama}</p>
                          <p className="text-xs text-muted-foreground">
                            Rp{formatRupiah(item.harga)}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => tambahKeKeranjang(kunciItem, item.menuId)}
                        disabled={sudahDitambahkan || menu.length === 0}
                      >
                        {sudahDitambahkan ? (
                          <>
                            <Check className="size-3.5" aria-hidden="true" />
                            Masuk
                          </>
                        ) : (
                          <>
                            <Plus className="size-3.5" aria-hidden="true" />
                            Tambah
                          </>
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="mt-3 border-t border-border pt-3">
              <Button
                type="button"
                variant={semuaSudahDitambahkan ? 'outline' : 'default'}
                size="sm"
                className="w-full"
                onClick={() => tambahSatuPaket(indeksPaket, paket)}
                disabled={semuaSudahDitambahkan || menu.length === 0}
              >
                {semuaSudahDitambahkan ? (
                  <>
                    <Check className="size-4" aria-hidden="true" />
                    Paket ditambahkan
                  </>
                ) : (
                  <>
                    <Plus className="size-4" aria-hidden="true" />
                    Tambah paket ini
                  </>
                )}
              </Button>
            </div>
          </article>
        )
      })}
    </div>
  )
}
