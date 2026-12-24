import { Translations } from '../i18n';

// Connection failures (no internet, server not found, timeouts) as iOS,
// Android and browsers word them.
const NO_CONNECTION =
  /fetch failed|network request failed|network ?error|network issue|failed to fetch|load failed|hostname could not be found|not connected to the internet|appears to be offline|offline|timed? ?out|NSURLErrorDomain|ECONN|ENOTFOUND|EAI_AGAIN|could not connect to the server|couldn['’]?t reach|could not reach|connection (?:was )?lost|socket/i;
// The server answered but couldn't do the job (overloaded, restarting, down).
const SERVER_TROUBLE = /\b5\d\d\b|bad gateway|service unavailable|gateway time-?out|overloaded|upstream|server error/i;
// Text meant for developers, which means nothing to the person using the app.
const TECHNICAL =
  /exception|\.swift|\.java|\.kt\b|\(at |JSON|AI response|undefined|null is not|TypeError|SyntaxError|ReferenceError|stack|\[object |violates|row-level security|duplicate key|relation "|column "|permission denied|JWT|API error|\{"/i;

/**
 * What to tell people when something fails: plain words for connection and
 * server trouble, the app's own messages as they are, and a calm fallback for
 * anything technical.
 */
export function friendlyError(err: unknown, t: Translations, fallback?: string): string {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (NO_CONNECTION.test(message)) return t.errors.network;
  if (SERVER_TROUBLE.test(message)) return t.errors.server;
  if (!message.trim() || TECHNICAL.test(message)) return fallback ?? t.errors.generic;
  return message;
}
