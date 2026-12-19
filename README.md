# Mood and Stress Journal

A calm, privacy-first web application that helps you log daily mood ratings, stress levels, and short reflection notes so you can spot **weekly stress triggers** and **positive habits** over time.

## Features

- **Daily Check-In Journal**
  - Rate **Mood (1–5)** and **Stress (1–5)** with clear descriptive scales.
  - Pick the **date** (prevents invalid future dates) and **part of day** (Morning / Afternoon / Evening).
  - Tag **stress triggers** (e.g., *Work deadlines*, *Poor sleep*, *Meetings*) and **positive habits** (e.g., *Walk / exercise*, *7+ hrs sleep*, *Deep breathing*), plus add your own **custom tags**.
  - Write a short note (up to 500 characters with a live character counter).
  - Inline validation, edit/delete support, and confirmation dialogs for destructive actions.
- **Weekly Insights & Pattern Spotting**
  - Switch between **7-day**, **14-day**, and **30-day** windows.
  - Summary KPIs with period-over-period deltas: average mood, average stress, logging coverage, and calm days (stress ≤ 2).
  - Plain-English **Key Takeaways** automatically generated from your entries (top stress trigger, strongest positive habit, weekly rhythm).
  - Interactive **Mood vs. Stress trend chart** (responsive inline SVG with hover tooltips).
  - Comparative horizontal bars for **Top Stress Triggers** and **Most Helpful Habits**.
  - **Day-of-week rhythm** bars and **Mood distribution** breakdown.
- **History, Search & Data Backup**
  - Filter entries by search query, mood rating, stress band (Calm / Moderate / High), and tag.
  - Export your journal as **CSV** or **JSON**, and import a **JSON** backup (with schema validation and deduplication).
  - Includes a toggleable **14-day sample dataset** on first load so charts and insights are immediately explorable—clear it anytime with one click.
- **Responsive & Accessible UI**
  - Light and dark mode toggle (persisted locally).
  - Mobile-friendly layout with keyboard-accessible controls and zero external chart dependencies.
- **Local-First Privacy**
  - All journal entries stay in your browser's `localStorage`. Nothing is sent to third-party servers.

## Tech Stack & Architecture

Designed with zero runtime dependencies for instant setup, fast load times, and easy deployment (static hosting or Node.js):

- **Frontend:** Semantic HTML5, modern CSS3 (custom properties, responsive grid, light/dark themes), modular vanilla ES6+ JavaScript, inline SVG data visualizations
- **Optional Local Server:** Zero-dependency Node.js HTTP server (`server.js`) with `.env` support, security headers, `/api/health`, and `/api/config`

### Folder Structure

```text
skill-lab/
├── index.html          # Main application layout (Journal, Insights, History views)
├── css/
│   └── styles.css      # Design system, light/dark themes, responsive layout
├── js/
│   ├── config.js       # Rating scales, default tags, local date helpers
│   ├── storage.js      # localStorage persistence, validation, sample data, CSV/JSON helpers
│   ├── analytics.js    # Streak, trigger/habit impact, weekday & takeaway calculations
│   ├── charts.js       # Responsive inline SVG trend & breakdown charts
│   ├── ui.js           # Safe DOM rendering, toasts, confirmation modal, downloads
│   └── app.js          # App controller, event wiring, runtime config loader
├── server.js           # Optional zero-dependency Node.js static & config server
├── package.json        # npm scripts (dev, start, check)
├── .env.example        # Environment variable template (no real secrets)
├── .gitignore          # Excludes node_modules, .env files, logs, build/OS artifacts
└── README.md
```

## Getting Started

### Option 1: Run with Node.js (Recommended)

**Prerequisites:** Node.js >= 18

1. Clone the repository:
   ```bash
   git clone https://github.com/himalbhul013/Skill-lab.git
   cd Skill-lab
   ```

2. Configure environment variables (optional):
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

3. Start the local server:
   ```bash
   npm start
   ```
   Or for development:
   ```bash
   npm run dev
   ```

4. Open `http://127.0.0.1:3000` in your browser.

### Option 2: Zero-Install Static Server

Because the frontend uses ES modules with no build step, you can also serve the folder with any static file server (e.g., VS Code **Live Server**, `npx serve .`, or `python -m http.server 3000`).

> Note: Opening `index.html` directly via `file://` may block ES module imports in some browsers—use a local HTTP server as shown above.

## Environment Variables

Copy `.env.example` to `.env` to customize the optional Node.js server. Do **not** commit `.env` to version control.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port for the local HTTP server (`1`–`65535`). |
| `HOST` | `127.0.0.1` | Host interface to bind the server to. |
| `APP_NAME` | `Mood and Stress Journal` | Display title exposed via `/api/config`. |
| `DEFAULT_THEME` | `light` | Initial color theme (`light` or `dark`) before user preference is saved. |
| `ENABLE_DEMO_SEED` | `true` | Seeds 14 days of sample entries on a brand-new empty browser profile (`true`/`false`). |

## Health & Config Endpoints

When running `server.js`:

- `GET /api/health` — Returns `{ status: "ok", app, timestamp }`
- `GET /api/config` — Returns public runtime configuration (`appName`, `defaultTheme`, `enableDemoSeed`)

## Verification

Run the built-in syntax check across all JavaScript modules:

```bash
npm run check
```

## License

MIT
