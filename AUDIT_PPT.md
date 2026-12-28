# Audit Kode HRIS Mobile App untuk Presentasi "5 Problem Engineering"

Rujukan utama: *Building Mobile Apps at Scale* — Gergely Orosz.

> **Catatan Metodologi & Batasan**
> - Audit dilakukan dalam mode **baca saja** terhadap kode proyek (tidak ada file kode yang diubah, dihapus, atau di-commit).
> - Informasi sensitif (API key, token, password, URL privat, isi service account JSON, data pribadi) disensor dengan `***`.
> - Status pengujian yang **benar-benar dijalankan** pada sesi ini:
>   - `npx tsc --noEmit` → **berhasil** (exit code `0`, tidak ada error TypeScript).
>   - `npm run lint` (`expo lint`) → **gagal karena sandbox** (`EPERM: mkdir 'C:\Users\rehan\.expo'`), lalu dijalankan ulang langsung dengan `npx eslint src supabase` → exit code `1` (1 error pada `supabase/functions/approve-leave-request/index.ts:1` dan 1 warning pada `src/app/(app)/push.tsx:37`).
>   - `git ls-files` & inspeksi struktur kunci JSON (tanpa mencetak nilai secret) → mengonfirmasi file `service_account` terlacak di Git.
> - Tidak ada pengujian runtime di perangkat fisik/emulator, pengujian beban 100 ribu baris, maupun uji penetrasi langsung ke Supabase produksi dalam sesi ini; semua dampak terkait diberi penanda **perlu diuji** / **PERLU DICEK**.

---

## BAGIAN 1: PROFIL PROYEK

### 1.1 Identitas & Fungsi Aplikasi
- **Nama aplikasi**: `hris-mobile-app` (package Android: `com.rehanamrllh.hrismobileapp`, URL scheme: `hrismobileapp`).
- **Fungsi utama**: Aplikasi Human Resource Information System (HRIS) mobile untuk:
  - Autentikasi (sign in / sign up / sign out).
  - Direktori pegawai terdaftar (khusus role manajerial).
  - Presensi harian (check-in / check-out) dengan lokasi GPS & verifikasi biometrik (Face ID / Fingerprint) serta pengingat absensi lokal.
  - Pengajuan cuti (CRUD untuk pengajuan `Pending` milik sendiri, edit semua pengajuan `Pending` untuk Manager+/divisi IT, persetujuan cuti oleh Manager+).
  - Registrasi push notification (Expo Push Token) dan notifikasi saat pengajuan cuti disetujui.
- **Jenis pengguna / role**:
  - Di `src/lib/authorization.ts`: `employee`, `supervisor`, `manager`, `director`, `admin`.
  - Akses tambahan berbasis divisi: `app_metadata.division = 'it'` (dapat membaca dan mengedit semua pengajuan cuti berstatus `Pending`, tetapi **tidak** dapat menyetujui cuti atau melihat direktori pegawai).

### 1.2 Tech Stack & Versi
Dari `package.json` dan `supabase/functions/approve-leave-request/index.ts`:

| Komponen | Teknologi / Paket | Versi |
|---|---|---|
| Framework mobile | Expo | `~58.1.4` |
| UI Runtime | React / React Native | `19.3.0` / `0.88.2` |
| Navigasi | `expo-router` (typedRoutes aktif, `reactCompiler` aktif) | `~58.1.1` |
| Backend / Auth / DB | `@supabase/supabase-js` (PostgreSQL + RLS + RPC + Edge Function) | `^2.119.2` |
| Secure Storage | `expo-secure-store` (web fallback `localStorage`) | `~58.0.4` |
| Async Storage | `@react-native-async-storage/async-storage` (terpasang, **tidak terpakai**) | `2.2.0` |
| Lokasi & Biometrik | `expo-location` / `expo-local-authentication` | `~58.0.24` / `~58.0.3` |
| Notifikasi | `expo-notifications` / `expo-device` | `~58.1.12` / `~58.0.5` |
| Animasi / Navigasi UI | `react-native-reanimated` / `react-native-gesture-handler` | `4.7.1` / `~3.3.0` |
| Bahasa / Tooling | TypeScript / ESLint / `eslint-config-expo` | `~6.0.3` / `^9.0.0` / `~58.0.4` |
| Edge Function | Deno + `jsr:@supabase/supabase-js@2` | `PERLU DICEK` (tidak ada lockfile Deno) |

### 1.3 Struktur Folder Ringkas (tanpa `node_modules`)
```text
d:\hris
├── app.json, app.config.js, eas.json, tsconfig.json, eslint.config.js
├── android/                       # Native project hasil prebuild (AndroidManifest.xml, gradle)
├── assets/                        # Ikon & gambar
├── scripts/                       # Utilitas admin (bulk-employees.mjs, set-user-role.mjs)
├── src/
│   ├── app/
│   │   ├── _layout.tsx            # Root layout, auth guard, listener push notification
│   │   ├── (auth)/                # sign-in.tsx, sign-up.tsx
│   │   └── (app)/                 # index.tsx (tab utama), leave.tsx, push.tsx, employee/[id].tsx
│   ├── components/                # BiometricVerifyButton, DatePickerField, LocationCard, UI helper
│   ├── context/AuthContext.tsx    # Provider sesi Supabase Auth
│   ├── features/attendance/       # AttendanceScreen.tsx
│   ├── hooks/                     # useBiometricAuth.ts, useDeviceLocation.ts
│   ├── lib/                       # supabase.ts, secureStorage.ts, authorization.ts, *notification*.ts
│   ├── services/                  # attendanceService.ts, attendanceApi.ts, employeeApi.ts, leave*Api.ts
│   └── types/                     # database.ts, externalEmployee.ts
└── supabase/
    ├── functions/approve-leave-request/index.ts
    ├── migrations/001..008_*.sql
    └── seeds/leave_requests_100k.sql
```

### 1.4 Alur Utama
- **Auth**: `AuthProvider` (`src/context/AuthContext.tsx`) memanggil `supabase.auth.getSession()` dan mendengarkan `onAuthStateChange`. Sesi disimpan melalui `secureStorage` (`expo-secure-store` di native, `window.localStorage` di web). `RootNavigator` (`src/app/_layout.tsx`) mengarahkan pengguna tanpa sesi ke `/(auth)/sign-in` dan yang sudah login ke `/(app)`.
- **Data**: Seluruh data bisnis mengalir langsung dari client ke Supabase (PostgREST / RPC `security definer`):
  - Presensi: `attendanceService.ts` membaca/insert/update tabel `attendance_records` (dilindungi RLS berbasis `auth.uid()`).
  - Cuti: `leaveRequestApi.ts` melakukan CRUD pada `leave_requests` dan memanggil RPC `update_pending_leave_request` / `accept_leave_request`.
  - Direktori pegawai: `employeeApi.ts` memanggil RPC `get_registered_employees` (dibatasi `app_metadata.access_role`).
- **Notifikasi**:
  - **Lokal**: `localNotificationService.ts` menjadwalkan pengingat harian check-in/check-out di perangkat melalui `expo-notifications`.
  - **Remote Push**: Saat user login, `RootLayout` memanggil `registerAndSavePushToken()` → RPC `register_expo_push_token` → menyimpan token di `public.expo_push_tokens`. Saat Manager+ menyetujui cuti, Edge Function `approve-leave-request` memanggil `accept_leave_request`, mengambil token pemohon, lalu menembak `https://exp.host/--/api/v2/push/send`.
- **Offline**: **Tidak ada**. Tidak ditemukan caching lokal, antrean mutasi offline, maupun deteksi konektivitas (`NetInfo`).

---

## BAGIAN 2: KANDIDAT TEMUAN

Diurutkan dari tingkat keparahan tertinggi ke terendah.

---

### Temuan 1: Kunci private service account Firebase terlacak di repositori Git
1. **Judul**: Kunci private service account Firebase terlacak di repositori Git
2. **Kategori & bab buku**: Security & Privacy — *Building Mobile Apps at Scale* (bagian Secrets / Security; nomor bab pasti: **PERLU DICEK** karena tidak tersedia salinan TOC buku di repo).
3. **Bukti**: `.gitignore` baris 35–40; hasil `git ls-files` pada `hris-mobile-app-abb01-05ab675b0bd4.json` dan pengecekan struktur JSON (nilai disensor).
4. **Potongan kode asli**:
   - `.gitignore` (baris 35–40):
     ```gitignore
     .env
     .env.*
     !.env.example
     .env*.local
     hris-mobile-app-abb01-firebase-adminsdk-fbsvc-0325ab65eb.json
     hris-mobile-app-abb01-cebb03a4f297.json
     ```
   - Output `git ls-files` & inspeksi kunci JSON (tanpa mencetak secret):
     ```text
     hris-mobile-app-abb01-05ab675b0bd4.json
     type: service_account
     hasPrivateKey: true
     private_key: "***"
     client_email: "***"
     ```
5. **Penjelasan bukti**: `.gitignore` hanya mengabaikan dua file JSON Firebase lama, tetapi melewatkan `hris-mobile-app-abb01-05ab675b0bd4.json` yang ternyata masih terlacak di Git dan berisi `private_key` bertipe `service_account`. Komit `cdd6d7c` sebelumnya menghapus file Firebase admin SDK lain, namun file ini tertinggal.
6. **Dampak nyata & cara memicu**: Siapa pun yang memiliki akses baca ke repositori (atau clone/fork) langsung memperoleh kredensial service account GCP/Firebase. Aplikasi mobile tidak membundel file ini (hanya memakai `google-services.json`), tetapi risiko penyalahgunaan di sisi cloud/FCM/GCP tetap tinggi selama key belum dicabut. Cara memicu: cukup menjalankan `git ls-files` atau membaca file langsung dari repo.
7. **Solusi**: (1) Segera cabut/rotate service account key tersebut di Google Cloud / Firebase Console; (2) hapus file dari Git (`git rm --cached`) dan bersihkan riwayat Git dengan `git filter-repo`/BFG; (3) tambahkan pola umum di `.gitignore` (mis. `*-firebase-adminsdk-*.json`, `hris-mobile-app-abb01-*.json`) dan pasang secret scanning (gitleaks/GitHub Secret Scanning).
8. **Trade-off solusi**: Rotasi key memutus skrip/layanan yang masih memakai key lama sampai diperbarui; pembersihan riwayat Git memerlukan force-push dan koordinasi seluruh tim agar re-clone.
9. **Keparahan & besar pekerjaan**: **Tinggi** | **S** (untuk pencabutan & penghapusan; jika perlu audit IAM/riwayat push publik bisa menjadi **M**).
10. **Keyakinan**: **Terbukti dari kode** (status keaktifan key di GCP/Firebase dan apakah repo bersifat publik: **PERLU DICEK**).

---

### Temuan 2: Validasi presensi dan zona waktu dilakukan di sisi klien
1. **Judul**: Validasi presensi dan zona waktu dilakukan di sisi klien
2. **Kategori & bab buku**: Integritas Data & Security — *Building Mobile Apps at Scale* (bagian Reliable/Secure Client-Server Architecture; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/services/attendanceService.ts` baris 49–56 dan `supabase/migrations/002_hris_attendance_records.sql` baris 27–31 (serta kebijakan `UPDATE` baris 35–40).
4. **Potongan kode asli**:
   - `src/services/attendanceService.ts` (baris 49–56):
     ```ts
       const isLate =
         now.getHours() > 8 || (now.getHours() === 8 && now.getMinutes() > 30);

       const { data, error } = await supabase
         .from("attendance_records")
         .insert({
           user_id: input.userId,
           work_date: now.toISOString().slice(0, 10),
     ```
   - `supabase/migrations/002_hris_attendance_records.sql` (baris 27–31):
     ```sql
     create policy "Users can create their own attendance"
       on public.attendance_records
       for insert
       to authenticated
       with check (user_id = (select auth.uid()));
     ```
5. **Penjelasan bukti**: Klien menghitung `isLate`, `check_in`, dan `work_date` sendiri dari jam perangkat, sementara policy RLS `INSERT` dan `UPDATE` di database hanya memeriksa `user_id = (select auth.uid())` tanpa memvalidasi waktu server, geofencing, maupun mengunci kolom `check_in`/`status`/`work_date` saat `UPDATE`. Selain itu, `now.getHours()` memakai waktu lokal sedangkan `work_date` memakai tanggal UTC (`toISOString().slice(0, 10)`).
6. **Dampak nyata & cara memicu**:
   - *Bug zona waktu (tidak disengaja)*: Di WIB (UTC+7), check-in antara pukul 00:00–06:59 akan tersimpan dengan `work_date` **hari sebelumnya**; hal serupa juga terjadi pada pencarian `activeRecord` di `src/features/attendance/AttendanceScreen.tsx:163`.
   - *Manipulasi data*: Pengguna terautentikasi bisa mengubah jam perangkat atau memanggil REST API Supabase langsung untuk mengirim `status: 'Tepat Waktu'`, waktu lampau, atau koordinat palsu; **catatan perlindungan server**: constraint `unique (user_id, work_date)` dan `check (status in ('Tepat Waktu', 'Terlambat'))` sudah aktif di migrasi `002`, sehingga duplikasi baris pada tanggal UTC yang sama dan status di luar dua nilai itu tetap ditolak database.
7. **Solusi**: Pindahkan pencatatan `check_in`, `check_out`, `work_date` (berbasis timezone bisnis seperti `Asia/Jakarta`), perhitungan `status`, serta validasi geofence ke RPC `security definer` atau Edge Function. Cabut hak `INSERT`/`UPDATE` langsung pada tabel `attendance_records` dari role `authenticated`, atau batasi kolom yang boleh diubah via trigger.
8. **Trade-off solusi**: Memerlukan migrasi database dan penyesuaian klien; geofencing terlalu ketat berisiko menolak pegawai sah saat sinyal GPS kurang akurat di dalam gedung.
9. **Keparahan & besar pekerjaan**: **Tinggi** | **M**.
10. **Keyakinan**: **Terbukti dari kode** (pengeksploitasian via REST API langsung & status migrasi di server produksi: **perlu diuji** / **PERLU DICEK**).

---

### Temuan 3: Pengambilan daftar cuti tanpa pagination dan tanpa virtualisasi list
1. **Judul**: Pengambilan daftar cuti tanpa pagination dan tanpa virtualisasi list
2. **Kategori & bab buku**: Performance & Skalabilitas — *Building Mobile Apps at Scale* (bagian Performance / Large Lists & Data Loading; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/services/leaveRequestApi.ts` baris 42–49 dan `src/app/(app)/leave.tsx` baris 308–315 (serta baris 327 `requests.map`).
4. **Potongan kode asli**:
   - `src/services/leaveRequestApi.ts` (baris 42–49):
     ```ts
     export async function getAllLeaveRequests(): Promise<LeaveRequest[]> {
       await getCurrentUserId();
       const { data, error } = await supabase
         .from("leave_requests")
         .select(LEAVE_REQUEST_COLUMNS)
         .order("created_at", { ascending: false });

       if (error) {
     ```
   - `src/app/(app)/leave.tsx` (baris 327–334):
     ```tsx
                 {requests.map((request) => (
                   <View key={request.id} style={styles.requestCard}>
                     <View style={styles.requestHeading}>
                       <Text style={styles.requestType}>{request.type}</Text>
                       <View
                         style={[
                           styles.statusBadge,
                           request.status === "Pending"
     ```
5. **Penjelasan bukti**: `getAllLeaveRequests()` menarik seluruh baris `leave_requests` tanpa `.range()` atau `.limit()`, lalu `leave.tsx` merender seluruh array dengan `.map()` di dalam `<ScrollView>` (baris 308) alih-alih `<FlatList>`/`FlashList`. Di repositori sendiri bahkan tersedia `supabase/seeds/leave_requests_100k.sql` untuk pengujian 100.000 baris.
6. **Dampak nyata & cara memicu**: Jika limit baris default PostgREST/Supabase (umumnya 1.000 baris — **PERLU DICEK** konfigurasi server) aktif, Manager/IT diam-diam tidak melihat data lama tanpa tombol "muat berikutnya". Jika limit dinaikkan atau dilepas, aplikasi akan menarik ribuan hingga puluhan ribu objek JSON ke memori dan merender seluruh kartu sekaligus hingga UI freeze/OOM pada perangkat Android kelas menengah ke bawah. Cara memicu: jalankan seed `leave_requests_100k.sql` lalu buka tab Pengajuan Cuti.
7. **Solusi**: Terapkan cursor/keyset pagination pada query Supabase (`.order('created_at', { ascending: false }).limit(20)` + filter cursor) dengan indeks `(created_at desc, id desc)`, dan ganti `<ScrollView>` + `.map()` menjadi `<FlatList>` dengan `onEndReached` (serta `getItemLayout` / `FlashList` bila perlu).
8. **Trade-off solusi**: Kompleksitas UI dan state bertambah (loading page berikutnya, deduplikasi saat pull-to-refresh atau saat item baru dibuat).
9. **Keparahan & besar pekerjaan**: **Tinggi** | **M**.
10. **Keyakinan**: **Terbukti dari kode** (angka FPS, konsumsi memori, dan batas max-rows PostgREST produksi: **perlu diuji** / **PERLU DICEK**).

---

### Temuan 4: Tidak ada dukungan offline, caching, atau antrean retry
1. **Judul**: Tidak ada dukungan offline, caching, atau antrean retry
2. **Kategori & bab buku**: Offline & Reliabilitas Jaringan — *Building Mobile Apps at Scale* (bagian Offline Support / Networking; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/services/attendanceService.ts` baris 52–59 dan `src/context/AuthContext.tsx` baris 45–52.
4. **Potongan kode asli**:
   - `src/services/attendanceService.ts` (baris 52–59):
     ```ts
       const { data, error } = await supabase
         .from("attendance_records")
         .insert({
           user_id: input.userId,
           work_date: now.toISOString().slice(0, 10),
           check_in: now.toISOString(),
           check_out: null,
           status: isLate ? "Terlambat" : "Tepat Waktu",
     ```
   - `src/context/AuthContext.tsx` (baris 45–52):
     ```ts
             setLoading(false);
           })
           .catch(() => {
             if (!isMounted) return;
             setSession(null);
             setLoading(false);
           });
     ```
5. **Penjelasan bukti**: Seluruh operasi baca/tulis memanggil Supabase langsung tanpa cache lokal, tanpa deteksi konektivitas, dan tanpa antrean retry (meski `@react-native-async-storage/async-storage` terpasang di `package.json:7`, `git grep` mengonfirmasi tidak dipakai di `src/`). Pada `AuthContext`, kegagalan `getSession()` langsung mengosongkan `session` menjadi `null` tanpa membedakan error jaringan sementara dari sesi yang benar-benar tidak valid.
6. **Dampak nyata & cara memicu**: Pegawai di area parkir/gedung dengan sinyal lemah gagal melakukan check-in/check-out dan harus mengulang proses ambil lokasi GPS serta verifikasi biometrik. Tidak ada tampilan riwayat terakhir saat offline. Cara memicu: aktifkan mode pesawat lalu buka aplikasi atau tekan Submit Check-In.
7. **Solusi**: Minimal, tambahkan cache read-only (mis. TanStack Query + persister AsyncStorage/MMKV) dan deteksi koneksi (`@react-native-community/netinfo`) dengan banner offline yang jelas serta tombol retry. Jika presensi offline menjadi kebutuhan bisnis, gunakan outbox queue dengan *idempotency key* dan penanda "menunggu sinkronisasi" (validasi server tetap diperlukan).
8. **Trade-off solusi**: Outbox queue untuk presensi membuka masalah konflik timestamp, jam perangkat palsu, dan kompleksitas sinkronisasi; cache read-only jauh lebih aman dan hemat usaha.
9. **Keparahan & besar pekerjaan**: **Sedang** (menjadi **Tinggi** jika digunakan pekerja lapangan bersinyal buruk) | **L** (untuk outbox queue penuh; **M** untuk cache read-only + banner offline).
10. **Keyakinan**: **Terbukti dari kode** (perilaku retry internal `supabase-js` saat jaringan putus sesaat: **perlu diuji**).

---

### Temuan 5: Tidak ada automated testing dan pipeline CI/CD
1. **Judul**: Tidak ada automated testing dan pipeline CI/CD
2. **Kategori & bab buku**: Testing & Release/CI — *Building Mobile Apps at Scale* (bagian Automated Testing & CI/CD; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `package.json` baris 45–52 dan hasil pemeriksaan direktori/perintah lint & tsc.
4. **Potongan kode asli**:
   - `package.json` (baris 45–52):
     ```json
       "scripts": {
         "start": "expo start",
         "reset-project": "node ./scripts/reset-project.js",
         "android": "expo run:android",
         "ios": "expo run:ios",
         "web": "expo start --web",
         "lint": "expo lint"
       },
     ```
   - Output `npx eslint src supabase` (dijalankan pada sesi ini):
     ```text
     D:\hris\src\app\(app)\push.tsx
       37:9  warning  'openExpoPushTool' is assigned a value but never used  @typescript-eslint/no-unused-vars

     D:\hris\supabase\functions\approve-leave-request\index.ts
       1:30  error  Unable to resolve path to module 'jsr:@supabase/supabase-js@2'  import/no-unresolved

     ✖ 2 problems (1 error, 1 warning)
     ```
5. **Penjelasan bukti**: Tidak ada script `test`, framework test, file `*.test.*`, folder `__tests__`, maupun workflow `.github/workflows`. Hasil eksekusi `npx eslint src supabase` bahkan gagal dengan exit code `1` karena konfigurasi ESLint belum mengecualikan Edge Function Deno (`supabase/functions`).
6. **Dampak nyata & cara memicu**: Bug logika (seperti mismatch UTC vs waktu lokal pada presensi), perubahan RLS/autorisasi, atau file rahasia yang tidak sengaja ter-commit tidak terdeteksi sebelum digabung ke branch utama atau di-build via EAS. Cara memicu: jalankan `npx eslint src supabase` atau periksa ketiadaan folder `.github` dan `*.test.*`.
7. **Solusi**: Tambahkan Jest (`jest-expo`) + React Native Testing Library untuk unit test logika kritis (`authorization.ts`, validasi tanggal, `attendanceService.ts`), perbaiki `eslint.config.js` agar mengecualikan `supabase/functions`, dan buat GitHub Actions CI yang menjalankan `tsc --noEmit`, `eslint`, unit test, serta secret scanning pada setiap PR.
8. **Trade-off solusi**: Menambah waktu setup awal dan durasi pipeline PR, tetapi menghemat biaya regresi manual dan mencegah kebocoran secret terulang.
9. **Keparahan & besar pekerjaan**: **Sedang** | **M**.
10. **Keyakinan**: **Terbukti dari kode & dijalankan** (`npx tsc --noEmit` lulus; `npx eslint src supabase` exit code `1`).

---

### Temuan 6: Tidak ada crash reporting, observability, atau ErrorBoundary
1. **Judul**: Tidak ada crash reporting, observability, atau ErrorBoundary
2. **Kategori & bab buku**: Monitoring & Error Handling — *Building Mobile Apps at Scale* (bagian Logging, Monitoring & Crash Reporting; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/app/_layout.tsx` baris 63–68 dan `src/hooks/useBiometricAuth.ts` baris 53–56.
4. **Potongan kode asli**:
   - `src/app/_layout.tsx` (baris 63–68):
     ```ts
         let isActive = true;
         void registerAndSavePushToken().catch((error: unknown) => {
           if (isActive) {
             console.error("Gagal mendaftarkan push notification:", error);
           }
         });
     ```
   - `src/hooks/useBiometricAuth.ts` (baris 53–56):
     ```ts
           } catch {
             if (isMounted) {
               setErrorMessage('Status biometrik tidak dapat diperiksa. Coba lagi.');
             }
           } finally {
     ```
5. **Penjelasan bukti**: Kegagalan registrasi push hanya dicatat ke `console.error`, dan blok `catch` di `useBiometricAuth.ts` (serta `useDeviceLocation.ts:124-130`) membuang detail error asli tanpa telemetry. Pencarian `git grep` tidak menemukan integrasi Sentry, Crashlytics, maupun komponen `ErrorBoundary`.
6. **Dampak nyata & cara memicu**: Error runtime atau crash native pada perangkat pengguna produksi tidak pernah sampai ke tim developer; tim hanya tahu jika pengguna mengeluh manual. Cara memicu: error JavaScript tak tertangkap pada tree komponen atau kegagalan registrasi push token di perangkat fisik.
7. **Solusi**: Integrasikan crash reporting (mis. `@sentry/react-native` yang kompatibel dengan Expo), ekspor `ErrorBoundary` dari Expo Router di `src/app/_layout.tsx`, dan catat error terstruktur (tanpa mengirim PII/token/koordinat mentah) pada alur kritis: auth, presensi, cuti, dan push notification.
8. **Trade-off solusi**: Menambah ukuran bundle, konfigurasi upload source map saat EAS build, dan potensi biaya/kuota layanan monitoring serta pertimbangan privasi data.
9. **Keparahan & besar pekerjaan**: **Sedang** | **M**.
10. **Keyakinan**: **Terbukti dari kode**.

---

### Temuan 7: Otorisasi UI membaca `user_metadata.role` yang dapat diisi saat daftar
1. **Judul**: Otorisasi UI membaca `user_metadata.role` yang dapat diisi saat daftar
2. **Kategori & bab buku**: Security & State Management — *Building Mobile Apps at Scale* (bagian Security / Client vs Server Trust; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/lib/authorization.ts` baris 23–30 dan `src/app/(app)/index.tsx` baris 64–67.
4. **Potongan kode asli**:
   - `src/lib/authorization.ts` (baris 23–30):
     ```ts
       const profileRole =
         typeof metadata?.role === "string" ? metadata.role.trim().toLowerCase() : "";

       let profileAccessRole: AccessRole = "employee";
       if (/(admin|administrator)/.test(profileRole)) profileAccessRole = "admin";
       else if (/(director|executive director)/.test(profileRole))
         profileAccessRole = "director";
       else if (/(manager|manajer)/.test(profileRole))
     ```
   - `src/app/(app)/index.tsx` (baris 64–67):
     ```ts
       const router = useRouter();
       const { user, signOut } = useAuth();
       const accessRole = getAccessRole(user?.user_metadata);
       const canAccessDirectory = canAccessEmployeeDirectory(accessRole);
     ```
5. **Penjelasan bukti**: Layar utama (`index.tsx:66`) dan detail pegawai (`employee/[id].tsx:14`) memakai `getAccessRole(user?.user_metadata)`, yang menaikkan level akses UI dari teks bebas `role` yang diisi sendiri pengguna pada form sign-up (`src/app/(auth)/sign-up.tsx:50`).
6. **Dampak nyata & cara memicu**: **Catatan perlindungan sisi server (penting agar tidak dibesar-besarkan!)**: Kebijakan RLS dan RPC `security definer` di Supabase (`004_hris_leave_request_approval.sql:8`, `008_registered_employees_directory.sql:21`) **sudah benar** memeriksa `auth.jwt() -> 'app_metadata' ->> 'access_role'`, bukan `user_metadata`. Artinya, pengguna yang mengetik `"Admin"` saat daftar **tidak** dapat membocorkan data pegawai lain atau menyetujui cuti — tetapi mereka akan melihat tab **Direktori** terbuka lalu langsung menampilkan error akses ditolak. Cara memicu: daftar akun baru dengan jabatan `"Admin"` lalu login.
7. **Solusi**: Ganti seluruh pemanggilan `getAccessRole(user?.user_metadata)` di `index.tsx` dan `employee/[id].tsx` menjadi `getTrustedAccessRole(user?.app_metadata)` agar konsisten dengan `leave.tsx:55` dan server RLS.
8. **Trade-off solusi**: Akun lama yang belum diberi `app_metadata.access_role` oleh admin tidak lagi melihat tab Direktori sampai role resminya diatur (via `scripts/set-user-role.mjs`).
9. **Keparahan & besar pekerjaan**: **Sedang** (dampak keamanan rendah karena ditahan RLS, tetapi pengalaman pengguna & arsitektur otorisasi inkonsisten) | **S**.
10. **Keyakinan**: **Terbukti dari kode** (pengecekan apakah migrasi `004`–`008` sudah diterapkan di database produksi: **PERLU DICEK**).

---

### Temuan 8: Push notification tanpa cleanup token basi dan navigasi foreground agresif
1. **Judul**: Push notification tanpa cleanup token basi dan navigasi foreground agresif
2. **Kategori & bab buku**: Push Notification & Navigasi — *Building Mobile Apps at Scale* (bagian Push Notifications; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `supabase/functions/approve-leave-request/index.ts` baris 153–160 dan `src/app/_layout.tsx` baris 95–102.
4. **Potongan kode asli**:
   - `supabase/functions/approve-leave-request/index.ts` (baris 153–160):
     ```ts
         const pushResponse = await fetch("https://exp.host/--/api/v2/push/send", {
           method: "POST",
           headers: {
             Accept: "application/json",
             "Accept-Encoding": "gzip, deflate",
             "Content-Type": "application/json",
           },
           body: JSON.stringify(
     ```
   - `src/app/_layout.tsx` (baris 95–102):
     ```ts
         const receivedSubscription = Notifications.addNotificationReceivedListener(
           (notification) => {
             navigateToNotification(
               notification.request.identifier,
               notification.request.content.data,
             );
           },
         );
     ```
5. **Penjelasan bukti**: Edge Function memanggil Expo Push API tanpa `AbortSignal.timeout`, tanpa membaca/memproses *push receipts*, dan tanpa menghapus token yang gagal dengan status `DeviceNotRegistered` dari tabel `expo_push_tokens`. Di sisi klien, `addNotificationReceivedListener` langsung memanggil `navigateToNotification` saat notifikasi masuk ketika aplikasi sedang terbuka (*foreground*), padahal seharusnya navigasi hanya terjadi saat pengguna mengetuk notifikasi (`addNotificationResponseReceivedListener`).
6. **Dampak nyata & cara memicu**: Tabel token terus menumpuk token mati dari perangkat yang sudah uninstall, kegagalan pengiriman pasca-tiket tidak terdeteksi, dan pengguna yang sedang mengisi form presensi/cuti bisa tiba-tiba terlempar ke `/(app)/leave` saat notifikasi masuk di foreground. Selain itu, Edge Function tidak menangani `OPTIONS` CORS (berpotensi gagal bila dipanggil dari web — **PERLU DICEK**).
7. **Solusi**: Hapus panggilan navigasi dari `addNotificationReceivedListener` (cukup tampilkan banner via notification handler, navigasi hanya di `responseSubscription`). Pada Edge Function, tambahkan timeout pada `fetch`, inspeksi error ticket `DeviceNotRegistered` untuk menghapus token basi, dan jadwalkan pengecekan Expo push receipts bila volume membesar.
8. **Trade-off solusi**: Pengecekan receipts membutuhkan tabel/queue status tiket dan cron job terpisah, menambah sedikit kompleksitas backend.
9. **Keparahan & besar pekerjaan**: **Sedang** | **M**.
10. **Keyakinan**: **Terbukti dari kode** (perilaku perpindahan layar foreground di perangkat nyata: **perlu diuji**).

---

### Temuan 9: Penyimpanan sesi tanpa chunking dan fallback `localStorage` di web
1. **Judul**: Penyimpanan sesi tanpa chunking dan fallback `localStorage` di web
2. **Kategori & bab buku**: Security & Privacy / Storage — *Building Mobile Apps at Scale* (bagian Security & Cross-Platform Storage; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/lib/secureStorage.ts` baris 6–13 dan `src/lib/supabase.ts` baris 14–21.
4. **Potongan kode asli**:
   - `src/lib/secureStorage.ts` (baris 6–13):
     ```ts
         if (Platform.OS === "web") {
           if (typeof window === "undefined") {
             return null;
           }

           return window.localStorage.getItem(key);
         }
     ```
   - `src/lib/supabase.ts` (baris 14–21):
     ```ts
     export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
       auth: {
         storage: secureStorage,
         persistSession: true,
         autoRefreshToken: true,
         detectSessionInUrl: false,
       },
     });
     ```
5. **Penjelasan bukti**: `secureStorage` menggunakan `window.localStorage` pada web dan meneruskan string sesi Supabase langsung ke `SecureStore.setItemAsync` di native (`secureStorage.ts:26`) tanpa chunking/enkripsi tambahan. Pada `android/app/src/main/AndroidManifest.xml:18` juga masih terpasang `android:allowBackup="true"`.
6. **Dampak nyata & cara memicu**: Di web, token sesi di `localStorage` dapat dibaca oleh skrip pihak ketiga jika terjadi XSS. Di native, objek sesi Supabase (berisi access token, refresh token, dan `user_metadata`) berpotensi melebihi batas praktis ~2048 byte `expo-secure-store` pada sebagian versi Android/iOS sehingga penyimpanan sesi gagal atau memunculkan peringatan.
7. **Solusi**: Gunakan chunked `SecureStore` (atau enkripsi kunci di `SecureStore` + ciphertext di `AsyncStorage`, pola resmi Supabase + Expo) untuk native, dan evaluasi `HttpOnly` cookie / `sessionStorage` + CSP bila target web diaktifkan di produksi. Matikan `android:allowBackup="false"` bila tidak diperlukan backup data aplikasi.
8. **Trade-off solusi**: Chunking menambah kompleksitas read/write/delete agar tidak ada chunk yatim saat sesi diperbarui atau dihapus.
9. **Keparahan & besar pekerjaan**: **Sedang** | **S**.
10. **Keyakinan**: **Perlu diuji** (ketiadaan chunking dan keberadaan `localStorage` terbukti dari kode, namun gagal/tidaknya `SecureStore` bergantung pada ukuran aktual JWT/metadata pengguna).

---

### Temuan 10: Duplikasi service, dead code, dan sisa endpoint `dummyjson.com`
1. **Judul**: Duplikasi service, dead code, dan sisa endpoint `dummyjson.com`
2. **Kategori & bab buku**: Maintainability & Kebersihan Kode — *Building Mobile Apps at Scale* (bagian Codebase Scaling / Tech Debt; nomor bab pasti: **PERLU DICEK**).
3. **Bukti**: `src/services/employeeApi.ts` baris 11–18 dan `src/services/attendanceApi.ts` baris 29–36 (plus peringatan ESLint di `src/app/(app)/push.tsx:37`).
4. **Potongan kode asli**:
   - `src/services/employeeApi.ts` (baris 11–18):
     ```ts
     const EMPLOYEE_API_URL = "https://dummyjson.com/users";

     export async function getRegisteredEmployees(): Promise<RegisteredEmployee[]> {
       const { data, error } = await supabase.rpc("get_registered_employees");

       if (error) {
         throw new Error(`Gagal memuat pegawai terdaftar: ${error.message}`);
       }
     ```
   - `src/services/attendanceApi.ts` (baris 29–36):
     ```ts
     export async function clockIn(status: "Tepat Waktu" | "Terlambat") {
       const userId = await getCurrentUserId();
       const now = new Date();
       const workDate = now.toISOString().slice(0, 10);
       const checkIn = now.toISOString();

       const { data: existing } = await supabase
         .from("attendance_records")
     ```
5. **Penjelasan bukti**: Terdapat dua service presensi yang tumpang tindih (`attendanceApi.ts` yang sudah tidak terpakai dan `attendanceService.ts` yang aktif), serta fungsi/URL dummy `https://dummyjson.com/users` yang masih tersisa di `employeeApi.ts`. Selain itu, `src/app/(app)/push.tsx:37` memiliki fungsi `openExpoPushTool` yang tidak dipakai (terdeteksi ESLint), `supabase/functions/approve-leave-request/index.ts:93` mengembalikan `details: requestError.message` mentah pada respons HTTP 500, dan `src/app/(app)/index.tsx` sudah mencapai 1.189 baris.
6. **Dampak nyata & cara memicu**: Meningkatkan risiko developer baru mengedit file yang salah (`attendanceApi.ts` alih-alih `attendanceService.ts`), menambah kebingungan audit keamanan (tampak seperti memanggil API eksternal `dummyjson.com`), dan menyulitkan review/refactoring.
7. **Solusi**: Hapus `attendanceApi.ts`, hapus konstanta/fungsi `dummyjson.com` dan `openExpoPushTool`, sembunyikan pesan error DB mentah dari respons HTTP 500 (cukup log di server), dan pecah `src/app/(app)/index.tsx` menjadi komponen tab terpisah.
8. **Trade-off solusi**: Memerlukan pembaruan impor dan pengecekan ulang menyeluruh agar tidak menghapus kode yang direferensikan di branch lain.
9. **Keparahan & besar pekerjaan**: **Rendah** | **S**.
10. **Keyakinan**: **Terbukti dari kode** (dikonfirmasi `git grep` & ESLint).

---

## BAGIAN 3: REKOMENDASI

### 3.1 Lima Temuan Terbaik untuk Dipresentasikan (Kategori Beragam)
Kelima temuan berikut dipilih karena **dampaknya nyata, buktinya kuat dari kode, mudah dipahami audiens teknis maupun non-teknis, serta mewakili 5 kategori engineering yang berbeda** (Security/Secrets, Integritas Data, Performance/Skalabilitas, Offline/Reliabilitas, dan Testing/CI/Observability):

| # | Temuan | Kategori | Alasan Kuat untuk Presentasi |
|---|---|---|---|
| 1 | **Temuan 1**: Kunci private service account Firebase terlacak di Git | Security & Secrets | Sangat dramatis dan relevan nyata: `.gitignore` sudah diperbaiki dua kali, tapi satu file `service_account` tetap terlewat. Pelajaran klasik *defense in depth* (secret scanning). |
| 2 | **Temuan 2**: Validasi presensi & zona waktu di sisi klien | Integritas Data (Client-Server Trust) | Menampilkan dua pelajaran sekaligus: *never trust the client* (clock/status/GPS) dan bug nyata timezone UTC vs WIB (`00:00–06:59`). Plus menunjukkan cara audit adil (RLS `unique` & `check` sudah menahan sebagian risiko). |
| 3 | **Temuan 3**: Daftar cuti tanpa pagination & tanpa virtualisasi list | Performance & Skalabilitas | Ada bukti langsung di repo (`leave_requests_100k.sql`) bahwa tim memang memikirkan skala 100k baris, sehingga sangat pas untuk membahas *pagination + FlatList/FlashList* sesuai *Building Mobile Apps at Scale*. |
| 4 | **Temuan 4**: Tidak ada dukungan offline, caching, atau retry | Offline & Reliabilitas | Sangat khas aplikasi mobile (beda dari web): pengguna HRIS sering presensi di basement/parkiran bersinyal buruk. Menyoroti pula `@react-native-async-storage/async-storage` yang sudah terpasang tapi belum dimanfaatkan. |
| 5 | **Temuan 5**: Tidak ada automated testing & pipeline CI/CD | Engineering Quality / CI | Menjadi *root cause* sistemik mengapa Temuan 1, bug UTC/WIB, dan error ESLint lolos tanpa terdeteksi otomatis. Mudah ditutup dengan rekomendasi praktis (*quick win*). |

*(Opsional jika ingin menyisipkan nuansa keamanan yang tidak berlebihan pada sesi Q&A: **Temuan 7** adalah contoh bagus bahwa audit kode harus selalu memeriksa RLS server — client UI bisa tertipu `user_metadata.role`, tetapi RLS `app_metadata` menahan eskalasi hak akses.)*

### 3.2 Urutan Perbaikan 1–5 dan Alasannya
1. **Temuan 1 — Cabut key & bersihkan Git (Prioritas 1, Usaha S)**: Risiko kebocoran kredensial cloud adalah yang paling mendesak dan tidak bisa menunggu fitur lain. Perbaikan cepat, dampak pengurangan risiko paling besar.
2. **Temuan 5 — Pasang CI + ESLint + Secret Scanning (Prioritas 2, Usaha M)**: Sebelum merombak logika inti, pasang jaring pengaman otomatis (secret scan, `tsc`, `eslint` yang sudah diperbaiki, dan unit test dasar) agar perubahan berikutnya tidak menimbulkan regresi atau kebocoran baru.
3. **Temuan 2 — Pindahkan logika presensi & timezone ke server RPC (Prioritas 3, Usaha M)**: Menutup bug harian UTC vs WIB sekaligus mencegah manipulasi jam/status/koordinat di sumber kebenaran (*single source of truth*). Sekalian bereskan Temuan 7 (1 baris ganti ke `getTrustedAccessRole`) saat menyentuh area auth/otorisasi.
4. **Temuan 3 — Pagination + `<FlatList>` pada Pengajuan Cuti (Prioritas 4, Usaha M)**: Menghilangkan risiko *silent truncation* akibat batas max-rows PostgREST dan mencegah crash/lag saat data cuti membesar.
5. **Temuan 4 — Caching read-only, deteksi offline, & UX retry (Prioritas 5, Usaha M–L)**: Memerlukan desain UX dan penanganan konflik/idempotency yang lebih matang, sehingga paling tepat dikerjakan setelah keamanan, CI, kontrak server presensi, dan pagination stabil.
