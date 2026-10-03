import type { IncomingMessage } from 'node:http';
import type { ConfigService } from '@nestjs/config';

/**
 * Browsers always send Origin on WebSocket requests and CORS does not apply,
 * so only configured origins (or the same host) may connect. Clients without
 * Origin are not browsers and still need a valid token.
 */
export function isWebSocketOriginAllowed(
  request: IncomingMessage,
  config: ConfigService,
): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  const allowed = config
    .get<string>('CORS_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (allowed.includes('*') || allowed.includes(origin)) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}
