import type { MenuItem } from '@/types/menu'

/** Menu dianggap tersedia bila `tersedia` bukan `false` (kompatibel data lama). */
export function apakahTersedia(menu: MenuItem): boolean {
  return menu.tersedia !== false
}
