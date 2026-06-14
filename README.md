# Eternus — Atelier OS

A luxury wedding-atelier demo UI (React, editorial "carbon / beige" design system).
This repo turns the original **single self-contained `Eternus_demo.html`** (a 16 MB
self-unpacking artifact) into a clean, **Vercel-deployable static site**.

## What the build does

`Eternus_demo.html` was a bundler artifact: a wrapper script that base64-decoded
42 images + 17 fonts into blob URLs at runtime, then ran the React app through
**in-browser Babel** (~3 MB). `build.js` unbundles it:

- extracts images & fonts to `public/assets/`
- **precompiles the JSX with Babel at build time** (the 3 MB runtime Babel is dropped → much faster load)
- vendors React + ReactDOM locally
- emits a clean `public/index.html` with plain `<script>` tags

Output goes to `public/` — that's what Vercel serves.

## Local preview

```bash
npm run dev      # builds, then serves on http://localhost:4173
# or step by step:
npm run build    # -> public/
npm run serve
```

## Deploy to Vercel

The repo is preconfigured (`vercel.json`): build command `node build.js`,
output directory `public`, no framework.

**Option A — Vercel CLI (from this folder):**

```bash
npm i -g vercel
vercel          # preview deploy (link/create project when prompted)
vercel --prod   # production deploy
```

**Option B — Git import:** push this repo to GitHub/GitLab and "Import Project"
in the Vercel dashboard. The settings are picked up from `vercel.json`; no manual
configuration needed.

> The only required source files are `Eternus_demo.html`, `build.js`,
> `src_patched/`, and `vendor_src/`. `public/` is generated and git-ignored.

## The PDF / Documents section

Open **Documents** in the left rail (or deep-link with `?view=documents`). It
renders a branded, print-ready document "sheet" (Contract / Quote / Receipt) on
ivory paper.

### Fill it remotely via the URL

Every field on the sheet can be filled from query parameters, so you can prepare
a document for a specific client just by sharing a link:

```
https://<your-deploy>/?view=documents&type=Contract&a=Sofia&b=Mateo&venue=Villa%20Erba&city=Lake%20Como&date=Sep%2012%2C%202026
```

| Param      | Effect                                                        |
|------------|---------------------------------------------------------------|
| `view`     | `documents` opens this section directly                       |
| `type`     | `Contract` · `Quote` · `Receipt`                              |
| `a`, `b`   | the two names (rendered as **A & B** on the sheet)            |
| `couple`   | full string instead of `a`/`b` (e.g. `couple=Sofia%20%26%20Mateo`) |
| `name`     | alias for `couple`                                            |
| `venue`    | venue line                                                    |
| `city`     | city line                                                     |
| `date`     | event date line                                               |
| `ref`      | custom reference / document number                            |
| `project`  | source project id (`f1`…) — auto-fills package, price, schedule |
| `template` | `Eternus Standard` · `Short-form` · `Quote template` · `Receipt template` |

Anything you don't pass falls back to the selected project's data. The same
fields are editable in the form (**Client details · override**), and
**Copy share link** builds the URL above from the current form state.

### Show the name on the sheet & download

- The couple's name renders directly in the document title and signature block.
- **Download PDF** exports the sheet to a real PDF (jsPDF + html2canvas, vendored
  in `public/vendor/`). **Print** is a fallback that opens the browser print
  dialog scoped to just the sheet (Save as PDF).

## Editing the app

The React source lives inside `Eternus_demo.html` (bundled). The Documents
section is maintained as a readable patch in `src_patched/10_documents.jsx`,
and `build.js` swaps it in and applies a small `?view=` patch to the app shell.
Re-run `npm run build` after any change.
