import type { Request, Response } from 'express';
import type { SiteNotification } from '../src/types/puskesmas.ts';

const publicClients = new Set<Response>();
const adminClients = new Set<Response>();

function initSseHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

function attachClient(req: Request, res: Response, pool: Set<Response>, eventName: string): void {
  initSseHeaders(res);
  res.write(`retry: 3000\n`);
  res.write(`event: connected\ndata: ${JSON.stringify({ stream: eventName, ts: Date.now() })}\n\n`);
  pool.add(res);

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(`: ping ${Date.now()}\n\n`);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    pool.delete(res);
  });
}

export function registerPublicSseClient(req: Request, res: Response): void {
  attachClient(req, res, publicClients, 'public');
}

export function registerAdminSseClient(req: Request, res: Response): void {
  attachClient(req, res, adminClients, 'admin');
}

function writeEvent(pool: Set<Response>, eventName: string, notification: SiteNotification): void {
  const payload = `id: ${notification.id}\nevent: ${eventName}\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const client of pool) {
    if (!client.writableEnded) {
      client.write(payload);
    } else {
      pool.delete(client);
    }
  }
}

export function broadcastPublicNotification(notification: SiteNotification): void {
  writeEvent(publicClients, 'portal-update', notification);
}

export function broadcastAdminNotification(notification: SiteNotification): void {
  writeEvent(adminClients, 'admin-update', notification);
}
