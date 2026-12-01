# AGENTS.md — Protokol Wajib Agent Studio 3D (`3d-intero-app` ↔ `froyek.com`)

Setiap agent AI di chat baru yang mengerjakan fitur, perbaikan bug, atau upgrade pada `3d-intero-app` **WAJIB** menjalankan 2 tahap sinkronisasi lintas repo dengan **Froyek Helicopter Readiness Dashboard**:

## Langkah 0 (Read-First Sebelum Menulis Kode)

1. Baca terlebih dahulu status kesiapan terkini modul `02` (`Studio 3D Arsitek, Kabinet & AI`) pada:
   - `/Users/user/Documents/GitHub/monefyi/data/readiness/froyek-readiness.json`
   - `/Users/user/Documents/GitHub/monefyi/docs/readiness/modules/02-studio-3d-ai.md`
   - `/Users/user/Documents/GitHub/monefyi/docs/plans/FROYEK-3D-ARCHITECT-STUDIO.md`
2. Pastikan perubahan Anda mempertahankan kontrak 2 arah `HouseSceneV1` (`src/architecture/contract.ts`) dan seluruh tes eksisting (`npx vitest run`).

## Langkah Penutup (Wajib Setelah Selesai & Terverifikasi)

1. Jalankan tes & build (`cd 3d-intero-app && npx vitest run && npm run build`).
2. Perbarui status nyata pada `/Users/user/Documents/GitHub/monefyi/docs/readiness/modules/02-studio-3d-ai.md` dan `/Users/user/Documents/GitHub/monefyi/data/readiness/froyek-readiness.json` (tambahkan hubungan baru ke `relations[]` bila terhubung dengan modul baru di Froyek, dan daftarkan dokumen baru di `contextualDocs[]`).
3. Jalankan sinkronisasi ke Admin Dashboard Froyek:
   ```bash
   node /Users/user/Documents/GitHub/monefyi/scripts/sync-readiness.mjs
   node /Users/user/Documents/GitHub/monefyi/scripts/sync-readiness.mjs --check
   ```
