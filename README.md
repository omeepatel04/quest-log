# Om Patel's quest log

A live portfolio that gamifies real progress: NeetCode problems, applications, training and shipped projects earn XP and levels. Every number on the page is computed from one data file, `quest.json`.

## The four files

| File | What it does | How often you touch it |
|---|---|---|
| `quest.json` | All your data: events, quests, projects, XP rules | Every time you log something |
| `app.js` | Reads the data, computes XP, levels and stats, builds the page | Rarely |
| `styles.css` | The look: green-bar printer paper | Rarely |
| `index.html` | The page skeleton the script fills in | Almost never |

## Logging something

Open `quest.json`, add one line to the `events` list, and update `"updated"` to today's date. Copy the shape of whichever entry you need:

```json
{ "date": "2026-12-30", "type": "dsa", "name": "Two Sum", "difficulty": "easy" },
{ "date": "2027-01-05", "type": "application", "track": "summer-2027", "company": "Shopify", "role": "Software Engineering Intern" },
{ "date": "2027-01-20", "type": "interview", "company": "Shopify", "round": "technical screen" },
{ "date": "2027-01-06", "type": "outreach", "to": "a York alum at RBC", "about": "a referral" },
{ "date": "2027-01-05", "type": "gym", "workout": "push" },
{ "date": "2027-01-07", "type": "run", "km": 4 },
{ "date": "2027-02-28", "type": "ship", "id": "ttc-v1", "title": "Shipped TTC Countdown Report Card v1", "xp": 300 }
```

Rules:
- Dates are `YYYY-MM-DD`. Only full dates on or after the season start count toward "This season so far".
- `difficulty` is `easy`, `medium` or `hard`.
- Only applications with `"track": "summer-2027"` count toward the 120-application quest.
- The `ship` event with `"id": "ttc-v1"` completes the flagship quest.
- Every entry except the last needs a comma after its closing `}`. A missing or extra comma breaks the page, and it will tell you it couldn't load `quest.json`.

## Putting it online (GitHub Pages, free)

1. On github.com, create a **public** repository named `quest-log`.
2. Click **Add file → Upload files**, drag in all five files, and click **Commit changes**.
3. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute or two, the site is live at https://omeepatel.dev. The site uses a custom domain: the repo's Pages settings hold it, and Cloudflare DNS points to GitHub (four A records for omeepatel.dev, a CNAME for www, all set to DNS only).

To log something later from your phone or laptop: open `quest.json` on github.com, click the pencil icon, add your line, and click **Commit changes**. The site updates itself within about a minute.

## Previewing on your own computer

Double-clicking `index.html` won't work, because browsers block a local file from loading another local file. Run a tiny web server in the folder instead:

```
uv run python -m http.server 8000
```

Then open http://localhost:8000.

## Jargon you just used

- **Frontend**: the part that runs in the visitor's browser (here: all four files).
- **Backend**: code that runs on a server you control, usually with a database. This site has none yet.
- **Static site**: files served as-is, with no server-side code. Cheap, fast and hard to break. This is one.
- **Data-driven**: the page is generated from data instead of being written by hand. Change the data, and the page changes.
- **Single source of truth**: one place where each fact lives (`quest.json`). Everything else is derived from it.
- **Derived data**: values computed from the source, like your level, which is never stored, only calculated.
- **Event log**: an append-only list of things that happened. You add events and never edit totals.
- **JSON**: JavaScript Object Notation, a text format for structured data.
- **XSS (cross-site scripting)**: an attack where text gets run as code. `app.js` inserts all text as plain text to prevent it.
- **Hosting**: where your files live so others can reach them. GitHub Pages hosts static sites for free.
- **Deploy**: putting a new version online.
- **Commit**: a saved snapshot of changes in Git.
- **Repository (repo)**: a project folder tracked by Git.
- **CMS (content management system)**: an admin interface for editing a site's content without touching code.
- **Headless CMS**: a CMS that only stores and edits content, with the website pulling it in separately.
- **CRUD**: create, read, update, delete, the four basic things an admin panel does with data.
