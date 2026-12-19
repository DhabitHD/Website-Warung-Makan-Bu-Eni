import { useMutation } from '@tanstack/react-query'
import { Check, Loader2, MessageCircle, Plus, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useCartStore } from '@/features/cart/store/cart-store'
import { useDaftarMenu } from '@/features/menu/hooks/useMenu'
import { formatRupiah } from '@/lib/currency'
import { labelTingkatPedas } from '../lib/rekomendasi'
import { kirimPesanChat } from '../services/chat.service'
import type { HasilChat, PaketRekomendasi } from '../types'

interface PesanObrolan {
  id: string
  pengirim: 'pembeli' | 'asisten'
  teks: string
  hasil?: HasilChat
}

const CONTOH_PERTANYAAN = [
  'Saya lagi sedih dan ingin makan yang tidak pedas, enaknya makan apa ya?',
  'Lagi capek banget, budget 15rb',
  'Pengen makan yang pedas banget, budget 20k',
]

const PESAN_AWAL: PesanObrolan = {
  id: 'sapa-awal',
  pengirim: 'asisten',
  teks: 'Halo! Ceritakan suasana hatimu, selera pedas, atau anggaranmu. Saya bantu pilihkan kombinasi lauk dan sayur yang pas.',
}

/** Widget chatbot mengambang untuk menanyakan rekomendasi menu secara percakapan. */
export function ChatbotWidget() {
  const [terbuka, setTerbuka] = useState(false)
  const [masukan, setMasukan] = useState('')
  const [riwayat, setRiwayat] = useState<PesanObrolan[]>([PESAN_AWAL])
  const [paketDitambahkan, setPaketDitambahkan] = useState<string[]>([])
  const akhirRef = useRef<HTMLDivElement | null>(null)

  const { data: daftarMenu } = useDaftarMenu()
  const menu = daftarMenu ?? []
  const tambahKeKeranjang = useCartStore((state) => state.tambah)

  const mutasi = useMutation({
    mutationFn: kirimPesanChat,
    onSuccess: (hasil) => {
      setRiwayat((daftar) => [
        ...daftar,
        {
          id: `bot-${Date.now()}`,
          pengirim: 'asisten',
          teks: hasil.balasan,
          hasil,
        },
      ])
    },
    onError: () => {
      setRiwayat((daftar) => [
        ...daftar,
        {
          id: `err-${Date.now()}`,
          pengirim: 'asisten',
          teks: 'Maaf, koneksi ke asisten menu sedang terganggu. Coba kirim ulang sebentar lagi ya.',
        },
      ])
    },
  })

  useEffect(() => {
    if (terbuka) {
      akhirRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [riwayat, mutasi.isPending, terbuka])

  function kirim(teksMentah: string) {
    const bersih = teksMentah.trim()
    if (!bersih || mutasi.isPending) return
    setRiwayat((daftar) => [
      ...daftar,
      {
        id: `usr-${Date.now()}`,
        pengirim: 'pembeli',
        teks: bersih,
      },
    ])
    setMasukan('')
    mutasi.mutate(bersih)
  }

  function tambahPaket(kunciPaket: string, paket: PaketRekomendasi) {
    if (paketDitambahkan.includes(kunciPaket)) return
    let adaYangDitambah = false
    for (const item of paket.items) {
      const ditemukan = menu.find((m) => m.id === item.menuId)
      if (!ditemukan) continue
      tambahKeKeranjang(ditemukan)
      adaYangDitambah = true
    }
    if (adaYangDitambah) {
      setPaketDitambahkan((daftar) => [...daftar, kunciPaket])
    }
  }

  return (
    <div className="fixed right-4 bottom-20 z-50 lg:right-6 lg:bottom-6">
      {terbuka ? (
        <section
          aria-label="Asisten Menu Warung Makan Bu Eni"
          className="flex h-[32rem] max-h-[75vh] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl sm:w-96"
        >
          <header className="flex items-center justify-between gap-2 border-b border-border bg-brand px-4 py-3 text-surface">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold leading-tight">Asisten Menu Bu Eni</h2>
                <p className="text-[11px] text-surface/80">Tanya rekomendasi sesuai mood dan pedas</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTerbuka(false)}
              aria-label="Tutup asisten menu"
              className="rounded-lg p-1 text-surface/80 transition-colors hover:bg-surface/15 hover:text-surface"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {riwayat.map((pesan) => (
              <div
                key={pesan.id}
                className={`flex flex-col ${
                  pesan.pengirim === 'pembeli' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    pesan.pengirim === 'pembeli'
                      ? 'rounded-br-sm bg-brand text-surface'
                      : 'rounded-bl-sm border border-border bg-background text-ink'
                  }`}
                >
                  <p>{pesan.teks}</p>

                  {pesan.hasil?.preferensi && (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Terdeteksi: {pesan.hasil.preferensi.mood} ·{' '}
                      {labelTingkatPedas(pesan.hasil.preferensi.tingkatPedas)} · maks Rp
                      {formatRupiah(pesan.hasil.preferensi.anggaran)}
                    </p>
                  )}
                </div>

                {pesan.hasil && pesan.hasil.pilihan.length > 0 && (
                  <div className="mt-2 w-[92%] space-y-2">
                    {pesan.hasil.pilihan.map((paket, indeks) => {
                      const kunciPaket = `${pesan.id}-${indeks}`
                      const sudah = paketDitambahkan.includes(kunciPaket)
                      const namaPaket = paket.items.map((item) => item.nama).join(' + ')
                      return (
                        <div
                          key={kunciPaket}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface p-2.5 shadow-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink">
                              Pilihan {indeks + 1}: {namaPaket}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Total Rp{formatRupiah(paket.totalHarga)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={sudah ? 'outline' : 'default'}
                            className="h-7 shrink-0 px-2.5 text-xs"
                            disabled={sudah || menu.length === 0}
                            onClick={() => tambahPaket(kunciPaket, paket)}
                          >
                            {sudah ? (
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
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ))}

            {riwayat.length === 1 && !mutasi.isPending && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-muted-foreground">Coba tanyakan:</p>
                <div className="flex flex-wrap gap-1.5">
                  {CONTOH_PERTANYAAN.map((contoh) => (
                    <button
                      key={contoh}
                      type="button"
                      onClick={() => kirim(contoh)}
                      className="rounded-full border border-brand/30 bg-brand/5 px-2.5 py-1 text-left text-xs text-ink transition-colors hover:bg-brand/10"
                    >
                      {contoh}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mutasi.isPending && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Menyiapkan rekomendasi...
              </div>
            )}
            <div ref={akhirRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              kirim(masukan)
            }}
            className="flex items-center gap-2 border-t border-border bg-surface p-2.5"
          >
            <input
              type="text"
              value={masukan}
              onChange={(e) => setMasukan(e.target.value)}
              placeholder="Contoh: lagi sedih, tidak pedas..."
              maxLength={500}
              disabled={mutasi.isPending}
              aria-label="Tulis pesan untuk asisten menu"
              className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              disabled={mutasi.isPending || masukan.trim() === ''}
              aria-label="Kirim pesan"
              className="h-9 px-3"
            >
              <Send className="size-4" aria-hidden="true" />
            </Button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setTerbuka(true)}
          aria-label="Buka asisten tanya menu"
          className="flex items-center gap-2 rounded-full bg-brand px-4 py-3 text-sm font-semibold text-surface shadow-lg transition-transform hover:scale-105 hover:bg-brand/95"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          Tanya Menu
        </button>
      )}
    </div>
  )
}
