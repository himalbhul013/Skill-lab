import {
  STORAGE_KEYS,
  NOTE_MAX_LENGTH,
  TAG_MAX_LENGTH,
  TIME_SLOTS,
  toISODateLocal,
  addDaysISO,
  parseISODateLocal,
} from './config.js';

function safeParseJSON(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `entry_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeTag(tag) {
  if (typeof tag !== 'string') return '';
  return tag.trim().replace(/\s+/g, ' ').slice(0, TAG_MAX_LENGTH);
}

export function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const date = typeof raw.date === 'string' && parseISODateLocal(raw.date) ? raw.date : null;
  const mood = Number(raw.mood);
  const stress = Number(raw.stress);
  if (!date || !Number.isInteger(mood) || mood < 1 || mood > 5 || !Number.isInteger(stress) || stress < 1 || stress > 5) {
    return null;
  }

  const timeSlot = TIME_SLOTS.includes(raw.timeSlot) ? raw.timeSlot : 'Evening';
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, NOTE_MAX_LENGTH) : '';

  const cleanTagArray = (value) => {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const out = [];
    for (const item of value) {
      const cleaned = normalizeTag(item);
      const key = cleaned.toLowerCase();
      if (cleaned && !seen.has(key)) {
        seen.add(key);
        out.push(cleaned);
      }
    }
    return out;
  };

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
    date,
    timeSlot,
    mood,
    stress,
    triggers: cleanTagArray(raw.triggers),
    habits: cleanTagArray(raw.habits),
    note,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function sortEntriesDesc(entries) {
  const slotWeight = { Morning: 1, Afternoon: 2, Evening: 3 };
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const swDiff = (slotWeight[b.timeSlot] || 0) - (slotWeight[a.timeSlot] || 0);
    if (swDiff !== 0) return swDiff;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.entries);
    if (raw === null) return null; // Distinguishes first visit from explicitly empty list
    const parsed = safeParseJSON(raw, []);
    if (!Array.isArray(parsed)) return [];
    return sortEntriesDesc(parsed.map(sanitizeEntry).filter(Boolean));
  } catch {
    return [];
  }
}

export function saveEntries(entries) {
  try {
    const sorted = sortEntriesDesc(entries);
    localStorage.setItem(STORAGE_KEYS.entries, JSON.stringify(sorted));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to save to browser storage.' };
  }
}

export function loadCustomTags(key) {
  try {
    const parsed = safeParseJSON(localStorage.getItem(key), []);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeTag).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomTags(key, tags) {
  try {
    localStorage.setItem(key, JSON.stringify(tags));
  } catch {
    // Non-critical preference failure
  }
}

export function loadTheme(fallback = 'light') {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.theme);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore storage read failure
  }
  return fallback;
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme === 'dark' ? 'dark' : 'light');
  } catch {
    // Ignore
  }
}

export function loadDemoMeta() {
  try {
    return safeParseJSON(localStorage.getItem(STORAGE_KEYS.demoMeta), { isDemo: false, bannerDismissed: false });
  } catch {
    return { isDemo: false, bannerDismissed: false };
  }
}

export function saveDemoMeta(meta) {
  try {
    localStorage.setItem(STORAGE_KEYS.demoMeta, JSON.stringify(meta));
  } catch {
    // Ignore
  }
}

/** Realistic 14-day sample journal entries anchored relative to today. */
export function buildSampleEntries() {
  const today = toISODateLocal(new Date());
  const templates = [
    { offset: 13, timeSlot: 'Evening', mood: 3, stress: 3, triggers: ['Work deadlines'], habits: ['Walk / exercise'], note: 'Started the sprint feeling slightly behind, but an evening walk helped clear my head.' },
    { offset: 12, timeSlot: 'Evening', mood: 2, stress: 4, triggers: ['Work deadlines', 'Poor sleep'], habits: ['Screen break'], note: 'Only slept 5 hours and had back-to-back reviews. Need to close my laptop earlier tonight.' },
    { offset: 11, timeSlot: 'Evening', mood: 4, stress: 2, triggers: ['Meetings'], habits: ['7+ hrs sleep', 'Walk / exercise', 'Healthy meal'], note: 'Big difference after getting proper rest. Morning run set a steady tone.' },
    { offset: 10, timeSlot: 'Evening', mood: 4, stress: 2, triggers: [], habits: ['Time outdoors', 'Talked to a friend'], note: 'Grabbed coffee outside with a close friend. Felt genuinely recharged.' },
    { offset: 9, timeSlot: 'Evening', mood: 3, stress: 3, triggers: ['Finances'], habits: ['Journaling'], note: 'Reviewed monthly budget—slightly tense at first, then relieved to have a plan.' },
    { offset: 8, timeSlot: 'Evening', mood: 5, stress: 1, triggers: [], habits: ['7+ hrs sleep', 'Time outdoors', 'Walk / exercise'], note: 'Slow weekend morning with sunshine and zero rushing. Wish every day felt like this.' },
    { offset: 7, timeSlot: 'Evening', mood: 4, stress: 2, triggers: ['News / social media'], habits: ['Screen break', 'Healthy meal'], note: 'Caught myself doomscrolling in the afternoon and switched to cooking instead.' },
    { offset: 6, timeSlot: 'Evening', mood: 2, stress: 5, triggers: ['Work deadlines', 'Meetings', 'Overcommitting'], habits: [], note: 'Said yes to too many tasks on Monday. Felt drained by 4 PM with no break.' },
    { offset: 5, timeSlot: 'Evening', mood: 3, stress: 4, triggers: ['Poor sleep', 'Meetings'], habits: ['Deep breathing'], note: 'Tried five minutes of box breathing before the presentation and stayed calmer.' },
    { offset: 4, timeSlot: 'Evening', mood: 4, stress: 2, triggers: ['Work deadlines'], habits: ['7+ hrs sleep', 'Walk / exercise', 'Healthy meal'], note: 'Finished the hardest deliverable early and took a long walk after dinner.' },
    { offset: 3, timeSlot: 'Evening', mood: 3, stress: 3, triggers: ['Conflict'], habits: ['Talked to a friend', 'Journaling'], note: 'Awkward disagreement earlier in the day, but talking it through gave me perspective.' },
    { offset: 2, timeSlot: 'Evening', mood: 5, stress: 1, triggers: [], habits: ['7+ hrs sleep', 'Time outdoors', 'Deep breathing'], note: 'Protected my morning routine and got outside at lunch. Focus and mood were great.' },
    { offset: 1, timeSlot: 'Evening', mood: 4, stress: 2, triggers: ['News / social media'], habits: ['Walk / exercise', 'Screen break'], note: 'Muted notifications after 7 PM and actually relaxed before bed.' },
    { offset: 0, timeSlot: 'Evening', mood: 4, stress: 2, triggers: ['Meetings'], habits: ['Deep breathing', 'Journaling'], note: 'Steady energy today. Short breaks between calls kept stress manageable.' },
  ];

  return sortEntriesDesc(
    templates.map((t, index) => ({
      id: `sample_${index + 1}_${addDaysISO(today, -t.offset)}`,
      date: addDaysISO(today, -t.offset),
      timeSlot: t.timeSlot,
      mood: t.mood,
      stress: t.stress,
      triggers: t.triggers,
      habits: t.habits,
      note: t.note,
      updatedAt: new Date(Date.now() - t.offset * 86400000).toISOString(),
    }))
  );
}

export function entriesToCSV(entries) {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = ['Date', 'Part of Day', 'Mood (1-5)', 'Stress (1-5)', 'Stress Triggers', 'Positive Habits', 'Note'];
  const rows = sortEntriesDesc(entries).map((entry) => [
    entry.date,
    entry.timeSlot,
    entry.mood,
    entry.stress,
    entry.triggers.join('; '),
    entry.habits.join('; '),
    entry.note,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}

export function validateImportPayload(parsed) {
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.entries)
      ? parsed.entries
      : null;

  if (!list) {
    return { ok: false, error: 'JSON file must contain an array of entries or an { entries: [...] } object.' };
  }

  const valid = list.map(sanitizeEntry).filter(Boolean);
  if (valid.length === 0 && list.length > 0) {
    return { ok: false, error: 'No valid journal entries found in the selected file.' };
  }

  return { ok: true, entries: sortEntriesDesc(valid), skipped: list.length - valid.length };
}
