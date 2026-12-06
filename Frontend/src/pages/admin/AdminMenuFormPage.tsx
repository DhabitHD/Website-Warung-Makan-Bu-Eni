import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Save } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { EmptyState } from '@/components/shared/EmptyState'
import { KeadaanData } from '@/components/shared/KeadaanData'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useMenu, useSimpanMenuBaru, useUbahMenu } from '@/features/menu/hooks/useMenu'
import { GalatApi, pesanGalat } from '@/services/api'
import type { KategoriMenu, MenuItem } from '@/types/menu'

/** Validasi form menu — harga disimpan sebagai angka Rupiah bulat. */
const menuSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, 'Nama menu minimal 2 karakter.')
    .max(60, 'Nama menu maksimal 60 karakter.'),
  kategori: z.enum(['lauk', 'sayur']),
  harga: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Harga hanya boleh angka, tanpa titik atau koma.')
    .transform(Number)
    .refine((nilai) => nilai >= 0 && nilai <= 10_000_000, 'Harga antara 0 dan 10.000.000.'),
  foto: z
    .string()
    .trim()
    .min(1, 'Nama file foto wajib diisi.')
    .max(80, 'Nama file terlalu panjang.'),
  porsi: z.string().trim().max(40, 'Porsi maksimal 40 karakter.'),
  keteranganRasa: z.string().trim().max(200, 'Keterangan rasa maksimal 200 karakter.'),
  tersedia: z.boolean(),
})

type MenuFormValues = z.input<typeof menuSchema>
/** Hasil setelah transformasi Zod — `harga` sudah berupa number. */
type MenuParsedValues = z.output<typeof menuSchema>

const KATEGORI: { value: KategoriMenu; label: string }[] = [
  { value: 'lauk', label: 'Lauk' },
  { value: 'sayur', label: 'Sayur' },
]

/**
 * Form tambah / ubah menu (Fase 2 — MILIK LEAD).
 * Tanpa `:id` = tambah (POST /menu); dengan `:id` = edit (PATCH /menu/:id).
 */
export function AdminMenuFormPage() {
  const { id } = useParams()
  const modeEdit = Boolean(id)
  const { data: menuLama, isLoading, isError, error, refetch } = useMenu(id)

  if (modeEdit && isLoading) {
    return (
      <div className="mx-auto max-w-2xl">
        <KeadaanData jenis="memuat" pesanMuat="Memuat menu..." />
      </div>
    )
  }

  if (modeEdit && isError) {
    if (error instanceof GalatApi && error.status === 404) {
      return (
        <div>
          <EmptyState
            judul="Menu tidak ditemukan"
            deskripsi="Menu yang ingin diedit mungkin sudah dihapus."
          />
          <div className="mt-6 flex justify-center">
            <Link to="/admin/menu" className="btn-outline w-auto px-4">
              Kembali ke Kelola Menu
            </Link>
          </div>
        </div>
      )
    }

    return (
      <div className="mx-auto max-w-2xl">
        <KeadaanData jenis="galat" pesan={pesanGalat(error)} onCobaLagi={() => refetch()} />
        <div className="mt-6 flex justify-center">
          <Link to="/admin/menu" className="btn-outline w-auto px-4">
            Kembali ke Kelola Menu
          </Link>
        </div>
      </div>
    )
  }

  return <FormMenu key={menuLama?.id ?? 'baru'} menuLama={menuLama} />
}

function FormMenu({ menuLama }: { menuLama?: MenuItem }) {
  const modeEdit = Boolean(menuLama)
  const navigate = useNavigate()
  const simpanBaru = useSimpanMenuBaru()
  const ubah = useUbahMenu()
  const [galatServer, setGalatServer] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MenuFormValues, unknown, MenuParsedValues>({
    resolver: zodResolver(menuSchema),
    defaultValues: menuLama
      ? {
          nama: menuLama.nama,
          kategori: menuLama.kategori,
          harga: String(menuLama.harga),
          foto: menuLama.foto,
          porsi: menuLama.porsi ?? '',
          keteranganRasa: menuLama.keteranganRasa ?? '',
          tersedia: menuLama.tersedia !== false,
        }
      : {
          nama: '',
          kategori: 'lauk',
          harga: '',
          foto: '',
          porsi: '',
          keteranganRasa: '',
          tersedia: true,
        },
  })

  const onSubmit = async (values: MenuParsedValues) => {
    setGalatServer(null)

    const porsi = values.porsi === '' ? null : values.porsi
    const keteranganRasa = values.keteranganRasa === '' ? null : values.keteranganRasa

    try {
      if (menuLama) {
        await ubah.mutateAsync({
          id: menuLama.id,
          payload: {
            nama: values.nama,
            harga: values.harga,
            foto: values.foto,
            porsi,
            keteranganRasa,
            tersedia: values.tersedia,
          },
        })
      } else {
        await simpanBaru.mutateAsync({
          nama: values.nama,
          kategori: values.kategori,
          harga: values.harga,
          foto: values.foto,
          porsi,
          keteranganRasa,
          tersedia: values.tersedia,
        })
      }

      navigate('/admin/menu')
    } catch (galat) {
      setGalatServer(pesanGalat(galat))
    }
  }

  const galatUmum = (Object.keys(errors) as (keyof MenuFormValues)[]).length > 0

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/admin/menu"
        className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kelola Menu
      </Link>

      <h1 className="mt-4 font-display text-3xl font-medium text-ink">
        {modeEdit ? 'Ubah Menu' : 'Tambah Menu Baru'}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {modeEdit
          ? 'Perbarui nama, harga, atau ketersediaan menu.'
          : 'Lengkapi data menu baru untuk tampil di halaman pelanggan.'}
      </p>

      <form
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        className="mt-6 rounded-xl border border-border bg-surface p-5 shadow-card sm:p-6"
      >
        {galatUmum && (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            Ada isian yang belum benar — periksa merah di bawah.
          </p>
        )}

        {galatServer && (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {galatServer}
          </p>
        )}

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nama">Nama menu</Label>
            <Input
              id="nama"
              placeholder="contoh: Tempe Garit"
              aria-invalid={Boolean(errors.nama)}
              {...register('nama')}
            />
            {errors.nama && <p className="text-xs text-destructive">{errors.nama.message}</p>}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kategori">Kategori</Label>
              <select
                id="kategori"
                disabled={modeEdit}
                className="flex h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                {...register('kategori')}
              >
                {KATEGORI.map((kat) => (
                  <option key={kat.value} value={kat.value}>
                    {kat.label}
                  </option>
                ))}
              </select>
              {errors.kategori && (
                <p className="text-xs text-destructive">{errors.kategori.message}</p>
              )}
              {modeEdit && (
                <p className="text-xs text-muted-foreground">
                  Kategori tidak bisa diubah setelah menu dibuat.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="harga">Harga (Rp)</Label>
              <Input
                id="harga"
                inputMode="numeric"
                placeholder="contoh: 2000"
                aria-invalid={Boolean(errors.harga)}
                {...register('harga')}
              />
              {errors.harga && <p className="text-xs text-destructive">{errors.harga.message}</p>}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="foto">Nama file foto</Label>
              <Input
                id="foto"
                placeholder="contoh: tempegarit.jpg"
                aria-invalid={Boolean(errors.foto)}
                {...register('foto')}
              />
              {errors.foto && <p className="text-xs text-destructive">{errors.foto.message}</p>}
              <p className="text-xs text-muted-foreground">
                Gambar asli menyusul bersama penyimpanan file (Tahap 4).
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="porsi">Porsi (opsional)</Label>
              <Input
                id="porsi"
                placeholder="contoh: 1 potong"
                aria-invalid={Boolean(errors.porsi)}
                {...register('porsi')}
              />
              {errors.porsi && <p className="text-xs text-destructive">{errors.porsi.message}</p>}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="keteranganRasa">Keterangan rasa (opsional)</Label>
            <Textarea
              id="keteranganRasa"
              placeholder="contoh: Tempe digarit bumbu ungkep, digoreng kering."
              aria-invalid={Boolean(errors.keteranganRasa)}
              {...register('keteranganRasa')}
            />
            {errors.keteranganRasa && (
              <p className="text-xs text-destructive">{errors.keteranganRasa.message}</p>
            )}
          </div>

          <label className="flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-3">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-brand"
              {...register('tersedia')}
            />
            <span className="text-sm">
              <span className="font-medium text-ink">Tersedia dijual</span>
              <span className="block text-xs text-muted-foreground">
                Matikan bila menu sedang habis — pelanggan tidak bisa menambahnya.
              </span>
            </span>
          </label>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link to="/admin/menu" className="btn-outline w-full px-5 sm:w-auto">
            Batal
          </Link>
          <button type="submit" disabled={isSubmitting} className="btn-accent w-full sm:w-auto">
            <Save className="size-4" aria-hidden="true" />
            {isSubmitting ? 'Menyimpan…' : modeEdit ? 'Simpan perubahan' : 'Tambah menu'}
          </button>
        </div>
      </form>
    </div>
  )
}
