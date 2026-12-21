# Setting up the network directory

This guide walks through creating the Google Form, linking it to a Sheet, and wiring the published Sheet into the auto-sync workflow. **One-time setup, ~30 minutes.** After this, ongoing involvement is "review the PR, click Merge".

## How the pipeline works

```
Google Form ──► Google Sheet ──► directory export ──► sync-bios.yml (daily) ──► PR ──► merge ──► /people/
```

- Anyone interested in NetSec — leadership, MC representatives, WG participants, or wider-community researchers and practitioners — fills the form once.
- Every day at 05:15 UTC (and on manual dispatch), the workflow reads the directory export as CSV, downloads any new headshots, regenerates `data/bios.json`, and opens a PR if anything changed.
- You merge. The new bio appears on the **Directory** page (`/people.html`). The PR is also assigned to the accounts in the repository variable `PROFILE_APPROVERS` (GitHub logins separated by commas), and a collaborator among them can read and merge it in your place (#2164).
- Members can update their entries by submitting again — the script dedupes by email, newest submission wins.

## Step 1 · Create the form

1. Go to <https://forms.google.com> and create a new blank form.
2. Title it **Join the NetSec network**. Suggested description:
   > Submit your bio for the NetSec network directory at netsec-cost.eu. The directory is open to anyone working in or alongside European security studies — leadership, Management Committee representatives, Working Group participants, and wider-community researchers, policy-makers, and practitioners. Takes ~5 minutes. You can edit your response later via the link in your confirmation email.
3. Add these questions, **in this order, with the exact text below**. If you rename a question, mirror the change in `scripts/bios-source.json` (`columns` map).

| # | Question text | Type | Required? |
|---|---|---|---|
| 1 | **Title** | Dropdown — options exactly: `Prof.` / `Dr` / `Ms` / `Mr` / `Mx` / `None please` | ✅ |
| 1b | **Full name** | Short answer · response validation: minimum 3 characters, with a custom error message | ✅ |
| 2 | **Position or current role (e.g. PhD candidate, Associate Professor, Policy analyst)** | Short answer | ✅ |
| 3 | **Institution or organisation** | Short answer | ✅ |
| 4 | **Country of your institution** | Dropdown — paste the full list of COST member countries plus an "Other / outside Europe" option | ✅ |
| 5 | **Public email (optional, will be shown on the site)** | Short answer | ⬜ |
| 6 | **Short bio (max 300 words)** | Paragraph | ✅ |
| 7 | **Research keywords (comma-separated, 3–5 suggested)** | Short answer | ⬜ |
| — | **Working Group involvement** *(retired)* | Was a checkbox question; removed from the form because members were often unsure which WG they belonged to. Working-Group chips are now sourced solely from cost.eu's Membership table (see below), not self-declared. | — |
| 9 | **Mentorship (optional)** | Checkboxes: *Open to mentoring early-career researchers · Looking for a mentor · I am currently mentoring at full capacity · I found a mentor through this directory* | ⬜ |
| 10 | **Research regions (optional)** | Checkboxes: *Europe · Europe - Western Balkans · Europe - Eastern neighbours / Russia · Middle East and North Africa · Africa · Asia · The Americas · Global and cross-regional* | ⬜ |
| 11 | **Could your institution host STSM visitors?** | Multiple choice: *Yes · No · Ask me* | ⬜ |
| 12 | **Personal or institutional website (optional)** | Short answer | ⬜ |
| 13 | **ORCID iD (optional)** | Short answer | ⬜ |
| 14 | **LinkedIn URL (optional)** | Short answer | ⬜ |
| 15 | **X / Twitter URL (optional)** | Short answer | ⬜ |
| 16 | **Bluesky URL (optional)** | Short answer | ⬜ |
| 17 | **Mastodon URL (optional)** | Short answer | ⬜ |
| 18 | **Headshot photo (optional)** | File upload — image only — max 5 MB | ⬜ |
| 19 | **I consent to publication of my bio on netsec-cost.eu** | Checkboxes — single option | ✅ |

> **Title + name split.** The honorific is its own **Title** dropdown (`Prof.` / `Dr` / `Ms` / `Mr` / `Mx` / `None please`), kept separate from **Full name** so submitters never type the title into the name field. Typing it inline used to leak the honorific into the member's slug and profile-page URL when the title was spelled out in full ("Professor Mark Rhinard" → `professor-mark-rhinard`). `scripts/sync-bios.py` (`build_name`) prepends the chosen title to the name, drops `None please`/blank to no honorific, and folds any honorific a submitter still typed into the name field so it is never duplicated. The column headers live in `scripts/bios-source.json` (`title` → "Title", `name` → "Full name"). The old single-field header is no longer in the response sheet, so `name_legacy` is not mapped. `build_name` still falls back to it when it is.
>
> **Name validation + sync-side guards.** The *Full name* question carries a Google Forms response-validation rule: **minimum 3 characters**, with a custom error message, so a stray token is rejected at submission. That is the first line of defence. Backstops run in `scripts/sync-bios.py` for anything the form lets through: a row whose name is **only a title** ("Mr", "Dr.") is dropped (#908), and a title **glued to the name by a dot with no space** ("Mrs.Yanina") is stripped in `slugify` and `name_key` so the submission collapses onto its twin rather than forming a second card. The sync also **standardises the leading honorific to house style** (`normalise_title`): Mr / Mrs / Ms / Mx / Dr carry no full stop, Prof carries one ("Prof."), the written-out forms fold to the abbreviation ("Professor" → "Prof.", "Doctor" → "Dr"), regardless of how the member typed it. A real name that merely starts with a title's letters ("Drew") is left alone. If you change the minimum or the error text on the form, note it in the table above so the form can be recreated faithfully.

> **STSM-hosting parsing (#760).** Question 11 maps to a tri-state `stsm_hosting` field: *Yes* → `yes`, *Ask me* → `ask`, *No* (or blank) → the field is dropped. Matching is tolerant substring matching and the conditional ("ask") signal wins over a co-occurring "yes", so a hand-typed *"Yes, but ask me first"* lands on `ask`. The directory shows a quiet hosting badge on a member's card and a "STSM hosting" filter chip, both of which stay invisible until at least one member answers, and the grants page deep-links to the pre-filtered directory (`/people.html#stsm=1`). The exact question text must match the column name in `scripts/bios-source.json`.

> **WG-checkboxes parsing (retired).** The Working-Group question is no longer on the form, and `scripts/bios-source.json` maps no `wgs` column, so this no longer runs. The `parse_wgs` helper (which extracted the digits 1–4 from a checkbox cell) stays in `scripts/sync-bios.py` as a dormant no-op in case the question is ever reinstated. WG chips are sourced from cost.eu (see below).

> **Affiliation punctuation.** The sync standardises the separator inside the *Institution or organisation* answer so the directory reads uniformly: a spaced hyphen or dash between an institution and its named centre becomes a comma (*ETH Zurich - Center for Security Studies* → *ETH Zurich, Center for Security Studies*), and a semicolon between two separate affiliations becomes a slash (*Ghent University; Egmont Institute* → *Ghent University / Egmont Institute*). It does not merge differently-spelled names for the same institution, so keep the institution name itself consistent across submissions.

> **Empty bio warning (#1832).** The setup above marks *Short bio* as required, but in September 2026 the live form had it optional, and two submissions arrived without one. Each sync prints a `::warning::` line for every form submission with an empty bio (and says when the keywords are empty too), so the run's annotations and the PR's run log name the members to chase. The warning repeats on every run until the member resubmits. Seed entries are not flagged, since they have not submitted yet.

> **Pasted website navigation in a bio.** A member who copies their bio straight off a university staff page can carry the page's navigation header along with it (Alexandra Brankova's first sync arrived with Uppsala's Swedish *"Till startsidan"* / *"Search"* labels sitting above the prose). The sync drops a leading run of known navigation labels (the `_BIO_CHROME_LINES` set in `scripts/sync-bios.py`) before it stores the bio, so only a bare label on its own line is removed and real prose is never trimmed. The strip runs every sync, so the fix holds without editing the form response. If a new university's header slips through, add its labels (lowercased, one line each) to that set.

> **Mentorship parsing.** The script reads the four checkbox options into a `mentorship` list of role tags. *"Open to mentoring …"* parses to `mentor`, *"Looking for a mentor"* to `mentee`, *"I am currently mentoring at full capacity"* to `mentor-full`, and *"I found a mentor through this directory"* to `matched`. A member can tick any combination, or none. The match is a tolerant substring check on the cell text, so light rewording is safe as long as an offering option still says *mentoring* / *as a mentor*, a seeking option still says *looking for* / *seeking a mentor*, a capacity option still says *at capacity* / *full capacity*, and a match option still says *found a mentor*. The directory badge labels are recognised too (*"Available to mentor"* → `mentor`, *"Seeking mentorship"* → `mentee`, *"Mentoring, at capacity"* → `mentor-full`), so if you edit the Sheet by hand you can type the status as it appears on the card rather than the exact Form option. Put the senior / mid-level framing (mentors are typically senior or mid-level scholars) in the question's **description** text, not in the option labels: it stays guidance for respondents and never reaches the parser. The field is dormant until the question is live and members resubmit. An absent column parses to an empty list and renders nothing.

> **The last two options are the off-switches (#1415).** `merge()` only overwrites a field when the incoming value is non-empty, so a member who unticks a box and resubmits keeps the old flag standing. *"I am currently mentoring at full capacity"* and *"I found a mentor through this directory"* give them something positive to tick instead. The re-parsed cell replaces the whole stored list, and `mentor-full` suppresses `mentor` while `matched` suppresses `mentee`, which covers the member who ticks the new box but leaves the old one ticked as well. Neither new tag is matched by any filter chip or by the matching wizard, so carrying one takes the member out of the pool on its own. `mentor-full` renders as a muted, non-clickable *"Mentoring, at capacity"* pill that keeps the member visible as a mentor without inviting an intro mail. `matched` renders nothing at all, since the member is simply no longer seeking. For an impact count of matches made through the directory, read the tag straight out of `data/bios.json`:
>
> ```bash
> jq '[.members[] | select(.mentorship // [] | index("matched"))] | length' data/bios.json
> ```

> **Research-regions parsing.** Question 10 is a second, geographic filter axis for the directory, independent of the topical research keywords and combined with them by AND (so a visitor can narrow to "cyber **and** Russia"). The script reads the ticked checkbox values into a `regions` list, matching each against the controlled vocabulary in `data/keyword-aliases.json` (`regions` section): *Europe · Europe - Western Balkans · Europe - Eastern neighbours / Russia · Middle East and North Africa · Africa · Asia · The Americas · Global and cross-regional*. The match is case-insensitive and the cell may be comma- or semicolon-separated; anything not in the vocabulary is dropped, so a stray free-text answer never leaks into the filter. The eight regions follow the EU Institute for Security Studies' lean regional taxonomy, kept short on purpose so members cluster rather than fragment. To change the list, edit the `regions` array in `keyword-aliases.json` **and** the checkbox options on the form so they stay in step. Like mentorship, the field is dormant until you add the question and members resubmit: until at least one member opts in, `region_aggregate` is empty and the directory's region-filter row stays hidden, so shipping the code ahead of the data is harmless. The translated region names live in the `netsecT` catalogues in `assets/js/site.js` (FR + DE), hand-translated per CLAUDE.md §1.

In *Settings → Responses*, configure as follows:

- ☑ **Collect email addresses → Verified.** Google sign-in is required and the form auto-captures the signed-in account's email. The sync uses email as the dedup key, so this guarantees one reliable identity per submission.
- ☑ **Allow response editing.** The confirmation email contains an edit link respondents can revisit to tweak text fields. (See the photo-replacement caveat in the box below.)
- ☐ **Limit to 1 response: leave UNCHECKED.** Counter-intuitive, since the sync already dedupes by email, but necessary because of an upstream Google Forms limitation. With this off, a respondent who wants to update their photo can submit a fresh response; the sync overwrites the previous entry on its next run.

> **Known Google Forms limitation: file uploads can't be replaced via the edit link.** When a respondent opens their edit link, Google Forms displays the previously-uploaded headshot but refuses to remove or replace it. Google has acknowledged the bug; their recommended workaround is "submit a new response." Tracked as [#183](https://github.com/EISSeuropa/netsec.github.io/issues/183), which will close (and the settings recommendation flip back) if upstream ever ships a fix.
>
> Add the following note to the **Photo** question's description on the form, so respondents see the workaround at the point of confusion:
>
> > Want to update your photo? Google Forms won't let you replace a file upload when editing an existing response. Submit a fresh response (use the link above, not the edit link from your confirmation email); the sync will merge your new answers into your old entry. Anything you leave blank in the new submission stays as it was, so you only have to fill in what's changing plus the required fields. For non-photo updates, the edit link works fine.

### How the sync handles a sparse resubmission

A natural worry, given the workaround above: if a respondent submits a "minimum-viable" second response that only fills the required fields (name, role, affiliation, country, bio, consent) plus the new photo, will the sync wipe their previously-entered LinkedIn, ORCID, keywords, etc?

**No.** `scripts/sync-bios.py` does a truthy-merge per field, not a full-record replacement:

- Optional fields (`email`, `website`, `orcid`, `linkedin`, `twitter`, `bluesky`, `mastodon`, `keywords`, `mentorship`, `regions`, `position`, `affiliation`, `bio`, `country`, etc.) only overwrite the prior value when the new submission carries a non-empty value for that field. Blanks are skipped.
- The headshot follows the same rule. A submission with no upload doesn't wipe the previous photo.
- Working-group memberships use **union** semantics on the Google Form sync, so a sparse resubmission can never drop a WG via the form alone. See the next subsection for the cost.eu-side reconciliation that runs weekly on top of this.

The knock-on consequence: respondents can't intentionally clear a field via the form. Submitting an empty Twitter field won't remove a previously-stored URL. To unset a link, a respondent can either use the confirmation-email edit link (which lets them actively delete the contents) or ask the maintainer to blank the cell in the Sheet directly.

This makes the photo-replacement workaround safe to recommend in practice: respondents only need to retype the required fields, not the full bio.

### How Working Group memberships stay in sync with cost.eu

Each bio's `wgs` field is sourced from cost.eu's authoritative Membership table, not from the form. The form's *Working Group involvement* question was retired (members were often unsure which WG they belonged to, and a guessed answer was union-merged and then sticky), so `scripts/sync-bios.py` no longer reads any self-declared WG (there is deliberately no `wgs` column mapping in `scripts/bios-source.json`). `scripts/sync-cost.py` (weekly Monday 05:00 UTC, plus manual `workflow_dispatch`) owns `wgs`, reconciling it against the Membership table on <https://www.cost.eu/actions/CA24154/>:

- **Per-WG reconciliation, biased towards additions.** Members add WGs far more often than they remove them, and cost.eu can lag a fresh form submission by weeks, so neither source simply wins. A WG newly published on cost.eu is applied to the bio; a WG declared on the form that cost.eu has not recorded yet stays on the card and is flagged in the sync PR as pending formal catch-up; a WG a member's newer form submission deliberately dropped is held rather than re-added, with a flag asking the maintainer to confirm. The observation clocks behind the recency comparison live in `data/cost-wg-state.json` (generated, never hand-edited).
- **Entries not on cost.eu are left untouched.** Wider-community researchers in the directory who aren't on the MC, plus seed entries for new leaders who haven't yet appeared in cost.eu's Membership table, keep whatever `wgs` value the form (or the maintainer) last set.
- **Every chip surface shows the same sets.** The home-page `WG_MAP` and `data/wg.json` consume the reconciled result, so the home page, the directory, and the Working Groups page can never tell different stories about a member's WGs.

When the maintainer (or COST admin) updates a member's WG list on cost.eu, the change reaches the directory on the next sync run. No respondent action required.

### The `joined` date

Every `bios.json` record carries `joined`, the UTC date (`YYYY-MM-DD`) on which the member first landed in the file. `scripts/sync-bios.py` stamps it only on a genuinely new member, the branch of `merge()` with no prior match, so a returning respondent keeps the date already stored and an idempotent re-run leaves the file unchanged. It is listed in `_DERIVED_FIELDS`. The records that predate the field were backfilled in November 2026 from the git history of `data/bios.json`, taking the date of the first commit holding each id. The Directory reads it for the recent-joiners box above the search, which rolls the members whose `joined` falls in the last 30 days and stays hidden when there are none. Editing a member's `joined` by hand moves them in or out of that box.

### The `founding_contributor` flag

`scripts/sync-bios.py` cross-references each bio's name against `data/founding-proposers.json`, the hand-curated list of the 52 researchers named in the COST Open Call proposal that established the Action. A match sets `"founding_contributor": true` on that member's `bios.json` record. The flag is computed at sync time using the same first-and-last name key the directory uses elsewhere, so it is not a form field a respondent can set, and it is rebuilt (cleared then re-applied) on every run so a stale flag never lingers. It is listed in the sync's `_DERIVED_FIELDS`, which keeps the auto-PR from reading it as a respondent edit.

The flag drives the quiet "Founding contributor" badge on `/people.html` directory cards and feeds the founding-cohort figures on `/about.html` and `/press-kit.html`. To correct a miss, edit `data/founding-proposers.json` (add or remove the name) and re-run the sync. A member whose form name does not match the proposal name can be reconciled with a `name_aliases` entry, the same mechanism the speaker matcher uses.

## Step 2 · Link the form to a Sheet

In the form's *Responses* tab, click the green Sheets icon → *Link to Sheets* → *Create a new spreadsheet*. Each response will land as a row in the linked Sheet, with the form questions as column headers.

## Step 3 · Set up the directory export

The response Sheet is never published. The workflow reads a second spreadsheet instead, the NetSec Directory export, which the `directory-export` Apps Script in the private `EISSeuropa/workspace-ops` repository writes once a day as admin@. The export holds the consenting rows only and the public columns only. In place of the account email it has an `Email key`, the HMAC-SHA256 of the address under a secret, which lets the sync recognise a member who submits again.

`directory-export/README.md` in workspace-ops has the set-up steps. The secret lives in three places, and nowhere else: the password manager, the Apps Script property `EMAIL_HMAC_KEY`, and this repository's Actions secret `BIOS_EMAIL_HMAC_KEY`.

Publish only the export's tab, as *Comma-separated values (.csv)*. The URL looks like `https://docs.google.com/spreadsheets/d/e/<id>/pub?gid=<gid>&single=true&output=csv`. The sync stops with an error if the CSV it reads has an account email column, so pointing it at the response Sheet by mistake fails the run without publishing anything.

## Step 4 · Wire the URLs into the repo

Open `scripts/bios-source.json` and fill in:

```json
{
  "sheet": {
    "csv_url": "https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv"
  },
  "form_url": "https://forms.google.com/...",
  ...
}
```

- `csv_url` is the export's URL from Step 3, which the script reads. It is not copied into `data/bios.json`.
- `form_url` is the public form URL (top right of the form editor, *Send*, then the link icon). The "Add your bio" CTA on `/people.html` reads this. If it is empty the button is hidden.

Commit through a pull request. The next workflow run picks it up.

## Step 5 · Photo permissions — the one Google quirk

Files uploaded via Google Forms land in a private Drive folder. For the workflow to download them, they need to be readable without auth.

In Google Drive, find the form's auto-created folder (under *My Drive → Join the NetSec network (File responses)*). Right-click → *Share* → set general access to **Anyone with the link → Viewer**. This inherits to every file uploaded later.

The folder's address is not recorded in the repository. Keep it in the EISS DevOps handbook.

(If you'd rather control sharing per-file, do the same right-click → *Share* dance on each upload as submissions arrive. More secure, more work.)

## Test the workflow

After Step 4, trigger the workflow manually:

1. *Actions → Sync member bios from Google Form*.
2. *Run workflow*. Wait ~30 s.
3. If the Sheet has responses, a PR opens on `bios-sync/auto`. If it doesn't, the run is a clean no-op.

## Share the form with the community

Announce the form widely — not just to the MC. Sample announcement copy:

> Subject: Join the NetSec network directory
>
> Dear colleague,
>
> The NetSec COST Action is opening its directory to the wider community of researchers, policy-makers, and practitioners working in or alongside European security studies — whether or not you sit on the Management Committee or a Working Group.
>
> If you'd like to be listed at <https://netsec-cost.eu/people.html>, please take ~5 minutes to submit your bio here:
>
>   <https://forms.google.com/your-form-url>
>
> You can edit non-photo fields any time using the link in your confirmation email. To change your headshot, submit a fresh response (the sync will overwrite the old entry). Please feel free to forward to colleagues who'd value being part of the network.

## Editing or removing a bio

**As the maintainer:**

- **Edit the Sheet directly.** The response sheet is just data. Correct typos, fix country misspellings, etc. The next workflow run picks up your edits.
- **Remove a member.** Deleting their row is not enough, because the sync keeps every member already in `data/bios.json`. Follow "Removing a member at their request" in `docs/admin-guide.md`, which also blocks their later submissions.

If you delete by accident, Drive's version history can restore the Sheet row.

**As a respondent:**

- **Non-photo fields.** Use the edit link from the confirmation email. The form re-opens with the previous values prefilled; save the changes and the sync picks them up on the next run.
- **Photo update.** Submit a fresh response via the public form URL (not the edit link). The sync dedupes by email; the new submission is *merged* into the previous entry (truthy-merge per field: non-empty new values overwrite, blanks leave the old value alone), photo included. So only the required fields plus the changed photo need to be filled in. This dance exists because Google Forms doesn't let respondents replace a file upload through the edit flow; see the box under Step 1.

### Durable corrections that survive the sync (`data/bios-overrides.json`)

Editing the Sheet is the right fix when you can reach the value, but sometimes you cannot: the entry is a respondent's own copy you would rather not overwrite, or a typo keeps coming back through resubmissions. A correction made only in `data/bios.json` does not last, because the Sheet is authoritative and the next sync overwrites `bios.json` wholesale.

`data/bios-overrides.json` is the durable channel. Each entry replaces one string with another in one field of one member, matched by `id`, and `sync-bios.py` re-applies every entry after each fetch (`apply_overrides`, issue #1219), so the fix outlives any number of resubmissions:

```json
{
  "id": "arthur-laudrain", "field": "bio",
  "from": "profesionnal", "to": "professional"
}
```

The sync logs each override it applies. When it reports one as *"not present (fixed at source?)"*, the respondent has since corrected it upstream and you can delete that entry. Prefer fixing at source when you can, and reserve the overrides file for corrections that need to stick without touching the respondent's submission.

An entry whose `from` is a list replaces the whole field instead, and only while the field still equals that list. This is the cheap route to the two mentorship states nobody sets by form (#1627): when a mentor replies by email that they are at capacity, or a mentee that they have found a mentor, one entry records it.

```json
{
  "id": "jane-doe", "field": "mentorship",
  "from": ["mentor"], "to": ["mentor-full"]
}
```

If the member later resubmits the form with a different answer, the list no longer equals `from`, the form answer stands, and the sync reports the entry as prunable.

### Optional: `name_aliases` for hard-to-match speakers

The ESSC live programme page (`essc-2026.html`) tries to link any Indico speaker who is one of our members straight to their `/people.html` card. Matching is name-based, with diacritics, honorifics, post-nominals, and particles stripped, then keyed on (first surviving token, last surviving token). That handles most cases automatically, but a few patterns slip through: nickname vs legal name, married vs maiden, transliteration variants, reversed name order on Hungarian or East-Asian conventions.

When you spot a member whose name on the Indico programme doesn't link to their bio, hand-add a `name_aliases` array to that member's record in `data/bios.json`:

```json
{
  "id": "alex-petrova",
  "name": "Alexandra Petrova",
  "name_aliases": ["Sasha Petrova", "Petrova Alexandra"],
  ...
}
```

The sync script preserves this field across runs. It's only overwritten if a form submission explicitly resets it, and the form has no aliases column today, so in practice your edit survives. Each alias is fed through the same matcher as the canonical name, so add the variant exactly as it would appear on Indico.

To check what's currently missing, open the live programme in any browser, then `console.debug` in DevTools: the page logs `[essc] N speakers didn't match a member: ...` after render.

## Research-keyword normalisation (`data/keyword-aliases.json`)

The Google Form accepts free-text research keywords. To keep the directory's pill display + filter coherent, the sync resolves each submitted keyword to a canonical form via `data/keyword-aliases.json`, then writes the result to a per-bio `canonical_keywords` field (and an aggregate count to the top-level `keyword_aggregate`). The renderer reads the canonical list.

The cell is meant to be comma-separated, but `parse_keywords` is resilient to whatever separator a submitter reaches for: commas, semicolons, newlines, bullet points, or a dash / slash typed in place of a comma (one member separated four keywords with " - "). It splits on all of those while leaving an intra-keyword hyphen intact, so "Civil-military relations" and "EU-NATO relations" stay whole (a dash only separates when padded by spaces or starting a bulleted line, never between two letters).

The sync also groups canonical keywords into a small set of broad **themes** (the `themes` section of the aliases file) and emits `theme_aggregate` (distinct-member count per theme) + `keyword_theme_map`. `theme_aggregate` drives the **research-theme filter chip row** above the directory grid on `/people.html`: the top eight themes by member count appear as toggle pills, so people working in the same area cluster together rather than fragmenting across one-off keywords. Visitors can multi-select (OR semantics), expand to the full list, and persist their selection through the URL hash (`#themes=slug-one,slug-two`). Member cards keep their specific keyword pills; clicking one selects that keyword's theme. Exact-keyword lookup stays available through the search box. Nothing for the maintainer to wire: the row appears automatically as soon as any bio carries a themed keyword, and hides cleanly when the aggregate is empty. A canonical keyword with no theme is surfaced in the sync PR body, under a **Review flags → Keywords with no theme (won't cluster)** block, so the gap is visible to whoever reviews the PR rather than sitting in the scheduled job's stderr where no one reads it (the same review block lists any link field the sync rewrote to an absolute URL). To automate the review, each flagged keyword is shown with a **suggested theme** (the theme whose keywords most often share a word with it, via `suggest_theme`), so the maintainer confirms or overrides a guess rather than picking from scratch; where nothing is close it reads "no close theme; pick one". Where a suggestion exists, the sync applies it: it appends the keyword to that theme in `data/keyword-aliases.json` and lists it under **Review flags → Keywords placed in a theme by the sync**, so the reviewer confirms or moves each placement before merging. Only a keyword with no close theme stays flagged. `scripts/check-data-shape.py` warns about it without failing, so the sync PR can merge, and a monthly `help wanted` issue lists every unplaced keyword for a volunteer to place (`.github/workflows/keyword-themes-issue.yml`). Until November 2026 the check failed and held the sync PR (#1955).

Pages do not load `data/bios.json` itself. `scripts/build-bios-compact.py` writes `data/bios-compact.json`, the same data without indentation or `photo_source_sha256`, with each bio over 400 characters cut to an excerpt at a word boundary and flagged `bio_truncated`. Every page reads it through `window.netsecBios()` in `site.js`. The Directory's detailed view and its "Show more" button load `data/bios.json` for the full bios (`loadFullBios()` in `people-directory.js`), because a detailed card stretches to the height of its grid row and can show more than an excerpt. The compact view, the home spotlight and the ESSC member cards clamp the bio to six lines at most, which showed no more than 350 characters in Chromium on 21 December 2026. The sync regenerates the compact file, and the data-shape check fails a PR whose copy is stale. A new field in `bios.json` reaches the compact copy with no change to the builder.

The same check holds `data/bios-compact.json` under a size budget, `BIOS_GZIP_LIMIT` in `scripts/check-data-shape.py` (90,000 bytes gzipped). The Directory page downloads and renders the whole file, so its Lighthouse performance score falls a little with every member, and the score varies too much between runs to tell which PR crossed the floor. The byte count gives the same answer on every run, so the sync PR that crosses it fails. Until 21 December 2026 the budget measured `data/bios.json`, which reached 90,463 bytes on 19 December (#2413). The compact copy was 48,825 bytes at 160 members, about 305 bytes a member, which leaves room for about 135 more. The Directory's first render builds the cards in batches of 12, one task each (`RENDER_BATCH` in `people-directory.js`), so the cost that grows with each member is mostly the download. When the budget fails again, read the people.html Lighthouse score on the sync PR before raising the limit (#2171).

> **Form-description copy (themes).** Set the **description** of the *Research keywords* question to this exact sentence so submitters understand the grouping before they answer:
>
> > Your keywords appear in full on your directory profile, and we also group them under a broader research theme so visitors can find everyone working in the same area.
>
> The directory mirrors this on the visitor side: a one-line hint under the *Research themes* filter heading reads *"Themes automatically group people working in the same area based on their individual keywords, which remain visible on their card."* (hand-translated FR/DE). The two lines exist so neither the submitter nor the visitor reads the broad theme chips as a mismatch with the specific keyword pills on each card.

The file has two sections:

- **`acronyms`** is a flat list of preferred display forms (`UN`, `NATO`, `EU`, `IoT`, `R&D`, …). When one of these words appears in any position in a submitted keyword, the sentence-case normaliser preserves its canonical capitalisation. So `eu foreign policy` becomes `EU foreign policy`, not `Eu foreign policy`.

- **`aliases`** maps a canonical display form to a list of lowercased aliases that resolve to it. Use this when two genuinely-distinct submitted phrases should collapse (`fpa` → `Foreign policy analysis`) or when a phrase needs to override the auto-normaliser (`eu-nato relations` → `EU–NATO relations` with the en-dash).

The maintainer extends the file by hand when a submission lands. The sync also logs `· possible alias candidate (3× 'foreign policy') ↔ (1× 'foreign policy analysis'); distance=9, substring` for pairs that look close enough to be worth a manual merge. Distance ≤ 2 Levenshtein and word-boundary substring containment both trigger the hint; already-paired canonicals are suppressed.

Two hygiene behaviours run during normalisation. A standalone `&` between words is rewritten to `and` (so `Security & defence` becomes `Security and defence`); `&`-bearing acronyms like `R&D` are matched whole and stay intact. And the sync prints a non-fatal warning when a canonical keyword is over 40 characters or contains parentheses, so a phrase-like submission (`Policy evaluation & lessons learned (Afghanistan)`) gets curated into a tighter tag, or an alias that collapses it, rather than shipping as a sentence-length singleton.

If `data/keyword-aliases.json` is missing or malformed, the sync falls back to identity normalisation (sentence-case the whole string, no acronym preservation) and prints a warning. The renderer's own inline fallback covers the same case for visitors who land before the next sync runs.

## Freshness timestamp

`data/bios.json` carries a top-level `generated_at` field: an ISO 8601 stamp (with UTC offset) recording the moment `sync-bios.py` last regenerated the file. It is written on every run that produces a substantive change (`data_changed or PHOTOS_CHANGED`), so it tracks the most recent meaningful refresh rather than the last time the workflow merely executed. The same value is mirrored into `source.last_synced` alongside the form and sheet URLs.

The directory page reads `generated_at` to render a discreet "Directory last updated" line under the page lede, so visitors can see how current the listing is without opening the repo. Because the stamp only moves when the data actually changes, that line stays honest: a run with no new submissions shows the same date as the run before.

## ORCID publications (`data/orcid-works.json`)

A member's profile is otherwise static: nothing on the card moves unless they re-submit the form. To give cards a living-CV layer with no member effort, `scripts/sync-orcid.py` runs as a step on the same bios-sync workflow, right after `sync-bios.py`. For each member carrying an `orcid` iD it fetches their public works from the ORCID API (`https://pub.orcid.org/v3.0/<iD>/works`, no authentication) and writes the three most recent, by publication year, to `data/orcid-works.json`, keyed by directory slug.

The script is built to be safe to run unattended. It fails soft per member, so one malformed record skips that member and keeps the rest, and a failed fetch carries the member's previous works over rather than dropping them, so a transient ORCID outage cannot wipe the file. It is idempotent like the other syncs: when the trimmed works are unchanged it leaves the file alone, so a quiet week opens no auto-PR. The shape of the file is gated by `scripts/check-data-shape.py`, and `scripts/test-sync-orcid.py` covers the parsing and the fail-soft paths.

The directory loads this file lazily: `/people.html` fetches it only when a visitor expands a card, so member cards at rest carry none of its weight. ORCID works are public records the member chose to publish under their public iD, the same posture the site takes for cost.eu data.

## Exporting the data

`data/bios.json` is the canonical export, version-controlled in this repo. To dump it to CSV one-off:

```bash
python3 -c "import json, csv, sys; d=json.load(open('data/bios.json')); w=csv.DictWriter(sys.stdout, fieldnames=d['members'][0].keys()); w.writeheader(); w.writerows(d['members'])" > bios.csv
```

The Sheet itself is also exportable via *File → Download → CSV / XLSX*.
