import { getMoodMeta } from './config.js';
import { escapeHtml } from './ui.js';

let tooltipEl = null;

function ensureTooltip() {
  if (tooltipEl) return tooltipEl;
  tooltipEl = document.createElement('div');
  tooltipEl.className = 'chart-tooltip';
  tooltipEl.hidden = true;
  document.body.appendChild(tooltipEl);
  return tooltipEl;
}

function showTooltip(event, html) {
  const tip = ensureTooltip();
  tip.innerHTML = html;
  tip.hidden = false;
  const padding = 12;
  const rect = tip.getBoundingClientRect();
  let left = event.clientX + 14;
  let top = event.clientY - rect.height - 12;
  if (left + rect.width + padding > window.innerWidth) {
    left = event.clientX - rect.width - 14;
  }
  if (top < padding) {
    top = event.clientY + 14;
  }
  tip.style.left = `${Math.max(padding, left)}px`;
  tip.style.top = `${Math.max(padding, top)}px`;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.hidden = true;
}

/**
 * Renders an interactive SVG dual-line chart for Mood vs. Stress ratings (1–5).
 */
export function renderTrendChart(container, series, options = {}) {
  if (!container) return;
  const height = options.height || 220;
  const width = options.width || 620;
  const hasAnyPoint = series.some((d) => d.mood !== null || d.stress !== null);

  if (!hasAnyPoint) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>No entries in this window yet</strong>
        Log a daily check-in to see your mood and stress trend line appear here.
      </div>
    `;
    return;
  }

  const margin = { top: 20, right: 20, bottom: 34, left: 32 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const xFor = (idx) => {
    if (series.length <= 1) return margin.left + innerW / 2;
    return margin.left + (idx / (series.length - 1)) * innerW;
  };
  const yFor = (val) => margin.top + ((5 - val) / 4) * innerH;

  const buildPath = (key) => {
    let d = '';
    let penDown = false;
    series.forEach((pt, idx) => {
      if (pt[key] === null) {
        penDown = false;
        return;
      }
      const x = xFor(idx).toFixed(1);
      const y = yFor(pt[key]).toFixed(1);
      d += penDown ? ` L ${x} ${y}` : ` M ${x} ${y}`;
      penDown = true;
    });
    return d.trim();
  };

  const gridLines = [1, 2, 3, 4, 5].map((tick) => {
    const y = yFor(tick).toFixed(1);
    return `
      <line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}"
            stroke="var(--border)" stroke-width="1" stroke-dasharray="${tick === 1 ? 'none' : '3 4'}" />
      <text x="${margin.left - 10}" y="${Number(y) + 4}" text-anchor="end"
            fill="var(--text-muted)" font-size="11" font-family="inherit">${tick}</text>
    `;
  }).join('');

  const labelStep = series.length <= 8 ? 1 : series.length <= 16 ? 2 : 5;
  const xLabels = series.map((pt, idx) => {
    const shouldShow = idx === 0 || idx === series.length - 1 || idx % labelStep === 0;
    if (!shouldShow) return '';
    return `
      <text x="${xFor(idx).toFixed(1)}" y="${height - 10}" text-anchor="middle"
            fill="var(--text-muted)" font-size="10.5" font-family="inherit">${escapeHtml(pt.label)}</text>
    `;
  }).join('');

  const moodPath = buildPath('mood');
  const stressPath = buildPath('stress');

  const pointsMarkup = series.map((pt, idx) => {
    if (pt.mood === null && pt.stress === null) return '';
    const cx = xFor(idx).toFixed(1);
    const moodDot = pt.mood !== null
      ? `<circle class="chart-point" cx="${cx}" cy="${yFor(pt.mood).toFixed(1)}" r="4.5"
           fill="var(--surface)" stroke="var(--mood-color)" stroke-width="2.4"
           data-date="${escapeHtml(pt.date)}" data-label="${escapeHtml(pt.label)}"
           data-mood="${pt.mood}" data-stress="${pt.stress}" data-count="${pt.count}" />`
      : '';
    const stressDot = pt.stress !== null
      ? `<circle class="chart-point" cx="${cx}" cy="${yFor(pt.stress).toFixed(1)}" r="4.5"
           fill="var(--surface)" stroke="var(--stress-color)" stroke-width="2.4"
           data-date="${escapeHtml(pt.date)}" data-label="${escapeHtml(pt.label)}"
           data-mood="${pt.mood}" data-stress="${pt.stress}" data-count="${pt.count}" />`
      : '';
    return moodDot + stressDot;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Line chart comparing daily mood and stress ratings">
      ${gridLines}
      ${xLabels}
      ${stressPath ? `<path d="${stressPath}" fill="none" stroke="var(--stress-color)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />` : ''}
      ${moodPath ? `<path d="${moodPath}" fill="none" stroke="var(--mood-color)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${pointsMarkup}
    </svg>
  `;

  container.querySelectorAll('.chart-point').forEach((circle) => {
    circle.addEventListener('mouseenter', (event) => {
      const label = circle.getAttribute('data-label');
      const mood = circle.getAttribute('data-mood');
      const stress = circle.getAttribute('data-stress');
      const count = Number(circle.getAttribute('data-count'));
      showTooltip(
        event,
        `<strong>${escapeHtml(label)}</strong><br>Mood: ${escapeHtml(mood)}/5 &nbsp;&middot;&nbsp; Stress: ${escapeHtml(stress)}/5${count > 1 ? `<br>${count} check-ins` : ''}`
      );
    });
    circle.addEventListener('mousemove', (event) => {
      const tip = ensureTooltip();
      if (!tip.hidden) showTooltip(event, tip.innerHTML);
    });
    circle.addEventListener('mouseleave', hideTooltip);
  });
}

export function renderImpactBars(container, items, mode = 'triggers') {
  if (!container) return;
  if (!items || items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>No ${mode === 'triggers' ? 'triggers' : 'habits'} logged in this range</strong>
        Tag ${mode === 'triggers' ? 'stress triggers' : 'positive habits'} on your check-ins to surface patterns here.
      </div>
    `;
    return;
  }

  const isTrigger = mode === 'triggers';
  const topItems = items.slice(0, 6);

  container.innerHTML = `
    <div class="impact-list">
      ${topItems.map((item) => {
        const metric = isTrigger ? item.avgStress : item.avgMood;
        const pct = Math.max(8, Math.min(100, (metric / 5) * 100));
        const statText = isTrigger
          ? `${item.avgStress}/5 stress · ${item.count}x`
          : `${item.avgMood}/5 mood · ${item.count}x`;
        return `
          <div class="impact-row">
            <div class="impact-meta">
              <span class="impact-name">${escapeHtml(item.name)}</span>
              <span class="impact-stats">${escapeHtml(statText)}</span>
            </div>
            <div class="bar-track" role="img" aria-label="${escapeHtml(item.name)}: ${escapeHtml(statText)}">
              <div class="bar-fill ${isTrigger ? 'bar-fill-stress' : 'bar-fill-mood'}" style="width: ${pct.toFixed(1)}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderWeekdayChart(container, weekdayStats) {
  if (!container) return;
  const hasAny = weekdayStats.some((d) => d.count > 0);
  if (!hasAny) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>Not enough weekday data</strong>
        Log entries across a few days to compare weekday rhythms.
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="weekday-grid" role="img" aria-label="Average mood and stress by day of week">
      ${weekdayStats.map((day) => {
        const moodH = day.avgMood ? Math.max(10, (day.avgMood / 5) * 104) : 0;
        const stressH = day.avgStress ? Math.max(10, (day.avgStress / 5) * 104) : 0;
        const tooltip = day.count
          ? `${day.label}: Mood ${day.avgMood}/5, Stress ${day.avgStress}/5 (${day.count} log${day.count === 1 ? '' : 's'})`
          : `${day.label}: No logs`;
        return `
          <div class="weekday-col" title="${escapeHtml(tooltip)}">
            <div class="weekday-bars">
              <span class="w-bar w-bar-mood" style="height: ${moodH.toFixed(0)}px; opacity: ${day.avgMood ? 1 : 0.12}"></span>
              <span class="w-bar w-bar-stress" style="height: ${stressH.toFixed(0)}px; opacity: ${day.avgStress ? 1 : 0.12}"></span>
            </div>
            <span class="weekday-name">${escapeHtml(day.label)}</span>
            <span class="weekday-val">${day.avgMood ? day.avgMood : '—'}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderMoodDistribution(container, distribution) {
  if (!container) return;
  const total = distribution.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <strong>No mood ratings yet</strong>
        Your rating breakdown will appear here once you save an entry.
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="dist-list">
      ${distribution.map((row) => {
        const meta = getMoodMeta(row.rating);
        return `
          <div class="dist-row">
            <span class="dist-label">${row.rating} · ${escapeHtml(meta.label)}</span>
            <div class="bar-track">
              <div class="bar-fill bar-fill-mood" style="width: ${row.share}%; opacity: ${row.count ? 0.5 + row.rating * 0.1 : 0}"></div>
            </div>
            <span class="dist-count">${row.share}%</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}
