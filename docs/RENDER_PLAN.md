# Rencana render realistis

Render AI memakai gambar dari kamera three.js sebagai panduan geometri. Model gambar tidak boleh mengubah bentuk kabinet. Vendor bisa diganti lewat adapter. Angka biaya di bawah adalah asumsi dan harus dicek ulang sebelum dijual.

## Mengapa terpandu geometri

Text-to-image murni membuat dapur baru dari kalimat. Bentuk, jumlah pintu, dan posisi kompor mudah bergeser. Alur yang dipilih mengirim beberapa gambar dari kamera yang sama:

- shaded: tampilan yang sudah ada di viewport
- depth: jarak tiap piksel
- normal: arah permukaan
- segmentasi: satu warna unik per id objek atau material

Model image-to-image bergaya ControlNet mengikuti tepi dan kedalaman itu, lalu mengganti bahan dan cahaya. Prompt diisi otomatis dari proyek: nama, tinggi total dalam cm, warna material, jenis meja, preset gaya, dan preset cahaya. User tidak menulis prompt.

Preset gaya: Modern, Minimalis, Japandi, Klasik, Industrial. Preset cahaya: siang, malam, hangat.

## Kualitas

| Kualitas | Ukuran asumsi | Kredit | Pemakaian |
| --- | --- | --- | --- |
| Preview | 768×432 | 1 | cek suasana, murah |
| Final | 1280×720 | 4 | gambar untuk klien |

## Adapter

Antarmuka `RenderProvider`: `submit(passes, prompt, options)`, `poll(jobId)`, `cancel(jobId)`. Status job: antre, jalan, selesai, gagal.

- Mock dipakai tombol Render AI sekarang. Hasilnya gambar dummy, plus watermark untuk paket gratis.
- HTTP dipakai bila Super Admin mengisi endpoint dan nama model. Kode tidak menyebut vendor di dalam URL.

### Kandidat provider

Harga berikut asumsi kasar per gambar preview pada November 2026, kurs asumsi Rp16.000 per USD. Verifikasi harga terbaru sebelum mengunci vendor.

| Provider | Kelebihan | Kekurangan | Asumsi biaya preview |
| --- | --- | --- | --- |
| Replicate, model ControlNet atau Flux Canny | model mudah diganti | antrean GPU tidak tetap | USD 0,02 (Rp320) |
| fal.ai | latensi sering lebih rendah | harga per model berubah | USD 0,03 (Rp480) |
| Stability AI | API gambar matang | kontrol geometri lebih lemah | USD 0,04 (Rp640) |
| OpenRouter, model gambar | satu kunci dengan chat AI | belum tentu ada conditioning depth/normal | USD 0,03 (Rp480) |

Final diasumsikan 4 kali preview karena resolusi dan jumlah langkah lebih besar. Jadi final Replicate asumsi Rp1.280.

## Antrian, kredit, dan hasil

Job berjalan di klien untuk stub ini: antre, lalu jalan, lalu selesai. Gagal mengembalikan kredit. Paket gratis asumsi saldo awal 12 kredit dan batas 3 job per hari, hasil diunduh dengan watermark "3D Intero". Paket pro nanti menaikkan batas dan melepas watermark. Slider membandingkan gambar sebelum dan sesudah. "Ulang dengan variasi" menaikkan seed. "Bagikan ke klien" mengunduh gambar.

Seed, kunci kamera, dan kunci warna material ikut ke prompt. Pergeseran geometri diukur dari sampel tepi segmentasi lawan hasil. Skor di atas 0,35 menandai drift dan menampilkan ulang otomatis.

## Risiko

| Risiko | Mitigasi |
| --- | --- |
| Biaya membengkak | kualitas preview lebih dulu, batas harian, kill switch admin |
| Latensi | antrian dan status yang terlihat |
| Bentuk berubah | pass geometri, seed, deteksi tepi, tawaran ulang |
| Hak cipta model atau tekstur | jangan mengirim referensi merek; catat vendor |
| Foto dapur klien | pass dikirim ke provider yang dipilih admin, tidak disimpan di log prompt |
| Sudut pandang tidak sama | kamera dikunci; beberapa sudut menyusul di V2 |

## Tahap

Asumsi harga paket pro Rp149.000 per bulan. Alokasi biaya render 30 persen, yaitu Rp44.700. Dengan final asumsi Rp1.280, alokasi itu cukup untuk sekitar 34 gambar final, atau sekitar 139 preview bila biaya preview Rp320. Bila satu user menghabiskan seluruh harga paket untuk render, batas kasarnya 116 gambar final. Di atas itu, paket pro rugi hanya dari biaya gambar.

Paket gratis 3 preview per hari, 30 hari, biaya asumsi 90 × Rp320 = Rp28.800 per user yang memakai kuota penuh. Itu sebabnya watermark dan batas harian ada sejak MVP.

| Tahap | Isi | Perkiraan |
| --- | --- | --- |
| MVP, 2 minggu | tombol, mock, prompt otomatis, kredit lokal, slider. Pass depth, normal, dan segmentasi masih menyalin gambar shaded. | biaya gambar Rp0 selama mock |
| V1 | pass geometri sungguhan, provider HTTP dari admin, kredit di server, simpan hasil | mulai biaya vendor per gambar |
| V2 | beberapa sudut dengan seed sama, ulang otomatis bila drift, antrian server | biaya per sudut tambahan |

## Yang sudah jalan

Tombol Render AI di editor membuka panel dan menjalankan provider mock sampai gambar dummy tampil. Endpoint kosong di Super Admin tetap memilih mock. Endpoint terisi memilih adapter HTTP tanpa mengubah kode.
