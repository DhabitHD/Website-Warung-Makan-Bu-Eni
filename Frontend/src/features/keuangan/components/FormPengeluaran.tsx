import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import {
  pengeluaranSchema,
  type PengeluaranFormInput,
  type PengeluaranFormValues,
} from '../schemas/pengeluaran'
import type { Pengeluaran } from '../services/keuangan.service'
import { useSimpanPengeluaran, useUbahPengeluaran } from '../hooks/useKeuangan'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { pesanGalat } from '@/services/api'

interface FormPengeluaranProps {
  /** Bila diisi → mode ubah; bila tidak → mode catat baru. */
  nilaiAwal?: Pengeluaran
  selesai: () => void
}

/** Form bersama untuk mencatat & mengubah pengeluaran (KONTRAK-API §5.6). */
export function FormPengeluaran({ nilaiAwal, selesai }: FormPengeluaranProps) {
  const modeUbah = Boolean(nilaiAwal)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PengeluaranFormInput, unknown, PengeluaranFormValues>({
    resolver: zodResolver(pengeluaranSchema),
    defaultValues: {
      keterangan: nilaiAwal?.keterangan ?? '',
      nominal: nilaiAwal ? String(nilaiAwal.nominal) : '',
      tanggal: nilaiAwal?.tanggal ?? '',
    },
  })

  const simpan = useSimpanPengeluaran({ selesai })
  const ubah = useUbahPengeluaran({ selesai })
  const galatApi = (modeUbah ? ubah.error : simpan.error) ?? null

  const onSubmit = (values: PengeluaranFormValues) => {
    const payload = {
      keterangan: values.keterangan,
      nominal: values.nominal,
      tanggal: values.tanggal,
    }
    if (modeUbah && nilaiAwal) {
      ubah.mutate({ id: nilaiAwal.id, payload })
      return
    }
    simpan.mutate(payload)
  }

  const sedangMengirim = modeUbah ? ubah.isPending : simpan.isPending

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="mt-6 rounded-xl border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      {galatApi && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {pesanGalat(galatApi)}
        </p>
      )}

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="keterangan">Keterangan</Label>
          <Input
            id="keterangan"
            placeholder="contoh: Beli bahan baku"
            aria-invalid={Boolean(errors.keterangan)}
            {...register('keterangan')}
          />
          {errors.keterangan && (
            <p className="text-xs text-destructive">{errors.keterangan.message}</p>
          )}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nominal">Nominal (Rp)</Label>
            <Input
              id="nominal"
              inputMode="numeric"
              placeholder="contoh: 150000"
              aria-invalid={Boolean(errors.nominal)}
              {...register('nominal')}
            />
            {errors.nominal && (
              <p className="text-xs text-destructive">{errors.nominal.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tanggal">Tanggal</Label>
            <Input
              id="tanggal"
              type="date"
              aria-invalid={Boolean(errors.tanggal)}
              {...register('tanggal')}
            />
            {errors.tanggal && (
              <p className="text-xs text-destructive">{errors.tanggal.message}</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={selesai}
          className="btn-outline w-full px-5 sm:w-auto"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={sedangMengirim}
          className="btn-accent w-full sm:w-auto"
        >
          {sedangMengirim && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {sedangMengirim ? 'Menyimpan…' : modeUbah ? 'Simpan perubahan' : 'Catat pengeluaran'}
        </button>
      </div>
    </form>
  )
}
