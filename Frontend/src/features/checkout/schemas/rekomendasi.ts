import { z } from 'zod'
import { MOOD } from '../lib/rekomendasi'

/** Validasi form rekomendasi mengikuti aturan kontrak §6.1. */
export const rekomendasiSchema = z.object({
  mood: z.enum(MOOD, { error: 'Pilih suasana hati dulu.' }),
  tingkatPedas: z
    .number({ error: 'Pilih tingkat pedas.' })
    .int()
    .min(0, 'Tingkat pedas minimal 0.')
    .max(2, 'Tingkat pedas maksimal 2.'),
  anggaran: z
    .number({ error: 'Anggaran harus berupa angka.' })
    .int('Anggaran harus bilangan bulat.')
    .positive('Anggaran harus lebih dari Rp0.'),
})

export type RekomendasiFormValues = z.infer<typeof rekomendasiSchema>
