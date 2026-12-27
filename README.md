# Lab Results Portal

## Run it (Node 22.13+)
    cd backend  && npm ci && npm start                    # API on 127.0.0.1:4000
    cd frontend && npm ci && npm run build && npm start   # http://127.0.0.1:3000
    cd backend  && npm test

| Role | Username | Password |
|---|---|---|
| Lab Staff | `labstaff` | `Lab-Demo-2026!` |
| Doctor | `doctor` | `Doctor-Demo-2026!` |
| Admin | `admin` | `Admin-Demo-2026!` |

Sign in as Lab Staff and upload the three sample files. The database is `backend/portal.db`; delete it to reset (also needed if it was created by an earlier version).

## Lab onboarding (extra, beyond the brief)
Admins map a lab's columns, date order and extra test/unit spellings. A lab is data, never code. **Test** runs the real pipeline on a throwaway database; **Publish** requires a readable sample and adds a new version (load an old one to roll back). New rules apply to new uploads only; re-uploading an old file does not re-interpret it. Reference ranges are read-only. New units, tests or file types (XML, HL7) need a developer.

Code: `backend/src/{auth,imports,results,labs,core,domain}` (`domain` has no web or database code); `frontend/{app,components,lib}`.

## Data problems and handling
Every row ends as **imported**, **held** (with all its reasons) or **duplicate**. Doctors also see held rows, with a best-effort severity.

| Problem | Handling |
|---|---|
| Lab A dates are day-first, Lab C month-first | Order is fixed per lab, never guessed |
| Impossible or future dates (31/11/2026, 2027) | Held |
| Different units (g/dL, mg/dL, K/uL, mEq/L, µ) | Explicit conversion per test; original kept; unknown or missing unit held |
| Value does not fit its unit (Hb 14.1 g/L), negative count | Held, not corrected |
| `<0.1`, `>300`, `1,250` | Parsed; flagged only if every possible value gives the same flag |
| `HAEMOLYSED`, `PENDING`, empty, null | Held |
| Same record twice / same ID with different values | One kept, rest logged as duplicate / all held |
| Missing or mistyped NHS number (check digit) | Held, never matched by name |
| Same NHS number, different name or date of birth | Held, patient marked with an identity warning |
| Lab flag says normal on a critical value | Lab flag ignored; disagreement shown |
| Unquoted comma shifts columns; test with no range (VITD) | Held |
| Name order, capitals, spaces, lower-case codes, BOM, spaced NHS numbers | Normalised |

## Resolving held rows
Lab Staff can **correct and import** a held row (same checks as an upload, must match the patient on file) or **dismiss** it. Both need a reason and are audited; the original is kept and the doctor sees what was changed. Nothing is merged automatically.

## Comments
Doctors comment on results; Lab Staff comment on held rows. A note on a held row stays with the result it becomes. Comments record who and when, and cannot be edited or deleted.

## Security
Scrypt password hashes; server-side sessions (15 min idle, HttpOnly SameSite=Strict cookie, only the token hash stored); lockout after 5 failures; every endpoint closed by default and role-checked on the server; CSRF header; search terms sent in the body, not the URL; `no-store` responses; append-only audit log (database triggers); lab exports are git-ignored.

## Assumptions
- Lab B and C glucose is treated as fasting (noted on the result).
- Collection dates have no time zone in A and C; they are stored as dates.
- Only Doctors see the audit log (there is no admin role).
- Plausibility limits in `reference.ts` are mine and need clinical sign-off.
- Admins only see patient data in the sample they upload themselves; in real use samples should be synthetic.

## Not done
Corrections need no second person's approval, and an already imported result cannot be edited. On an identity conflict between uploads, the first one imported is treated as the known patient. Local HTTP only, database not encrypted, no password change. Audit screen shows the latest 200 entries. Production would need TLS, encryption at rest and managed accounts.

## Architecture
See [docs/architecture.md](docs/architecture.md).

## How AI was used
AI (Claude) was used only as a development tool: it analysed the brief and sample data, wrote the code and tests, and checked the output. The running portal uses no AI, LLM or API key.
