import { randomBytes } from 'node:crypto';

const TICKET_TTL_MS = 60 * 1000;
const HEARTBEAT_MS = 25 * 1000;

const tickets = new Map();
const clients = new Set();

function cleanupExpiredTickets(now = Date.now()) {
  for (const [token, entry] of tickets.entries()) {
    if (entry.expiresAt <= now) {
      tickets.delete(token);
    }
  }
}

export function issueStreamTicket(userId) {
  const now = Date.now();
  cleanupExpiredTickets(now);
  const ticket = randomBytes(32).toString('hex');
  tickets.set(ticket, { userId: Number(userId), expiresAt: now + TICKET_TTL_MS });
  return ticket;
}

export function consumeStreamTicket(ticket) {
  if (typeof ticket !== 'string' || !ticket) return null;
  const entry = tickets.get(ticket);
  if (!entry) return null;
  tickets.delete(ticket);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}

export function registerSseClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  clients.add(res);
  const timer = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(timer);
      clients.delete(res);
    }
  }, HEARTBEAT_MS);
  timer.unref?.();

  req.on('close', () => {
    clearInterval(timer);
    clients.delete(res);
  });
}

export function broadcastEvent(topic, meta = {}) {
  if (!clients.size) return;
  const payload = JSON.stringify({ topic, ...meta, ts: Date.now() });
  const frame = `event: update\ndata: ${payload}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}
