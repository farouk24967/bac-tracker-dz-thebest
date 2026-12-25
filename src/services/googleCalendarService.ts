import { ScheduledSession } from '../types';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export class CalendarAuthError extends Error {
  constructor(message = 'La session Google Calendar a expiré. Reconnecte-toi pour continuer.') {
    super(message);
    this.name = 'CalendarAuthError';
  }
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  location?: string;
  status?: string;
  start: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
}

function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Algiers';
  } catch {
    return 'Africa/Algiers';
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDateTime(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00`;
}

export function buildEventPayload(session: Pick<ScheduledSession, 'title' | 'date' | 'startTime' | 'duration' | 'description' | 'subjectId'>) {
  const [year, month, day] = session.date.split('-').map(Number);
  const [hours, minutes] = (session.startTime || '08:00').split(':').map(Number);
  const durationMinutes = Number.isFinite(session.duration) && session.duration > 0 ? session.duration : 60;

  const startDate = new Date(year, (month || 1) - 1, day || 1, hours || 8, minutes || 0, 0);
  const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000);
  const timeZone = getLocalTimeZone();

  const descriptionParts: string[] = [];
  if (session.subjectId) {
    descriptionParts.push(`Matière : ${session.subjectId}`);
  }
  if (session.description?.trim()) {
    descriptionParts.push(session.description.trim());
  }
  descriptionParts.push('— Planifié depuis Bac Tracker');

  return {
    summary: session.title || (session.subjectId ? `Révision : ${session.subjectId}` : 'Session de révision'),
    description: descriptionParts.join('\n\n'),
    start: {
      dateTime: formatLocalDateTime(startDate),
      timeZone,
    },
    end: {
      dateTime: formatLocalDateTime(endDate),
      timeZone,
    },
    reminders: {
      useDefault: true,
    },
  };
}

export function safeExternalUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

async function calendarFetch<T = any>(
  accessToken: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${CALENDAR_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 401) {
    throw new CalendarAuthError();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data?.error?.message ||
      `Erreur Google Calendar (${response.status})`;
    throw new Error(message);
  }

  return data as T;
}

export async function fetchCalendarEvents(
  accessToken: string,
  timeMin: Date,
  timeMax: Date
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '100',
  });

  const data = await calendarFetch<{ items?: GoogleCalendarEvent[] }>(
    accessToken,
    `/calendars/primary/events?${params.toString()}`
  );

  return Array.isArray(data?.items)
    ? data.items.filter((event) => event.status !== 'cancelled')
    : [];
}

export async function createCalendarEvent(
  accessToken: string,
  session: Pick<ScheduledSession, 'title' | 'date' | 'startTime' | 'duration' | 'description' | 'subjectId'>
): Promise<GoogleCalendarEvent> {
  const body = buildEventPayload(session);
  return calendarFetch<GoogleCalendarEvent>(accessToken, '/calendars/primary/events', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateCalendarEvent(
  accessToken: string,
  eventId: string,
  session: Pick<ScheduledSession, 'title' | 'date' | 'startTime' | 'duration' | 'description' | 'subjectId'>
): Promise<GoogleCalendarEvent> {
  const body = buildEventPayload(session);
  return calendarFetch<GoogleCalendarEvent>(
    accessToken,
    `/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  await calendarFetch<void>(
    accessToken,
    `/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
    }
  );
}

export function eventToSessionDraft(event: GoogleCalendarEvent) {
  const startRaw = event.start?.dateTime || event.start?.date;
  const endRaw = event.end?.dateTime || event.end?.date;
  const isAllDay = !event.start?.dateTime && Boolean(event.start?.date);

  const startDate = startRaw ? new Date(startRaw) : new Date();
  const endDate = endRaw ? new Date(endRaw) : new Date(startDate.getTime() + 60 * 60 * 1000);

  const date = isAllDay && event.start?.date
    ? event.start.date
    : `${startDate.getFullYear()}-${pad2(startDate.getMonth() + 1)}-${pad2(startDate.getDate())}`;

  const startTime = isAllDay
    ? '08:00'
    : `${pad2(startDate.getHours())}:${pad2(startDate.getMinutes())}`;

  const diffMin = Math.round((endDate.getTime() - startDate.getTime()) / 60000);
  const duration = isAllDay ? 60 : Math.max(15, Math.min(480, diffMin || 60));

  return {
    title: event.summary || 'Événement Google Calendar',
    date,
    startTime,
    duration,
    description: event.description || '',
    subjectId: 'Google Calendar',
    googleEventId: event.id,
    googleEventLink: safeExternalUrl(event.htmlLink),
  };
}
