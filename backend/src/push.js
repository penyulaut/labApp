import * as webpush from 'web-push';
import { query } from './db.js';

let cachedVapid = null;

function getVapidSubject() {
  const raw = (process.env.VAPID_SUBJECT || process.env.ADMIN_EMAIL || 'admin@labinfor.local').trim();
  if (raw.startsWith('mailto:') || raw.startsWith('https://')) {
    return raw;
  }
  return `mailto:${raw}`;
}

export async function ensureVapidKeys() {
  if (cachedVapid) return cachedVapid;

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = getVapidSubject();

  if (envPub && envPriv) {
    webpush.setVapidDetails(subject, envPub, envPriv);
    cachedVapid = { publicKey: envPub, privateKey: envPriv, subject };
    return cachedVapid;
  }

  const existing = await query(
    `SELECT setting_key, setting_value
     FROM app_settings
     WHERE setting_key IN ('vapid_public_key', 'vapid_private_key')`,
  );
  const map = new Map(existing.map((row) => [row.setting_key, row.setting_value]));
  let publicKey = map.get('vapid_public_key');
  let privateKey = map.get('vapid_private_key');

  if (!publicKey || !privateKey) {
    const generated = webpush.generateVAPIDKeys();
    await query(
      `INSERT INTO app_settings (setting_key, setting_value)
       VALUES ('vapid_public_key', ?), ('vapid_private_key', ?)
       ON CONFLICT (setting_key) DO NOTHING`,
      [generated.publicKey, generated.privateKey],
    );
    const reread = await query(
      `SELECT setting_key, setting_value
       FROM app_settings
       WHERE setting_key IN ('vapid_public_key', 'vapid_private_key')`,
    );
    const rereadMap = new Map(reread.map((row) => [row.setting_key, row.setting_value]));
    publicKey = rereadMap.get('vapid_public_key') || generated.publicKey;
    privateKey = rereadMap.get('vapid_private_key') || generated.privateKey;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  cachedVapid = { publicKey, privateKey, subject };
  return cachedVapid;
}

export async function getVapidPublicKey() {
  const { publicKey } = await ensureVapidKeys();
  return publicKey;
}

export async function sendPushNotification(subscriptions, payload) {
  if (!subscriptions.length) return { sent: 0, removed: 0 };
  await ensureVapidKeys();
  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    tag: payload.tag || 'labinfor-notification',
  });

  let sent = 0;
  let removed = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body,
        );
        sent += 1;
      } catch (error) {
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          removed += 1;
          await query(`DELETE FROM push_subscriptions WHERE endpoint = ?`, [sub.endpoint]).catch(() => {});
        } else {
          console.error('Web Push send error:', error?.statusCode || error?.message || error);
        }
      }
    }),
  );
  return { sent, removed };
}

export async function sendPushToUsers(userIds, payload) {
  try {
    let rows;
    if (Array.isArray(userIds)) {
      const cleanIds = userIds.map(Number).filter((id) => Number.isInteger(id) && id > 0);
      if (!cleanIds.length) return { sent: 0, removed: 0 };
      const placeholders = cleanIds.map(() => '?').join(',');
      rows = await query(
        `SELECT ps.endpoint, ps.p256dh, ps.auth
         FROM push_subscriptions ps
         JOIN users u ON u.id = ps.user_id
         WHERE ps.user_id IN (${placeholders}) AND u.status = 'active' AND u.deleted_at IS NULL`,
        cleanIds,
      );
    } else {
      rows = await query(
        `SELECT ps.endpoint, ps.p256dh, ps.auth
         FROM push_subscriptions ps
         JOIN users u ON u.id = ps.user_id
         WHERE u.status = 'active' AND u.deleted_at IS NULL`,
      );
    }
    return await sendPushNotification(rows, payload);
  } catch (error) {
    console.error('sendPushToUsers failed:', error?.message || error);
    return { sent: 0, removed: 0 };
  }
}
