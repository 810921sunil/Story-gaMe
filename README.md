# 11:47 — Interactive Story Prototype

A React + Vite, mobile-first cinematic mystery in Hinglish and Hindi. The expanded story has three parts, five characters, shared world tags, branching scenes, and five tag-dependent endings.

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
    story.json             Characters, tags, Hinglish/Hindi scenes and ending rules
```

## Prototype behavior

- Start the story from Rohan's incoming call; supported phones also vibrate.
- Switch between the original Hinglish dialogue and Hindi using the language button.
- Scene text types in and can be tapped to reveal instantly.
- Decisions show the shared **bharosa**, **sach**, and **khatra** tags. Choices remain for 10 seconds; if time runs out, option B is selected.
- The police and factory scenes continue automatically after their narration; their entry effects update tags once.
- The last choice selects an ending by the ordered rules in `src/data/story.json`.
- Discovered endings persist in browser storage and the remaining endings stay locked.
- There are no video assets or backend in this prototype. Scene mood is represented by CSS illustration and gradients.
