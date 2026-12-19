import { toISODateLocal, addDaysISO, formatShortDate, parseISODateLocal } from './config.js';

function average(nums) {
  if (!nums.length) return null;
  return nums.reduce((sum, n) => sum + n, 0) / nums.length;
}

function round1(value) {
  return value === null ? null : Math.round(value * 10) / 10;
}

/**
 * Aggregates multiple entries logged on the same day into one daily point.
 */
export function getDailySeries(entries, days, endDate = toISODateLocal(new Date())) {
  const grouped = new Map();
  for (const entry of entries) {
    if (!grouped.has(entry.date)) grouped.set(entry.date, []);
    grouped.get(entry.date).push(entry);
  }

  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = addDaysISO(endDate, -i);
    const dayEntries = grouped.get(date) || [];
    series.push({
      date,
      label: formatShortDate(date),
      count: dayEntries.length,
      mood: dayEntries.length ? round1(average(dayEntries.map((e) => e.mood))) : null,
      stress: dayEntries.length ? round1(average(dayEntries.map((e) => e.stress))) : null,
      entries: dayEntries,
    });
  }
  return series;
}

export function filterEntriesInWindow(entries, days, endOffsetDays = 0) {
  const today = toISODateLocal(new Date());
  const endDate = addDaysISO(today, -endOffsetDays);
  const startDate = addDaysISO(endDate, -(days - 1));
  return entries.filter((e) => e.date >= startDate && e.date <= endDate);
}

/**
 * Calculates current consecutive-day logging streak ending today or yesterday.
 */
export function computeStreak(entries) {
  if (!entries.length) return 0;
  const uniqueDates = new Set(entries.map((e) => e.date));
  const today = toISODateLocal(new Date());
  const yesterday = addDaysISO(today, -1);

  let cursor = uniqueDates.has(today) ? today : uniqueDates.has(yesterday) ? yesterday : null;
  if (!cursor) return 0;

  let streak = 0;
  while (uniqueDates.has(cursor)) {
    streak += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

/**
 * Computes stress impact for trigger tags and mood lift for positive habit tags.
 */
export function computeTagImpact(entries, fieldName) {
  const overallMood = average(entries.map((e) => e.mood));
  const overallStress = average(entries.map((e) => e.stress));
  const buckets = new Map();

  for (const entry of entries) {
    const tags = Array.isArray(entry[fieldName]) ? entry[fieldName] : [];
    for (const tag of tags) {
      const key = tag.toLowerCase();
      if (!buckets.has(key)) {
        buckets.set(key, { name: tag, moods: [], stresses: [] });
      }
      const bucket = buckets.get(key);
      bucket.moods.push(entry.mood);
      bucket.stresses.push(entry.stress);
    }
  }

  const results = [];
  for (const bucket of buckets.values()) {
    const avgMood = average(bucket.moods);
    const avgStress = average(bucket.stresses);
    results.push({
      name: bucket.name,
      count: bucket.moods.length,
      avgMood: round1(avgMood),
      avgStress: round1(avgStress),
      moodDelta: overallMood !== null ? round1(avgMood - overallMood) : 0,
      stressDelta: overallStress !== null ? round1(avgStress - overallStress) : 0,
    });
  }

  if (fieldName === 'triggers') {
    // Rank by stress intensity weighted gently by frequency
    return results.sort((a, b) => {
      if (b.avgStress !== a.avgStress) return b.avgStress - a.avgStress;
      return b.count - a.count;
    });
  }

  // Habits: rank by highest mood, then lowest stress
  return results.sort((a, b) => {
    if (b.avgMood !== a.avgMood) return b.avgMood - a.avgMood;
    if (a.avgStress !== b.avgStress) return a.avgStress - b.avgStress;
    return b.count - a.count;
  });
}

export function computeWeekdayStats(entries) {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const buckets = labels.map((label) => ({ label, moods: [], stresses: [] }));

  for (const entry of entries) {
    const d = parseISODateLocal(entry.date);
    if (!d) continue;
    // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const idx = (d.getDay() + 6) % 7;
    buckets[idx].moods.push(entry.mood);
    buckets[idx].stresses.push(entry.stress);
  }

  return buckets.map((b) => ({
    label: b.label,
    count: b.moods.length,
    avgMood: round1(average(b.moods)),
    avgStress: round1(average(b.stresses)),
  }));
}

export function computeMoodDistribution(entries) {
  const counts = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: entries.filter((e) => e.mood === rating).length,
    share: entries.length ? Math.round((entries.filter((e) => e.mood === rating).length / entries.length) * 100) : 0,
  }));
  return counts;
}

export function computeWindowAnalytics(entries, days = 7) {
  const currentEntries = filterEntriesInWindow(entries, days, 0);
  const previousEntries = filterEntriesInWindow(entries, days, days);

  const avgMood = round1(average(currentEntries.map((e) => e.mood)));
  const avgStress = round1(average(currentEntries.map((e) => e.stress)));
  const prevMood = round1(average(previousEntries.map((e) => e.mood)));
  const prevStress = round1(average(previousEntries.map((e) => e.stress)));

  const uniqueDays = new Set(currentEntries.map((e) => e.date)).size;
  const calmDays = new Set(
    currentEntries.filter((e) => e.stress <= 2).map((e) => e.date)
  ).size;

  const triggerImpacts = computeTagImpact(currentEntries, 'triggers');
  const habitImpacts = computeTagImpact(currentEntries, 'habits');
  const weekdayStats = computeWeekdayStats(currentEntries);
  const moodDistribution = computeMoodDistribution(currentEntries);
  const series = getDailySeries(currentEntries, days);

  return {
    days,
    entries: currentEntries,
    totalEntries: currentEntries.length,
    uniqueDays,
    coveragePct: Math.min(100, Math.round((uniqueDays / days) * 100)),
    calmDays,
    avgMood,
    avgStress,
    moodDelta: avgMood !== null && prevMood !== null ? round1(avgMood - prevMood) : null,
    stressDelta: avgStress !== null && prevStress !== null ? round1(avgStress - prevStress) : null,
    triggerImpacts,
    habitImpacts,
    weekdayStats,
    moodDistribution,
    series,
    takeaways: buildTakeaways({
      days,
      currentEntries,
      avgMood,
      avgStress,
      moodDelta: avgMood !== null && prevMood !== null ? round1(avgMood - prevMood) : null,
      stressDelta: avgStress !== null && prevStress !== null ? round1(avgStress - prevStress) : null,
      triggerImpacts,
      habitImpacts,
      weekdayStats,
    }),
  };
}

function buildTakeaways({
  days,
  currentEntries,
  avgMood,
  avgStress,
  moodDelta,
  stressDelta,
  triggerImpacts,
  habitImpacts,
  weekdayStats,
}) {
  if (currentEntries.length === 0) {
    return [
      {
        kind: 'rhythm',
        label: 'Getting started',
        title: `No logs in the last ${days} days`,
        detail: 'Add a quick check-in from the Journal tab to unlock trigger and habit patterns.',
      },
    ];
  }

  const takeaways = [];

  if (triggerImpacts.length > 0) {
    const top = triggerImpacts[0];
    takeaways.push({
      kind: 'trigger',
      label: 'Top stress trigger',
      title: `${top.name} (${top.avgStress}/5 avg stress)`,
      detail: `Logged ${top.count} ${top.count === 1 ? 'time' : 'times'} in this ${days}-day window with an average mood of ${top.avgMood}/5.`,
    });
  } else {
    takeaways.push({
      kind: 'trigger',
      label: 'Triggers',
      title: 'No stress triggers tagged yet',
      detail: 'Tag factors like Work deadlines or Poor sleep to spot what spikes your stress.',
    });
  }

  if (habitImpacts.length > 0) {
    const best = habitImpacts[0];
    const liftText = best.moodDelta > 0 ? ` (+${best.moodDelta} vs your average)` : '';
    takeaways.push({
      kind: 'habit',
      label: 'Strongest positive habit',
      title: `${best.name} (${best.avgMood}/5 avg mood)`,
      detail: `Practiced ${best.count} ${best.count === 1 ? 'time' : 'times'}${liftText}, with avg stress at ${best.avgStress}/5.`,
    });
  } else {
    takeaways.push({
      kind: 'habit',
      label: 'Positive habits',
      title: 'No habits tagged yet',
      detail: 'Check off supportive routines like walking or 7+ hrs sleep to see what lifts your mood.',
    });
  }

  const activeDays = weekdayStats.filter((d) => d.count > 0);
  if (activeDays.length >= 2) {
    const peakStressDay = [...activeDays].sort((a, b) => b.avgStress - a.avgStress)[0];
    const bestMoodDay = [...activeDays].sort((a, b) => b.avgMood - a.avgMood)[0];
    takeaways.push({
      kind: 'rhythm',
      label: 'Weekly rhythm',
      title: `${bestMoodDay.label} felt brightest; ${peakStressDay.label} felt heaviest`,
      detail: `${bestMoodDay.label} averaged ${bestMoodDay.avgMood}/5 mood while ${peakStressDay.label} averaged ${peakStressDay.avgStress}/5 stress.`,
    });
  } else if (moodDelta !== null || stressDelta !== null) {
    const mPart = moodDelta !== null ? `mood ${moodDelta >= 0 ? 'up' : 'down'} ${Math.abs(moodDelta)}` : '';
    const sPart = stressDelta !== null ? `stress ${stressDelta <= 0 ? 'down' : 'up'} ${Math.abs(stressDelta)}` : '';
    takeaways.push({
      kind: 'rhythm',
      label: 'Trend shift',
      title: 'Compared with the previous period',
      detail: `Avg mood is ${avgMood}/5 and avg stress is ${avgStress}/5 (${[mPart, sPart].filter(Boolean).join(', ')}).`,
    });
  } else {
    takeaways.push({
      kind: 'rhythm',
      label: 'Keep logging',
      title: `${currentEntries.length} ${currentEntries.length === 1 ? 'entry' : 'entries'} logged`,
      detail: 'Log a few more days this week to reveal your weekday mood and stress rhythm.',
    });
  }

  return takeaways;
}
