import {
  STORAGE_KEYS,
  DEFAULT_TRIGGERS,
  DEFAULT_HABITS,
  NOTE_MAX_LENGTH,
  TAG_MAX_LENGTH,
  getMoodMeta,
  getStressMeta,
  toISODateLocal,
  parseISODateLocal,
} from './config.js';
import {
  generateId,
  normalizeTag,
  sortEntriesDesc,
  loadEntries,
  saveEntries,
  loadCustomTags,
  saveCustomTags,
  loadTheme,
  saveTheme,
  loadDemoMeta,
  saveDemoMeta,
  buildSampleEntries,
  entriesToCSV,
  validateImportPayload,
} from './storage.js';
import { computeStreak, computeWindowAnalytics } from './analytics.js';
import {
  renderTrendChart,
  renderImpactBars,
  renderWeekdayChart,
  renderMoodDistribution,
} from './charts.js';
import {
  escapeHtml,
  renderRatingSelector,
  renderChipSelector,
  renderRecentEntries,
  renderHistoryEntries,
  renderTakeaways,
  formatDeltaBadge,
  showToast,
  openConfirmModal,
  triggerFileDownload,
} from './ui.js';

const state = {
  entries: [],
  customTriggers: [],
  customHabits: [],
  selectedMood: null,
  selectedStress: null,
  selectedTriggers: [],
  selectedHabits: [],
  editingId: null,
  activeView: 'journal',
  insightsRange: 7,
  demoMeta: { isDemo: false, bannerDismissed: false },
  runtimeConfig: {
    appName: 'Mood and Stress Journal',
    defaultTheme: 'light',
    enableDemoSeed: true,
  },
};

function getAllTriggers() {
  return mergeUniqueTags(DEFAULT_TRIGGERS, state.customTriggers);
}

function getAllHabits() {
  return mergeUniqueTags(DEFAULT_HABITS, state.customHabits);
}

function mergeUniqueTags(base, custom) {
  const seen = new Set();
  const result = [];
  for (const tag of [...base, ...custom]) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }
  return result;
}

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  saveTheme(resolved);
  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-label', resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
}

async function fetchRuntimeConfig() {
  try {
    const res = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const data = await res.json();
    if (data && typeof data === 'object') {
      if (typeof data.appName === 'string' && data.appName.trim()) {
        state.runtimeConfig.appName = data.appName.trim();
        document.title = state.runtimeConfig.appName;
        const titleEl = document.getElementById('app-title');
        if (titleEl) titleEl.textContent = state.runtimeConfig.appName;
      }
      if (data.defaultTheme === 'dark' || data.defaultTheme === 'light') {
        state.runtimeConfig.defaultTheme = data.defaultTheme;
      }
      if (typeof data.enableDemoSeed === 'boolean') {
        state.runtimeConfig.enableDemoSeed = data.enableDemoSeed;
      }
    }
  } catch {
    // Expected when served statically (e.g., GitHub Pages or file server without Node API)
  }
}

function switchView(viewName) {
  if (!['journal', 'insights', 'history'].includes(viewName)) return;
  state.activeView = viewName;

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  document.querySelectorAll('[data-view-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.viewPanel !== viewName;
  });

  if (viewName === 'insights') renderInsights();
  if (viewName === 'history') renderHistory();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearFormErrors() {
  ['error-date', 'error-mood', 'error-stress', 'error-note'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
}

function updateNoteCounter() {
  const noteInput = document.getElementById('entry-note');
  const counter = document.getElementById('note-counter');
  if (noteInput && counter) {
    counter.textContent = `${noteInput.value.length} / ${NOTE_MAX_LENGTH}`;
  }
}

function updateRatingReadouts() {
  const moodReadout = document.getElementById('mood-readout');
  const stressReadout = document.getElementById('stress-readout');
  if (moodReadout) {
    moodReadout.textContent = state.selectedMood
      ? `${state.selectedMood}/5 · ${getMoodMeta(state.selectedMood).label}`
      : 'Select 1–5';
  }
  if (stressReadout) {
    stressReadout.textContent = state.selectedStress
      ? `${state.selectedStress}/5 · ${getStressMeta(state.selectedStress).label}`
      : 'Select 1–5';
  }
}

function renderFormControls() {
  renderRatingSelector(document.getElementById('mood-selector'), 'mood', state.selectedMood);
  renderRatingSelector(document.getElementById('stress-selector'), 'stress', state.selectedStress);
  renderChipSelector(document.getElementById('trigger-chips'), getAllTriggers(), state.selectedTriggers, 'trigger');
  renderChipSelector(document.getElementById('habit-chips'), getAllHabits(), state.selectedHabits, 'habit');
  updateRatingReadouts();
  updateNoteCounter();
}

function resetForm() {
  state.editingId = null;
  state.selectedMood = null;
  state.selectedStress = null;
  state.selectedTriggers = [];
  state.selectedHabits = [];

  const form = document.getElementById('entry-form');
  if (form) form.reset();

  const idInput = document.getElementById('entry-id');
  if (idInput) idInput.value = '';

  const dateInput = document.getElementById('entry-date');
  const today = toISODateLocal(new Date());
  if (dateInput) {
    dateInput.max = today;
    dateInput.value = today;
  }

  const slotSelect = document.getElementById('entry-time-slot');
  if (slotSelect) slotSelect.value = 'Evening';

  document.getElementById('form-mode-label').textContent = 'Daily check-in';
  document.getElementById('journal-heading').textContent = 'How are you feeling today?';
  document.getElementById('save-entry-btn').textContent = 'Save check-in';
  document.getElementById('cancel-edit-btn').hidden = true;

  clearFormErrors();
  renderFormControls();
}

function startEditEntry(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;

  state.editingId = entry.id;
  state.selectedMood = entry.mood;
  state.selectedStress = entry.stress;
  state.selectedTriggers = [...entry.triggers];
  state.selectedHabits = [...entry.habits];

  // Ensure any historical custom tags show up in chip selectors
  const allTriggerKeys = new Set(getAllTriggers().map((t) => t.toLowerCase()));
  entry.triggers.forEach((tag) => {
    if (!allTriggerKeys.has(tag.toLowerCase())) {
      state.customTriggers.push(tag);
      allTriggerKeys.add(tag.toLowerCase());
    }
  });
  const allHabitKeys = new Set(getAllHabits().map((t) => t.toLowerCase()));
  entry.habits.forEach((tag) => {
    if (!allHabitKeys.has(tag.toLowerCase())) {
      state.customHabits.push(tag);
      allHabitKeys.add(tag.toLowerCase());
    }
  });

  document.getElementById('entry-id').value = entry.id;
  document.getElementById('entry-date').value = entry.date;
  document.getElementById('entry-time-slot').value = entry.timeSlot;
  document.getElementById('entry-note').value = entry.note || '';

  document.getElementById('form-mode-label').textContent = 'Editing entry';
  document.getElementById('journal-heading').textContent = `Update ${entry.date}`;
  document.getElementById('save-entry-btn').textContent = 'Update check-in';
  document.getElementById('cancel-edit-btn').hidden = false;

  clearFormErrors();
  renderFormControls();
  switchView('journal');
  document.getElementById('entry-note').focus();
}

function validateForm() {
  clearFormErrors();
  const dateInput = document.getElementById('entry-date');
  const noteInput = document.getElementById('entry-note');
  const today = toISODateLocal(new Date());
  let isValid = true;

  if (!dateInput.value || !parseISODateLocal(dateInput.value)) {
    document.getElementById('error-date').textContent = 'Please select a valid date.';
    isValid = false;
  } else if (dateInput.value > today) {
    document.getElementById('error-date').textContent = 'Future dates cannot be logged yet.';
    isValid = false;
  }

  if (!state.selectedMood || state.selectedMood < 1 || state.selectedMood > 5) {
    document.getElementById('error-mood').textContent = 'Choose a mood rating from 1 to 5.';
    isValid = false;
  }

  if (!state.selectedStress || state.selectedStress < 1 || state.selectedStress > 5) {
    document.getElementById('error-stress').textContent = 'Choose a stress level from 1 to 5.';
    isValid = false;
  }

  if (noteInput.value.length > NOTE_MAX_LENGTH) {
    document.getElementById('error-note').textContent = `Keep your note under ${NOTE_MAX_LENGTH} characters.`;
    isValid = false;
  }

  return isValid;
}

function handleFormSubmit(event) {
  event.preventDefault();
  if (!validateForm()) {
    showToast('Please complete the highlighted fields.', true);
    return;
  }

  const date = document.getElementById('entry-date').value;
  const timeSlot = document.getElementById('entry-time-slot').value;
  const note = document.getElementById('entry-note').value.trim().slice(0, NOTE_MAX_LENGTH);

  const payload = {
    id: state.editingId || generateId(),
    date,
    timeSlot,
    mood: state.selectedMood,
    stress: state.selectedStress,
    triggers: [...state.selectedTriggers],
    habits: [...state.selectedHabits],
    note,
    updatedAt: new Date().toISOString(),
  };

  let nextEntries;
  if (state.editingId) {
    nextEntries = state.entries.map((item) => (item.id === state.editingId ? payload : item));
  } else {
    nextEntries = [payload, ...state.entries];
  }

  const result = saveEntries(nextEntries);
  if (!result.ok) {
    showToast(`Could not save entry: ${result.error}`, true);
    return;
  }

  state.entries = sortEntriesDesc(nextEntries);
  if (state.demoMeta.isDemo) {
    state.demoMeta.isDemo = false;
    saveDemoMeta(state.demoMeta);
  }

  const wasEdit = Boolean(state.editingId);
  resetForm();
  renderAll();
  showToast(wasEdit ? 'Journal entry updated.' : 'Daily check-in saved.');
}

function addCustomTag(kind) {
  const inputId = kind === 'trigger' ? 'custom-trigger-input' : 'custom-habit-input';
  const input = document.getElementById(inputId);
  const tag = normalizeTag(input.value);
  if (!tag) return;

  if (tag.length > TAG_MAX_LENGTH) {
    showToast(`Tags must be ${TAG_MAX_LENGTH} characters or less.`, true);
    return;
  }

  const list = kind === 'trigger' ? getAllTriggers() : getAllHabits();
  const existing = list.find((t) => t.toLowerCase() === tag.toLowerCase());
  const finalTag = existing || tag;

  if (!existing) {
    if (kind === 'trigger') {
      state.customTriggers.push(tag);
      saveCustomTags(STORAGE_KEYS.customTriggers, state.customTriggers);
    } else {
      state.customHabits.push(tag);
      saveCustomTags(STORAGE_KEYS.customHabits, state.customHabits);
    }
  }

  const targetSelected = kind === 'trigger' ? state.selectedTriggers : state.selectedHabits;
  if (!targetSelected.some((t) => t.toLowerCase() === finalTag.toLowerCase())) {
    targetSelected.push(finalTag);
  }

  input.value = '';
  renderFormControls();
  populateTagFilter();
}

function renderDemoBanner() {
  const banner = document.getElementById('demo-banner');
  if (!banner) return;
  banner.hidden = !(state.demoMeta.isDemo && !state.demoMeta.bannerDismissed && state.entries.length > 0);
}

function renderHeaderAndSnapshot() {
  const streak = computeStreak(state.entries);
  const streakText = document.getElementById('streak-text');
  if (streakText) {
    streakText.textContent = `${streak}-day streak`;
  }

  const weekly = computeWindowAnalytics(state.entries, 7);
  document.getElementById('quick-avg-mood').textContent = weekly.avgMood !== null ? weekly.avgMood.toFixed(1) : '—';
  document.getElementById('quick-avg-stress').textContent = weekly.avgStress !== null ? weekly.avgStress.toFixed(1) : '—';
  formatDeltaBadge(document.getElementById('quick-mood-delta'), weekly.moodDelta, false);
  formatDeltaBadge(document.getElementById('quick-stress-delta'), weekly.stressDelta, true);

  renderTrendChart(document.getElementById('quick-trend-chart'), weekly.series, { height: 195, width: 520 });
  renderRecentEntries(document.getElementById('recent-entries-list'), state.entries);
}

function renderInsights() {
  const analytics = computeWindowAnalytics(state.entries, state.insightsRange);

  document.getElementById('ins-avg-mood').textContent = analytics.avgMood !== null ? analytics.avgMood.toFixed(1) : '—';
  document.getElementById('ins-avg-stress').textContent = analytics.avgStress !== null ? analytics.avgStress.toFixed(1) : '—';
  document.getElementById('ins-total-entries').textContent = String(analytics.totalEntries);
  document.getElementById('ins-coverage-sub').textContent = `${analytics.coveragePct}% of ${analytics.days} days logged`;
  document.getElementById('ins-calm-days').textContent = String(analytics.calmDays);

  formatDeltaBadge(document.getElementById('ins-mood-delta'), analytics.moodDelta, false);
  formatDeltaBadge(document.getElementById('ins-stress-delta'), analytics.stressDelta, true);

  renderTakeaways(document.getElementById('takeaways-list'), analytics.takeaways);
  renderTrendChart(document.getElementById('main-trend-chart'), analytics.series, { height: 270, width: 880 });
  renderImpactBars(document.getElementById('triggers-chart'), analytics.triggerImpacts, 'triggers');
  renderImpactBars(document.getElementById('habits-chart'), analytics.habitImpacts, 'habits');
  renderWeekdayChart(document.getElementById('weekday-chart'), analytics.weekdayStats);
  renderMoodDistribution(document.getElementById('distribution-chart'), analytics.moodDistribution);
}

function populateTagFilter() {
  const select = document.getElementById('filter-tag');
  if (!select) return;
  const current = select.value;
  const usedTags = new Set();
  state.entries.forEach((entry) => {
    entry.triggers.forEach((t) => usedTags.add(t));
    entry.habits.forEach((h) => usedTags.add(h));
  });
  const sorted = [...usedTags].sort((a, b) => a.localeCompare(b));
  select.innerHTML = `<option value="all">All tags</option>` + sorted
    .map((tag) => `<option value="${escapeHtml(tag.toLowerCase())}">${escapeHtml(tag)}</option>`)
    .join('');
  if ([...select.options].some((o) => o.value === current)) {
    select.value = current;
  }
}

function getFilteredHistory() {
  const query = document.getElementById('filter-search').value.trim().toLowerCase();
  const moodFilter = document.getElementById('filter-mood').value;
  const stressFilter = document.getElementById('filter-stress').value;
  const tagFilter = document.getElementById('filter-tag').value;

  return state.entries.filter((entry) => {
    if (moodFilter !== 'all' && entry.mood !== Number(moodFilter)) return false;
    if (stressFilter === 'high' && entry.stress < 4) return false;
    if (stressFilter === 'medium' && entry.stress !== 3) return false;
    if (stressFilter === 'low' && entry.stress > 2) return false;
    if (tagFilter !== 'all') {
      const hasTag = [...entry.triggers, ...entry.habits].some((t) => t.toLowerCase() === tagFilter);
      if (!hasTag) return false;
    }
    if (query) {
      const haystack = [
        entry.note,
        entry.date,
        entry.timeSlot,
        ...entry.triggers,
        ...entry.habits,
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function renderHistory() {
  populateTagFilter();
  const filtered = getFilteredHistory();
  const countLabel = document.getElementById('history-count-label');
  if (countLabel) {
    countLabel.textContent = `Showing ${filtered.length} of ${state.entries.length} ${state.entries.length === 1 ? 'entry' : 'entries'}`;
  }
  renderHistoryEntries(document.getElementById('history-list'), filtered);
}

function renderAll() {
  renderDemoBanner();
  renderHeaderAndSnapshot();
  if (state.activeView === 'insights') renderInsights();
  if (state.activeView === 'history') renderHistory();
  else populateTagFilter();
}

async function handleDeleteEntry(id) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  const confirmed = await openConfirmModal({
    title: 'Delete journal entry?',
    description: `This removes your check-in from ${entry.date} (${entry.timeSlot}). This action cannot be undone.`,
    confirmLabel: 'Delete entry',
  });
  if (!confirmed) return;

  state.entries = state.entries.filter((e) => e.id !== id);
  saveEntries(state.entries);
  if (state.editingId === id) resetForm();
  renderAll();
  showToast('Entry deleted.');
}

async function handleClearAll(skipConfirm = false) {
  if (!skipConfirm) {
    const confirmed = await openConfirmModal({
      title: 'Clear all journal entries?',
      description: 'Every mood rating and note stored in this browser will be deleted. Export JSON first if you want a backup.',
      confirmLabel: 'Clear all',
    });
    if (!confirmed) return;
  }

  state.entries = [];
  saveEntries([]);
  state.demoMeta = { isDemo: false, bannerDismissed: true };
  saveDemoMeta(state.demoMeta);
  resetForm();
  renderAll();
  showToast('Journal cleared. Ready for your first check-in.');
}

function handleLoadSample() {
  const samples = buildSampleEntries();
  state.entries = samples;
  saveEntries(samples);
  state.demoMeta = { isDemo: true, bannerDismissed: false };
  saveDemoMeta(state.demoMeta);
  renderAll();
  showToast('Loaded 14 days of sample entries.');
}

function handleImportJSON(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onerror = () => showToast('Could not read the selected file.', true);
  reader.onload = async () => {
    let parsed;
    try {
      parsed = JSON.parse(String(reader.result || ''));
    } catch {
      showToast('Invalid JSON file. Please check the file format.', true);
      return;
    }

    const validated = validateImportPayload(parsed);
    if (!validated.ok) {
      showToast(validated.error, true);
      return;
    }

    const existingIds = new Set(state.entries.map((e) => e.id));
    const merged = [...state.entries];
    let added = 0;
    for (const item of validated.entries) {
      if (!existingIds.has(item.id)) {
        merged.push(item);
        added += 1;
      }
    }

    state.entries = sortEntriesDesc(merged);
    saveEntries(state.entries);
    state.demoMeta.isDemo = false;
    saveDemoMeta(state.demoMeta);
    renderAll();
    const skippedMsg = validated.skipped ? ` (${validated.skipped} invalid skipped)` : '';
    showToast(`Imported ${added} new ${added === 1 ? 'entry' : 'entries'}${skippedMsg}.`);
  };
  reader.readAsText(file);
}

function bindEvents() {
  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-jump-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
  });

  // Theme toggle
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Demo banner
  document.getElementById('dismiss-demo-banner').addEventListener('click', () => {
    state.demoMeta.bannerDismissed = true;
    saveDemoMeta(state.demoMeta);
    renderDemoBanner();
  });
  document.getElementById('clear-demo-btn').addEventListener('click', () => handleClearAll(false));

  // Rating selectors
  document.getElementById('mood-selector').addEventListener('click', (event) => {
    const btn = event.target.closest('.rating-btn');
    if (!btn) return;
    state.selectedMood = Number(btn.dataset.value);
    document.getElementById('error-mood').textContent = '';
    renderRatingSelector(document.getElementById('mood-selector'), 'mood', state.selectedMood);
    updateRatingReadouts();
  });

  document.getElementById('stress-selector').addEventListener('click', (event) => {
    const btn = event.target.closest('.rating-btn');
    if (!btn) return;
    state.selectedStress = Number(btn.dataset.value);
    document.getElementById('error-stress').textContent = '';
    renderRatingSelector(document.getElementById('stress-selector'), 'stress', state.selectedStress);
    updateRatingReadouts();
  });

  // Tag chips
  document.getElementById('trigger-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    const tag = chip.dataset.tag;
    const idx = state.selectedTriggers.findIndex((t) => t.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) state.selectedTriggers.splice(idx, 1);
    else state.selectedTriggers.push(tag);
    renderChipSelector(document.getElementById('trigger-chips'), getAllTriggers(), state.selectedTriggers, 'trigger');
  });

  document.getElementById('habit-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    const tag = chip.dataset.tag;
    const idx = state.selectedHabits.findIndex((t) => t.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) state.selectedHabits.splice(idx, 1);
    else state.selectedHabits.push(tag);
    renderChipSelector(document.getElementById('habit-chips'), getAllHabits(), state.selectedHabits, 'habit');
  });

  document.getElementById('add-trigger-btn').addEventListener('click', () => addCustomTag('trigger'));
  document.getElementById('custom-trigger-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomTag('trigger');
    }
  });

  document.getElementById('add-habit-btn').addEventListener('click', () => addCustomTag('habit'));
  document.getElementById('custom-habit-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomTag('habit');
    }
  });

  // Form actions
  document.getElementById('entry-note').addEventListener('input', updateNoteCounter);
  document.getElementById('entry-form').addEventListener('submit', handleFormSubmit);
  document.getElementById('reset-form-btn').addEventListener('click', resetForm);
  document.getElementById('cancel-edit-btn').addEventListener('click', resetForm);

  // Recent & History delegated edit/delete actions
  document.getElementById('recent-entries-list').addEventListener('click', (event) => {
    const editBtn = event.target.closest('[data-edit-id]');
    if (editBtn) startEditEntry(editBtn.dataset.editId);
  });

  document.getElementById('history-list').addEventListener('click', (event) => {
    const editBtn = event.target.closest('[data-edit-id]');
    if (editBtn) {
      startEditEntry(editBtn.dataset.editId);
      return;
    }
    const deleteBtn = event.target.closest('[data-delete-id]');
    if (deleteBtn) handleDeleteEntry(deleteBtn.dataset.deleteId);
  });

  // Range selector on Insights
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.insightsRange = Number(btn.dataset.range);
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderInsights();
    });
  });

  // History filters
  ['filter-search', 'filter-mood', 'filter-stress', 'filter-tag'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener(id === 'filter-search' ? 'input' : 'change', renderHistory);
  });

  document.getElementById('clear-filters-btn').addEventListener('click', () => {
    document.getElementById('filter-search').value = '';
    document.getElementById('filter-mood').value = 'all';
    document.getElementById('filter-stress').value = 'all';
    document.getElementById('filter-tag').value = 'all';
    renderHistory();
  });

  // Export / Import / Sample / Clear
  document.getElementById('export-csv-btn').addEventListener('click', () => {
    if (!state.entries.length) {
      showToast('No entries to export yet.', true);
      return;
    }
    triggerFileDownload(
      `mood-stress-journal-${toISODateLocal()}.csv`,
      entriesToCSV(state.entries),
      'text/csv;charset=utf-8'
    );
    showToast('Exported journal as CSV.');
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    if (!state.entries.length) {
      showToast('No entries to export yet.', true);
      return;
    }
    const payload = {
      app: state.runtimeConfig.appName,
      exportedAt: new Date().toISOString(),
      entries: state.entries,
    };
    triggerFileDownload(
      `mood-stress-journal-${toISODateLocal()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    showToast('Exported journal backup as JSON.');
  });

  document.getElementById('import-json-input').addEventListener('change', handleImportJSON);
  document.getElementById('load-sample-btn').addEventListener('click', handleLoadSample);
  document.getElementById('delete-all-btn').addEventListener('click', () => handleClearAll(false));
}

async function init() {
  await fetchRuntimeConfig();
  applyTheme(loadTheme(state.runtimeConfig.defaultTheme));

  state.customTriggers = loadCustomTags(STORAGE_KEYS.customTriggers);
  state.customHabits = loadCustomTags(STORAGE_KEYS.customHabits);
  state.demoMeta = loadDemoMeta();

  const stored = loadEntries();
  if (stored === null && state.runtimeConfig.enableDemoSeed) {
    state.entries = buildSampleEntries();
    saveEntries(state.entries);
    state.demoMeta = { isDemo: true, bannerDismissed: false };
    saveDemoMeta(state.demoMeta);
  } else {
    state.entries = stored || [];
  }

  resetForm();
  bindEvents();
  renderAll();
}

init();
