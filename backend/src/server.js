import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import { pool } from './db.js';
import { startIncompleteAttendanceJob, startPicketReminderJob } from './jobs.js';

process.env.TZ = 'Asia/Jakarta';
const port = Number(process.env.PORT || 3000);
const server = createServer(app);

server.listen(port, '0.0.0.0', () => {
  console.log(`LabAssist API listening on port ${port} (${process.env.TZ}).`);
});

const stop = async (signal) => {
  console.log(`Received ${signal}; shutting down.`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};

process.on('SIGINT', () => void stop('SIGINT'));
process.on('SIGTERM', () => void stop('SIGTERM'));
startIncompleteAttendanceJob();
startPicketReminderJob();
