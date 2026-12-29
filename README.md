# Euro Dent Clinic | ARTEMIA

Aplikasi latihan untuk alur kasir, deposit, dan pelaporan Euro Dent Clinic. Implementasi ini mengikuti FR-01 sampai FR-10 pada laporan UAS Sistem Informasi kelompok 5. Seluruh pasien adalah data simulasi. Gunakan data fiktif saja.

## Menjalankan di Windows

1. Ekstrak seluruh ZIP. Buka folder **EuroDent-Clinic** di File Explorer.
2. Untuk presentasi, klik dua kali **Latihan.cmd**. Browser akan membuka [aplikasi latihan](http://127.0.0.1:4179/). Setiap kali server latihan dimulai kembali, kondisi awal tersedia lagi.
3. Untuk melanjutkan pekerjaan di lain waktu, klik dua kali **Jalankan.cmd**. [Aplikasi tersimpan](http://127.0.0.1:4178/) memakai database lokal `data/eurodent.sqlite`. File dibuat otomatis ketika pertama kali dijalankan.
4. Biarkan jendela server terbuka. Jika browser tidak muncul otomatis, buka alamat yang tertera pada jendela tersebut. Tekan **Ctrl+C** untuk menghentikannya. Menutup tab saja membiarkan server tetap berjalan.

Gunakan Node.js 24 atau lebih baru. Aplikasi telah diuji dengan Node.js 25.2.1 pada Windows. Jika komputer lain belum memiliki Node.js, instal melalui [nodejs.org](https://nodejs.org/). Seluruh aset disertakan dan aplikasi tidak memerlukan `npm install`. Buka aplikasi melalui server karena halaman HTML memanggil API.

## Akun latihan

Pilih salah satu tombol peran di halaman masuk untuk mengisi akun, lalu klik **Masuk**. Keluar lewat ikon di samping nama pengguna untuk berganti peran. Untuk menguji dua akun pada waktu yang sama, gunakan jendela biasa dan jendela privat.

| Nama pengguna | Kata sandi awal | Akses |
| --- | --- | --- |
| `kasir` | `Artemia5!` | Pasien, deposit, kuitansi, tagihan perawatan, pembayaran, invoice manual dan pencarian |
| `admin` | `Artemia5!` | Pasien, saldo, pembatalan, audit, laporan, akun, dan identitas klinik |
| `manajemen` | `Artemia5!` | Ringkasan, laporan, cetak, dan unduh CSV |

Jika sandi awal diubah oleh admin, gunakan sandi baru secara manual. Tombol demo tetap mengisi kredensial awal. Perubahan pengguna di mode latihan hilang setelah server latihan berhenti.

## Demo yang sesuai dengan slide presentasi

Gunakan **Latihan.cmd** untuk mendapatkan angka contoh yang sama. Nomor, tanggal transaksi, dan periode mengikuti tahun serta tanggal WIB saat database dibuat.

1. **Deposit Sari Dewi.** Masuk sebagai kasir. Pilih *Terima deposit*, cari Sari Dewi, masukkan tujuan *Perawatan saluran akar*, nominal `1500000` dan QRIS. Periksa pratinjau, simpan, lalu pilih *Cetak / PDF*.
2. **Pembayaran Budi Santoso.** Buka *Bayar perawatan*, lalu *Bayar* pada tagihan Budi Rp1.200.000. Saldo awal Rp800.000. Gunakan deposit `500000`, pilih QRIS dan klik *Isi sisa tagihan*. Invoice menampilkan Rp700.000 dari QRIS, sisa tagihan Rp0 dan saldo deposit Rp300.000.
3. **Invoice manual.** Buka *Invoice manual*, isi kategori dan satu atau beberapa rincian senilai total Rp350.000. Pasien boleh dikosongkan. Klik *Isi sisa tagihan*, lalu simpan. Buka laporan sebagai manajemen dengan jenis Manual. Kas awal Rp150.000 menjadi Rp500.000.
4. **Pembatalan.** Masuk sebagai admin. Buka *Transaksi*, cari Budi dan pilih nomor invoice perawatan. Pilih *Batalkan transaksi*, isi alasan, dan konfirmasi. Di *Pasien & saldo*, saldo Budi kembali menjadi Rp800.000. Bukti pembatalan ada di *Jejak audit*.
5. **Pemisahan kas.** Mulai sesi latihan baru dengan menghentikan server latihan dan membuka kembali Latihan.cmd. Pada tagihan Budi, gunakan deposit Rp500.000 dan kosongkan pembayaran baru. Kas tujuh hari tetap Rp1.800.000, sisa tagihan Rp700.000 dan deposit terpakai Rp500.000. Periksa di laporan. Pelunasan dapat dilakukan melalui menu *Bayar perawatan*.

## Aturan yang dipakai prototipe

- Nilai disimpan dalam rupiah bulat. Rincian memuat jumlah, harga satuan, diskon, dan nomor gigi opsional. Total merupakan jumlah seluruh baris sesudah diskon, dikurangi diskon tambahan, lalu ditambah biaya admin.
- Satu tagihan perawatan dapat dilunasi bertahap. Opsi *Buat tagihan* juga dapat dipakai tanpa pembayaran awal. Invoice manual harus dibayar penuh. Pembayaran tunai berlebih menghasilkan kembalian, sedangkan nilai nontunai berlebih ditolak.
- Deposit masuk dihitung sebagai penerimaan kas. Saat dipakai, saldo diambil dari setoran yang paling awal tersedia. Pembayaran dan mutasi saldo disimpan bersama dalam satu transaksi SQLite.
- Pembatalan hanya dapat dilakukan admin dengan alasan. Nomor transaksi masih tersimpan. Saldo terpakai dikembalikan dan transaksi batal dikeluarkan dari laporan. Untuk membatalkan setoran yang terpakai, batalkan dahulu transaksi penggunaannya. Pengembalian uang fisik tidak diproses aplikasi.
- Laporan memberikan pilihan tanggal pembayaran dan tanggal transaksi. Yang pertama menghitung penerimaan atau pemakaian deposit dalam periode. Yang kedua mengambil transaksi yang dibuat dalam periode beserta seluruh pembayarannya. Sisa tagihan adalah saldo terkini untuk invoice yang tampil.
- QRIS, transfer, dan kartu adalah metode pencatatan simulasi. Tidak ada koneksi ke bank, layanan pembayaran atau server klinik. Pengguna demo, kebijakan pembatalan dan data lokal ini untuk presentasi akademik. Sebelum penggunaan operasional diperlukan peninjauan akses, prosedur koreksi, pengamanan data, serta validasi pihak klinik.

## Menjalankan dan menguji dari terminal

Jalankan perintah berikut di folder aplikasi.

```sh
node server.mjs
```

Buka [127.0.0.1:4178](http://127.0.0.1:4178/). Untuk port lain di PowerShell, jalankan `$env:PORT=4200` lalu `node server.mjs`. Gunakan `ED_DB` untuk menentukan lokasi database lain. Server hanya mendengarkan di 127.0.0.1.

```sh
node --test tests/clinic.test.mjs tests/pages.test.mjs
```

Pengujian memakai data terisolasi. Ada 12 skenario laporan, 5 pengujian tambahan backend, serta 1 pengujian komponen halaman dan nilai pratinjau. Uji komponen memeriksa HTML yang dihasilkan memakai data API. Uji ini tidak menilai tampilan visual, hasil printer, beban 20 sesi, maupun penerimaan oleh staf klinik.

## Cadangan mode tersimpan

Klik **Cadangkan.cmd**. File SQLite dengan nama unik tersimpan di `data/backups`. Proses membuat salinan konsisten, mengosongkan sesi login dalam salinan dan memeriksa integritas database. Untuk mencoba salinan, buka PowerShell pada folder proyek, arahkan `$env:ED_DB` ke file salinan kerja dari cadangan tersebut, lalu mulai `node server.mjs` pada port yang tersedia. Simpan cadangan asli di tempat terpisah. Jangan bagikan folder `data` saat mengirim kode ke anggota lain.

## Struktur proyek

| Lokasi | Isi |
| --- | --- |
| `public/index.html`, `style.css` | Struktur, tampilan responsif dan aturan cetak |
| `public/app.js`, `ui.js`, `cashier.js` | Navigasi, sesi, formulir, pratinjau, rincian invoice dan laporan |
| `server.mjs` | Server HTTP, sesi dan API JSON |
| `backend/clinic.mjs` | Validasi, hak akses, aturan saldo, transaksi, laporan dan audit |
| `backend/schema.sql` | Tabel, indeks, view dan aturan integritas SQLite |
| `tests/` | Pengujian otomatis |
| `start.mjs`, `backup.mjs` | Peluncur dan pencadangan |

## API ringkas

Seluruh rute di bawah menggunakan awalan `/api/`. Klien mengirim cookie sesi dari hasil login. Untuk POST gunakan JSON, header `X-EuroDent: 1` dan `Idempotency-Key` unik untuk setiap formulir baru. Pakai kembali kunci yang sama jika perlu mengulangi permintaan identik akibat gangguan jaringan. Pembayaran dan pembatalan menyertakan `revision` terbaru dari detail untuk mencegah penimpaan data.

| Metode | Rute | Fungsi |
| --- | --- | --- |
| GET | `session`, `dashboard` | Sesi, tanggal, cabang dan statistik |
| POST | `login`, `logout` | Masuk dan keluar |
| GET | `patients`, `patients/:id` | Pasien, saldo dan riwayat |
| POST | `patients` | Tambah pasien dengan nomor RM otomatis |
| GET | `transactions`, `transactions/:id` | Filter register dan baca rincian |
| POST | `transactions` | Buat deposit, perawatan atau invoice manual |
| POST | `transactions/:id/pay`, `transactions/:id/cancel` | Terima pembayaran dan batalkan transaksi |
| GET | `report`, `audit` | Rekap dan jejak audit |
| GET / POST | `users` | Daftar dan tambah pengguna |
| POST | `users/:id`, `clinic` | Atur akun dan identitas cabang |

Ikon antarmuka menggunakan Lucide. Lisensi disertakan pada `public/lucide-LICENSE.txt`. Ilustrasi gigi dan kuitansi berasal dari desain presentasi Euro Dent Clinic yang dibuat untuk kelompok ARTEMIA.

