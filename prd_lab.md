# PRODUCT REQUIREMENTS DOCUMENT (PRD)
**Aplikasi Manajemen Asisten Laboratorium (LabAssist)**

---

## 1. Informasi Dokumen
* **Nama Produk:** LabAssist
* **Versi Dokumen:** 1.0 (Final Baseline)
* **Platform Target:** Mobile (Android & iOS) berbasis React Native
* **Arsitektur Utama:** React Native (TypeScript) + NativeWind (Tailwind CSS) + REST API + MySQL
* **Target Pengguna:** Asisten Laboratorium (Aslab) & Koordinator/Admin Laboratorium

---

## 2. Ringkasan Eksekutif & Tujuan Produk

### Latar Belakang
Operasional harian asisten laboratorium—meliputi pembagian jadwal piket kebersihan/operasional, penjadwalan pendampingan praktikum (mengajar), pencatatan kehadiran, serta pelaporan berita acara—umumnya masih tersebar di spreadsheet dan grup pesan instan. Hal ini menyebabkan risiko miskomunikasi jadwal, kesulitan memvalidasi kehadiran fisik di ruang lab, serta proses rekapitulasi honorarium/evaluasi bulanan yang memakan waktu.

### Tujuan Produk
1. Menyediakan satu aplikasi terpusat bagi asisten untuk mengakses jadwal piket dan jadwal mengajar secara *real-time*.
2. Menerapkan mekanisme absensi berbasis foto kamera langsung (*live capture*) dengan *server-side timestamp* untuk menjamin akuntabilitas kehadiran tanpa ketergantungan pada GPS.
3. Mendigitalisasi Berita Acara Praktikum (BAP) dan log aktivitas piket sehingga rekapitulasi bulanan dapat dihasilkan secara otomatis.

### Metrik Keberhasilan (KPI)
* **Adopsi Pengguna:** 100% asisten aktif menggunakan aplikasi untuk seluruh aktivitas absensi dalam 1 bulan pertama setelah rilis.
* **Efisiensi Rekapitulasi:** Mengurangi waktu rekapitulasi absensi dan BAP bulanan koordinator hingga >90%.
* **Akurasi Presensi:** 0% kasus manipulasi foto galeri berkat pembatasan kamera langsung.

---

## 3. Peran Pengguna (User Roles & Permissions)

| Fitur / Hak Akses | Asisten Laboratorium (Aslab) | Koordinator / Admin Lab |
| :--- | :---: | :---: |
| Registrasi Akun Mandiri | Ya (Status: *Pending*) | - |
| Aktivasi & Persetujuan Akun Baru | Tidak | Ya |
| Mengelola Akun Aslab (CRUD) | Tidak | Ya |
| Melihat Jadwal Piket & Mengajar | Ya (Semua & Pribadi) | Ya (melalui panel admin) |
| Mengelola (CRUD) Jadwal Piket & Praktikum | Tidak | Ya |
| Melakukan Absen Piket & Mengajar (Kamera) | Ya | Tidak |
| Mengajukan Tukar Jadwal (*Swap Shift*) | Ya | Ya (Menyetujui/Menolak) |
| Mengajukan Izin / Sakit + Bukti Foto | Ya | Ya (Menyetujui/Menolak) |
| Melihat Riwayat & Statistik Kehadiran Pribadi | Ya | Ya (Semua Aslab) |
| Export Laporan Rekap Absensi & BAP | Tidak | Ya |

---

## 4. Spesifikasi Fitur Fungsional (Functional Requirements)

### Modul 1: Autentikasi & Manajemen Akun
* **FR-1.1 Registrasi Akun:** Pengguna mengisi Nama Lengkap, NIM, Email, Nomor WhatsApp, Divisi Lab (misal: Jaringan, Pemrograman, Multimedia), dan Password. Akun baru otomatis berstatus `pending` hingga diverifikasi Admin.
* **FR-1.2 Login:** Autentikasi menggunakan NIM atau Email dan Password. Sistem mengembalikan *Access Token* (JWT) dan *Refresh Token*. Jika status akun masih `pending` atau `inactive`, sistem menolak akses masuk dengan pesan informatif.
* **FR-1.3 Lupa & Reset Password:** Pengguna memasukkan email terdaftar untuk menerima kode OTP atau tautan reset password.
* **FR-1.4 Profil & Ubah Password:** Menampilkan biodata asisten, divisi, status keaktifan, tombol ubah password, dan tombol *logout* (menghapus token lokal).
* **FR-1.5 Akses Koordinator & Manajemen Akun Aslab:** Setelah login, akun Koordinator/Admin hanya dapat mengakses halaman `/admin` dan tidak dapat membuka navigasi atau fitur Aslab. Aslab yang membuka `/admin` dikembalikan ke halaman Aslab. Dari panel admin, Koordinator dapat membuat akun Aslab (dengan password awal), melihat seluruh akun Aslab, mengubah biodata, status atau password, serta menghapus akun. Penghapusan dilakukan sebagai arsip/nonaktifkan akun agar riwayat jadwal dan presensi tetap tersimpan; sesi akun yang diubah atau dihapus dicabut. Role akun yang dikelola harus tetap `aslab`.

### Modul 2: Dashboard (Beranda)
* **FR-2.1 Kartu Jadwal Hari Ini:** Menampilkan daftar jadwal piket dan/atau jadwal mengajar milik pengguna pada tanggal berjalan beserta statusnya (*Belum Dimulai*, *Berlangsung*, *Selesai*).
* **FR-2.2 Tombol Aksi Cepat (*Quick Action*):** Tombol langsung menuju kamera absensi yang aktif sesuai rentang toleransi waktu jadwal (misal: dibuka 15 menit sebelum jadwal dimulai).
* **FR-2.3 Papan Pengumuman Lab:** *Carousel* atau daftar pengumuman penting yang dipublikasikan oleh Koordinator Lab (misal: info rapat evaluasi, pemeliharaan perangkat lab).

### Modul 3: Manajemen Jadwal
* **FR-3.1 Jadwal Piket:** Koordinator memilih jenis **Piket** saat membuat atau mengelola jadwal laboratorium, lalu memilih tanggal, ruang laboratorium, dan asisten yang bertugas. Piket berlangsung penuh setiap hari dari pukul **07.30 sampai 17.00**; tidak ada pembagian shift. Hari diturunkan dari tanggal yang dipilih, sementara jam mulai dan selesai ditetapkan sistem.
* **FR-3.2 Jadwal Mengajar (Praktikum):** Koordinator memilih jenis **Mengajar** saat membuat atau mengelola jadwal laboratorium, lalu mengisi nama mata kuliah/praktikum, kelas, tanggal, jam mulai dan jam selesai secara terpisah, ruang lab, dosen pengampu, tim asisten, dan semester. Hari diturunkan dari tanggal yang dipilih. Asisten melihat daftar jadwal praktikum beserta detail tersebut.
* **FR-3.3 Tukar Jadwal (*Swap Shift*):**
  * Asisten memilih jadwal miliknya yang ingin ditukar dan memilih asisten pengganti.
  * Status pengajuan: `menunggu_pengganti` $\rightarrow$ `menunggu_admin` $\rightarrow$ `disetujui` / `ditolak`.
  * Setelah disetujui, jadwal pada database otomatis diperbarui.

### Modul 4: Sistem Presensi (Absensi Berbasis Kamera)
* **FR-4.1 Absen Piket (Check-in & Check-out):**
  * **Aturan Kamera:** Aplikasi wajib membuka modul kamera langsung (*in-app camera*) dan memblokir pemilihan gambar dari galeri.
  * **Check-in:** Mengambil foto *selfie* di area laboratorium. Server mencatat waktu masuk berdasarkan jam server (`NOW()`) untuk menentukan status *Tepat Waktu* atau *Terlambat* (jika melewati batas toleransi, misal 15 menit).
  * **Check-out:** Mengambil foto *selfie* saat selesai piket, wajib mengisi **Log Kegiatan Piket** (teks minimal 10 karakter, misal: *"Merapikan kabel LAN dan mengecek kondisi PC 1–25"*), dan menampilkan checklist kondisi ruang lab:
    * AC dan proyektor sudah mati.
    * Papan tulis sudah bersih.
    * Kursi dan meja sudah rapi.
    * Lampu sudah dimatikan.
    * Jendela dan pintu sudah terkunci.
    * Ruangan sudah bersih dan disapu.
  * Setiap item checklist dapat dicentang secara independen. Asisten juga dapat mengisi **Catatan Kendala Teknis atau Alat di Lab** dan **Catatan Saran untuk ke Depannya**; kedua catatan bersifat opsional.
* **FR-4.2 Absen Mengajar & Berita Acara Praktikum (BAP):**
  * **Check-in:** Foto dokumentasi sebelum/saat kelas praktikum dimulai.
  * **Check-out & Input BAP:** Foto dokumentasi akhir sesi disertai form wajib: Pertemuan ke-, Materi Praktikum yang Disampaikan, Jumlah Mahasiswa Hadir, dan Catatan Kendala Alat (jika ada).
* **FR-4.3 Pengajuan Izin / Sakit:** Asisten memilih jadwal yang tidak dapat dihadiri, memilih alasan (*Sakit* / *Izin Akademik* / *Lainnya*), mengisi keterangan, dan memfoto surat keterangan/bukti.

### Modul 5: Riwayat, Statistik & Notifikasi
* **FR-5.1 Riwayat Kehadiran:** Daftar log absensi piket dan mengajar dengan filter berdasarkan bulan, tahun, dan jenis aktivitas. Menampilkan detail foto bukti, jam masuk/keluar, dan status kehadiran.
* **FR-5.2 Statistik Kehadiran:** Kartu ringkasan yang menampilkan total jam piket, total sesi mengajar, jumlah keterlambatan, dan persentase kehadiran pada bulan berjalan.
* **FR-5.3 Push Notification:** Pengingat otomatis 30 menit sebelum jadwal piket/mengajar dimulai, notifikasi status persetujuan akun, dan notifikasi permintaan tukar jadwal.

---

## 5. Kebutuhan Non-Fungsional (Non-Functional Requirements)
* **Keamanan & Integritas Data:**
  * Password di-hash menggunakan `bcrypt` atau `argon2`.
  * Token JWT disimpan di sisi klien menggunakan `expo-secure-store` atau `react-native-keychain` (bukan `AsyncStorage` biasa).
  * Seluruh perhitungan status keterlambatan wajib menggunakan waktu server MySQL/Backend, bukan waktu lokal perangkat pengguna, untuk mencegah manipulasi pengaturan jam HP.
* **Optimasi Media (Foto Absensi):**
  * Foto yang diambil dari kamera wajib dikompresi di sisi aplikasi (misal: resolusi maksimal lebar $1080\text{px}$, kualitas JPEG $70\text{--}80\%$, ukuran file $< 500\text{ KB}$) sebelum diunggah melalui `multipart/form-data` agar hemat kuota dan cepat diunggah.
* **Izin Perangkat (*Permissions*):**
  * Aplikasi hanya meminta izin `CAMERA` (dan `POST_NOTIFICATIONS` untuk notifikasi). Tidak meminta izin `ACCESS_FINE_LOCATION` maupun akses penyimpanan galeri penuh.
* **Ketersediaan & Performa:**
  * Waktu respons API rata-rata $< 500\text{ ms}$ untuk pengambilan jadwal dan $< 2\text{ detik}$ untuk proses unggah foto absensi pada jaringan 4G standar.

---

## 6. Arsitektur & Spesifikasi Tech Stack

### Frontend (Mobile App)
* **Framework:** React Native (Expo SDK terbaru atau React Native CLI) + TypeScript
* **Styling / UI:** **NativeWind v4** (Tailwind CSS untuk React Native) + komponen kustom berbasis kelas utilitas Tailwind (`className="..."`)
* **Navigasi:** React Navigation v7 (Native Stack Navigator + Bottom Tab Navigator)
* **State Management:** Zustand (state sesi pengguna & preferensi lokal)
* **Server State & Caching:** TanStack Query (React Query) + Axios (dengan *interceptor* otomatis untuk menyisipkan `Bearer Token`)
* **Kamera:** `expo-camera` (atau `react-native-vision-camera`) dengan konfigurasi kamera depan/belakang langsung tanpa *image picker* galeri
* **Manipulasi Gambar:** `expo-image-manipulator` (kompresi gambar sebelum upload)
* **Notifikasi:** Firebase Cloud Messaging (FCM) / Expo Notifications

### Backend & Database
* **Database:** **MySQL 8.0+** (menggunakan *storage engine* InnoDB untuk dukungan penuh *Foreign Key* dan transaksi ACID)
* **Backend Framework:** Node.js (Express / NestJS dengan Prisma atau Drizzle ORM) **atau** Laravel 11+ (Eloquent ORM)
* **Penyimpanan File Foto:** Penyimpanan lokal server (`/uploads/attendance/YYYY/MM/`) yang disajikan via static URL atau S3-compatible object storage (MinIO/AWS S3) dengan referensi path disimpan di tabel MySQL.

---

## 7. Rancangan Struktur Database (MySQL Schema)

Berikut adalah entitas utama yang disimpan di MySQL:

1. **`users`**: `id`, `nim` (UNIQUE), `name`, `email` (UNIQUE), `password_hash`, `phone`, `division`, `role` (`'aslab'`, `'admin'`), `status` (`'pending'`, `'active'`, `'inactive'`), `fcm_token`, `created_at`, `updated_at`.
2. **`announcements`**: `id`, `title`, `content`, `created_by` (FK $\rightarrow$ `users.id`), `is_active`, `created_at`.
3. **`picket_schedules`**: `id`, `schedule_date` (DATE), `start_time` (TIME, default `07:30:00`), `end_time` (TIME, default `17:00:00`), `room_name`, `status` (`'scheduled'`, `'completed'`, `'missed'`, `'excused'`).
4. **`picket_schedule_assignments`**: `id`, `picket_schedule_id` (FK), `user_id` (FK $\rightarrow$ `users.id`). *(Relasi Many-to-Many untuk beberapa asisten pada satu jadwal piket.)*
5. **`teaching_schedules`**: `id`, `course_name`, `class_name`, `room_name`, `lecturer_name`, `schedule_date` (DATE), `start_time`, `end_time`, `semester`.
6. **`teaching_assignments`**: `id`, `teaching_schedule_id` (FK), `user_id` (FK $\rightarrow$ `users.id`). *(Relasi Many-to-Many karena 1 kelas praktikum bisa diampu 2–3 asisten).*
7. **`picket_attendances`**: `id`, `picket_schedule_id` (FK), `user_id` (FK), `check_in_time` (DATETIME), `check_in_photo_url`, `check_out_time` (DATETIME, NULL), `check_out_photo_url`, `activity_log` (TEXT), `closing_checklist` (JSON), `technical_issue_notes` (TEXT, NULL), `future_suggestions` (TEXT, NULL), `status` (`'on_time'`, `'late'`).
8. **`teaching_attendances`**: `id`, `teaching_schedule_id` (FK), `user_id` (FK), `session_date` (DATE), `meeting_number` (INT), `check_in_time`, `check_in_photo_url`, `check_out_time`, `check_out_photo_url`, `topic_taught` (TEXT), `students_present` (INT), `lab_notes` (TEXT), `status` (`'on_time'`, `'late'`).
9. **`shift_swaps`**: `id`, `requester_id` (FK), `substitute_id` (FK), `schedule_type` (`'picket'`, `'teaching'`), `schedule_id`, `reason`, `status` (`'pending_substitute'`, `'pending_admin'`, `'approved'`, `'rejected'`), `created_at`.
10. **`leave_requests`**: `id`, `user_id` (FK), `schedule_type` (`'picket'`, `'teaching'`), `schedule_id`, `leave_type` (`'sick'`, `'academic'`, `'other'`), `reason`, `proof_photo_url`, `status` (`'pending'`, `'approved'`, `'rejected'`), `reviewed_by` (FK), `created_at`.

---

## 8. Struktur Navigasi & Daftar Layar (Screen Map)

```text
RootNavigator
├── AuthStack (Jika belum login)
│   ├── LoginScreen
│   ├── RegisterScreen
│   └── ForgotPasswordScreen
│
└── MainStack (Jika sudah login)
    ├── BottomTabNavigator
    │   ├── HomeTab (DashboardScreen: Jadwal Hari Ini, Quick Absen, Pengumuman)
    │   ├── ScheduleTab (ScheduleScreen: Tab Jadwal Piket & Tab Jadwal Mengajar)
    │   ├── HistoryTab (HistoryScreen: Log Kehadiran & Statistik Bulanan)
    │   └── ProfileTab (ProfileScreen: Data Diri, Ubah Password, Logout)
    │
    └── Modal / Detail Screens
        ├── CameraAttendanceScreen (Kamera live, preview foto, form log kegiatan / BAP)
        ├── SwapShiftScreen (Form pengajuan & persetujuan tukar jadwal)
        ├── LeaveRequestScreen (Form pengajuan izin/sakit + kamera bukti surat)
        └── AttendanceDetailScreen (Detail foto check-in/out & catatan BAP)
```

---

## 9. Alur Pengguna Utama & Edge Cases

### A. Alur Absen Piket & Mengajar
1. Asisten membuka aplikasi $\rightarrow$ pada **Dashboard**, muncul kartu jadwal aktif hari ini dengan tombol hijau **"Absen Masuk"**.
2. Aplikasi meminta izin kamera (jika belum diberikan) lalu membuka `CameraAttendanceScreen`.
3. Asisten mengambil foto $\rightarrow$ muncul layar pratinjau (*Retake* / *Gunakan Foto*).
4. Foto dikompresi otomatis di perangkat dan dikirim ke endpoint `POST /api/attendances/picket/check-in` (atau `/teaching/check-in`).
5. Server menyimpan foto, mencatat timestamp server, dan mengembalikan status kehadiran.
6. Saat jam pulang/selesai praktikum, tombol berubah menjadi **"Absen Keluar"**. Asisten mengambil foto kedua dan mengisi **Log Kegiatan**, checklist kondisi ruang lab, serta catatan kendala teknis/alat dan saran (keduanya opsional) untuk piket, atau **Berita Acara Praktikum** untuk mengajar, sebelum menekan tombol **Selesai**.

### B. Penanganan Kasus Khusus (Edge Cases)
* **Koneksi Internet Terputus Saat Upload Foto:** Aplikasi menampilkan pesan error yang jelas dan menahan foto sementara di state lokal dengan tombol **"Coba Kirim Ulang"** agar asisten tidak perlu mengulang dari awal.
* **Lupa Melakukan Absen Keluar (*Forgot Check-out*):** Sistem menjalankan *cron job* pada tengah malam (`00:00`) untuk menandai absensi yang tidak memiliki `check_out_time` sebagai `incomplete` agar dapat ditinjau koordinator.
* **Izin Kamera Ditolak Permanen oleh User:** Menampilkan tampilan edukasi dengan tombol pintas menuju pengaturan aplikasi perangkat (`Linking.openSettings()`).

---

## 10. Roadmap Pengembangan (Rekomendasi Fase)

* **Fase 1 (MVP — Minggu 1–2):** Setup proyek React Native + NativeWind, setup backend + database MySQL, fitur Register/Login (JWT), dan tampilan Dashboard + Jadwal Piket/Mengajar.
* **Fase 2 (Core Attendance — Minggu 3–4):** Integrasi kamera langsung, kompresi foto, endpoint upload gambar, fitur Absen Piket (Check-in/out + Log), dan Absen Mengajar (+ Form BAP).
* **Fase 3 (Workflow & Riwayat — Minggu 5):** Halaman Riwayat Kehadiran, Statistik bulanan, fitur Pengajuan Izin/Sakit, dan fitur Tukar Jadwal (*Swap Shift*).
* **Fase 4 (Notifikasi & Testing — Minggu 6):** Integrasi Firebase Cloud Messaging (pengingat jadwal otomatis), pengujian pada perangkat Android & iOS nyata, serta *deployment* backend produksi.