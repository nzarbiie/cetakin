# Atlas Team Workspace

Workspace untuk mencatat Work Order, progress dan validasi pekerjaan, portofolio, serta direktori kerja sama Atlas.

## Anggota dan cakupan peran

- Nazzar Arobbi
- Silvi Qotrun Nada
- Pengembang Teknologi Pembelajaran (PTP)
- Marketing
- Information Technology (IT)

## Fitur

- Pengajuan Work Order oleh siapa pun.
- Penugasan WO kepada Nazzar atau Silvi.
- Status WO: WO Masuk, On Progress, Menunggu Validasi, Perlu Revisi, dan Work Done.
- Timeline perubahan status dan portofolio hasil yang tervalidasi.
- Direktori kerja sama dengan data awal 28 mitra.
- Edit nama mitra, Pihak 1/Pihak 2, nomor MOU, masa berlaku, status, tautan Drive, dan catatan.
- Upload MOU PDF/DOC/DOCX (maksimal 8 MB) langsung ke folder Google Drive yang dibuat Apps Script; file MOU tidak dibagikan ke publik secara otomatis.
- Upload logo mitra PNG/JPG/WEBP (maksimal 3 MB) langsung ke folder Google Drive `Atlas Workspace - Logo Mitra`; logo diberi akses lihat melalui tautan agar dapat tampil di direktori website.
- Logo mitra tampil pada kartu direktori dan dapat diganti melalui form Edit Kerja Sama. File logo lama tidak dihapus otomatis.
- Riwayat perubahan data kerja sama tersimpan di tab Partnership Log.

## Isi awal direktori kerja sama

PRODIA, Vector Billiard, Telkomsel, Widodo Dental, Tiga Putra, Sima Lab, Natasha, Larisa, Bri Medika, UB FKH, UM FIP, UM FEB, UM FIK, UM FS, UNMER, Universitas Ma Chung, Sekolah Internasional Charis, Dinas Perhutanan Malang, Grab Office, GunGun Sport, Rank Sport, Klinik Ori Skin, Klinik Navagreen, Klinik Havenlight, Hotel Atria, Hotel Grand Mercure, Washinc, dan Malang Sehat 87.

Masa berlaku awal disimpan sebagai teks sesuai informasi yang diberikan: “Sampai 2026” atau “Sampai Januari 2027” untuk Telkomsel. Tanggal mulai/akhir yang pasti, nomor MOU, dan tautan Drive dibiarkan kosong agar bisa dilengkapi dan diedit. UM FIP, FEB, FIK, dan FS dibuat sebagai empat catatan terpisah supaya masing-masing bisa punya MOU dan masa berlaku sendiri.

Pihak 1 diisi awal sebagai “Atlas” dan Pihak 2 sebagai nama mitra. Keduanya dapat diedit karena nama legal para pihak perlu disesuaikan dengan isi MOU.

## Update Apps Script yang sudah pernah dibuat

Karena spreadsheet lama sudah ada, jangan membuat project atau spreadsheet baru.

1. Buka project Google Apps Script yang sebelumnya dipakai untuk membuat database.
2. Buka file `Code.gs` dari folder ZIP ini.
3. Ganti seluruh isi editor Apps Script dengan isi `Code.gs` terbaru, lalu simpan.
4. Pilih fungsi `setup`, lalu klik **Run**.
5. Berikan izin Google Sheets dan Google Drive ketika diminta. Fungsi `setup()` akan menambahkan tab `Partnerships` dan `Partnership Log` ke spreadsheet yang sudah ada, mengisi 28 mitra awal satu kali, dan membuat folder Drive `Atlas Workspace - Dokumen MOU`. Data Work Orders dan Activity Log yang sudah ada tidak dihapus.
6. Buka **Deploy → Manage deployments**.
7. Klik ikon pensil pada deployment Web App yang lama.
8. Pada Version, pilih **New version**, lalu klik **Deploy**. URL `/exec` yang lama tetap digunakan.
9. Upload seluruh isi folder `marketing-workspace` dari ZIP terbaru ke repository GitHub, dengan struktur folder tetap utuh.

## Konfigurasi website

`config.js` sudah memuat URL Apps Script yang diberikan dan tidak memuat Admin PIN. Jangan menaruh Admin PIN di file yang diunggah ke GitHub.

## Upload logo mitra

- Masuk Admin, buka menu Kerja Sama, lalu pilih Tambah Kerja Sama atau Edit data / logo.
- Pilih logo PNG, JPG, atau WEBP maksimal 3 MB pada kolom Logo Mitra.
- Saat menyimpan, data mitra disimpan terlebih dahulu, kemudian logo diunggah ke folder Drive `Atlas Workspace - Logo Mitra`.
- File logo diberi izin `Anyone with the link — Viewer` agar gambar dapat ditampilkan pada website publik. Izin ini hanya diterapkan ke file logo, bukan folder MOU. Jika kebijakan Google Workspace melarang berbagi eksternal, upload logo akan ditolak dan perlu izin administrator Workspace.
- Mengganti logo membuat file baru; file logo sebelumnya tetap tersimpan di Drive agar tidak terhapus tanpa sengaja.

## Upload dokumen MOU

- Masuk Admin di website menggunakan Admin PIN yang dibuat pada setup awal.
- Buka menu Kerja Sama.
- Pilih Upload MOU pada mitra yang dimaksud.
- Format yang diterima PDF, DOC, atau DOCX, maksimal 8 MB.
- File disimpan di folder Google Drive `Atlas Workspace - Dokumen MOU` milik akun yang menjalankan Apps Script.
- Folder/file tidak otomatis dibagikan ke publik. Jika Silvi memakai akun Google berbeda, bagikan folder Drive tersebut kepadanya secara manual.

## Catatan keamanan

Deployment Web App memakai akses “Anyone” agar formulir WO dapat diisi tanpa login. Ringkasan Work Order (termasuk judul, deskripsi, pemohon, dan status) serta nama mitra, para pihak, masa berlaku, dan status kerja sama ditampilkan pada endpoint publik. Nomor MOU, tautan dokumen Drive, catatan internal, dan log perubahan kerja sama hanya dikirim ke website setelah Admin PIN valid. Tetap jangan memasukkan isi kontrak atau data pribadi sensitif ke kolom publik. File MOU yang diunggah tetap mengikuti izin Drive akun pemilik dan tidak otomatis menjadi publik. Admin PIN jangan dibagikan atau dimasukkan ke GitHub.

## GitHub Pages

Di repository GitHub, buka **Settings → Pages** lalu pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, dan klik **Save**.

