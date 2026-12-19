export const STORAGE_KEYS = {
  entries: 'msj_entries_v1',
  customTriggers: 'msj_custom_triggers_v1',
  customHabits: 'msj_custom_habits_v1',
  theme: 'msj_theme_v1',
  demoMeta: 'msj_demo_meta_v1',
};

export const NOTE_MAX_LENGTH = 500;
export const TAG_MAX_LENGTH = 28;
export const MAX_TAGS_PER_TYPE = 8;

export const MOOD_SCALE = [
  { value: 1, label: 'Rough', description: 'Heavy or drained' },
  { value: 2, label: 'Low', description: 'Below baseline' },
  { value: 3, label: 'Okay', description: 'Steady and neutral' },
  { value: 4, label: 'Good', description: 'Light and positive' },
  { value: 5, label: 'Great', description: 'Energized and fulfilled' },
];

export const STRESS_SCALE = [
  { value: 1, label: 'Calm', description: 'At ease' },
  { value: 2, label: 'Mild', description: 'Manageable tension' },
  { value: 3, label: 'Moderate', description: 'Noticeable pressure' },
  { value: 4, label: 'High', description: 'Stretched thin' },
  { value: 5, label: 'Peak', description: 'Overwhelmed' },
];

export const DEFAULT_TRIGGERS = [
  'Work deadlines',
  'Poor sleep',
  'Meetings',
  'Finances',
  'Conflict',
  'News / social media',
  'Health',
  'Overcommitting',
];

export const DEFAULT_HABITS = [
  'Walk / exercise',
  '7+ hrs sleep',
  'Deep breathing',
  'Time outdoors',
  'Talked to a friend',
  'Screen break',
  'Healthy meal',
  'Journaling',
];

export const TIME_SLOTS = ['Morning', 'Afternoon', 'Evening'];

export function getMoodMeta(value) {
  return MOOD_SCALE.find((item) => item.value === Number(value)) || MOOD_SCALE[2];
}

export function getStressMeta(value) {
  return STRESS_SCALE.find((item) => item.value === Number(value)) || STRESS_SCALE[2];
}

/** Format a local Date object as YYYY-MM-DD without UTC shifting. */
export function toISODateLocal(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse YYYY-MM-DD strictly in local time. */
export function parseISODateLocal(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return null;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date;
}

export function addDaysISO(isoDate, deltaDays) {
  const base = parseISODateLocal(isoDate) || new Date();
  base.setDate(base.getDate() + deltaDays);
  return toISODateLocal(base);
}

export function formatReadableDate(isoDate, options = { weekday: 'short', month: 'short', day: 'numeric' }) {
  const parsed = parseISODateLocal(isoDate);
  if (!parsed) return isoDate;
  return parsed.toLocaleDateString(undefined, options);
}

export function formatShortDate(isoDate) {
  const parsed = parseISODateLocal(isoDate);
  if (!parsed) return isoDate;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getWeekdayName(isoDate) {
  const parsed = parseISODateLocal(isoDate);
  if (!parsed) return '';
  return parsed.toLocaleDateString(undefined, { weekday: 'short' });
}
