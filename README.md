<img src="assets/icon.svg" width="64" height="64" alt="">

# ChatNLG — Nagy László Gimnázium

A local Microsoft Teams–inspired web platform built for **Nagy László Általános Iskola és Gimnázium (NLG)**.

## Run Locally

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

## Features

- **School Email System (`@nlgbp.hu`)**: Sign in or message teachers and students using `@nlgbp.hu` addresses (e.g. `n.janos24@nlgbp.hu` for Nagy János entering in 2024, or `p.attila@nlgbp.hu` for teachers).
- **Role-Aware Teams**:
  - **Student view**: Teams sorted by **subjects** (matching `11.B digitális kultúra műszaki`, `11. B matematika (műszaki)`, `11.B műszaki_Fizika_PA`, `11. B magyar`, `Ipari forradalmak 11.B 2026`, `11.bc ( S.K.Zs. )`, `11. B`).
  - **Teacher view**: Teams grouped and sorted by **classes** (`9.A`, `10.B`, `11.B`, `11.bc`, etc.).
- **Teams Posts, Threads & Reactions**: Post announcements, attach sheets, reply in threads, and react with emojis.
- **Interactive Teacher Studio & Student Viewer**:
  - **Whiteboard** (pen, highlighter, eraser, line, arrow, box, circle, text notes, undo/redo)
  - **Graph Calculator** (plot multiple `f(x)` expressions, pan/zoom, live coordinate cursor readout, evaluate at `x`, and draw annotations on top)
  - **Blank (Sima)**, **Lined (Vonalas)**, and **Squared (Kockás)** multi-page sheets
  - Teachers can publish sheets directly to a Team; students can open them interactively and click **Make My Copy** to annotate their own copy.
- **Live Sync**: Real-time updates across tabs via Server-Sent Events (`/api/events`) with local persistence in `data/db.json`.

## Tests

```bash
npm test
```
