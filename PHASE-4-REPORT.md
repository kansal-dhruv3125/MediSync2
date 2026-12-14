# MediSync2 — Phase 4 Report (Medication Management & Scheduling)

**Phase:** 4 — medication CRUD, daily schedule, interaction warnings, taken-dose tracking (`FE/` only)
**Status:** ✅ Complete — 47/47 frontend logic tests, 15/15 browser UI checks, 65/65 backend tests, build clean
**Boundaries kept:** `backend/`, `frontend/`, `CE1/`, `CE2/`, `render.yaml` untouched; no commit/push; no Phase 5 work.

---

## 1. Files created and modified

### Created (all under `FE/`)

| File | Purpose |
|---|---|
| `src/lib/schedule.js` | Dose calculation, daily schedule, upcoming doses, circular gap, date key |
| `src/lib/interactions.js` | Rule matching, custom-gap conflicts, de-duplication |
| `src/lib/takenDoses.js` | Per-user/per-day localStorage persistence, pruning, toggle |
| `src/lib/medicationValidation.js` | Form rules mirroring CE2, frequency/gap option lists |
| `src/data/interactionRules.js` | The six CE1 rules, copied verbatim |
| `src/hooks/useMedications.js` | Load + CRUD with refetch and 401 handling |
| `src/hooks/useTakenDoses.js` | React binding for taken state (load, prune, toggle) |
| `src/hooks/useNow.js` | Ticking clock for upcoming doses and day rollover |
| `src/components/MedicationForm.jsx` | Add/edit form with client + server validation |
| `src/components/MedicationCard.jsx` | Details view, edit, confirmed delete |
| `src/components/ScheduleTimeline.jsx` | 24-hour timeline, taken toggles, conflict badges |
| `src/components/UpcomingDoses.jsx` | Next doses with Today/Tomorrow labels |
| `src/components/InteractionWarnings.jsx` | Warning list with rule notes + disclaimer |
| `tests/schedule.test.js` | 21 scheduling tests |
| `tests/interactions.test.js` | 12 interaction tests |
| `tests/takenDoses.test.js` | 14 taken-dose tests |
| `PHASE-4-REPORT.md` | This report |

### Modified

| File | Change |
|---|---|
| `src/lib/api.js` | Added `medicationsApi` (`getMedications`, `getMedication`, `addMedication`, `updateMedication`, `deleteMedication`) and a payload whitelist that never sends `userId`/`doseTimes` |
| `src/pages/DashboardPage.jsx` | Replaced the placeholder with stats, schedule, upcoming doses, warnings, medication list and add/edit form |
| `src/styles/global.css` | Added dashboard, stats, timeline, upcoming, warnings, medication cards, form and responsive styles |
| `package.json` | Added `"test": "node --test tests/"` (no new dependency) |
| `README.md` | Documented Phase 4 features, scheduling, interactions, taken-dose design and tests |

No file outside `FE/` was created or edited. Temporary verification harnesses were deleted.

### Step 1 mapping — CE1 logic → React

| CE1 (`script.js`) | React implementation | Notes |
|---|---|---|
| `computeDoseTimes`, `timeStringToMinutes`, `minutesToTimeString`, `twoDigits` | `lib/schedule.js` | Same formula; server `doseTimes` preferred |
| `circularGapHours` | `lib/schedule.js` | Identical |
| `findRuleConflicts`, `findCustomGapConflicts`, `findConflicts` | `lib/interactions.js` | Same matching + gap rules, plus de-duplication |
| `rules.json` | `data/interactionRules.js` | Copied verbatim (6 rules) |
| `TAKEN_KEY`, `takenDoses`, `loadTakenFromStorage`, `toggleDoseTaken` | `lib/takenDoses.js`, `hooks/useTakenDoses.js` | Fixed key bug, added pruning |
| Form validation + `startEditMedication`/`cancelEdit` | `MedicationForm.jsx` | Same fields, CE2 rules |
| Tabbed DOM rendering | React components | Server remains source of truth |

## 2. API methods implemented

| Method | Endpoint | Behaviour |
|---|---|---|
| `getMedications(token)` | `GET /api/medications` | Returns the caller's list |
| `getMedication(id, token)` | `GET /api/medications/:id` | Single record, `404` for foreign/unknown |
| `addMedication(data, token)` | `POST /api/medications` | Sends whitelisted fields only |
| `updateMedication(id, data, token)` | `PUT /api/medications/:id` | Partial update; server recomputes `doseTimes` |
| `deleteMedication(id, token)` | `DELETE /api/medications/:id` | Returns the deleted id |

All calls reuse the existing bearer-token mechanism and `ApiError`; a `401` triggers logout via
`useMedications({ onUnauthorized })`. `userId` is never sent — ownership is decided by the token.

## 3. CRUD functionality

- **Add:** "Add medication" opens the form; client validation runs first, then the API. The list is
  refetched from the server, so the displayed `doseTimes` are the server's.
- **List:** cards show name, dose, frequency, dose times, custom gap; newest first (server order).
- **View:** "Details" expands name, dose, frequency, first dose, daily times, minimum gap, notes.
- **Edit:** "Edit" prefills the form; saving refetches and shows a success message.
- **Delete:** inline "Delete" → "Confirm delete" / "Cancel" (no browser `confirm()`), then refetch.
- **Validation:** required name/dose, frequency 1–4, `HH:MM` time, gap 0–12, notes ≤500; CE2's
  `errors[]` are shown when the server rejects a payload.
- **States:** loading text, empty state, page-level error with "Try again", dismissible success/error
  feedback, and disabled buttons while submitting.

## 4. Schedule calculation details

- Formula ported unchanged from CE1: `gap = 1440 / frequency`, dose *i* = `startTime + i × gap`,
  wrapped modulo 1440. Frequencies 1–4 all divide 1440 evenly.
- **Server `doseTimes` are the source of truth**; the local calculation is only a fallback for
  records without them. This is a deliberate difference from CE1 (which recomputed locally): CE2
  stores the authoritative schedule, and both implementations use the same algorithm.
- Midnight: `22:00` + 3 doses → `22:00, 06:00, 14:00`; `08:00` + 4 → `08:00, 14:00, 20:00, 02:00`.
- Chronological ordering by minutes, then name; duplicate `medicationId|time` entries collapse.
- Timeline groups by hour for readability but shows the **exact** minute (CE1 displayed an 08:30
  dose under an "08:00" row).
- Upcoming doses start at the current minute and roll into tomorrow with a Today/Tomorrow label;
  the clock ticks every minute so the list and the daily taken-dose key roll over while open.

## 5. Interaction rule implementation

- Rules are the six entries from `CE1/rules.json`, copied verbatim into
  `src/data/interactionRules.js`; no rule, note or recommendation was added or reworded.
- Matching: exact case-insensitive, trimmed name equality with `drugA`/`drugB` (CE1 behaviour).
  `"Aspirin 500mg"` therefore does not match `Aspirin`; strengths are not stripped because that
  could create false matches. This limitation is documented in code and README.
- Every dose pair is compared with the shortest circular gap; a warning fires when the gap is below
  `minGapHours`.
- `customGapHours` adds a user-defined minimum spacing between any two medications, using the larger
  of the two values (CE1 behaviour), with CE1's wording: "Custom spacing rule: needs at least Xh
  between doses."
- **De-duplication:** one warning per dose pair. If a built-in rule and a custom gap both apply, the
  rule's explanation wins, so the same pair is never reported twice.
- Each warning shows the rule's own note verbatim plus a disclaimer that the rules are educational
  and not clinically validated.

## 6. Taken-dose storage design

```
key   : medisync_taken_doses_v1:<user.id>
value : { "date": "YYYY-MM-DD", "doses": ["<medicationId>|<HH:MM>", ...] }
```

- **Stable user id** from the API in the key (CE1 stringified the user object, so every account
  shared one `[object Object]` bucket).
- **Stable dose id**: medication id + scheduled time, so renaming/re-dosing does not inherit a stale
  mark.
- **Daily reset:** records carry the local date; a new day reads as empty and the old record is
  overwritten.
- **Pruning:** ids not present in the current schedule (deleted medication, changed time) are
  dropped and written back.
- **Load-order guard:** pruning waits until the medication list has loaded; without this, a refresh
  briefly pruned against an empty schedule and erased today's marks (found and fixed during
  verification).
- **Limitation:** browser-local only — not sent to the API, not synced across devices/browsers.

## 7. Tests executed with exact results

| # | Check | Result |
|---|---|---|
| 1 | `cd FE && npm test` | **47 tests, 13 suites, pass 47, fail 0**, ~150 ms |
| 2 | `cd FE && npm run build` | success — 46 modules, `dist/index.html` 0.51 kB, CSS 12.81 kB, JS 294.64 kB (gzip 91.45 kB), ~258 ms |
| 3 | Browser UI harness (headless Chrome + DevTools Protocol) | **15/15 checks passed** |
| 4 | Medication API harness (real browser, real CE2) | all methods + error paths correct |
| 5 | `cd CE2 && npm test` | **65 tests, 16 suites, pass 65, fail 0**, ~5.95 s |
| 6 | Desktop screenshot (1440 px) | rendered correctly (see §8) |
| 7 | Mobile emulation (390 × 844, DPR 2) | `viewport 390`, `bodyWidth 390`, **no horizontal overflow** |
| 8 | Protected folders | no file in `CE1/`, `CE2/`, `backend/`, `frontend/` modified during Phase 4; 30/30 baseline hashes unchanged; `render.yaml` untouched (mtime 00:43) |
| 9 | Services / artifacts | CE2 and Vite stopped, ports 5000/5173 closed, temp harnesses deleted |

### Frontend unit tests (47)

| File | Tests | Covers |
|---|---|---|
| `tests/schedule.test.js` | 21 | frequency 1/2/3/4, midnight wrap, invalid input, time helpers, server `doseTimes` preference, de-duplication, chronological order, upcoming doses across midnight |
| `tests/interactions.test.js` | 12 | six-rule provenance, matching, non-matching names, no duplicate warnings, custom gaps, rule precedence, self-match guard |
| `tests/takenDoses.test.js` | 14 | per-user keys, isolation, day rollover, malformed storage, toggle, pruning deleted medications |

### Browser UI checks (15/15)

1. Signup through the UI reaches the dashboard
2. New account shows the empty medication state
3. Empty form shows field errors instead of calling the API
4. Added medication appears in the list
5. Server-computed schedule shows the added dose at 07:30
6. Dashboard stats reflect the new medication
7. Edit form is prefilled
8. Edit saves the new dose
9. Marking a dose as taken updates the counter
10. Taken state survives a page refresh
11. Delete asks for confirmation first
12. Deleting removes the medication and shows the empty state
13. Deleted medication's taken dose is pruned from storage
14. Logout clears the session and returns to login
15. Dashboard is not reachable without a session

### Medication API checks (real browser → CE2)

`initialList 0` · create → `doseTimes ["09:00","17:00","01:00"]`, `userId` present, notes kept ·
`get` returns the same id · update → `dose 3mg`, `doseTimes ["21:00","09:00"]` recomputed ·
invalid payload → `400` with `["Frequency must be an integer between 1 and 4.", "First dose time must be in 24h \"HH:MM\" format."]` ·
no token → `401 isUnauthorized` · delete → success · get after delete → `404 "Medication not found."`

## 8. Browser verification evidence

Screenshots captured during verification (kept in `.freebuff/tmp/`, not part of the deliverable):

- `.freebuff/tmp/p4-dashboard.png` — 1440 px desktop: header with signed-in user, four stat cards
  (2 medications, 4 doses, 1 taken, next dose 08:00 today), timeline with "CHECK GAP" badges and a
  TAKEN pill, upcoming doses, two interaction warnings with the exact rule notes, medication cards
  with Details/Edit/Delete.
- `.freebuff/tmp/p4-mobile-emulated.png` — 390 × 844 mobile emulation: single-column layout, all
  cards stacked, no horizontal overflow (`bodyWidth === viewport === 390`).

The first mobile attempt used `--window-size=390` without emulation; Windows headless Chrome
enforces a minimum window width, which cropped the page. It was re-captured with
`Emulation.setDeviceMetricsOverride` to get a true 390 px viewport.

## 9. Remaining issues and limitations

1. **Taken-dose state is browser-local.** It is not persisted server-side and does not sync across
   devices/browsers; clearing site data loses it.
2. **Interaction rules are a small hardcoded set** (six pairs) and are not clinically validated.
   Exact-name matching means `"Aspirin 500mg"` will not match the `Aspirin` rule — inherited from
   CE1 and documented rather than "fixed" with unsafe normalization.
3. **No reminders/notifications**, no medication history, no adherence reporting.
4. **UI automation is not committed.** The 15 UI checks ran through a temporary CDP harness; the
   repository ships unit tests for the pure logic only. No component-level test framework was added
   (would require new dependencies).
5. **Accessibility** uses labels, `aria-invalid`, `aria-pressed`, `role="alert"`/`status` and focus
   styles, but no automated accessibility audit was run.
6. **Responsive verification** covered 1440 px desktop and 390 px mobile emulation; tablet widths and
   Firefox/Safari were not tested.
7. **Multi-user isolation** is verified by the CE2 suite and by per-user storage keys; it was not
   re-driven through two simultaneous browser sessions.
8. **`BrowserRouter` needs SPA rewrites** on a static host, and `VITE_API_BASE_URL` is baked in at
   build time (rebuild required to change the API URL).
9. **JWT in `localStorage`** remains XSS-exposed with no revocation before the 7-day expiry
   (documented in `AuthContext.jsx` and README).
10. **Test data** lives only in the local `medisync2_phase4_check` database; no production Atlas was
    contacted and no `.env` was created.
