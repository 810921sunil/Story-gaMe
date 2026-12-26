# 11:47 — Interactive Story Prototype

A React + Vite, mobile-first cinematic story player in Hinglish and Hindi. Viewers choose between three interactive mysteries from the opening story library.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Build and test

```bash
npm test
npm run build
npm run preview
```

The static production build is written to `dist/` and can be deployed to any static host.

For GitHub Pages, the repository includes a workflow at `.github/workflows/deploy.yml`. In repository Settings → Pages, select **GitHub Actions** as the publishing source. The Vite base path is configured for the `Story-gaMe` repository.

## Folder structure

```text
index.html
package.json
package-lock.json
vite.config.js
.github/
  workflows/
    deploy.yml
src/
  App.jsx                  Story screens, language switch, typewriter, choices and ending gallery
  main.jsx                 React mount
  styles.css               Mobile-first cinematic design and scene moods
  engine.js                Shared, framework-independent branching and tag logic
  engine.test.js           Branch, tag, automatic-scene and ending tests
  data/
    story.json             Rohan's mystery, its tags and five endings
    aakhri-call.json       Aarav, Kabir and Meera's mystery and three endings
    room-13.json           Naina, Ishaan and Raghav's horror story
```

## Prototype behavior

- Choose **11:47**, **11:47 — Aakhri Call**, or **Room 13 — Darwaze Ke Peechhe**.
- Start each story from its incoming call; supported phones also vibrate.
- Switch between the original Hinglish dialogue and Hindi using the language button.
- Scene text types in and can be tapped to reveal instantly.
- Decisions show each story's tags. Set a choice timer from 5 to 60 seconds in the story picker or choice screen, or turn it off; option B is selected when an active timer runs out.
- Long scene text scrolls inside the story screen, following the typewriter reveal unless the reader scrolls back to review it.
- The police and factory scenes continue automatically after their narration; their entry effects update tags once.
- The last choice selects an ending by the ordered rules in that story's JSON data.
- Discovered endings persist separately for each story in browser storage.
- Turn motion effects off with the **FX** control; the browser's reduced-motion preference is also respected.
- Long scenes and the story picker scroll on smaller screens and account for mobile safe areas.
- There are no video assets or backend in this prototype. Scene mood is represented by CSS illustration and gradients.
