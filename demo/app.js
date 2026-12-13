(() => {
  const page = document.getElementById("page-content");
  const breadcrumb = document.querySelector(".breadcrumb strong");
  const toastRegion = document.getElementById("toast-region");
  const initialDashboard = page.innerHTML;

  const routes = {
    dashboard: "Dashboard",
    jadwal: "Jadwal Saya",
    riwayat: "Riwayat Absensi",
    pengumuman: "Pengumuman",
    "tukar-jadwal": "Tukar Jadwal",
    admin: "Panel Koordinator",
    profil: "Profil Saya",
    izin: "Pengajuan Izin",
    absensi: "Absensi",
    login: "Masuk",
    register: "Buat Akun",
    forgot: "Reset Password"
  };

  const state = {
    scheduleTab: "piket",
    selectedDay: "Senin",
    historyType: "semua",
    historyMonth: "Februari",
    historyYear: "2025",
    adminTab: "akun",
    captureMode: "checkin",
    activeSchedule: "shift-pagi",
    activeTitle: "Piket Laboratorium",
    prefillSchedule: "",
    cameraStream: null,
    photoData: "",
    checkIns: { "shift-pagi": "Sudah masuk" },
    swaps: [],
    leaves: [],
    pendingAccounts: [
      { name: "Rizky Kurniawan", nim: "2310512071", division: "Jaringan", submitted: "23 Feb 2025" },
      { name: "Nabila Putri", nim: "2310512084", division: "Multimedia", submitted: "22 Feb 2025" }
    ],
    pendingSwaps: [
      { name: "Dina Safitri", schedule: "Piket Lab · Shift Pagi", date: "26 Feb 2025", substitute: "Fajar Aji" },
      { name: "Raka Pratama", schedule: "Praktikum Basis Data · Kelas A", date: "27 Feb 2025", substitute: "Aditya Nugraha" }
    ],
    pendingLeaves: [
      { name: "Fajar Aji", type: "Izin Akademik", schedule: "Piket Lab · Shift Siang", date: "25 Feb 2025" }
    ],
    adminSchedules: [],
    toastTimer: null
  };

  const sampleActivities = [
    { type: "Piket", title: "Piket Laboratorium", detail: "Lab Jaringan Komputer", date: "21 Feb 2025", in: "07:58", out: "12:04", status: "Tepat waktu", tone: "on-time" },
    { type: "Mengajar", title: "Praktikum Pemrograman Web", detail: "Kelas B · Lab Multimedia", date: "20 Feb 2025", in: "13:06", out: "15:32", status: "Terlambat", tone: "late" },
    { type: "Piket", title: "Piket Laboratorium", detail: "Lab Jaringan Komputer", date: "19 Feb 2025", in: "08:00", out: "12:01", status: "Tepat waktu", tone: "on-time" },
    { type: "Mengajar", title: "Praktikum Basis Data", detail: "Kelas A · Lab Pemrograman 2", date: "17 Feb 2025", in: "12:54", out: "15:33", status: "Tepat waktu", tone: "on-time" },
    { type: "Piket", title: "Piket Laboratorium", detail: "Lab Jaringan Komputer", date: "14 Feb 2025", in: "08:17", out: "12:00", status: "Terlambat", tone: "late" }
  ];

  const announcements = [
    { tag: "PENTING", date: "23 Feb 2025", title: "Rapat Evaluasi Asisten Laboratorium", body: "Seluruh asisten diharapkan hadir pada rapat evaluasi tengah semester. Agenda meliputi evaluasi layanan laboratorium, pembagian jadwal, dan pembahasan kebutuhan perangkat.", author: "Dr. Maya Kusuma", role: "Koordinator Lab", color: "coral" },
    { tag: "INFORMASI", date: "22 Feb 2025", title: "Pemeliharaan Lab Multimedia", body: "Pemeliharaan perangkat Lab Multimedia akan dilakukan pada Selasa, 25 Februari pukul 09.00–12.00. Mohon pindahkan barang pribadi sebelum kegiatan dimulai.", author: "Dr. Maya Kusuma", role: "Koordinator Lab", color: "blue" },
    { tag: "JADWAL", date: "20 Feb 2025", title: "Pengumpulan BAP Bulanan", body: "Pastikan Berita Acara Praktikum untuk seluruh sesi bulan ini sudah dilengkapi sebelum tanggal 28 Februari.", author: "Admin Lab", role: "Administrasi", color: "purple" }
  ];

  const scheduleData = {
    piket: [
      { day: "Senin", date: "24", shift: "Shift Pagi", time: "08:00 – 12:00", title: "Piket Laboratorium", room: "Lab Jaringan Komputer", people: "Aditya Nugraha, Raka Pratama", status: "Berlangsung", tone: "in-progress", id: "shift-pagi" },
      { day: "Senin", date: "24", shift: "Shift Siang", time: "12:00 – 16:00", title: "Piket Laboratorium", room: "Lab Jaringan Komputer", people: "Dina Safitri, Fajar Aji", status: "Akan datang", tone: "upcoming-pill", id: "shift-siang" },
      { day: "Rabu", date: "26", shift: "Shift Pagi", time: "08:00 – 12:00", title: "Piket Laboratorium", room: "Lab Jaringan Komputer", people: "Aditya Nugraha, Nabila Putri", status: "Terjadwal", tone: "upcoming-pill", id: "shift-rabu" },
      { day: "Jumat", date: "28", shift: "Shift Siang", time: "12:00 – 16:00", title: "Piket Laboratorium", room: "Lab Jaringan Komputer", people: "Aditya Nugraha, Raka Pratama", status: "Terjadwal", tone: "upcoming-pill", id: "shift-jumat" }
    ],
    mengajar: [
      { day: "Senin", date: "24", shift: "Kelas A", time: "13:00 – 15:30", title: "Praktikum Basis Data", room: "Lab Pemrograman 2", lecturer: "Dr. Maya Kusuma, S.Kom., M.Kom.", people: "Aditya Nugraha, Dina Safitri, Fajar Aji", status: "Akan datang", tone: "upcoming-pill", id: "kelas-basis-data" },
      { day: "Selasa", date: "25", shift: "Kelas B", time: "09:00 – 11:30", title: "Praktikum Pemrograman Web", room: "Lab Multimedia", lecturer: "Rizky Hidayat, M.T.", people: "Aditya Nugraha, Raka Pratama", status: "Terjadwal", tone: "upcoming-pill", id: "kelas-web" },
      { day: "Kamis", date: "27", shift: "Kelas A", time: "13:00 – 15:30", title: "Praktikum Basis Data", room: "Lab Pemrograman 2", lecturer: "Dr. Maya Kusuma, S.Kom., M.Kom.", people: "Aditya Nugraha, Dina Safitri", status: "Terjadwal", tone: "upcoming-pill", id: "kelas-basis-data-2" }
    ]
  };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function icon(name) {
    const paths = {
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      camera: '<path d="M14 5h-4l-2 2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2-2Z"/><circle cx="12" cy="13" r="3"/>',
      book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      swap: '<path d="m17 3 4 4-4 4M3 7h18M7 21l-4-4 4-4m14 4H3"/>',
      file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
      close: '<path d="m18 6-12 12M6 6l12 12"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.file}</svg>`;
  }

  function pageHeader(eyebrow, title, description, actions = "") {
    return `<section class="view-heading">
      <div><p class="eyebrow">${escapeHtml(eyebrow)} <span class="eyebrow-line"></span></p>
      <h1>${title}</h1><p class="welcome-description">${description}</p></div>
      ${actions ? `<div class="view-actions">${actions}</div>` : ""}
    </section>`;
  }

  function panelHeading(title, subtitle = "", action = "") {
    return `<div class="panel-heading view-panel-heading"><div><div class="heading-with-icon"><span class="heading-icon">${icon("calendar")}</span><h2>${title}</h2></div>${subtitle ? `<p class="panel-subtitle">${subtitle}</p>` : ""}</div>${action}</div>`;
  }

  function statCard(label, value, unit, symbol, color, note) {
    return `<article class="stat-card"><div class="stat-top"><span class="stat-icon ${color}">${icon(symbol)}</span><span class="stat-trend positive">${escapeHtml(note)}</span></div><p class="stat-label">${label}</p><div class="stat-value">${value} <span>${unit}</span></div></article>`;
  }

  function statusPill(label, tone) {
    return `<span class="status-pill ${tone}"><span></span>${escapeHtml(label)}</span>`;
  }

  function renderScheduleCards() {
    const data = scheduleData[state.scheduleTab].filter((item) => item.day === state.selectedDay);
    if (!data.length) return `<div class="empty-state"><span class="empty-icon">${icon("calendar")}</span><strong>Belum ada jadwal ${state.scheduleTab === "piket" ? "piket" : "mengajar"} hari ${escapeHtml(state.selectedDay)}</strong><p>Pilih hari lain untuk melihat jadwal yang tersedia.</p></div>`;
    return data.map((item) => `<article class="full-schedule-card">
      <div class="schedule-date-badge"><strong>${item.date}</strong><span>${item.day.slice(0, 3)}</span></div>
      <div class="full-schedule-info"><div class="schedule-title-row"><h3>${escapeHtml(item.title)}</h3>${statusPill(item.status, item.tone)}</div>
        <div class="schedule-facts"><span>${icon("clock")}${escapeHtml(item.time)}</span><span>${icon("pin")}${escapeHtml(item.room)}</span><span>${icon("book")}${escapeHtml(item.shift)}</span></div>
        ${item.lecturer ? `<p class="schedule-extra"><strong>Dosen:</strong> ${escapeHtml(item.lecturer)}</p>` : ""}
        <p class="schedule-extra"><strong>Tim asisten:</strong> ${escapeHtml(item.people)}</p>
      </div>
      <div class="full-schedule-actions"><button class="outline-button small-button" type="button" data-action="swap-schedule" data-schedule="${escapeHtml(item.id)}">Ajukan tukar</button><button class="primary-button small-button" type="button" data-action="attendance" data-schedule="${escapeHtml(item.id)}" data-title="${escapeHtml(item.title)}" ${state.checkIns[item.id] === "Selesai" ? "disabled" : ""}>${state.checkIns[item.id] === "Sudah masuk" ? "Absen keluar" : state.checkIns[item.id] === "Selesai" ? "Selesai" : "Absensi"}</button></div>
    </article>`).join("");
  }

  function renderSchedule() {
    const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
    return `${pageHeader("PERENCANAAN AKTIVITAS", "Jadwal Saya", "Lihat jadwal piket dan pendampingan praktikum dalam satu tempat.", '<button class="outline-button" type="button" data-action="leave"><span>＋</span> Ajukan izin</button>')}
      <section class="panel schedule-view-panel">
        <div class="schedule-view-top"><div class="segmented-control" role="tablist" aria-label="Jenis jadwal">
          <button type="button" role="tab" class="${state.scheduleTab === "piket" ? "selected" : ""}" data-action="schedule-tab" data-tab="piket">Jadwal Piket</button>
          <button type="button" role="tab" class="${state.scheduleTab === "mengajar" ? "selected" : ""}" data-action="schedule-tab" data-tab="mengajar">Jadwal Mengajar</button>
        </div><span class="semester-label">Semester Genap 2024/2025 <span class="semester-dot"></span></span></div>
        <div class="week-strip">${days.map((day, index) => `<button type="button" class="day-option ${state.selectedDay === day ? "selected" : ""}" data-action="select-day" data-day="${day}"><span>${day}</span><strong>${24 + index}</strong><small>${index === 0 ? "Hari ini" : "Feb"}</small></button>`).join("")}</div>
        <div class="schedule-view-list">${renderScheduleCards()}</div>
        <div class="schedule-note schedule-view-note"><span class="note-icon">i</span><span>Jadwal dapat berubah. Pengingat dikirim 30 menit sebelum aktivitas dimulai.</span></div>
      </section>
      <section class="panel schedule-legend"><strong>Informasi jadwal</strong><span class="legend-item"><i class="legend-dot green"></i> Berlangsung</span><span class="legend-item"><i class="legend-dot grey"></i> Terjadwal</span><span class="legend-item"><i class="legend-dot amber-dot"></i> Menunggu konfirmasi</span></section>`;
  }

  function historyRows(list) {
    return list.map((item) => `<tr>
      <td><span class="activity-type-icon ${item.type === "Piket" ? "picket-type" : "teaching-type"}">${item.type === "Piket" ? "P" : "M"}</span><span class="table-title">${escapeHtml(item.title)}<small>${escapeHtml(item.detail)}</small></span></td>
      <td>${escapeHtml(item.date)}</td><td>${escapeHtml(item.in)}</td><td>${escapeHtml(item.out)}</td>
      <td><span class="table-status ${item.tone}"><span></span>${escapeHtml(item.status)}</span></td>
      <td><button class="row-arrow detail-button" type="button" data-action="activity-detail" data-index="${sampleActivities.indexOf(item)}" aria-label="Lihat detail">→</button></td>
    </tr>`).join("");
  }

  function renderHistory() {
    const filtered = sampleActivities.filter((item) => {
      const monthMatches = item.date.startsWith(state.historyMonth.slice(0, 3));
      const yearMatches = item.date.endsWith(state.historyYear);
      const typeMatches = state.historyType === "semua" || item.type.toLowerCase() === state.historyType;
      return monthMatches && yearMatches && typeMatches;
    });
    return `${pageHeader("REKAP KEHADIRAN", "Riwayat Absensi", "Pantau kehadiran, ketepatan waktu, dan aktivitas laboratoriummu.", '<button class="outline-button" type="button" data-action="export-history">⇩ <span>Unduh rekap</span></button>')}
      <section class="stats-grid history-stats">
        ${statCard("Total Jam Piket", "24", "jam", "clock", "mint", "Februari 2025")}
        ${statCard("Sesi Mengajar", "8", "sesi", "book", "lavender", "Februari 2025")}
        ${statCard("Keterlambatan", "1", "kali", "clock", "amber", "Bulan ini")}
        ${statCard("Kehadiran", "96", "%", "check", "blue", "Sangat baik")}
      </section>
      <section class="panel history-panel">
        <div class="history-toolbar"><div><h2>Log Kehadiran</h2><p class="panel-subtitle no-indent">Catatan absensi piket dan mengajar</p></div>
          <div class="filter-group"><label><span>Bulan</span><select id="history-month"><option ${state.historyMonth === "Februari" ? "selected" : ""}>Februari</option><option ${state.historyMonth === "Januari" ? "selected" : ""}>Januari</option><option ${state.historyMonth === "Desember" ? "selected" : ""}>Desember</option></select></label>
          <label><span>Tahun</span><select id="history-year"><option ${state.historyYear === "2025" ? "selected" : ""}>2025</option><option ${state.historyYear === "2024" ? "selected" : ""}>2024</option></select></label>
          <label><span>Aktivitas</span><select id="history-type"><option value="semua" ${state.historyType === "semua" ? "selected" : ""}>Semua aktivitas</option><option value="piket" ${state.historyType === "piket" ? "selected" : ""}>Piket</option><option value="mengajar" ${state.historyType === "mengajar" ? "selected" : ""}>Mengajar</option></select></label></div>
        </div>
        <div class="table-wrap history-table"><table><thead><tr><th>AKTIVITAS</th><th>TANGGAL</th><th>JAM MASUK</th><th>JAM KELUAR</th><th>STATUS</th><th></th></tr></thead><tbody>${historyRows(filtered)}</tbody></table>
        ${filtered.length ? "" : '<div class="empty-state compact-empty">Tidak ada aktivitas pada filter ini.</div>'}</div>
        <div class="table-footer"><span>Menampilkan ${filtered.length} aktivitas contoh</span><span>Data demo — terhubung ke server belum tersedia</span></div>
      </section>`;
  }

  function renderAnnouncements() {
    return `${pageHeader("INFORMASI LABORATORIUM", "Pengumuman", "Informasi dan agenda terbaru dari Koordinator Laboratorium.")}
      <div class="announcement-layout"><section class="announcement-feed">${announcements.map((item, index) => `<article class="panel announcement-full-card">
        <div class="announcement-full-top"><span class="announcement-tag ${item.color}">${item.tag}</span><time>${item.date}</time></div>
        <h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.body)}</p>
        <div class="announcement-footer"><span class="coordinator-avatar">${index === 2 ? "AL" : "MK"}</span><span>${escapeHtml(item.author)}<small>${escapeHtml(item.role)}</small></span><button class="text-button" type="button" data-action="announcement-detail" data-index="${index}">Baca selengkapnya <span>→</span></button></div>
      </article>`).join("")}</section>
      <aside class="panel announcement-aside"><span class="heading-icon announcement-icon">${icon("bell")}</span><h2>Pengingat penting</h2><p>Jangan lupa melengkapi BAP setelah setiap sesi praktikum. Laporan yang lengkap membantu proses rekapitulasi bulanan.</p><a href="#riwayat" class="inline-route">Buka riwayat absensi <span>→</span></a><div class="reminder-divider"></div><strong>Butuh bantuan?</strong><small>Hubungi koordinator lab melalui email atau saat jam operasional.</small></aside></div>`;
  }

  function renderSwapRows() {
    const base = [
      { title: "Piket Laboratorium · Shift Pagi", date: "Rabu, 26 Februari 2025", substitute: "Nabila Putri", status: "Menunggu pengganti", tone: "pending" },
      ...state.swaps.map((item) => ({ title: item.schedule, date: item.date, substitute: item.substitute, status: "Menunggu pengganti", tone: "pending" }))
    ];
    return base.map((item) => `<div class="request-row"><span class="request-symbol">${icon("swap")}</span><div class="request-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.date)} <i>·</i> Pengganti: ${escapeHtml(item.substitute)}</span></div><span class="request-status ${item.tone}"><i></i>${escapeHtml(item.status)}</span></div>`).join("");
  }

  function renderSwap() {
    const swapSchedules = [...scheduleData.piket, ...scheduleData.mengajar];
    return `${pageHeader("KELOLA PERUBAHAN JADWAL", "Tukar Jadwal", "Ajukan pertukaran jadwal dengan asisten lain. Pengajuan perlu disetujui pengganti dan Koordinator Lab.", '<button class="outline-button" type="button" data-action="leave">Ajukan izin / sakit</button>')}
      <div class="form-layout"><section class="panel form-panel"><div class="form-section-heading"><span class="heading-icon">${icon("swap")}</span><div><h2>Buat pengajuan tukar jadwal</h2><p>Pilih jadwal yang ingin ditukar dan asisten pengganti.</p></div></div>
        <form id="swap-form" class="app-form">
          <label>Jadwal yang ingin ditukar<select name="schedule" required><option value="">Pilih jadwal</option>${swapSchedules.map((item) => `<option value="${item.id}" ${state.prefillSchedule === item.id ? "selected" : ""}>${escapeHtml(item.title)} · ${item.day}, ${item.date} Feb · ${escapeHtml(item.time)}</option>`).join("")}</select></label>
          <label>Asisten pengganti<select name="substitute" required><option value="">Pilih asisten</option><option>Raka Pratama</option><option>Dina Safitri</option><option>Fajar Aji</option><option>Nabila Putri</option></select></label>
          <label>Alasan pengajuan<textarea name="reason" minlength="10" required placeholder="Jelaskan alasan pertukaran jadwal (minimal 10 karakter)"></textarea></label>
          <div class="form-notice"><span>i</span><p>Pengajuan akan dikirim ke asisten pengganti terlebih dahulu. Setelah disetujui, Koordinator Lab akan melakukan persetujuan akhir.</p></div>
          <button class="primary-button" type="submit">Kirim pengajuan <span>→</span></button>
        </form></section>
        <aside class="panel process-panel"><h2>Alur persetujuan</h2><div class="process-step"><span class="process-number done">1</span><div><strong>Menunggu pengganti</strong><small>Asisten pilihanmu menyetujui</small></div></div><div class="process-connector"></div><div class="process-step"><span class="process-number">2</span><div><strong>Menunggu admin</strong><small>Koordinator memeriksa pengajuan</small></div></div><div class="process-connector"></div><div class="process-step"><span class="process-number">3</span><div><strong>Disetujui / ditolak</strong><small>Status jadwal diperbarui</small></div></div></aside></div>
      <section class="panel requests-panel"><div class="request-heading"><div><h2>Pengajuan saya</h2><p class="panel-subtitle no-indent">Pantau status pertukaran jadwal</p></div><span class="request-count">${state.swaps.length + 1} pengajuan</span></div>${renderSwapRows()}</section>`;
  }

  function renderProfile() {
    return `${pageHeader("PENGATURAN AKUN", "Profil Saya", "Kelola informasi pribadi dan keamanan akun LabAssist.")}
      <div class="profile-layout"><section class="panel profile-card"><div class="profile-cover"></div><div class="profile-summary"><span class="profile-avatar">AN</span><span class="profile-status"><i></i> Aktif</span><h2>Aditya Nugraha</h2><p>Asisten Laboratorium · Divisi Jaringan</p><span class="profile-member">Bergabung sejak September 2024</span></div>
        <div class="profile-details"><div><span>NIM</span><strong>2210512048</strong></div><div><span>Email</span><strong>aditya.nugraha@kampus.ac.id</strong></div><div><span>Nomor WhatsApp</span><strong>+62 812-3456-7890</strong></div><div><span>Divisi Laboratorium</span><strong>Jaringan Komputer</strong></div><div><span>Role</span><strong>Asisten Laboratorium</strong></div></div>
        <button class="outline-button profile-logout" type="button" data-action="logout">Keluar dari akun</button>
      </section>
      <section class="panel form-panel password-panel"><div class="form-section-heading"><span class="heading-icon lavender">${icon("check")}</span><div><h2>Ubah password</h2><p>Gunakan password yang kuat dan tidak digunakan di tempat lain.</p></div></div>
        <form id="password-form" class="app-form"><label>Password saat ini<input name="current" type="password" minlength="8" required autocomplete="current-password" placeholder="Masukkan password saat ini"></label><label>Password baru<input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Minimal 8 karakter"></label><label>Konfirmasi password baru<input name="confirm" type="password" minlength="8" required autocomplete="new-password" placeholder="Ulangi password baru"></label><button class="primary-button" type="submit">Simpan password</button></form>
      </section></div>`;
  }

  function renderAdmin() {
    let panelContent = "";
    if (state.adminTab === "akun") {
      panelContent = `<div class="admin-list">${state.pendingAccounts.length ? state.pendingAccounts.map((item, index) => `<article class="admin-request"><span class="profile-avatar admin-avatar">${escapeHtml(item.name.split(" ").map((part) => part[0]).slice(0, 2).join(""))}</span><div class="admin-request-main"><strong>${escapeHtml(item.name)}</strong><small>NIM ${escapeHtml(item.nim)} · Divisi ${escapeHtml(item.division)}</small><span>Diajukan ${escapeHtml(item.submitted)} · Akun menunggu verifikasi</span></div><div class="admin-request-actions"><button class="outline-button small-button reject-button" type="button" data-action="review-account" data-index="${index}" data-decision="reject">Tolak</button><button class="primary-button small-button" type="button" data-action="review-account" data-index="${index}" data-decision="approve">Aktifkan</button></div></article>`).join("") : '<div class="empty-state compact-empty">Tidak ada akun yang menunggu verifikasi.</div>'}</div>`;
    } else if (state.adminTab === "tukar") {
      panelContent = `<div class="admin-list">${state.pendingSwaps.length ? state.pendingSwaps.map((item, index) => `<article class="admin-request"><span class="request-symbol">${icon("swap")}</span><div class="admin-request-main"><strong>${escapeHtml(item.name)} <span class="request-status pending"><i></i>Menunggu admin</span></strong><small>${escapeHtml(item.schedule)} · ${escapeHtml(item.date)}</small><span>Pengganti: ${escapeHtml(item.substitute)} · Persetujuan pengganti diterima</span></div><div class="admin-request-actions"><button class="outline-button small-button reject-button" type="button" data-action="review-swap" data-index="${index}" data-decision="reject">Tolak</button><button class="primary-button small-button" type="button" data-action="review-swap" data-index="${index}" data-decision="approve">Setujui</button></div></article>`).join("") : '<div class="empty-state compact-empty">Tidak ada permintaan tukar jadwal yang menunggu.</div>'}</div>`;
    } else if (state.adminTab === "izin") {
      panelContent = `<div class="admin-list">${state.pendingLeaves.length ? state.pendingLeaves.map((item, index) => `<article class="admin-request"><span class="request-symbol amber-symbol">${icon("file")}</span><div class="admin-request-main"><strong>${escapeHtml(item.name)} · ${escapeHtml(item.type)}</strong><small>${escapeHtml(item.schedule)} · ${escapeHtml(item.date)}</small><span>Bukti foto terlampir · Menunggu tinjauan</span></div><div class="admin-request-actions"><button class="outline-button small-button reject-button" type="button" data-action="review-leave" data-index="${index}" data-decision="reject">Tolak</button><button class="primary-button small-button" type="button" data-action="review-leave" data-index="${index}" data-decision="approve">Setujui</button></div></article>`).join("") : '<div class="empty-state compact-empty">Tidak ada pengajuan izin yang menunggu.</div>'}</div>`;
    } else {
      const exampleSchedules = [
        { name: "Piket Laboratorium · Shift Pagi", details: "Setiap Senin · 08:00–12:00 · Lab Jaringan Komputer" },
        { name: "Praktikum Basis Data · Kelas A", details: "Senin · 13:00–15:30 · Lab Pemrograman 2 · Dr. Maya Kusuma" },
        ...state.adminSchedules.map((item) => ({ name: item.name, details: `${item.day} · ${item.time} · ${item.room}` }))
      ];
      panelContent = `<div class="admin-list">${exampleSchedules.map((item, index) => `<article class="admin-request"><span class="request-symbol">${icon("calendar")}</span><div class="admin-request-main"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.details)}</small><span>Jadwal aktif · dikelola Koordinator</span></div><button class="outline-button small-button" type="button" data-action="edit-schedule" data-index="${index}">Kelola</button></article>`).join("")}</div>`;
    }

    return `${pageHeader("AKSES KOORDINATOR", "Administrasi Laboratorium", "Tinjau permintaan asisten, kelola jadwal, dan siapkan rekap bulanan.", '<button class="outline-button" type="button" data-action="export-admin">⇩ Unduh rekap</button>')}
      <div class="admin-demo-notice"><span>i</span><p>Pratinjau panel Koordinator. Perubahan persetujuan dan jadwal hanya tersimpan sementara di browser demo ini.</p></div>
      <section class="stats-grid admin-stats">${statCard("Akun menunggu aktivasi", String(state.pendingAccounts.length), "akun", "clock", "amber", "Perlu ditinjau")}${statCard("Tukar jadwal", String(state.pendingSwaps.length), "permintaan", "swap", "lavender", "Menunggu admin")}${statCard("Asisten aktif", "24", "orang", "check", "mint", "3 divisi")}${statCard("Kehadiran bulan ini", "94", "%", "book", "blue", "Semua asisten")}</section>
      <section class="panel admin-panel"><div class="admin-tabs" role="tablist" aria-label="Administrasi"><button type="button" class="${state.adminTab === "akun" ? "selected" : ""}" data-action="admin-tab" data-tab="akun">Persetujuan akun <span>${state.pendingAccounts.length}</span></button><button type="button" class="${state.adminTab === "tukar" ? "selected" : ""}" data-action="admin-tab" data-tab="tukar">Tukar jadwal <span>${state.pendingSwaps.length}</span></button><button type="button" class="${state.adminTab === "izin" ? "selected" : ""}" data-action="admin-tab" data-tab="izin">Pengajuan izin <span>${state.pendingLeaves.length}</span></button><button type="button" class="${state.adminTab === "jadwal" ? "selected" : ""}" data-action="admin-tab" data-tab="jadwal">Kelola jadwal</button>${state.adminTab === "jadwal" ? '<button class="primary-button small-button admin-add-button" type="button" data-action="create-schedule">＋ Tambah jadwal</button>' : ""}</div>
      <div class="admin-content"><div class="admin-content-heading"><div><h2>${state.adminTab === "akun" ? "Akun asisten baru" : state.adminTab === "tukar" ? "Permintaan tukar jadwal" : state.adminTab === "izin" ? "Permintaan izin / sakit" : "Jadwal laboratorium"}</h2><p>${state.adminTab === "akun" ? "Verifikasi data dan aktifkan akun asisten yang memenuhi syarat." : state.adminTab === "tukar" ? "Tinjau pengajuan yang telah disetujui oleh asisten pengganti." : state.adminTab === "izin" ? "Tinjau alasan ketidakhadiran dan bukti yang dilampirkan." : "Daftar shift piket dan jadwal praktikum."}</p></div><span class="admin-demo-tag">DATA CONTOH</span></div>${panelContent}</div></section>`;
  }

  function renderLeave() {
    const ownSchedules = [...scheduleData.piket, ...scheduleData.mengajar];
    return `${pageHeader("PERMOHONAN KETIDAKHADIRAN", "Pengajuan Izin / Sakit", "Sampaikan ketidakhadiranmu dan lampirkan bukti untuk ditinjau Koordinator Lab.", '<a href="#jadwal" class="outline-button inline-route">Lihat jadwal</a>')}
      <div class="form-layout"><section class="panel form-panel"><div class="form-section-heading"><span class="heading-icon amber">${icon("file")}</span><div><h2>Form pengajuan izin</h2><p>Lengkapi detail jadwal dan alasan ketidakhadiran.</p></div></div>
        <form id="leave-form" class="app-form">
          <label>Jadwal yang tidak dapat dihadiri<select name="schedule" required><option value="">Pilih jadwal</option>${ownSchedules.map((item) => `<option>${item.title} · ${item.day}, ${item.date} Feb · ${item.time}</option>`).join("")}</select></label>
          <label>Jenis pengajuan<select name="type" required><option value="">Pilih alasan</option><option>Sakit</option><option>Izin Akademik</option><option>Lainnya</option></select></label>
          <label>Keterangan<textarea name="reason" required minlength="10" placeholder="Tuliskan keterangan yang membantu Koordinator memahami pengajuanmu"></textarea></label>
          <div class="evidence-box"><div><strong>Bukti pendukung</strong><small>Ambil foto surat atau dokumen bukti menggunakan kamera.</small></div><button class="outline-button small-button" type="button" data-action="open-evidence-camera">Buka kamera</button></div>
          <div id="evidence-preview" class="evidence-preview">${state.photoData && state.captureMode === "evidence" ? `<img src="${state.photoData}" alt="Pratinjau bukti izin"><button type="button" class="text-button" data-action="retake-photo">Ambil ulang</button>` : '<span>Foto bukti belum diambil</span>'}</div>
          <button class="primary-button" type="submit">Kirim pengajuan <span>→</span></button>
        </form></section>
        <aside class="panel process-panel"><h2>Perlu diketahui</h2><div class="guideline-item"><span>01</span><p>Pilih jadwal yang benar. Pengajuan izin tidak otomatis mengubah jadwalmu.</p></div><div class="guideline-item"><span>02</span><p>Pengajuan akan ditinjau oleh Koordinator Laboratorium.</p></div><div class="guideline-item"><span>03</span><p>Pastikan foto bukti jelas dan menunjukkan dokumen yang relevan.</p></div></aside></div>
      <section class="panel requests-panel"><div class="request-heading"><div><h2>Pengajuan terbaru</h2><p class="panel-subtitle no-indent">Status permohonan izinmu</p></div></div>${state.leaves.length ? state.leaves.map((item) => `<div class="request-row"><span class="request-symbol amber-symbol">${icon("file")}</span><div class="request-copy"><strong>${escapeHtml(item.type)} · ${escapeHtml(item.schedule)}</strong><span>${escapeHtml(item.reason)}</span></div><span class="request-status pending"><i></i>Menunggu persetujuan</span></div>`).join("") : '<div class="empty-state compact-empty">Belum ada pengajuan izin.</div>'}</section>`;
  }

  function renderAttendance() {
    const isOut = state.captureMode === "checkout";
    const teaching = state.activeSchedule.toLowerCase().includes("kelas") || state.activeSchedule.toLowerCase().includes("praktikum");
    const title = state.activeTitle || (teaching ? "Praktikum Basis Data" : "Piket Laboratorium");
    const hasPhoto = Boolean(state.photoData);
    return `${pageHeader("PRESENSI LANGSUNG", isOut ? "Absen Keluar" : "Absen Masuk", `${escapeHtml(title)} · Senin, 24 Februari 2025`, '<a href="#dashboard" class="outline-button inline-route">← Kembali</a>')}
      <div class="attendance-layout"><section class="panel camera-panel"><div class="camera-panel-heading"><div><h2>Verifikasi kehadiran</h2><p>Foto harus diambil langsung menggunakan kamera perangkat.</p></div><span class="live-camera-tag"><i></i> Kamera langsung</span></div>
        <div class="camera-stage ${hasPhoto ? "has-photo" : ""}" id="camera-stage">
          ${hasPhoto ? `<img class="captured-image" src="${state.photoData}" alt="Pratinjau foto absensi"><div class="camera-overlay-label">PRATINJAU FOTO</div>` : `<video id="camera-video" autoplay playsinline muted></video><div class="camera-placeholder"><span class="camera-placeholder-icon">${icon("camera")}</span><strong>Kamera belum diaktifkan</strong><p>Izinkan akses kamera untuk mengambil foto langsung.</p><button class="primary-button" type="button" data-action="start-camera">Aktifkan kamera</button><small id="camera-error"></small></div><div class="camera-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`}
        </div>
        <canvas id="camera-canvas" hidden></canvas>
        <div class="camera-controls">${hasPhoto ? `<button class="outline-button" type="button" data-action="retake-photo">Ambil ulang</button><span class="photo-ready"><i></i> Foto siap digunakan</span>` : '<span class="camera-helper">Pastikan wajah dan area lab terlihat jelas.</span>'}<button class="primary-button" type="button" data-action="${hasPhoto ? "submit-attendance" : "capture-photo"}" ${hasPhoto ? "" : "disabled"}>${hasPhoto ? (isOut ? "Selesaikan absensi" : "Gunakan foto & absen") : "Ambil foto"}</button></div>
      </section><aside class="attendance-side"><section class="panel attendance-info"><h2>Detail jadwal</h2><div class="attendance-info-row"><span>Aktivitas</span><strong>${escapeHtml(title)}</strong></div><div class="attendance-info-row"><span>Waktu jadwal</span><strong>${teaching ? "13:00 – 15:30" : "08:00 – 12:00"}</strong></div><div class="attendance-info-row"><span>Lokasi</span><strong>${teaching ? "Lab Pemrograman 2" : "Lab Jaringan Komputer"}</strong></div><div class="attendance-info-row"><span>Toleransi</span><strong>15 menit</strong></div>      <div class="server-time-note"><span class="note-icon">i</span><span>Versi produksi menggunakan waktu server. Absensi ini masih berupa simulasi frontend.</span></div></section>
        ${isOut ? `<section class="panel form-panel checkout-form-panel"><div class="form-section-heading"><span class="heading-icon">${icon("file")}</span><div><h2>${teaching ? "Berita Acara Praktikum" : "Log kegiatan piket"}</h2><p>Wajib diisi sebelum menyelesaikan absensi.</p></div></div><form id="checkout-form" class="app-form">${teaching ? '<label>Pertemuan ke-<input type="number" name="meeting" min="1" required placeholder="Contoh: 8"></label><label>Materi praktikum<textarea name="topic" required minlength="10" placeholder="Materi yang disampaikan"></textarea></label><label>Jumlah mahasiswa hadir<input type="number" name="students" min="0" required placeholder="Contoh: 24"></label><label>Catatan kendala alat<textarea name="notes" placeholder="Opsional"></textarea></label>' : '<label>Log kegiatan piket<textarea name="activity" minlength="10" required placeholder="Jelaskan kegiatan yang dilakukan (minimal 10 karakter)"></textarea></label>'}<p class="form-error" id="checkout-error"></p></form></section>` : ""}
        <div class="secure-note">${icon("check")}<span>Foto digunakan hanya sebagai bukti kehadiran. Galeri tidak digunakan.</span></div></aside></div>`;
  }

  function renderLogin() {
    return `<section class="auth-screen"><a class="brand auth-brand" href="#dashboard"><span class="brand-mark">⚗</span><span class="brand-copy"><strong>LabAssist</strong><small>LABORATORY PORTAL</small></span></a><div class="panel auth-card"><span class="heading-icon">${icon("check")}</span><h1>Selamat datang</h1><p>Masuk untuk mengelola jadwal dan aktivitas laboratorium.</p><form id="login-form" class="app-form"><label>NIM atau Email<input name="identity" required autocomplete="username" placeholder="Masukkan NIM atau email"></label><label>Password<input name="password" type="password" required autocomplete="current-password" placeholder="Masukkan password"></label><a href="#forgot" class="auth-inline-link">Lupa password?</a><button type="submit" class="primary-button full-button">Masuk ke LabAssist</button></form><div class="auth-divider"><span>Belum punya akun?</span></div><a href="#register" class="outline-button full-button auth-register">Daftar akun asisten</a><small class="demo-disclaimer">Demo UI: autentikasi belum terhubung ke server.</small></div></section>`;
  }

  function renderRegister() {
    return `<section class="auth-screen"><a class="brand auth-brand" href="#dashboard"><span class="brand-mark">⚗</span><span class="brand-copy"><strong>LabAssist</strong><small>LABORATORY PORTAL</small></span></a><div class="panel auth-card auth-card-wide"><a href="#login" class="auth-back">← Kembali ke masuk</a><h1>Buat akun asisten</h1><p>Lengkapi data diri. Akun akan menunggu verifikasi Koordinator Lab.</p><form id="register-form" class="app-form form-grid-two"><label>Nama lengkap<input name="name" required autocomplete="name" placeholder="Nama sesuai identitas"></label><label>NIM<input name="nim" required inputmode="numeric" placeholder="Contoh: 2210512048"></label><label>Email kampus<input name="email" type="email" required autocomplete="email" placeholder="nama@kampus.ac.id"></label><label>Nomor WhatsApp<input name="phone" type="tel" required autocomplete="tel" placeholder="+62 812..."></label><label>Divisi laboratorium<select name="division" required><option value="">Pilih divisi</option><option>Jaringan</option><option>Pemrograman</option><option>Multimedia</option></select></label><label>Password<input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Minimal 8 karakter"></label><button type="submit" class="primary-button full-button form-grid-submit">Daftar akun <span>→</span></button></form><small class="demo-disclaimer">Data pendaftaran demo ini tidak dikirim atau disimpan ke server.</small></div></section>`;
  }

  function renderForgot() {
    return `<section class="auth-screen"><a class="brand auth-brand" href="#dashboard"><span class="brand-mark">⚗</span><span class="brand-copy"><strong>LabAssist</strong><small>LABORATORY PORTAL</small></span></a><div class="panel auth-card"><a href="#login" class="auth-back">← Kembali ke masuk</a><span class="heading-icon">${icon("bell")}</span><h1>Reset password</h1><p>Masukkan email terdaftar untuk menerima tautan atau kode reset password.</p><form id="forgot-form" class="app-form"><label>Email terdaftar<input name="email" type="email" required autocomplete="email" placeholder="nama@kampus.ac.id"></label><button type="submit" class="primary-button full-button">Kirim instruksi reset</button></form><small class="demo-disclaimer">Pengiriman email memerlukan layanan backend.</small></div></section>`;
  }

  function setRoute(route) {
    const safeRoute = routes[route] ? route : "dashboard";
    if (location.hash !== `#${safeRoute}`) history.pushState(null, "", `#${safeRoute}`);
    render(safeRoute);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function render(route = location.hash.slice(1) || "dashboard") {
    const currentRoute = routes[route] ? route : "dashboard";
    stopCamera();
    if (currentRoute === "dashboard") page.innerHTML = initialDashboard;
    else {
      const renderers = {
        jadwal: renderSchedule,
        riwayat: renderHistory,
        pengumuman: renderAnnouncements,
        "tukar-jadwal": renderSwap,
          admin: renderAdmin,
        profil: renderProfile,
        izin: renderLeave,
        absensi: renderAttendance,
        login: renderLogin,
        register: renderRegister,
        forgot: renderForgot
      };
      page.innerHTML = renderers[currentRoute]();
    }

    document.body.classList.toggle("auth-mode", ["login", "register", "forgot"].includes(currentRoute));
    if (breadcrumb) breadcrumb.textContent = routes[currentRoute];
    document.querySelectorAll(".nav-link").forEach((link) => {
      const target = routeFromHash(link.getAttribute("href"));
      link.classList.toggle("active", target === currentRoute);
    });
    document.title = `LabAssist — ${routes[currentRoute]}`;
    if (currentRoute === "dashboard") updateDashboardActions();
  }

  function routeFromHash(href) {
    const alias = {
      "#dashboard": "dashboard", "#jadwal": "jadwal", "#riwayat": "riwayat",
      "#pengumuman": "pengumuman", "#tukar-jadwal": "tukar-jadwal",
      "#profil": "profil", "#izin": "izin", "#absensi": "absensi",
      "#admin": "admin",
      "#forgot": "forgot"
    };
    return alias[href] || href?.slice(1) || "dashboard";
  }

  function updateDashboardActions() {
    const classAttendance = state.checkIns["kelas-basis-data"];
    const classButton = document.querySelector(".schedule-item:nth-child(2) .checkin-button");
    const classCountdown = document.querySelector(".schedule-item:nth-child(2) .countdown");
    if (classButton) {
      classButton.innerHTML = `${classAttendance === "Sudah masuk" ? "Absen keluar" : classAttendance === "Selesai" ? "Selesai" : "Absen masuk"} <span aria-hidden="true">→</span>`;
      classButton.setAttribute("aria-disabled", String(classAttendance === "Selesai"));
      if (classAttendance === "Selesai") classButton.removeAttribute("href");
      else classButton.setAttribute("href", "#absensi");
    }
    if (classCountdown && classAttendance) classCountdown.innerHTML = `<span class="countdown-dot"></span>${classAttendance}`;
  }

  function showToast(message, type = "success") {
    toastRegion.innerHTML = `<div class="toast toast-${type}" role="status"><span class="toast-mark">${type === "error" ? "!" : "✓"}</span><span>${escapeHtml(message)}</span><button type="button" data-action="dismiss-toast" aria-label="Tutup notifikasi">${icon("close")}</button></div>`;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { toastRegion.innerHTML = ""; }, 4200);
  }

  function stopCamera() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }
  }

  async function startCamera() {
    const error = document.getElementById("camera-error");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (error) error.textContent = "Kamera tidak tersedia. Buka halaman melalui HTTPS atau localhost.";
      return;
    }
    try {
      stopCamera();
      state.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.captureMode === "evidence" ? "environment" : "user" }, audio: false });
      const video = document.getElementById("camera-video");
      if (!video) return;
      video.srcObject = state.cameraStream;
      video.classList.add("camera-video-active");
      const placeholder = document.querySelector(".camera-placeholder");
      if (placeholder) placeholder.classList.add("camera-placeholder-hidden");
      const captureButton = document.querySelector('[data-action="capture-photo"]');
      if (captureButton) captureButton.disabled = false;
    } catch (cameraError) {
      const message = cameraError.name === "NotAllowedError"
        ? "Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser lalu coba lagi."
        : "Kamera gagal dibuka. Pastikan kamera tidak sedang digunakan aplikasi lain.";
      if (error) error.textContent = message;
      else showToast(message, "error");
    }
  }

  function capturePhoto() {
    const video = document.getElementById("camera-video");
    const canvas = document.getElementById("camera-canvas");
    if (!video || !canvas || !state.cameraStream || !video.videoWidth) {
      showToast("Aktifkan kamera dan tunggu tampilan kamera siap.", "error");
      return;
    }
    const maxWidth = 1080;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      showToast("Kamera tidak dapat mengambil gambar pada perangkat ini.", "error");
      return;
    }
    if (state.captureMode !== "evidence" && /user/i.test(state.cameraStream.getVideoTracks()[0]?.getSettings().facingMode || "")) {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    state.photoData = canvas.toDataURL("image/jpeg", 0.75);
    stopCamera();
    if (state.captureMode === "evidence") {
      setRoute("izin");
      showToast("Foto bukti berhasil diambil.");
      return;
    }
    render("absensi");
  }

  function openCamera(mode) {
    state.captureMode = mode;
    state.photoData = "";
    if (mode === "evidence") {
      render("absensi");
      const heading = document.querySelector(".view-heading h1");
      const desc = document.querySelector(".view-heading .welcome-description");
      const stage = document.getElementById("camera-stage");
      if (heading) heading.textContent = "Foto Bukti Pengajuan";
      if (desc) desc.textContent = "Ambil foto dokumen bukti menggunakan kamera langsung.";
      const side = document.querySelector(".attendance-side");
      if (side) side.innerHTML = `<section class="panel attendance-info"><h2>Keamanan foto</h2><p class="panel-subtitle no-indent">Foto diambil langsung dari kamera perangkat. File galeri tidak dapat dipilih dari layar ini.</p></section>`;
      const controls = document.querySelector(".camera-controls");
      if (controls) controls.innerHTML = `<span class="camera-helper">Pastikan isi dokumen terbaca jelas.</span><button class="primary-button" type="button" data-action="capture-photo" disabled>Ambil foto bukti</button>`;
      const placeholder = document.querySelector(".camera-placeholder");
      if (placeholder) placeholder.querySelector("strong").textContent = "Kamera bukti belum diaktifkan";
      if (stage) stage.classList.add("evidence-camera-stage");
    } else {
      render("absensi");
    }
    startCamera();
  }

  function retakePhoto() {
    state.photoData = "";
    if (state.captureMode === "evidence") {
      state.captureMode = "evidence";
      openCamera("evidence");
    } else {
      render("absensi");
      startCamera();
    }
  }

  function submitAttendance() {
    const isOut = state.captureMode === "checkout";
    if (!state.photoData) {
      showToast("Ambil foto langsung sebelum mengirim absensi.", "error");
      return;
    }
    if (isOut) {
      const form = document.getElementById("checkout-form");
      if (!form || !form.reportValidity()) return;
    }
    state.checkIns[state.activeSchedule] = isOut ? "Selesai" : "Sudah masuk";
    showToast(isOut ? "Absensi keluar tersimpan di sesi demo." : "Absensi masuk tersimpan di sesi demo.");
    setTimeout(() => setRoute("dashboard"), 600);
  }

  function showModal(title, body) {
    const existing = document.querySelector(".modal-backdrop");
    if (existing) existing.remove();
    document.body.insertAdjacentHTML("beforeend", `<div class="modal-backdrop" data-action="close-modal"><section class="panel modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button class="modal-close" type="button" data-action="close-modal" aria-label="Tutup">${icon("close")}</button><h2 id="modal-title">${title}</h2>${body}</section></div>`);
  }

  function downloadHistory() {
    const headers = ["Aktivitas", "Detail", "Tanggal", "Jam masuk", "Jam keluar", "Status"];
    const rows = sampleActivities.map((item) => [item.title, item.detail, item.date, item.in, item.out, item.status]);
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "labassist-riwayat-absensi-demo.csv";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Rekap contoh berhasil diunduh.");
  }

  document.addEventListener("click", (event) => {
    const routeLink = event.target.closest("a[href^='#']");
    if (routeLink) {
      const href = routeLink.getAttribute("href");
      if (href && href !== "#") {
        event.preventDefault();
        const target = routeFromHash(href);
        document.querySelector(".modal-backdrop")?.remove();
        if (target === "absensi" && routeLink.classList.contains("checkin-button")) {
          state.activeSchedule = "kelas-basis-data";
          state.activeTitle = "Praktikum Basis Data";
          state.captureMode = state.checkIns[state.activeSchedule] === "Sudah masuk" ? "checkout" : "checkin";
          state.photoData = "";
        }
        setRoute(target);
      }
      return;
    }

    const control = event.target.closest("[data-action]");
    if (!control) return;
    const { action } = control.dataset;
    if (action === "schedule-tab") {
      state.scheduleTab = control.dataset.tab;
      render("jadwal");
    } else if (action === "select-day") {
      state.selectedDay = control.dataset.day;
      render("jadwal");
    } else if (action === "attendance") {
      state.activeSchedule = control.dataset.schedule || "shift-pagi";
      state.activeTitle = control.dataset.title || "Piket Laboratorium";
      state.captureMode = state.checkIns[state.activeSchedule] === "Sudah masuk" ? "checkout" : "checkin";
      state.photoData = "";
      setRoute("absensi");
    } else if (action === "swap-schedule") {
      state.prefillSchedule = control.dataset.schedule;
      setRoute("tukar-jadwal");
    } else if (action === "leave") {
      setRoute("izin");
    } else if (action === "admin-tab") {
      state.adminTab = control.dataset.tab;
      render("admin");
    } else if (action === "review-account") {
      const request = state.pendingAccounts.splice(Number(control.dataset.index), 1)[0];
      if (request) {
        render("admin");
        showToast(control.dataset.decision === "approve" ? `${request.name} diaktifkan pada sesi demo.` : `Pengajuan ${request.name} ditolak pada sesi demo.`, control.dataset.decision === "approve" ? "success" : "error");
      }
    } else if (action === "review-swap") {
      const request = state.pendingSwaps.splice(Number(control.dataset.index), 1)[0];
      if (request) {
        render("admin");
        showToast(control.dataset.decision === "approve" ? "Tukar jadwal disetujui pada sesi demo." : "Pengajuan tukar jadwal ditolak pada sesi demo.", control.dataset.decision === "approve" ? "success" : "error");
      }
    } else if (action === "review-leave") {
      const request = state.pendingLeaves.splice(Number(control.dataset.index), 1)[0];
      if (request) {
        render("admin");
        showToast(control.dataset.decision === "approve" ? "Pengajuan izin disetujui pada sesi demo." : "Pengajuan izin ditolak pada sesi demo.", control.dataset.decision === "approve" ? "success" : "error");
      }
    } else if (action === "create-schedule") {
      showModal("Tambah jadwal", `<form id="admin-create-schedule" class="app-form"><label>Nama jadwal<input name="name" required placeholder="Contoh: Piket Laboratorium · Shift Siang"></label><label>Hari<select name="day" required><option value="">Pilih hari</option><option>Senin</option><option>Selasa</option><option>Rabu</option><option>Kamis</option><option>Jumat</option></select></label><label>Waktu<input name="time" required placeholder="08:00–12:00"></label><label>Ruang laboratorium<input name="room" required placeholder="Lab Jaringan Komputer"></label><div class="modal-actions"><button class="outline-button" type="button" data-action="close-modal">Batal</button><button class="primary-button" type="submit">Simpan jadwal</button></div></form>`);
    } else if (action === "edit-schedule") {
      const index = Number(control.dataset.index);
      if (index >= 2 && state.adminSchedules[index - 2]) {
        const item = state.adminSchedules[index - 2];
        showModal("Ubah jadwal", `<form id="admin-edit-schedule" class="app-form" data-index="${index - 2}"><label>Nama jadwal<input name="name" required value="${escapeHtml(item.name)}"></label><label>Hari<select name="day" required>${["Senin", "Selasa", "Rabu", "Kamis", "Jumat"].map((day) => `<option ${item.day === day ? "selected" : ""}>${day}</option>`).join("")}</select></label><label>Waktu<input name="time" required value="${escapeHtml(item.time)}"></label><label>Ruang laboratorium<input name="room" required value="${escapeHtml(item.room)}"></label><div class="modal-actions"><button class="outline-button" type="button" data-action="close-modal">Batal</button><button class="primary-button" type="submit">Simpan perubahan</button></div></form>`);
      } else {
        showModal("Detail jadwal", "<p>Jadwal contoh ini hanya dapat diubah setelah panel Koordinator terhubung ke backend.</p>");
      }
    } else if (action === "export-admin") {
      downloadHistory();
    } else if (action === "start-camera") {
      startCamera();
    } else if (action === "capture-photo") {
      capturePhoto();
    } else if (action === "retake-photo") {
      retakePhoto();
    } else if (action === "submit-attendance") {
      submitAttendance();
    } else if (action === "open-evidence-camera") {
      openCamera("evidence");
    } else if (action === "activity-detail") {
      const index = Number(control.dataset.index);
      const item = sampleActivities[index];
      if (item) showModal("Detail kehadiran", `<div class="detail-modal-content"><div class="detail-modal-label">${escapeHtml(item.type)} · ${escapeHtml(item.date)}</div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.detail)}</p><div class="attendance-info-row"><span>Check-in</span><strong>${escapeHtml(item.in)}</strong></div><div class="attendance-info-row"><span>Check-out</span><strong>${escapeHtml(item.out)}</strong></div><div class="attendance-info-row"><span>Status</span><strong>${escapeHtml(item.status)}</strong></div><div class="proof-placeholder"><span>${icon("camera")}</span><strong>Bukti foto</strong><small>Pratinjau foto tersedia setelah integrasi penyimpanan backend.</small></div></div>`);
    } else if (action === "announcement-detail") {
      const item = announcements[Number(control.dataset.index)];
      if (item) showModal(escapeHtml(item.title), `<p class="modal-announcement-meta">${escapeHtml(item.tag)} · ${escapeHtml(item.date)}</p><p>${escapeHtml(item.body)}</p><div class="announcement-footer"><span class="coordinator-avatar">MK</span><span>${escapeHtml(item.author)}<small>${escapeHtml(item.role)}</small></span></div>`);
    } else if (action === "export-history") {
      downloadHistory();
    } else if (action === "logout") {
      showModal("Keluar dari akun?", '<p>Sesi demo akan diakhiri dan kamu akan kembali ke layar masuk.</p><div class="modal-actions"><button type="button" class="outline-button" data-action="close-modal">Batal</button><button type="button" class="primary-button" data-action="confirm-logout">Keluar</button></div>');
    } else if (action === "confirm-logout") {
      document.querySelector(".modal-backdrop")?.remove();
      setRoute("login");
    } else if (action === "close-modal") {
      if (event.target === control || control.classList.contains("modal-close")) document.querySelector(".modal-backdrop")?.remove();
    } else if (action === "dismiss-toast") {
      toastRegion.innerHTML = "";
    } else if (action === "open-notifications") {
      showModal("Notifikasi", '<div class="notification-list"><p><span class="notification-list-dot"></span><strong>Pengingat jadwal</strong><small>Praktikum Basis Data dimulai pukul 13:00.</small></p><p><span class="notification-list-dot amber"></span><strong>Pengajuan tukar jadwal</strong><small>Permintaanmu menunggu konfirmasi asisten pengganti.</small></p></div>');
    }
  });

  document.querySelector(".notification-button")?.addEventListener("click", () => {
    showModal("Notifikasi", '<div class="notification-list"><p><span class="notification-list-dot"></span><strong>Pengingat jadwal</strong><small>Praktikum Basis Data dimulai pukul 13:00.</small></p><p><span class="notification-list-dot amber"></span><strong>Pengajuan tukar jadwal</strong><small>Permintaanmu menunggu konfirmasi asisten pengganti.</small></p></div>');
  });

  document.addEventListener("change", (event) => {
    if (event.target.id === "history-type") {
      state.historyType = event.target.value;
      render("riwayat");
    } else if (event.target.id === "history-month") {
      state.historyMonth = event.target.value;
      render("riwayat");
    } else if (event.target.id === "history-year") {
      state.historyYear = event.target.value;
      render("riwayat");
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === "swap-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const selectedSchedule = [...form.querySelector('[name="schedule"]').options].find((option) => option.value === data.get("schedule"));
      state.swaps.unshift({
        schedule: selectedSchedule?.textContent || data.get("schedule"),
        date: "Pengajuan baru",
        substitute: data.get("substitute"),
        reason: data.get("reason")
      });
      state.prefillSchedule = "";
      render("tukar-jadwal");
      showToast("Pengajuan tersimpan di sesi demo dan berstatus menunggu pengganti.");
    } else if (form.id === "leave-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      if (!state.photoData || state.captureMode !== "evidence") {
        showToast("Ambil foto bukti menggunakan kamera sebelum mengirim.", "error");
        return;
      }
      const data = new FormData(form);
      state.leaves.unshift({ schedule: data.get("schedule"), type: data.get("type"), reason: data.get("reason") });
      state.photoData = "";
      render("izin");
      showToast("Pengajuan izin tersimpan di sesi demo.");
    } else if (form.id === "checkout-form") {
      event.preventDefault();
      submitAttendance();
    } else if (form.id === "password-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      if (data.get("password") !== data.get("confirm")) {
        showToast("Konfirmasi password belum sama.", "error");
        return;
      }
      form.reset();
      showToast("Validasi berhasil. Penyimpanan password memerlukan backend.");
    } else if (form.id === "login-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      showToast("Login demo berhasil. Autentikasi belum terhubung ke server.");
      setRoute("dashboard");
    } else if (form.id === "register-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      showModal("Pendaftaran diterima", "<p>Akun demo berstatus <strong>menunggu verifikasi</strong>. Integrasi penyimpanan dan persetujuan admin memerlukan backend.</p><div class=\"modal-actions\"><a class=\"primary-button\" href=\"#login\">Kembali ke masuk</a></div>");
    } else if (form.id === "forgot-form") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      showToast("Form valid. Pengiriman OTP memerlukan layanan backend.");
    } else if (form.id === "admin-create-schedule" || form.id === "admin-edit-schedule") {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const schedule = { name: data.get("name"), day: data.get("day"), time: data.get("time"), room: data.get("room") };
      if (form.id === "admin-create-schedule") state.adminSchedules.push(schedule);
      else state.adminSchedules[Number(form.dataset.index)] = schedule;
      document.querySelector(".modal-backdrop")?.remove();
      state.adminTab = "jadwal";
      render("admin");
      showToast(form.id === "admin-create-schedule" ? "Jadwal ditambahkan pada sesi demo." : "Jadwal diperbarui pada sesi demo.");
    }
  });

  window.addEventListener("hashchange", () => render(location.hash.slice(1)));
  window.addEventListener("popstate", () => render(location.hash.slice(1)));
  render(location.hash.slice(1) || "dashboard");
})();
