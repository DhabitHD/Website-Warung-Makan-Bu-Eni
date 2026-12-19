import { minta } from '@/services/api'
import type { HasilChat } from '../types'

/** Mengirim pesan percakapan pembeli ke asisten menu (`POST /api/v1/chat`). */
export async function kirimPesanChat(pesan: string): Promise<HasilChat> {
  return minta<HasilChat>('/chat', {
    method: 'POST',
    body: JSON.stringify({ pesan }),
  })
}
