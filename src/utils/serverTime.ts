import { Language } from '../types/barnhem';

export interface VerifiedServerTimeSync {
  serverEpochMs: number;
  perfAnchorMs: number;
  source: 'server_header' | 'world_time_api' | 'fallback';
  verified: boolean;
}

export interface BangkokTimeParts {
  epochMs: number;
  dateKey: string; // YYYY-MM-DD in Asia/Bangkok
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  hhmm: string;
  hhmmss: string;
  minutesOfDay: number;
  readableTh: string;
  readableEn: string;
  isoUtc: string;
}

const BANGKOK_TZ = 'Asia/Bangkok';

/**
 * Fetches trusted server/network UTC time without trusting the device's local clock.
 * Pairs the returned epoch with monotonic `performance.now()` so changing the phone's
 * system time or timezone cannot alter elapsed seconds.
 */
export async function syncVerifiedServerTime(): Promise<VerifiedServerTimeSync> {
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    // 1. Primary: Same-origin HTTP server Date header (Cloud Run / Vite HTTP server, zero CORS issues)
    try {
      const t0 = performance.now();
      const resp = await fetch(`${window.location.origin}/?ts_sync=${Math.round(t0)}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      const t1 = performance.now();
      const dateHeader = resp.headers.get('date');
      if (dateHeader) {
        const parsedMs = Date.parse(dateHeader);
        if (Number.isFinite(parsedMs) && parsedMs > 1_700_000_000_000) {
          const halfRtt = Math.max(0, Math.round((t1 - t0) / 2));
          return {
            serverEpochMs: parsedMs + halfRtt,
            perfAnchorMs: t1,
            source: 'server_header',
            verified: true,
          };
        }
      }
    } catch {
      // fall through to public time API
    }

    // 2. Secondary: Public HTTPS time API
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const t0 = performance.now();
      const resp = await fetch('https://timeapi.io/api/time/current/zone?timeZone=Asia/Bangkok', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const t1 = performance.now();
      window.clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as {
          year?: number;
          month?: number;
          day?: number;
          hour?: number;
          minute?: number;
          seconds?: number;
        };
        if (
          typeof json.year === 'number' &&
          typeof json.month === 'number' &&
          typeof json.day === 'number' &&
          typeof json.hour === 'number' &&
          typeof json.minute === 'number' &&
          typeof json.seconds === 'number'
        ) {
          // Asia/Bangkok is fixed UTC+7 (no DST)
          const utcMs = Date.UTC(
            json.year,
            json.month - 1,
            json.day,
            json.hour - 7,
            json.minute,
            json.seconds
          );
          const halfRtt = Math.max(0, Math.round((t1 - t0) / 2));
          return {
            serverEpochMs: utcMs + halfRtt,
            perfAnchorMs: t1,
            source: 'world_time_api',
            verified: true,
          };
        }
      }
    } catch {
      // fall through to offline fallback
    }
  }

  return {
    serverEpochMs: Date.now(),
    perfAnchorMs: typeof performance !== 'undefined' ? performance.now() : 0,
    source: 'fallback',
    verified: false,
  };
}

export function getVerifiedEpochNow(sync: VerifiedServerTimeSync | null): number {
  if (!sync) return Date.now();
  const perfNow = typeof performance !== 'undefined' ? performance.now() : sync.perfAnchorMs;
  const elapsed = Math.max(0, perfNow - sync.perfAnchorMs);
  return sync.serverEpochMs + elapsed;
}

export function getBangkokTimeParts(epochMs: number, lang: Language = 'th'): BangkokTimeParts {
  const d = new Date(epochMs);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const partsMap: Record<string, string> = {};
  for (const part of formatter.formatToParts(d)) {
    if (part.type !== 'literal') {
      partsMap[part.type] = part.value;
    }
  }

  const year = Number(partsMap.year || d.getUTCFullYear());
  const month = Number(partsMap.month || d.getUTCMonth() + 1);
  const day = Number(partsMap.day || d.getUTCDate());
  let hour = Number(partsMap.hour || 0);
  if (hour === 24) hour = 0;
  const minute = Number(partsMap.minute || 0);
  const second = Number(partsMap.second || 0);

  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const readableTh = d.toLocaleDateString('th-TH', {
    timeZone: BANGKOK_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const readableEn = d.toLocaleDateString('en-US', {
    timeZone: BANGKOK_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return {
    epochMs,
    dateKey,
    year,
    month,
    day,
    hour,
    minute,
    second,
    hhmm: `${hh}:${mm}`,
    hhmmss: `${hh}:${mm}:${ss}`,
    minutesOfDay: hour * 60 + minute,
    readableTh: lang === 'en' ? readableEn : readableTh,
    readableEn,
    isoUtc: d.toISOString(),
  };
}

/**
 * Night Watch allowed check-in window: 01:00 - 03:00 Asia/Bangkok (60..180 mins inclusive).
 * Staff can check in at any moment inside this window without late penalty.
 */
export function isWithinNightWatchWindow(minutesOfDay: number): boolean {
  return minutesOfDay >= 1 * 60 && minutesOfDay <= 3 * 60;
}
