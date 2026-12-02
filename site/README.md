# Portfolio site (native HTML/CSS/JS)

Static site, no build step, no framework. First view is ~130 KB (vs several MB for the Flutter Web build).

- `data.js` — all content (projects, experience, skills). Edit this to update the site.
- `index.html` — page shell; hero is static HTML so it paints instantly.
- `styles.css` / `app.js` — design and interactions (reveal, filters, modal, tilt).
- `img/` — screenshots resized to 480px WebP (lazy-loaded).

Preview locally: `python -m http.server 8765` inside this folder, then open http://localhost:8765/

Deploy to GitHub Pages: publish the contents of this folder to the `master` branch root.
