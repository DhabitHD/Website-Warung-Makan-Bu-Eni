import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { KeadaanData } from '@/components/shared/KeadaanData'
import { FormPengeluaran } from '@/features/keuangan/components/FormPengeluaran'
import { useDaftarPengeluaran } from '@/features/keuangan/hooks/useKeuangan'
import { pesanGalat } from '@/services/api'

/** Halaman catat / ubah pengeluaran — mode ditentukan oleh parameter `id`. */
export function AdminPengeluaranFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const modeUbah = Boolean(id)
  const { data: daftar, isLoading, isError, error } = useDaftarPengeluaran()

  const nilaiAwal = modeUbah ? daftar?.find((item) => item.id === Number(id)) : undefined

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/admin/keuangan"
        className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Keuangan
      </Link>

      <h1 className="mt-4 font-display text-3xl font-medium text-ink">
        {modeUbah ? 'Ubah Pengeluaran' : 'Catat Pengeluaran'}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {modeUbah
          ? 'Perbarui keterangan, nominal, atau tanggal catatan.'
          : 'Pengeluaran dikurangkan dari saldo arus kas pada rekap.'}
      </p>

      {modeUbah && isLoading && (
        <div className="mt-6">
          <KeadaanData jenis="memuat" pesanMuat="Memuat catatan..." />
        </div>
      )}

      {modeUbah && isError && (
        <div className="mt-6">
          <KeadaanData jenis="galat" pesan={pesanGalat(error)} />
        </div>
      )}

      {modeUbah && !isLoading && !nilaiAwal && (
        <div className="mt-6">
          <EmptyState
            judul="Pengeluaran tidak ditemukan"
            deskripsi="Catatan mungkin sudah dihapus. Kembali ke halaman keuangan."
          />
        </div>
      )}

      {(!modeUbah || nilaiAwal) && (
        <FormPengeluaran
          nilaiAwal={modeUbah ? nilaiAwal : undefined}
          selesai={() => navigate('/admin/keuangan')}
        />
      )}
    </div>
  )
}
