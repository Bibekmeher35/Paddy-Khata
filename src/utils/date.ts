const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateOnly(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return 'Invalid Date';
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTimeOnly(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return 'Invalid Time';
  let hours = d.getHours();
  const minutes = pad2(d.getMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${pad2(hours)}:${minutes} ${ampm}`;
}

export function formatDateTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return 'Invalid Date & Time';
  return `${formatDateOnly(d)}, ${formatTimeOnly(d)}`;
}

export function toLocalDateInput(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toLocalTimeInput(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function combineLocalDateAndTime(dateStr: string, timeStr: string): string | null {
  const dateParts = dateStr.trim().split('-').map(Number);
  const timeParts = timeStr.trim().split(':').map(Number);
  if (dateParts.length !== 3 || timeParts.length < 2) return null;
  const [y, m, day] = dateParts;
  const [hh, mm] = timeParts;
  if ([y, m, day, hh, mm].some((n) => Number.isNaN(n))) return null;
  const combined = new Date(y, m - 1, day, hh, mm, 0, 0);
  if (Number.isNaN(combined.getTime())) return null;
  return combined.toISOString();
}

export function isSameLocalDay(iso: string, ref: Date = new Date()): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export type DateFilterPreset = 'today' | 'week' | 'month' | 'all' | 'custom';

export function getDateRangeBounds(
  preset: DateFilterPreset,
  customStartStr?: string,
  customEndStr?: string
): { start: Date | null; end: Date | null } {
  const now = new Date();
  if (preset === 'all') {
    return { start: null, end: null };
  }
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { start, end };
  }
  if (preset === 'week') {
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { start, end };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
  }
  // custom
  let start: Date | null = null;
  let end: Date | null = null;
  if (customStartStr && /^\d{4}-\d{2}-\d{2}$/.test(customStartStr.trim())) {
    const [y, m, d] = customStartStr.trim().split('-').map(Number);
    start = new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  if (customEndStr && /^\d{4}-\d{2}-\d{2}$/.test(customEndStr.trim())) {
    const [y, m, d] = customEndStr.trim().split('-').map(Number);
    end = new Date(y, m - 1, d, 23, 59, 59, 999);
  }
  return { start, end };
}

export function isWithinDateRange(
  iso: string,
  start: Date | null,
  end: Date | null
): boolean {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  if (start && t < start.getTime()) return false;
  if (end && t > end.getTime()) return false;
  return true;
}
