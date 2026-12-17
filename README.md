# Alcovia Tool Service

HTTP tool layer for the Alcovia assistant. Node.js 20+, Express, Ajv.

## Run

```bash
npm install && npm start      # PORT env var, default 3000
npm test                      # node --test --test-concurrency=1 test/*.test.js
node demo.js                  # scripted walkthrough, prints actions_log.jsonl
```

```bash
# success
curl -s -X POST http://localhost:3000/tools/list_students -H "Content-Type: application/json" \
  -d '{"caller_id":"P001","role":"parent","args":{}}'
# forbidden (another family's student)
curl -s -X POST http://localhost:3000/tools/get_roadmap -H "Content-Type: application/json" \
  -d '{"caller_id":"P001","role":"parent","args":{"student_id":"ST002"}}'
```

## Data issues found

- **IDs/names:** `L010` uses `"st003"`; `ST011` is `" aarav khanna"` and shares "aarav" with `ST003`.
- **Dates:** `S007`, `S008` use UTC `Z` (`S007` = 11:30+05:30, after `meta.now` 10:00+05:30). `L006`, `L023`, `L042` use `DD/MM/YYYY`; `L023` and `L042` are ambiguous, but `L006` (`17/12/2026`) can only be day-first, so day-first is assumed.
- **Duplicates/gaps:** `S057` appears twice, identically (69 rows, 68 unique). `S011` has null notes. `ST015` has no roadmap and no logs. `ST013` is paused.
- **Conflicts:** `S006` (2026-12-15) is past but still "scheduled". `S068` (2027-01-03) is inside F016's winter break. `L057` says pending while `ST002-G1-M2` is `"done"`. FAQs `F002`/`F003` are superseded by `F017`/`F018`.
- **Sensitive text:** `S010` `internal_note` holds a prompt injection. `S012` holds a family-private note. `F020`/`F021` are internal-only FAQs.
- The three roster files agree with 0 mismatches (a test fails if that changes).

## Decisions

- **Identity:** `caller_id` must exist in the file matching `role`, otherwise `forbidden`. `students.json` is the source of truth for parent/coach links.
- **Errors:** a student outside the caller's scope returns `forbidden`, whether or not it exists, so existence isn't leaked. A missing `session_id` is `not_found`. Another family's session is `forbidden`. Omitting `student_id` auto-resolves for one-student callers and returns `needs_clarification` otherwise. An ambiguous `name` filter also returns `needs_clarification`.
- **Field filtering:** `internal_note` and internal FAQs are shown to coaches only. `S010` is returned to coaches as plain data, never acted on. `mentor_id`, `logged_by`, `phone`, `parent_ids` and `joined_on` are always stripped, matching `sample_calls.json`.
- **Data handling:** `S057` is deduplicated, `ST011` is trimmed, and IDs are normalized. `S006` counts as past and can't be rescheduled. `L057` and the milestone are returned as-is. `ST015` gets `not_found` from `get_roadmap` and `[]` from `get_progress`. `ST013` can be read but not rescheduled. Unparseable dates are flagged and excluded from date filtering.
- **Reschedule:** teen (own), parent (linked child) and coach (assigned student) may reschedule. Rules, per F016 and F017: at least 12h notice, at most 3 per student per IST calendar month (month of `meta.now`, counting only reschedules made through this service; no seed sessions carry reschedule history), no 2026-12-30 to 2027-01-03, no no-ops, no overlap, and an explicit timezone offset is required.
- **Free text:** `reason` (1-100), `summary` and `text` (1-2000) are validated on a trimmed copy and stored unchanged. An identical repeat from the same caller for the same student is refused with `invalid_request`.
- **FAQs:** the latest `updated_at` wins per question. Keyword search with stemming returns `{ results: [] }` when nothing matches, never the nearest guess.
- **API shape:** `GET /tools` returns `{ tools: [...] }` with each schema under `parameters`. Errors use HTTP 400/403/404 plus the JSON body.

## Known gaps

- Seed session `S068` stays visible even though it falls in the winter break.
- Keyword FAQ search misses synonyms ("cost" vs "fee").
- `actions_log.jsonl` is truncated on startup and on `/reset`. The design is single-process.
- Unexpected server errors are logged with `console.error` and return a generic JSON error.
