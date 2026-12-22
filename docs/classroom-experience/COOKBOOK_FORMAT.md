# The Anarchist's Cookbook — backup and export formats

The Cookbook offers two downloads. Neither contains student information.

## 1. Private backup (`dungeon404-cookbook`, JSON, format version 1)

The backup holds **private teaching notes**. Keep it in your own storage. Do not post it where students can see it.

```json
{
  "format": "dungeon404-cookbook",
  "formatVersion": 1,
  "exportedAt": "2027-01-05T12:00:00.000Z",
  "private": true,
  "grades": {
    "8th": {
      "lessons": [
        { "curriculumKey": "8th:CS8-001", "sequence": 1, "kind": "lesson", "title": "…",
          "content": { "…": "the full lesson content as stored (objective, Bell Work, expected answer, guidance, …)" },
          "notes": { "reminders": "…", "demonstration": "…", "mistakes": "…", "materials": "…",
                     "worked": "…", "improve": "…", "knowledge": "…" } }
      ],
      "reflections": [ { "curriculumKey": "8th:CS8-001", "taughtOn": "2027-01-05", "body": "…" } ]
    }
  }
}
```

- `curriculumKey` is the stable lesson identity: the same key the workbook import uses. Notes follow the key through re-imports, reordering and later quarters.
- The note sections are listed in `NOTE_FIELDS` in `src/lib/cookbook/model.ts`. Unknown sections are refused when a backup is restored.
- **Restore** (Cookbook, Backup and restore) changes only private notes. It always shows a preview first, and it only writes notes for lessons whose curriculum key exists. Restoring the same file twice changes nothing.
- Curriculum content itself is restored through the existing workbook import (CSV/XLSX; formats unchanged). The `content` field in the backup is for reference and auditing.

## 2. Shareable sequence (CSV)

The columns are Position, Curriculum ID, Kind, Title, Planned date, Week and Status. The CSV contains no notes, expected answers or grading guidance. Any cell that begins with `=`, `+`, `-`, `@` or a tab gets an apostrophe in front, so spreadsheets do not run it as a formula.

## 3. Curriculum import (unchanged)

Upload a workbook from Curriculum, Import. The existing CSV/XLSX formats and the dry-run preview are reused as they are.
