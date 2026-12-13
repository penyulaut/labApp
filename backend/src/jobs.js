import { query } from './db.js';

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
