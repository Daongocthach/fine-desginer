import type { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Browsers ignore Cross-Origin-Opener-Policy and Origin-Agent-Cluster on
 * untrustworthy origins (plain HTTP on a LAN IP, e.g. runtime ports 9001+) and
 * log a console warning for every page. Send them only where they take effect:
 * HTTPS (behind nginx: `trust proxy` + X-Forwarded-Proto) and loopback.
 */
export function isTrustworthyRequest(req: Request): boolean {
  return req.secure || LOOPBACK_HOSTS.has(req.hostname);
}

export function securityHeaders(): RequestHandler {
  const trustworthy = helmet({ crossOriginResourcePolicy: false });
  const plainHttp = helmet({
    crossOriginResourcePolicy: false,
    crossOriginOpenerPolicy: false,
    originAgentCluster: false,
  });
  return (req: Request, res: Response, next: NextFunction) =>
    (isTrustworthyRequest(req) ? trustworthy : plainHttp)(req, res, next);
}
