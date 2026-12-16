# Working Space v1.7 — Career Dashboard Upgrade

Ruang kerja untuk mencatat seluruh pekerjaan, Work Order, progress dan validasi, portofolio, klien, serta kolaborasi — baik pekerjaan internal maupun freelance.

## Anggota

- Nazzar Arobbi
- Silvi Qotrun Nada

## Fitur

- Pengajuan Work Order oleh siapa pun.
- Pencatatan klien / perusahaan / brand pada setiap Work Order (opsional).
- Penugasan WO kepada Nazzar atau Silvi.
- Status WO: WO Masuk, On Progress, Menunggu Validasi, Perlu Revisi, dan Work Done.
- Timeline perubahan status dan portofolio hasil yang tervalidasi.
- Tab portofolio terpisah untuk Nazzar Arobbi dan Silvi Qotrun Nada, masing-masing dengan area Curriculum Vitae.
- Detail Work Order menampilkan nama pemohon, divisi/tim, dan klien bila diisi.
- Direktori klien dan kerja sama dengan data historis 28 mitra yang sudah ada.
- Logo klien/mitra ditampilkan lebih besar bersama nama perusahaan yang mudah dibaca.
- Edit nama mitra, Pihak 1/Pihak 2, nomor MOU, masa berlaku, status, tautan Drive, dan catatan.
- Upload MOU PDF/DOC/DOCX (maksimal 8 MB) ke folder Google Drive; dokumen MOU tidak dibagikan ke publik secara otomatis.
- Upload logo mitra PNG/JPG/WEBP (maksimal 3 MB) ke folder logo Google Drive; logo diberi akses lihat melalui tautan agar dapat tampil di direktori website.
- Riwayat perubahan data kerja sama tersimpan di tab Partnership Log.
- Dashboard analitik dengan grafik tren Work Order enam bulan, komposisi status, dan distribusi kategori yang dihitung dari data aktual.
- Tampilan overview premium bernuansa navy dengan kartu analitik kontras, animasi ringan, dan dukungan preferensi reduced motion.

## Memperbarui website

Data spreadsheet, Work Order, riwayat aktivitas, portofolio, dan data kerja sama lama tetap digunakan. Untuk memasang versi ini:

1. Buka project Google Apps Script yang saat ini terhubung ke website.
2. Ganti seluruh isi `Code.gs` dengan file `Code.gs` dari folder ini, lalu simpan.
3. Buka **Deploy → Manage deployments**, klik ikon pensil pada deployment Web App lama, pilih **New version**, lalu klik **Deploy**. URL `/exec` yang lama tetap digunakan.
4. Upload seluruh isi folder `marketing-workspace` ke repository GitHub, pertahankan struktur folder dan aset gambar.
5. Refresh website dengan hard reload (`Ctrl + Shift + R`).

**Jangan jalankan `setup()` dan jangan reset password admin untuk pembaruan ini.** Backend versi ini menambahkan kolom `clientName` di ujung sheet Work Orders secara otomatis saat data pertama kali dibaca atau ditulis. Kolom lama dan seluruh isi database dipertahankan.

## Konfigurasi website

`config.js` sudah memuat URL Apps Script yang digunakan sebelumnya dan tidak memuat password admin. Jangan menaruh password admin di file yang diunggah ke GitHub.

Tautan CV dapat ditambahkan nanti pada properti `cvUrl` di masing-masing anggota dalam `config.js`. Jangan mengubah nama internal anggota (`name`) karena nama tersebut dipakai untuk mencocokkan penugasan Work Order.

## Direktori klien dan kerja sama

- Masuk Admin, buka menu **Klien & Kerja Sama**, lalu pilih **Tambah Relasi** atau **Edit data / logo**.
- Isi nama klien/perusahaan, pihak pertama, pihak kedua, status, dan masa berlaku.
- Untuk relasi baru, Pihak 1 tidak lagi otomatis diisi “Atlas”; isi sesuai nama legal pihak yang benar.
- Pilih logo PNG, JPG, atau WEBP maksimal 3 MB. Logo akan tampil dalam ukuran besar bersama nama perusahaan.
- Dokumen MOU tetap berada di folder terpisah dan mengikuti izin Google Drive.
- File logo baru akan tersimpan sebagai file baru; file logo lama tidak dihapus otomatis.

## Upload dokumen MOU

- Masuk Admin dengan memilih akun Nazzar atau Silvi dan memasukkan password khusus akun tersebut.
- Buka menu **Klien & Kerja Sama**.
- Pilih **Upload MOU** pada relasi yang dimaksud.
- Format yang diterima PDF, DOC, atau DOCX, maksimal 8 MB.
- File disimpan di Google Drive. Folder/file tidak otomatis dibagikan ke publik.

## Catatan keamanan

Deployment Web App memakai akses “Anyone” agar formulir Work Order dapat diisi tanpa login. Ringkasan Work Order (judul, deskripsi, pemohon, klien, dan status) serta nama relasi, para pihak, masa berlaku, dan status ditampilkan pada endpoint publik. Nomor MOU, tautan dokumen Drive, catatan internal, dan log perubahan kerja sama hanya dikirim ke website setelah password admin valid. Jangan memasukkan isi kontrak atau data pribadi sensitif ke kolom publik. Password admin jangan dibagikan atau dimasukkan ke GitHub.

## GitHub Pages

Di repository GitHub, buka **Settings → Pages** lalu pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, dan klik **Save**.


## v1.7.1 — Portrait & display-name correction
- Sidebar tab and portfolio heading now use the correct display name: Nazzar Arobbi.
- Team profile card height increased so Nazzar's portrait head is fully visible.
- Frontend-only update; keep the existing Google Apps Script backend and spreadsheet.
