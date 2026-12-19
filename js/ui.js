import {
  MOOD_SCALE,
  STRESS_SCALE,
  getMoodMeta,
  getStressMeta,
  formatReadableDate,
} from './config.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function moodFaceSvg(value) {
  // Minimal, calm inline SVG faces
  const mouths = {
    1: 'M8 16.5c1.6-2 6.4-2 8 0',
    2: 'M8.5 16c1.5-1.1 5.5-1.1 7 0',
    3: 'M8.5 15h7',
    4: 'M8.5 14.5c1.5 1.8 5.5 1.8 7 0',
    5: 'M8 13.8c1.6 3.2 6.4 3.2 8 0',
  };
  return `
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.8"/>
      <circle cx="9.2" cy="9.8" r="1.15" fill="currentColor"/>
      <circle cx="14.8" cy="9.8" r="1.15" fill="currentColor"/>
      <path d="${mouths[value] || mouths[3]}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  `;
}

export function renderRatingSelector(container, type, selectedValue) {
  if (!container) return;
  const scale = type === 'mood' ? MOOD_SCALE : STRESS_SCALE;
  container.innerHTML = scale.map((item) => {
    const isSelected = Number(selectedValue) === item.value;
    const visual = type === 'mood'
      ? moodFaceSvg(item.value)
      : `<span class="rating-num" style="font-size:1.12rem;line-height:1.15">${item.value}</span>`;
    return `
      <button type="button"
              class="rating-btn${isSelected ? ' is-selected' : ''}"
              role="radio"
              aria-checked="${isSelected}"
              aria-label="${item.value} - ${escapeHtml(item.label)}: ${escapeHtml(item.description)}"
              title="${escapeHtml(item.description)}"
              data-value="${item.value}">
        ${visual}
        <span class="rating-word">${escapeHtml(item.label)}</span>
      </button>
    `;
  }).join('');
}

export function renderChipSelector(container, tags, selectedTags, kind) {
  if (!container) return;
  const selectedLower = new Set(selectedTags.map((t) => t.toLowerCase()));
  const cls = kind === 'trigger' ? 'is-trigger' : 'is-habit';
  container.innerHTML = tags.map((tag) => {
    const active = selectedLower.has(tag.toLowerCase());
    return `
      <button type="button"
              class="chip ${cls}${active ? ' is-selected' : ''}"
              aria-pressed="${active}"
              data-tag="${escapeHtml(tag)}">
        ${escapeHtml(tag)}
      </button>
    `;
  }).join('');
}

export function renderRecentEntries(container, entries) {
  if (!container) return;
  if (!entries.length) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>Your journal is empty</strong>
        Save your first mood rating on the left to start spotting patterns.
      </div>
    `;
    return;
  }

  container.innerHTML = entries.slice(0, 4).map((entry) => {
    const moodMeta = getMoodMeta(entry.mood);
    const stressMeta = getStressMeta(entry.stress);
    return `
      <article class="entry-compact-item">
        <div class="entry-compact-main">
          <div class="entry-compact-top">
            <span class="entry-date-label">${escapeHtml(formatReadableDate(entry.date))}</span>
            <span class="pill pill-neutral">${escapeHtml(entry.timeSlot)}</span>
            <span class="pill pill-mood">Mood ${entry.mood} · ${escapeHtml(moodMeta.label)}</span>
            <span class="pill pill-stress">Stress ${entry.stress} · ${escapeHtml(stressMeta.label)}</span>
          </div>
          ${entry.note
            ? `<p class="entry-note-preview">${escapeHtml(entry.note)}</p>`
            : `<p class="entry-note-preview" style="font-style:italic">No note added</p>`}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-edit-id="${escapeHtml(entry.id)}" aria-label="Edit entry from ${escapeHtml(entry.date)}">Edit</button>
      </article>
    `;
  }).join('');
}

export function renderHistoryEntries(container, entries) {
  if (!container) return;
  if (!entries.length) {
    container.innerHTML = `
      <div class="card empty-state">
        <strong>No matching entries found</strong>
        Try clearing your filters or log a new daily check-in from the Journal tab.
      </div>
    `;
    return;
  }

  container.innerHTML = entries.map((entry) => {
    const moodMeta = getMoodMeta(entry.mood);
    const stressMeta = getStressMeta(entry.stress);
    const triggerTags = entry.triggers.map(
      (tag) => `<span class="pill pill-stress">${escapeHtml(tag)}</span>`
    ).join('');
    const habitTags = entry.habits.map(
      (tag) => `<span class="pill pill-mood">${escapeHtml(tag)}</span>`
    ).join('');

    return `
      <article class="card entry-card">
        <div class="entry-card-header">
          <div class="entry-card-date-group">
            <span class="entry-card-date">${escapeHtml(formatReadableDate(entry.date, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }))}</span>
            <span class="pill pill-neutral">${escapeHtml(entry.timeSlot)}</span>
            <span class="pill pill-mood">Mood ${entry.mood}/5 · ${escapeHtml(moodMeta.label)}</span>
            <span class="pill pill-stress">Stress ${entry.stress}/5 · ${escapeHtml(stressMeta.label)}</span>
          </div>
          <div class="entry-card-actions">
            <button type="button" class="btn btn-sm btn-outline" data-edit-id="${escapeHtml(entry.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-danger-ghost" data-delete-id="${escapeHtml(entry.id)}">Delete</button>
          </div>
        </div>
        ${entry.note
          ? `<p class="entry-card-note">${escapeHtml(entry.note)}</p>`
          : `<p class="muted-text" style="margin:0;font-style:italic">No reflection note for this check-in.</p>`}
        ${(triggerTags || habitTags) ? `<div class="entry-card-tags">${triggerTags}${habitTags}</div>` : ''}
      </article>
    `;
  }).join('');
}

export function renderTakeaways(container, takeaways) {
  if (!container) return;
  container.innerHTML = takeaways.map((item) => {
    const badgeCls = item.kind === 'trigger'
      ? 'is-trigger'
      : item.kind === 'habit'
        ? 'is-habit'
        : 'is-rhythm';
    return `
      <li class="takeaway-item">
        <span class="takeaway-badge ${badgeCls}">${escapeHtml(item.label)}</span>
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.detail)}</span>
      </li>
    `;
  }).join('');
}

export function formatDeltaBadge(el, delta, lowerIsBetter = false) {
  if (!el) return;
  if (delta === null || delta === undefined) {
    el.textContent = '';
    el.className = 'kpi-delta';
    el.hidden = true;
    return;
  }
  el.hidden = false;
  if (delta === 0) {
    el.textContent = '0.0';
    el.className = 'kpi-delta is-flat';
    return;
  }
  const arrow = delta > 0 ? '↑' : '↓';
  const isGood = lowerIsBetter ? delta < 0 : delta > 0;
  el.textContent = `${arrow} ${Math.abs(delta).toFixed(1)}`;
  el.className = `kpi-delta ${isGood ? 'is-good' : 'is-warn'}`;
}

export function showToast(message, isError = false) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const toast = document.createElement('div');
  toast.className = `toast${isError ? ' is-error' : ''}`;
  toast.textContent = message;
  region.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, 3200);
}

export function openConfirmModal({ title, description, confirmLabel = 'Confirm' }) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('modal-title');
    const descEl = document.getElementById('modal-desc');
    const confirmBtn = document.getElementById('modal-confirm-btn');
    const cancelBtn = document.getElementById('modal-cancel-btn');

    titleEl.textContent = title;
    descEl.textContent = description;
    confirmBtn.textContent = confirmLabel;
    backdrop.hidden = false;
    confirmBtn.focus();

    const cleanup = (result) => {
      backdrop.hidden = true;
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      backdrop.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };

    const onConfirm = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (event) => {
      if (event.target === backdrop) cleanup(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') cleanup(false);
    };

    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    backdrop.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
  });
}

export function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
