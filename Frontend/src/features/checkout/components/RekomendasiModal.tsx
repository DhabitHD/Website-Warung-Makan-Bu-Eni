import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Loader2, Sparkles, X } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { useDaftarMenu } from '@/features/menu/hooks/useMenu'
import { cn } from '@/lib/utils'
import { labelMood, MOOD, pesanKodeAlasan } from '../lib/rekomendasi'
import { rekomendasiSchema, type RekomendasiFormValues } from '../schemas/rekomendasi'
import { mintaRekomendasi } from '../services/rekomendasi.service'
import { useRekomendasiStore } from '../store/rekomendasi-store'
import type { PaketRekomendasi } from '../types'
import { KartuPaketRekomendasi } from './KartuPaketRekomendasi'

const KELAS_SELECT =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none aria-invalid:border-destructive'
const KELAS_INPUT =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none aria-invalid:border-destructive'

function PesanError({ id, pesan }: { id: string; pesan?: string }) {
  if (!pesan) return null
  return (
    <p id={id} role="alert" className="text-xs font-medium text-destructive">
      {pesan}
    </p>
  )
}

interface RekomendasiModalProps {
  nomorMeja: string
  onLewati: () => void
  onLihatTabRekomendasi: () => void
}

/**
 * Pop-up rekomendasi saat pembeli pertama kali masuk ke website.
 * Menanyakan suasana hati, tingkat pedas, dan anggaran, langsung menampilkan
 * 3 kombinasi hasil di dalam pop-up, dan menyediakan opsi Lewati ke kategori Semua.
 */
export function RekomendasiModal({
  nomorMeja,
  onLewati,
  onLihatTabRekomendasi,
}: RekomendasiModalProps) {
  const popupTerbuka = useRekomendasiStore((state) => state.popupTerbuka)
  const terakhirInput = useRekomendasiStore((state) => state.terakhirInput)
  const daftarPaket = useRekomendasiStore((state) => state.daftarPaket)
  const pesanGagal = useRekomendasiStore((state) => state.pesanGagal)
  const tutupPopup = useRekomendasiStore((state) => state.tutupPopup)
  const simpanHasil = useRekomendasiStore((state) => state.simpanHasil)
  const simpanGagal = useRekomendasiStore((state) => state.simpanGagal)

  const { isLoading: menuLoading } = useDaftarMenu()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RekomendasiFormValues>({
    resolver: zodResolver(rekomendasiSchema),
    defaultValues: terakhirInput ?? { mood: 'biasa', tingkatPedas: 1, anggaran: 15000 },
  })

  const mutasi = useMutation({
    mutationFn: (values: RekomendasiFormValues) =>
      mintaRekomendasi({
        nomorMeja: nomorMeja || undefined,
        mood: values.mood,
        tingkatPedas: values.tingkatPedas as 0 | 1 | 2,
        anggaran: values.anggaran,
      }),
    onSuccess: (tanggapan, values) => {
      const inputTersimpan = {
        mood: values.mood,
        tingkatPedas: values.tingkatPedas as 0 | 1 | 2,
        anggaran: values.anggaran,
      }
      if (tanggapan.data) {
        const paket: PaketRekomendasi[] =
          tanggapan.data.pilihan && tanggapan.data.pilihan.length > 0
            ? tanggapan.data.pilihan
            : [
                {
                  items: tanggapan.data.items,
                  totalHarga: tanggapan.data.totalHarga,
                  alasan: tanggapan.data.alasan,
                  sumberModel: tanggapan.data.sumberModel,
                },
              ]
        simpanHasil(inputTersimpan, paket)
      } else {
        const alasan =
          tanggapan.alasan ??
          (tanggapan.kodeAlasan
            ? pesanKodeAlasan(tanggapan.kodeAlasan)
            : 'Rekomendasi sedang tidak tersedia.')
        simpanGagal(inputTersimpan, alasan)
      }
    },
  })

  function handleLewati() {
    tutupPopup()
    onLewati()
  }

  function handleLihatTab() {
    tutupPopup()
    onLihatTabRekomendasi()
  }

  useEffect(() => {
    if (!popupTerbuka) return
    const sebelumnya = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        tutupPopup()
        onLewati()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = sebelumnya
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [popupTerbuka, tutupPopup, onLewati])

  if (!popupTerbuka) return null

  const sudahAdaHasil = daftarPaket.length > 0 || pesanGagal !== null || mutasi.isError

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="judul-modal-rekomendasi"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-surface p-5 shadow-2xl sm:p-7">
        {/* Header modal */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-surface">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="judul-modal-rekomendasi"
                className="font-display text-2xl font-medium text-ink sm:text-3xl"
              >
                Bingung mau makan apa hari ini?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Ceritakan suasana hatimu, tingkat pedas, dan anggaranmu. Kami langsung siapkan 3
                pilihan paket lauk dan sayur untukmu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLewati}
            aria-label="Lewati dan lihat semua menu"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form pertanyaan langsung di dalam pop-up */}
        <form
          onSubmit={handleSubmit((values) => mutasi.mutate(values))}
          noValidate
          className="mt-5 grid gap-4 rounded-xl border border-brand/20 bg-brand/5 p-4 sm:grid-cols-3"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-suasana" className="text-xs font-medium text-ink">
              Suasana hati
            </label>
            <select
              id="modal-suasana"
              aria-invalid={errors.mood ? true : undefined}
              aria-describedby={errors.mood ? 'modal-suasana-error' : undefined}
              {...register('mood')}
              className={cn(KELAS_SELECT, errors.mood && 'border-destructive')}
            >
              {MOOD.map((nilai) => (
                <option key={nilai} value={nilai}>
                  {labelMood(nilai)}
                </option>
              ))}
            </select>
            <PesanError id="modal-suasana-error" pesan={errors.mood?.message} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-pedas" className="text-xs font-medium text-ink">
              Tingkat pedas
            </label>
            <select
              id="modal-pedas"
              aria-invalid={errors.tingkatPedas ? true : undefined}
              aria-describedby={errors.tingkatPedas ? 'modal-pedas-error' : undefined}
              {...register('tingkatPedas', { valueAsNumber: true })}
              className={cn(KELAS_SELECT, errors.tingkatPedas && 'border-destructive')}
            >
              <option value={0}>Tidak pedas</option>
              <option value={1}>Pedas sedang</option>
              <option value={2}>Sangat pedas</option>
            </select>
            <PesanError id="modal-pedas-error" pesan={errors.tingkatPedas?.message} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-anggaran" className="text-xs font-medium text-ink">
              Anggaran (Rp)
            </label>
            <input
              id="modal-anggaran"
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="15000"
              aria-invalid={errors.anggaran ? true : undefined}
              aria-describedby={errors.anggaran ? 'modal-anggaran-error' : undefined}
              {...register('anggaran', { valueAsNumber: true })}
              className={cn(KELAS_INPUT, errors.anggaran && 'border-destructive')}
            />
            <PesanError id="modal-anggaran-error" pesan={errors.anggaran?.message} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
            <Button type="submit" variant="default" disabled={mutasi.isPending || menuLoading}>
              {mutasi.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Mencari kombinasi...
                </>
              ) : (
                <>
                  <Sparkles className="size-4" aria-hidden="true" />
                  {daftarPaket.length > 0 ? 'Cari rekomendasi lagi' : 'Lihat rekomendasi'}
                </>
              )}
            </Button>

            {!sudahAdaHasil && (
              <Button type="button" variant="ghost" onClick={handleLewati}>
                Lewati ke semua menu
              </Button>
            )}
          </div>
        </form>

        {/* Hasil rekomendasi langsung tampil di dalam pop-up */}
        {mutasi.isError && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            Rekomendasi gagal dimuat. Kamu tetap bisa memilih menu sendiri di halaman utama.
          </div>
        )}

        {!mutasi.isError && pesanGagal && (
          <div
            role="status"
            className="mt-5 rounded-lg border border-border bg-background px-4 py-3 text-sm text-ink"
          >
            {pesanGagal}
          </div>
        )}

        {daftarPaket.length > 0 && (
          <div className="mt-5 space-y-3" role="status">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {daftarPaket.length} kombinasi rekomendasi untukmu
              </p>
              <p className="text-xs text-muted-foreground">
                Hasil ini juga tersimpan di tab Rekomendasi.
              </p>
            </div>
            <KartuPaketRekomendasi
              key={daftarPaket.map((p) => p.items.map((i) => i.menuId).join('_')).join('|')}
              daftarPaket={daftarPaket}
            />
          </div>
        )}

        {/* Footer aksi setelah memberi rekomendasi */}
        {sudahAdaHasil && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={handleLewati}>
              Lewati
            </Button>
            {daftarPaket.length > 0 && (
              <Button type="button" variant="default" onClick={handleLihatTab}>
                Lihat di tab Rekomendasi
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
