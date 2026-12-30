# Quest log: brief for Claude Code

Om Patel's gamified portfolio, live at https://omeepatel04.github.io. A static site that computes XP, levels, stats and quest progress from one data file. Om is a York University CS student relearning the stack. Claude writes the code; Om reviews every change.

## How to work with Om
- Before each change, say in one or two plain sentences what you'll do and why.
- Define every technical term the first time it comes up (Om asked to learn the jargon).
- Keep diffs small and reviewable. Stop after each working step so he can read it.
- If he asks "why", answer with the reason, not just the code.
- Time cap: 8 hours total on this project until the TTC flagship v1 ships (Feb 28, 2027). About 1 hour was used on Dec 29. Flag scope creep and stop at the session's end time.

## Hard rules
- **Every number must come from a logged event.** Never invent, estimate or pad stats, XP or achievements.
- **Text from data is inserted with `textContent` only**, never `innerHTML`, to prevent XSS. Links go through `safeUrl()`.
- **No secrets in the repo.** The Notion token lives only in GitHub Actions secrets (`NOTION_TOKEN`). Never print it in logs.
- **No framework or build step** (no React, no bundler) unless Om agrees. It's a static site on GitHub Pages.
- Keep the design: a line-printer printout on green-bar paper, IBM Plex Mono, blue-black ink, and the red level stamp as the only bold element. Green bands mark ledger rows, so don't add decorative cards, gradients or animations.

## Files
- `quest.json`: the single source of truth (profile, season, xp_rules, quests, events, projects).
- `app.js`: loads the data, derives everything, renders. XP per event: `eventXP()`. Level L starts at `50 * L * (L - 1)` XP.
- `styles.css`, `index.html`: look and skeleton.

Event types: `dsa` (name, difficulty), `application` (company, role, track), `interview` (company, round), `offer` (company), `outreach` (to, about), `gym` (workout), `run` (km), `ship` (id, title, xp), `achievement` (title, xp). Dates: `YYYY-MM-DD` for season events; past achievements may use `YYYY` or `YYYY-MM`.

## Next task (Jan 1, 2027): Notion as a headless CMS
Goal: Om adds a row in a Notion database from his phone, and the site updates without him touching JSON.

1. **Notion database "Quest Log"** with properties matching the event fields: Title (title), Date (date), Type (select: dsa, application, interview, offer, outreach, gym, run, ship), Difficulty (select), Company, Role, Track (select: summer-2027, campus, research, new-grad), Round, To, About, Workout (text), Km (number), XP (number), Ship ID (text).
2. **Sync script** `scripts/sync_notion.py`, run with uv: query the database through the Notion API, convert rows to events, validate them (skip and report bad rows; never write broken JSON), merge with the hand-kept parts of `quest.json` (profile, season, xp_rules, quests, projects, and past `achievement` events), set `updated` to today, and write `quest.json`.
3. **GitHub Action** `.github/workflows/sync.yml`: runs daily and on manual trigger (`workflow_dispatch`), runs the script with `NOTION_TOKEN` and `NOTION_DATABASE_ID` from secrets, and commits `quest.json` only if it changed.
4. Done when: a new row in Notion shows on the live site after a manual workflow run, and the README explains setup in plain steps.
