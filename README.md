# ЛЕЗВИЕ · Barbershop Landing Page

**A one-pager for a barbershop in Izhevsk, made as a thank-you to my barber.**

*[Читать на русском →](README.ru.md)*

Live at **https://lezvie-dvizhenie.netlify.app**

Static HTML/CSS/JS: no framework, no backend, no database. Editorial design,
scroll animations, parallax, terracotta/gold accent.

## Run locally

```bash
npm run dev   # → http://localhost:3003
```

## Content management

**No admin panel, no logins, by design.** Content (gallery photos, reviews)
lives in hardcoded JS arrays and gets updated by editing code and redeploying:

- `js/gallery.js`: gallery photo list
- `js/reviews.js`: featured 2ГИС reviews (shuffle-bag rotation, no repeats)

## Deploy

**Netlify CLI, not git-triggered.** A `git push` alone does not update the live site.

```bash
npm run deploy                                    # stage and publish
bash scripts/deploy.sh --stage-only /tmp/lezvie   # only look at what would go live
```

The script (`scripts/deploy.sh`) copies the public files into an empty `_site/`
and publishes that folder. Never publish the repo folder itself (`--dir=.`): it
also holds working notes and raw photos and videos that must stay private. A new
file in the site root goes live only after it is added to the copy list in the
script. First time on a machine: run `npx netlify link` once.

## Structure

- `index.html`, `css/`, `js/`, `img/`: the site
- `Barbers/`, `Videos/`: raw source photos/video, not yet wired into the site
- `tasks/`: working notes, session handoff (`HANDOFF.md`)
