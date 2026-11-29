# Agent guide

Authoritative defaults for AI agents working in this repository. `CLAUDE.md` is a
hard link to this file; edit `AGENTS.md` and the other entry point follows.

Read this file first. Route to [CONTENT_GUIDE.md](CONTENT_GUIDE.md) for authoring
rules and to [README.md](README.md) for the human-facing overview.

## What this project is

A static personal site — writing, projects, book notes, 3D prints, quotations,
and a résumé — built with Astro 7, authored in Markdown, and deployed to
`bellsworth.dev` through GitHub Pages. Output is `static`; there is no server,
no database, and no CMS.

The site carries **real personal information** about its owner: name, public
email, LinkedIn, Instagram, biography, and résumé history. Never invent
employment, institutions, dates, credentials, or skills, and never present
generated prose as the owner's own writing. When real material is missing, leave
a labeled placeholder rather than filling the gap.

## Non-negotiable constraints

### Size and Git history

GitHub Pages refuses to publish a site above **1 GB**. Three independent budgets
in [`config/size-budgets.json`](config/size-budgets.json) keep the project far
below it, each warning at 100 MiB and hard-failing at 250 MiB:

| Budget    | Covers                        | Recoverable?                     |
| --------- | ----------------------------- | -------------------------------- |
| `source`  | the working tree              | yes — delete the file            |
| `dist`    | the generated site            | yes — rebuild                    |
| `history` | every blob reachable from Git | **no — needs a history rewrite** |

The history budget is a one-way ratchet. A large file committed once counts
against it forever, even if the next commit deletes it. Treat every binary that
enters a commit as permanent. Git LFS is deliberately unused because GitHub Pages
does not serve LFS-backed assets.

Per-file limits: source images 2 MiB, dist images 1 MiB, PDFs and `.enc` vaults 3 MiB, STL models
5 MiB, HTML 250 KB, CSS/JS 300 KB, any other file 5 MiB.

The three.js print viewer holds a **named exemption** (768 KB) recorded with its
rationale in the config. It is valid only while the bundle stays code-split and
loads on print pages alone. Importing three.js into a shared layout or a non-print
route breaks the budget and the exemption's premise at once.

### Forbidden file types

Camera RAW and editing sources (`.cr2`, `.nef`, `.dng`, `.psd`, `.tif`, `.heic`,
and similar), all video and audio, and all archives and disk images are rejected
outright — not merely discouraged. Base64 media smuggled into source files is
caught separately by an inline `data:` URI check. Add a new binary type to
`config/size-budgets.json` before committing it, never by working around the
checker.

### Privacy

Keep these out of committed content: private addresses and phone numbers;
credentials, API keys, and `.env` values; private notes hidden in HTML comments;
local absolute file paths; and unstripped photograph metadata. `src/content/_drafts/`
is Git-ignored but unencrypted, and is not backed up by GitHub.

Import every image through `npm run media:import`, which strips EXIF and GPS,
caps the long edge at 2400 px, and writes WebP at quality 82. Keep camera
originals outside the repository.

## Content model

Six collections are registered in [`src/content.config.ts`](src/content.config.ts):
`writing`, `projects`, `books`, `quotes`, `pages`, and `prints`. That file is the
single source of truth for every schema — read it before adding or changing
frontmatter, and prefer it over any prose description including this one.

Schema rules that are easy to violate:

- **`draft` defaults to `true`.** Omitting the field hides the entry. Publishing
  always requires an explicit `draft: false`.
- **Tags must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`** — lowercase kebab-case only.
  Anything else fails the build.
- **Every string field is length-capped**: titles 120, descriptions and summaries
  240, alt text 240, `material` 60. Copy that reads well can still fail
  validation.
- **Unlisted fields are rejected.** Add the field to the schema first.
- **Project photos:** `cover` is the representative timeline image; `gallery` holds extra
  shots (max 16). Both need `image` plus alt text (max 240). Timeline galleries scroll
  horizontally. Project pages do not repeat that gallery; writeup images stay in the body.
- **Launchable projects:** an optional `app` object makes a visible project appear on `/apps/`.
  Its type controls the action label, its URL must be absolute, and its note is capped at 240
  characters. Keep source code in the project's own repository.

Visibility is decided by [`src/utils/visibility.ts`](src/utils/visibility.ts):
a draft is never visible, and a placeholder is visible only while `site.preview`
is `true`. `site.preview` is currently `false`: placeholder entries are hidden.
All pages emit unconditional `noindex, nofollow, noarchive, nosnippet, noai`
directives and `Referrer-Policy: no-referrer`, sitemap and RSS generation are
disabled, email and external profile/GitHub links are interaction-gated, and
`/resume/` decrypts an AES-256-GCM vault (`src/data/resume.vault.json` and
`public/files/resume-pdf.enc`) locally in the browser using an access code or
`#code` URL fragment.

Live identity data is TypeScript in [`src/data/site.ts`](src/data/site.ts).
Plaintext résumé data (`resume.json`) and the unencrypted PDF live locally in
Git-ignored `src/content/_drafts/resume/` and are encrypted into committed
ciphertext via `npm run resume:seal` (`src/data/resume.ts` exports the sealed
vault types and data). Primary nav is About, Projects, Apps, and Résumé. Blog
and Collections stay commented out of `navigation` so they can be
edited at their URLs without appearing in the public header. The Markdown files
`src/content/pages/home.md` and `resume.md` are writing worksheets that render
nowhere; `about.md` renders directly as the `/` homepage, and `/about/` redirects
there. Editing a worksheet does not change the site.

Filenames are lowercase kebab-case and become stable content IDs and URL slugs.
Renaming a published file breaks its URL and needs a redirect arranged first.

Use plain Markdown. Obsidian wikilinks, embeds, block references, and callouts
are rejected by the link checker.

## Working in this repository

Start the dev server in background mode and manage it with the paired scripts:

```powershell
npm run dev -- --background
npm run dev:status
npm run dev:logs
npm run dev:stop
```

Node is pinned to `>=24 <25` (`.node-version` records `24.11.1`). Install with
`npm ci`, never `npm install`, so the lockfile is respected.

The low-level Node helpers never run Git, never commit, and never push:

| Command                   | Purpose                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run content:new`     | Scaffold a draft in `_drafts` (`writing`, `project`, `book`, `print`, `quotation`, `page`) |
| `npm run content:list`    | List files still marked `draft: true`                                                      |
| `npm run content:publish` | Validate one file and flip it to published                                                 |
| `npm run media:import`    | Convert one image into a safe web master                                                   |
| `npm run resume:seal`     | Encrypt local `_drafts/resume/` JSON + PDF into `resume.vault.json` and `resume-pdf.enc`   |

The only commit/push orchestrator is **Review and Publish** in the sibling
`personal-website-authoring-tools` checkout. Website shortcuts are shims into that workflow. It
must show the changes for human review and require the exact typed confirmation `PUBLISH` before
any commit or push. It may not use `git add .`, force-push, bypass hooks, or automatically resolve
branch divergence.

| Launcher                             | Entry point                           | Use it for                                                       |
| ------------------------------------ | ------------------------------------- | ---------------------------------------------------------------- |
| `Write Website Content.cmd`          | tools `npm run author`                | Authoring Home: drafts, assets, previews, publish-set recording  |
| `Review and Publish Website.cmd`     | tools `npm run publish:content`       | Verify, stage the session file set, `PUBLISH`, push, watch Pages |
| `Start Website Content Workflow.cmd` | `npm run content:workflow`            | Shim: choose Write or Publish                                    |
| `Publish Website Changes.cmd`        | `npm run content:workflow -- publish` | Shim: Review and Publish only                                    |

The publisher stages only paths recorded in the authoring-tools runtime session (created drafts,
imported assets, Site essentials, and entries included from Authoring Home). Git-visible leftovers
require typing `INCLUDE` once. After `PUBLISH` it watches the GitHub Actions Pages workflow and
does not report a successful deployment until that run and the live smoke tests pass.

Low-level `content:*` and `media:import` helpers still never use Git. Outside Review and Publish,
committing and pushing remain separate, deliberate, human-reviewed steps.

## Verification

Run the full gate before reporting any change complete:

```powershell
npm run verify
```

That is `npm run check` — source and history asset budgets, local links,
markdownlint, content tests, Prettier, and `astro check` — followed by a
production build and the `dist` asset and link checks. `npm run check` alone
skips the build, so it cannot catch a build-time schema or image failure.

Formatting is enforced, not advisory: **tabs**, single quotes, 100-column width,
trailing commas. `.gitattributes` forces LF on scripts, hooks, and config because
CRLF breaks GitHub Actions and the Git hooks. `.obsidian/` is deliberately
excluded from Prettier — Obsidian rewrites it with two-space indentation and no
trailing newline whenever the app touches the vault.

Local hooks are versioned and enabled once per clone:

```powershell
npm run setup:hooks
```

`pre-commit` checks staged files; `pre-push` checks outgoing blobs, the history
budget, and source links. Hooks are a fast safety net and are bypassable, so
[`.github/workflows/pages.yml`](.github/workflows/pages.yml) repeats every check
on pull requests and on `main`. CI checks out with `fetch-depth: 0` because the
history budget needs full history, and a post-deploy smoke test requests `/`,
`/robots.txt`, and `/apps/acquiring/privacy/` (keeping app-store compliance
verified while sitemap/RSS remain disabled and `/resume/` stays gated).

## Keeping this file honest

`src/content.config.ts`, `config/size-budgets.json`, and `src/data/site.ts` are
the real contracts. When one of them changes, update this file and
[CONTENT_GUIDE.md](CONTENT_GUIDE.md) in the same change, or the next agent will
work from a stale description.
