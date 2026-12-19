import { tanggalHariIni, tanggalLokal } from '@/features/checkout/lib/pesanan'

export type OpsiPeriode = 'hari' | '7hari' | 'bulan'

export interface Periode {
  dari: string
  sampai: string
}

/** Hitung rentang tanggal (WIB) untuk opsi periode dasbor. */
export function hitungPeriode(opsi: OpsiPeriode): Periode {
  const sampai = tanggalHariIni()

  if (opsi === 'hari') {
    return { dari: sampai, sampai }
  }
  if (opsi === 'bulan') {
    return { dari: `${sampai.slice(0, 7)}-01`, sampai }
  }

  // 7 hari terakhir: mundur 6 hari dari hari ini.
  const tujuhHariLalu = tanggalLokal(new Date(Date.now() - 6 * 86_400_000).toISOString())
  return { dari: tujuhHariLalu, sampai }
}

export const LABEL_PERIODE: Record<OpsiPeriode, string> = {
  hari: 'Hari ini',
  '7hari': '7 hari terakhir',
  bulan: 'Bulan ini',
}
