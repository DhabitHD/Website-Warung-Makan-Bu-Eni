import { z } from 'zod'
import { tanggalHariIni } from '@/features/checkout/lib/pesanan'

const tanggalSah = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Gunakan format YYYY-MM-DD.')
  .refine((nilai) => nilai <= tanggalHariIni(), 'Tanggal tidak boleh di masa depan.')

/** Validasi catatan pengeluaran — batas sesuai kamus data (KONTRAK-API §5.6). */
export const pengeluaranSchema = z.object({
  keterangan: z
    .string()
    .trim()
    .min(2, 'Keterangan minimal 2 karakter.')
    .max(120, 'Keterangan maksimal 120 karakter.'),
  nominal: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Nominal hanya boleh angka, tanpa titik atau koma.')
    .transform(Number)
    .refine((nilai) => nilai >= 1 && nilai <= 100_000_000, 'Nominal antara Rp1 dan Rp100.000.000.'),
  tanggal: tanggalSah,
})

/** Bentuk form (nominal masih teks) — hasil transformasi: nominal menjadi angka. */
export type PengeluaranFormInput = z.input<typeof pengeluaranSchema>
export type PengeluaranFormValues = z.output<typeof pengeluaranSchema>
