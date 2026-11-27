# Daily Puzzle

A daily tactical puzzle: a party, a handful of monsters, and one round to defeat them all.

Static Next.js export (no backend), hosted on GitHub Pages.

## Develop

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy

`npm run build` emits a static site into `out/`, served under the `/daily-puzzle` base path.

Pushing to `main` deploys via `.github/workflows/deploy.yml`. In the GitHub repo, set **Settings → Pages → Source** to **GitHub Actions**.
