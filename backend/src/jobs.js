import { query } from './db.js';
import { sendPushToUsers } from './push.js';
import { syncRotationSchedulesForDateRange } from './routes.js';

export function startIncompleteAttendanceJob() {
  const run = async () => {
    try {
      await query(
        `UPDATE picket_attendances
         SET session_status = 'incomplete'
        WHERE session_status = 'in_progress' AND (check_in_time AT TIME ZONE 'Asia/Jakarta')::date < CURRENT_DATE`,
      );
      await query(
        `UPDATE picket_schedule_assignments a
         SET status = 'missed'
        FROM picket_attendances p
        WHERE p.picket_schedule_id = a.picket_schedule_id AND p.user_id = a.user_id
          AND p.session_status = 'incomplete' AND a.status = 'scheduled'`,
      );
      await query(
        `UPDATE teaching_attendances
         SET session_status = 'incomplete'
        WHERE session_status = 'in_progress' AND (check_in_time AT TIME ZONE 'Asia/Jakarta')::date < CURRENT_DATE`,
      );
      await query(
        `UPDATE teaching_assignments a
         SET status = 'missed'
        FROM teaching_attendances t
        WHERE t.teaching_schedule_id = a.teaching_schedule_id AND t.user_id = a.user_id
          AND t.session_status = 'incomplete' AND a.status = 'scheduled'`,
      );
    } catch (error) {
      console.error('Incomplete attendance job failed:', error.message);
    }
  };
  void run();
  const timer = setInterval(() => {
    const now = new Date();
    if (now.getHours() === 0 && now.getMinutes() < 5) void run();
  }, 60 * 1000);
  timer.unref();
}

export function startPicketReminderJob() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const clockRows = await query(
        `SELECT EXTRACT(HOUR FROM NOW() AT TIME ZONE 'Asia/Jakarta')::integer AS hour,
           (CURRENT_DATE + INTERVAL '1 day')::date::text AS tomorrow`,
      );
      const clock = clockRows[0];
      if (!clock || Number(clock.hour) !== 21) return;

      const tomorrow = clock.tomorrow;
      await syncRotationSchedulesForDateRange(tomorrow, tomorrow);

      const holidayRows = await query(
        `SELECT 1 FROM picket_holidays WHERE ?::date BETWEEN start_date AND end_date LIMIT 1`,
        [tomorrow],
      );
      if (holidayRows[0]) return;

      const targets = await query(
        `SELECT DISTINCT a.user_id, s.room_name
         FROM picket_schedule_assignments a
         JOIN picket_schedules s ON s.id = a.picket_schedule_id
         JOIN users u ON u.id = a.user_id AND u.status = 'active' AND u.deleted_at IS NULL
         WHERE s.schedule_date = ?::date
           AND s.deleted_at IS NULL
           AND a.status = 'scheduled'
           AND NOT EXISTS (
             SELECT 1 FROM push_reminder_logs l
             WHERE l.schedule_date = ?::date AND l.user_id = a.user_id
           )`,
        [tomorrow, tomorrow],
      );

      for (const row of targets) {
        const userId = Number(row.user_id);
        await sendPushToUsers([userId], {
          title: 'Pengingat Piket Besok · LabInfor',
          body: `Besok (${tomorrow}) jadwal piket kamu pukul 07:30–17:00 di ${row.room_name}. Siapkan dirimu ya!`,
          url: '/schedule',
          tag: `picket-reminder-${tomorrow}-${userId}`,
        });
        await query(
          `INSERT INTO push_reminder_logs (schedule_date, user_id)
           VALUES (?::date, ?)
           ON CONFLICT (schedule_date, user_id) DO NOTHING`,
          [tomorrow, userId],
        );
      }
    } catch (error) {
      console.error('Picket reminder job failed:', error?.message || error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => void run(), 60 * 1000);
  timer.unref();
}
