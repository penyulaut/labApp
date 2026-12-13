export const colors = {
  canvas: '#F5F7FA',
  surface: '#FFFFFF',
  ink: '#1B2638',
  muted: '#788396',
  softMuted: '#9AA4B2',
  line: '#E9EDF2',
  green: '#159B79',
  greenDark: '#087C62',
  greenSoft: '#E8F7F2',
  navy: '#17243B',
  amber: '#CF9135',
  amberSoft: '#FFF5E3',
  blue: '#4B83CB',
  blueSoft: '#EAF2FD',
  purple: '#7D68C5',
  purpleSoft: '#F0EDFC',
  red: '#B66057',
  redSoft: '#FFF0ED',
} as const;

export type ScheduleKind = 'Piket' | 'Mengajar';

export type Schedule = {
  id: string;
  kind: ScheduleKind;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  people: string;
  className?: string;
  lecturer?: string;
  status: string;
};

export const schedules: Schedule[] = [
  {
    id: 'piket-senin',
    kind: 'Piket',
    title: 'Piket Laboratorium',
    date: '2025-02-24',
    startTime: '07:30',
    endTime: '17:00',
    location: 'Lab Jaringan Komputer',
    people: 'Aditya Nugraha, Raka Pratama, Dina Safitri, Fajar Aji',
    status: 'Berlangsung',
  },
  {
    id: 'piket-rabu',
    kind: 'Piket',
    title: 'Piket Laboratorium',
    date: '2025-02-26',
    startTime: '07:30',
    endTime: '17:00',
    location: 'Lab Jaringan Komputer',
    people: 'Aditya Nugraha, Nabila Putri',
    status: 'Terjadwal',
  },
  {
    id: 'piket-jumat',
    kind: 'Piket',
    title: 'Piket Laboratorium',
    date: '2025-02-28',
    startTime: '07:30',
    endTime: '17:00',
    location: 'Lab Jaringan Komputer',
    people: 'Aditya Nugraha, Raka Pratama',
    status: 'Terjadwal',
  },
  {
    id: 'kelas-basis-data',
    kind: 'Mengajar',
    title: 'Praktikum Basis Data',
    date: '2025-02-24',
    startTime: '13:00',
    endTime: '15:30',
    location: 'Lab Pemrograman 2',
    people: 'Aditya Nugraha, Dina Safitri, Fajar Aji',
    className: 'Kelas A',
    lecturer: 'Dr. Maya Kusuma',
    status: 'Akan datang',
  },
  {
    id: 'kelas-web',
    kind: 'Mengajar',
    title: 'Praktikum Pemrograman Web',
    date: '2025-02-25',
    startTime: '09:00',
    endTime: '11:30',
    location: 'Lab Multimedia',
    people: 'Aditya Nugraha, Raka Pratama',
    className: 'Kelas B',
    lecturer: 'Rizky Hidayat, M.T.',
    status: 'Terjadwal',
  },
  {
    id: 'kelas-basis-data-2',
    kind: 'Mengajar',
    title: 'Praktikum Basis Data',
    date: '2025-02-27',
    startTime: '13:00',
    endTime: '15:30',
    location: 'Lab Pemrograman 2',
    people: 'Aditya Nugraha, Dina Safitri',
    className: 'Kelas A',
    lecturer: 'Dr. Maya Kusuma',
    status: 'Terjadwal',
  },
];

export type Activity = {
  type: ScheduleKind;
  title: string;
  detail: string;
  date: string;
  checkIn: string;
  checkOut: string;
  status: string;
};

export const sampleActivities: Activity[] = [
  {
    type: 'Piket',
    title: 'Piket Laboratorium',
    detail: 'Lab Jaringan Komputer',
    date: 'Jumat, 21 Feb 2025',
    checkIn: '07:58',
    checkOut: '12:04',
    status: 'Tepat waktu',
  },
  {
    type: 'Mengajar',
    title: 'Praktikum Pemrograman Web',
    detail: 'Kelas B · Lab Multimedia',
    date: 'Kamis, 20 Feb 2025',
    checkIn: '13:06',
    checkOut: '15:32',
    status: 'Terlambat',
  },
  {
    type: 'Piket',
    title: 'Piket Laboratorium',
    detail: 'Lab Jaringan Komputer',
    date: 'Rabu, 19 Feb 2025',
    checkIn: '08:00',
    checkOut: '12:01',
    status: 'Tepat waktu',
  },
  {
    type: 'Mengajar',
    title: 'Praktikum Basis Data',
    detail: 'Kelas A · Lab Pemrograman 2',
    date: 'Senin, 17 Feb 2025',
    checkIn: '12:54',
    checkOut: '15:33',
    status: 'Tepat waktu',
  },
  {
    type: 'Piket',
    title: 'Piket Laboratorium',
    detail: 'Lab Jaringan Komputer',
    date: 'Jumat, 14 Feb 2025',
    checkIn: '08:17',
    checkOut: '12:00',
    status: 'Terlambat',
  },
];

export const announcements = [
  {
    tag: 'PENTING',
    date: '23 Feb 2025',
    title: 'Rapat Evaluasi Asisten Laboratorium',
    body: 'Seluruh asisten diharapkan hadir pada rapat evaluasi tengah semester. Agenda meliputi evaluasi layanan laboratorium, pembagian jadwal, dan pembahasan kebutuhan perangkat.',
    author: 'Dr. Maya Kusuma',
    role: 'Koordinator Lab',
  },
  {
    tag: 'INFORMASI',
    date: '22 Feb 2025',
    title: 'Pemeliharaan Lab Multimedia',
    body: 'Pemeliharaan perangkat Lab Multimedia akan dilakukan pada Selasa, 25 Februari pukul 09.00–12.00. Mohon pindahkan barang pribadi sebelum kegiatan dimulai.',
    author: 'Dr. Maya Kusuma',
    role: 'Koordinator Lab',
  },
  {
    tag: 'JADWAL',
    date: '20 Feb 2025',
    title: 'Pengumpulan BAP Bulanan',
    body: 'Pastikan Berita Acara Praktikum untuk seluruh sesi bulan ini sudah dilengkapi sebelum tanggal 28 Februari.',
    author: 'Admin Lab',
    role: 'Administrasi',
  },
];

export const assistants = ['Raka Pratama', 'Dina Safitri', 'Fajar Aji', 'Nabila Putri'];
