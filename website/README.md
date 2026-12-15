# IPES Website & Visual Documentation Portal

Official landing page and Starlight user manual for the **Individual Performance Evaluation System (IPES)** — published at `https://cit-u-computer-students-society.github.io/IPES/` and linked to the live application at `https://css-ipes-frontend-8p0d.onrender.com/`.

## Project Structure

```text
website/
├── public/
│   ├── images/guides/
│   │   ├── officer/          # Real annotated Officer & Member UI screenshots (PNG)
│   │   └── admin/            # Real annotated Administrator UI screenshots (PNG)
│   └── videos/guides/        # Real IPES walkthrough videos (H.264 MP4)
├── scripts/
│   ├── capture-guide-media.mjs  # Playwright + ffmpeg real-UI screenshot & video generator
│   ├── guide-fixtures.mjs       # Coherent AY 2026-2027 Midterm API mock dataset
│   └── check-built-paths.mjs    # Verifies all built local asset/route links under /IPES/
├── src/
│   ├── components/           # Landing page components (3D logo, etc.)
│   ├── content/docs/         # Starlight user guides (Officer, Admin, Overview, FAQ, Policies)
│   ├── pages/index.astro     # Official landing page with interactive guide & video showcase
│   └── styles/custom.css     # Shared theme, step badges, and guide media styling
├── astro.config.mjs
└── package.json
```

## Development Commands

Run website commands from `website/`:

| Command | Action |
| :--- | :--- |
| `npm install` | Install website dependencies |
| `npm run dev` | Start local Astro dev server (`http://localhost:4321/IPES/`) |
| `npm run build` | Build production static site into `website/dist/` |
| `npm run check:paths` | Verify every built `href`/`src` reference resolves under `/IPES/` |
| `npm run preview` | Preview the built site locally |

## Regenerating Real Guide Screenshots & Walkthrough Videos

All guide screenshots (`website/public/images/guides/`) and walkthrough videos (`website/public/videos/guides/`) are captured directly from the live React + Mantine `frontend/` app using Playwright and encoded with `ffmpeg`. Annotations are positioned dynamically from real DOM bounding boxes (`getBoundingClientRect()`).

### Prerequisites

- Node.js with `frontend/node_modules` installed (uses `@playwright/test`)
- Google Chrome installed (or Chromium available to Playwright)
- `ffmpeg` available on `PATH`

### Command

Run from the **repository root** whenever the IPES frontend UI or guide workflows change:

```bash
node website/scripts/capture-guide-media.mjs
```

The script automatically:
1. Starts a temporary local `frontend/` Vite dev server and intercepts `/api/**` with the deterministic fixtures in `website/scripts/guide-fixtures.mjs`.
2. Captures all **14 annotated PNG screenshots** (`2560x1600`, light mode) with non-overlapping numbered callouts.
3. Records and transcodes all **8 walkthrough MP4 videos** (`1280x720`, H.264 `+faststart`).
4. Shuts down the temporary dev server and removes temporary raw `.webm` recordings.

After regenerating media, rebuild and verify all paths from `website/`:

```bash
npm run build
npm run check:paths
```
