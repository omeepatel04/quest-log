# /// script
# requires-python = ">=3.11"
# dependencies = ["tzdata"]
# ///
"""Copy dated rows from the Notion "Quest Log" database into quest.json.

Run: uv run scripts/sync_notion.py
Needs the environment variables NOTION_TOKEN and NOTION_DATABASE_ID.

Workflow logs on a public repo are public, so this prints row ids and column
names only, never what a row says.
"""

import json
import math
import os
import sys
import urllib.error
import urllib.request
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

API = "https://api.notion.com/v1"
API_VERSION = "2025-09-03"
QUEST_FILE = Path(__file__).resolve().parent.parent / "quest.json"

# For each event type: {quest.json key: (Notion column, required?)}.
# Only columns named here can reach the site. Notes, Contact, etc. never do.
FIELDS = {
    "dsa": {"name": ("Title", True), "difficulty": ("Difficulty", True)},
    "application": {"company": ("Company", True), "role": ("Role", False), "track": ("Track", True)},
    "interview": {"company": ("Company", True), "round": ("Round", False)},
    "offer": {"company": ("Company", True)},
    "outreach": {"to": ("To", True), "about": ("About", False)},
    "gym": {"workout": ("Workout", False)},
    "run": {"km": ("Km", True)},
    "ship": {"id": ("Ship ID", True), "title": ("Title", True), "xp": ("XP", True)},
}
ALLOWED = {
    "Difficulty": {"easy", "medium", "hard"},
    "Track": {"summer-2027", "campus", "research", "new-grad"},
}
NOT_DONE = {"To apply", "Drafted", "Approved"}


class BadRow(Exception):
    """A row that can't become an event. The message must not quote the row."""


def call_notion(path, token, body=None):
    request = urllib.request.Request(
        API + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "Authorization": f"Bearer {token}",
            "Notion-Version": API_VERSION,
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def fetch_rows(token, database_id):
    # A Notion database holds one or more "data sources" (tables). We have one.
    sources = call_notion(f"/databases/{database_id}", token)["data_sources"]
    if len(sources) != 1:
        sys.exit(f"Expected 1 data source in the database, found {len(sources)}.")
    body = {
        "page_size": 100,
        "sorts": [
            {"property": "Date", "direction": "ascending"},
            {"timestamp": "created_time", "direction": "ascending"},
        ],
    }
    rows = []
    while True:  # Notion returns at most 100 rows per request.
        page = call_notion(f"/data_sources/{sources[0]['id']}/query", token, body)
        rows += page["results"]
        if not page["has_more"]:
            return rows
        body["start_cursor"] = page["next_cursor"]


def read(row, column):
    """Return a cell as plain text or a number, or None if it's empty."""
    if column not in row["properties"]:
        sys.exit(f'The Notion database has no "{column}" column. Was it renamed?')
    cell = row["properties"][column]
    value = cell[cell["type"]]
    if cell["type"] in ("title", "rich_text"):
        return "".join(part["plain_text"] for part in value).strip() or None
    if cell["type"] == "select":
        return value["name"] if value else None
    if cell["type"] == "date":
        return value["start"][:10] if value else None
    return value


def to_event(row, today):
    """Turn a Notion row into an event. Returns None for a row with no Date yet."""
    day = read(row, "Date")
    if day is None:
        return None
    if date.fromisoformat(day) > today:
        raise BadRow("Date is in the future")
    if read(row, "Status") in NOT_DONE:
        raise BadRow("has a Date, but Status says it isn't done")
    kind = read(row, "Type")
    if kind not in FIELDS:
        raise BadRow("Type is empty or unknown")

    event = {"date": day, "type": kind}
    for key, (column, required) in FIELDS[kind].items():
        value = read(row, column)
        if value is None:
            if required:
                raise BadRow(f"{column} is empty")
            continue
        if column in ALLOWED and value not in ALLOWED[column]:
            raise BadRow(f"{column} has an unknown option")
        if column in ("Km", "XP") and not (math.isfinite(value) and value > 0):
            raise BadRow(f"{column} must be more than 0")
        if column == "XP" and value != int(value):
            raise BadRow("XP must be a whole number")
        event[key] = value
    return event


def merge(data, rows, today):
    """Return new quest.json data: past achievements plus events from Notion."""
    events, planned, skipped = [], 0, 0
    for row in rows:
        try:
            event = to_event(row, today)
        except BadRow as problem:
            skipped += 1
            # "::warning::" makes GitHub show the line on the run's summary page.
            print(f"::warning::Skipped row {row['id']}: {problem}")
            continue
        if event is None:
            planned += 1
        else:
            events.append(event)

    achievements = [e for e in data["events"] if e["type"] == "achievement"]
    if not events and len(achievements) < len(data["events"]):
        sys.exit("Notion returned no usable events, but quest.json has some. Nothing written.")
    print(f"{len(events)} events, {planned} rows without a Date, {skipped} skipped.")
    return {**data, "updated": today.isoformat(), "events": achievements + events}


def main():
    token = os.environ.get("NOTION_TOKEN")
    database_id = os.environ.get("NOTION_DATABASE_ID")
    if not token or not database_id:
        sys.exit("Set NOTION_TOKEN and NOTION_DATABASE_ID first.")
    try:
        rows = fetch_rows(token, database_id)
    except urllib.error.HTTPError as error:
        sys.exit(f"Notion answered {error.code}. 401: wrong token. 404: database not shared with the integration.")
    except urllib.error.URLError as error:
        sys.exit(f"Couldn't reach Notion: {error.reason}")

    data = json.loads(QUEST_FILE.read_text(encoding="utf-8"))
    today = datetime.now(ZoneInfo("America/Toronto")).date()
    text = json.dumps(merge(data, rows, today), indent=2, ensure_ascii=False) + "\n"
    # Write a temporary file, then swap it in, so a crash can't leave half a file.
    temporary = QUEST_FILE.with_suffix(".tmp")
    temporary.write_text(text, encoding="utf-8", newline="\n")
    temporary.replace(QUEST_FILE)


if __name__ == "__main__":
    main()
