/**
 * Perekat Vercel Serverless (runtime @vercel/node).
 *
 * Seluruh permintaan dialihkan ke fungsi ini melalui rewrites di vercel.json,
 * lalu diteruskan ke aplikasi Express yang sama dengan pengembangan lokal
 * (src/app.ts — satu sumber kebenaran rute & middleware).
 *
 * Tidak ada `app.listen` di sini: di serverless, HTTP dikelola Vercel dan
 * fungsi ini hanya penangan permintaan `(req, res)` milik Express.
 */
import { buatAplikasi } from '../src/app'

export default buatAplikasi()
