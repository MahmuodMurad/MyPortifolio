# Portfolio site (native HTML/CSS/JS)

Static site, no build step, no framework. First view is ~130 KB.

- `data.js` — **all content** (text, projects, experience, skills, image names). Everything after `window.CV = ` is JSON.
- `index.html` — page shell; `app.js` renders it from `data.js` before the first paint.
- `styles.css` — design and responsive layout.
- `img/` — WebP screenshots (lazy-loaded).
- `admin/` — the dashboard.

## Editing with the dashboard

Open **https://mahmuodmurad.github.io/MyPortifolio/admin/** and sign in with a GitHub fine-grained token
(repository access: only `MyPortifolio`; permissions: *Contents: Read and write*, optionally *Actions: Read-only*).

- Edit any text, reorder/add/remove projects, jobs, skills, upload screenshots (auto-resized to WebP) and the resume PDF.
- Drafts autosave in your browser. **Preview** opens the site with your unpublished changes.
- **Publish** makes one commit to `site/` on the `myportifolio` branch. The `Deploy site to GitHub Pages` workflow
  then copies `site/` to the `master` branch, which GitHub Pages serves. The site updates in about a minute.

## Editing by hand

Change files in `site/`, commit and push to `myportifolio` — the same workflow deploys it.

Preview locally: `python -m http.server 8765` inside this folder, then open http://localhost:8765/ (dashboard: /admin/).
