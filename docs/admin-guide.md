# Admin guide

> *Audience: site administrators (currently the Action Chair, Vice-Chair,
> and the maintainer). Covers what you own, where to log in, and how
> to do common tasks.*

This guide is the answer to: *"It's six months later, the maintainer
is on parental leave, something needs editing — where do I start?"*

> **Working with Claude Code in this repo?** The standing rules
> (British English, machine translation approved by merging, auto-merge by default,
> release-notes carve-out, the *open-an-issue-for-every-deferred-item*
> policy) are at [`CLAUDE.md`](../CLAUDE.md) in the repository root.
> Claude reads it automatically on every session. Edit it via PR
> when a rule shifts.

## Accounts and assets

A snapshot of every external account or asset the site depends on.
Keep this current as roles change.

### Domain and DNS

| Asset                | Location                                                | Owner / login                              | Notes                                                                                |
| -------------------- | ------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `netsec-cost.eu`     | **Namecheap**                                           | Registered under **Dr Moritz Weiss** (Action Chair); admin contact **Dr Arthur Laudrain** | `CNAME` file at repo root points GitHub Pages here. Renewal alarm should be on file. |
| GitHub Pages routing | `Settings → Pages` in the repo                          | GitHub org `EISSeuropa`                    | Source: `main` branch, root. Custom domain enforced (HTTPS).                          |
| TLS certificate      | Auto-managed by GitHub Pages (Let's Encrypt)            | n/a                                        | No action required unless DNS changes.                                                |

### Code and hosting

| Asset                                                        | Login                                                  | Who has access                              |
| ------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------- |
| GitHub repo <https://github.com/EISSeuropa/netsec.github.io> | GitHub account, member of `EISSeuropa` org              | Action Chair, Vice-Chair, maintainer        |
| GitHub Actions (sync workflows)                              | Inherited from repo permissions                         | Same                                        |
| GitHub Pages deployment                                      | Inherited from repo permissions                         | Same                                        |
| Dependabot security alerts                                   | Repo `Insights → Dependency graph`                      | Same                                        |
| Branch & tag protection rulesets                             | Repo `Settings → Rules → Rulesets`                      | Read by all; edited by repo admin           |
| Automation PAT (for `release.sh` and any `gh api` work)      | <https://github.com/settings/personal-access-tokens>    | The maintainer; do not share                |
| `AUTOPR_TOKEN` repo secret (auth for the auto-PR sync workflows) | Repo `Settings → Secrets and variables → Actions`   | The maintainer; a fine-grained PAT, see *Rotating the `AUTOPR_TOKEN`* below |

#### Branch & tag protection in place

Two repository rulesets enforce the boundary between routine and
catastrophic operations:

- **`protect-main`** — targets the default branch. Restricts
  deletions and force-pushes, requires linear history, requires a
  pull request with these checks green before merging: the four
  CodeQL contexts, `Check SEO + asset version drift`, `pytest`,
  `smoke`, `i18n-drift / check` (added in #1904), and
  `calendar-drift / check` and `news-drift / check` (added in #1911),
  restricts merge methods to squash. **Bypass: Repository Admin**
  (so `scripts/release.sh` can push the changelog-promotion commit
  directly).
- **`protect-release-tags`** — targets tags matching `v*`. Restricts
  deletions, updates, and force-updates. **No bypass for anyone**,
  including admins. Release tags are immutable once published.

Both visible at
<https://github.com/EISSeuropa/netsec.github.io/settings/rules>.
For the rationale, see the PDF documentation pack, Section 07
("Branch and tag protection").

> **Bus-factor reminder.** Every admin task below assumes at least
> two people hold `EISSeuropa` org membership with `Maintain`
> permission on this repo, and at least one with the **Admin** role
> (required for cutting releases). If either drops to one, escalate.

### Bios pipeline (Google Form → Sheet → repo)

| Asset                              | Login                       | Notes                                                                                          |
| ---------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| Google Form "Join the NetSec network" | Google account that owns the form | URL: see `scripts/bios-source.json` → `form_url`. Set up per [`bios-setup.md`](./bios-setup.md). |
| Linked Google Sheet                | Same Google account         | The form's *Responses → Link to Sheets* destination. Never published. The workflow reads the export below. |
| NetSec Directory export            | admin@ (Apps Script `directory-export` in workspace-ops) | Consenting rows and public columns only, with an HMAC `Email key` in place of the account email. Its published CSV URL is `sheet.csv_url` in `scripts/bios-source.json`. The HMAC secret is the Actions secret `BIOS_EMAIL_HMAC_KEY` and the script property `EMAIL_HMAC_KEY`, and is kept in the password manager. See [`bios-setup.md`](./bios-setup.md) Step 3. |
| Country dropdown source            | Apps Script bound to the form | One-off script that bulk-loaded ~200 countries into question #4. See `bios-setup.md`.         |

### Contact form (Formspree)

| Asset                               | Login                                  | Notes                                                                  |
| ----------------------------------- | -------------------------------------- | ---------------------------------------------------------------------- |
| Formspree project (id `meenwyrb`)   | Formspree account that owns the project | Free tier; submission destination is the Action mailbox. ID is public. |

### Branding and visual identity

| Asset             | Location                                              | Licence                                                                              |
| ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| COST logo         | `assets/images/cost-logo.jpg`                         | © COST Association — used per COST visual-identity guidance for funded Actions       |
| EU emblem         | Inlined SVG in every page footer                      | Used per the [EU visual identity manual](https://commission.europa.eu/communication/visual-identity-and-branding_en) for *Funded by the EU* communication |
| NetSec logo       | Lockups + mark in `assets/images/brand/` (favicon family derived from the mark) | © COST Action NetSec                                              |
| Member headshots  | `assets/images/people/<slug>.{jpg,png,jpeg,webp}`     | © the member or their photographer, displayed with the member's consent. Outside CC BY 4.0 |
| Country flags     | From <https://flagcdn.com>, self-hosted in `assets/images/flags/` | Public domain, as Flagpedia (which runs FlagCDN) publishes them             |
| Share-card flags  | `assets/og/flags/*.svg`, from lipis/flag-icons (fetched by `build-og-cards.py`) | MIT, text in `assets/licences/flag-icons-MIT.txt`                |
| EISS logo         | `assets/images/eiss-logo.svg`, inlined on the Training School pages | © European Initiative for Security Studies. Outside CC BY 4.0          |

#### Third-party licences

The licence texts of the bundled fonts, icons, flags and Pagefind sit in
`assets/licences/` (Inter and Lexend OFL 1.1, Lucide ISC, Feather MIT,
flag-icons MIT, Pagefind MIT). ISC, MIT and OFL require the notice to travel
with the files. Adding a third-party asset therefore takes three edits in the
same PR: its licence text in `assets/licences/`, an entry in
`licensing.html` §3 (EN, FR, DE) linking that text, and, if it falls
outside CC BY 4.0, a line in the scope statement at the top of
`LICENSE-CONTENT`. Anything a photograph or a logo appears in (posters,
wallpapers, social cards) is labelled "CC BY 4.0 except the photographs
and logos" in the press kit. `pages-deploy.yml` publishes the whole tree,
so an unused file is still public: delete it rather than leave it.

#### Maintaining brand assets

The visual identity is PNG assets, not CSS, since v1.8.0. Three update
paths, by what changes:

- **A brand colour.** Edit `--accent` / `--accent-2` in
  `assets/css/site.css` and `theme_color` in `manifest.webmanifest`,
  then run `python3 scripts/inject-seo.py` to refresh the cache-bust
  hashes. The structured-data `theme-color` reads the same value.
- **The mark or a lockup.** Drop the designer's new PNGs into the
  source folder, run `python3 scripts/build-brand-assets.py` (crops the
  lockups and regenerates the favicon family), then
  `python3 scripts/update-brand-html.py` if any markup paths change,
  then `python3 scripts/inject-seo.py`, and spot-check all three
  locales. Both brand scripts are one-shot and run locally, not in CI.
- **A social card.** Edit the HTML template in
  `scripts/build-general-og.py` (general card, `og-image.png`) or
  `scripts/build-directory-og.py` (directory card, `og-image-people.png`),
  run it, and commit the PNG. Both are one-shot and run locally, not in CI.
  The event-page cards (`scripts/build-event-og.py`) are different: the
  deploy renders them from `data/events.json`, so a new event page or a
  moved date needs no action. The weekly welcome card
  (`scripts/build-welcome-card.py`) is rendered by its workflow for each
  post. See [`docs/og-cards.md`](og-cards.md).

The developer-facing index of which asset goes where is in
[`docs/design-system.md`](design-system.md); the public-facing rules
live in the press kit.

### Third-party CDNs loaded at runtime

These don't need accounts — listed so admins know what makes
network calls when someone loads the site.

| Service        | What it serves               | Privacy implication                                                                   |
| -------------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| GoatCounter    | Page-view counter            | No cookies, IP not stored. Declared in `privacy.html`.                                |
| Formspree      | Contact-form POST endpoint   | Only on submit. Acts as data processor under SCC; declared in `privacy.html`.         |

## Routine admin tasks

### Reviewing a sync PR

Both sync workflows open PRs against `main` on the branches
`bios-sync/auto` (daily) and `cost-sync/auto` (weekly). Either may be
empty most runs.

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant G as GitHub
    participant W as Workflow
    participant R as main branch

    W->>G: Open PR on bios-sync/auto<br/>(or cost-sync/auto)
    G->>A: Notify (watching the repo)
    A->>G: Read PR body — summary line first, then the diff
    alt All entries look right
        A->>G: Approve + merge
        G->>R: Squash-merge
    else Something off (typo in submission,<br/>photo too small, sus content)
        A->>G: Comment on the PR
        A->>A: Either edit the source<br/>(Google Sheet) and re-run<br/>the workflow, or close the PR<br/>and contact the submitter
    end
```

**Reading the PR body.** Both sync PRs lead with a one-line summary of
what the run actually changed, generated after every rebuild step has
run, so it covers the derived files (profile pages, OG cards, search
stubs, sitemap, network map) and not only the upstream fetch. It names the
members involved when only a few are touched:

> **Summary: no member edits upstream. 3 derived files rebuilt — search stubs (gayane-harutyunyan).**

The run log below it reports on the fetch alone, so a log reading "No
substantive changes" over a non-empty diff is expected rather than a
fault: it means nobody edited their submission, but a generator picked
up data that had arrived by another route. That is what happened in
[#1421](https://github.com/EISSeuropa/netsec.github.io/pull/1421), which
is why the summary line exists.

**Soft-review policy.** We don't auto-merge — every new bio passes
through a human's eyes. The reviewer's job is **not** to fact-check
research claims; it's to catch:

- obvious typos (e.g. ALL-CAPS surnames, missing capitals)
- broken or mis-targeted links (ORCID under the LinkedIn field)
- photos that aren't headshots
- anyone who didn't tick the consent checkbox (sync drops these
  automatically, but worth double-checking)

**A second reviewer.** The `bios-sync/auto` PR requests a review from
`APB-LDN` and is assigned to the accounts in the repository variable
`PROFILE_APPROVERS` (GitHub logins separated by commas), so GitHub notifies
each of them. The `protect-main` ruleset lets any collaborator squash-merge a
PR whose checks pass, so one of those accounts can do the read above and merge
from the merge box. With the variable unset, the PR reaches the maintainer
only ([#2164](https://github.com/EISSeuropa/netsec.github.io/issues/2164)).
The news PR works the same way through `NEWS_APPROVERS`
([`news-publishing.md`](news-publishing.md)).

**What a `cost-sync/auto` PR can carry.** Beyond the home-page
`WG_MAP` and leadership roles, the cost.eu sync now also touches:
`data/mc-members.json` (the regenerated MC roster), `data/wg.json`
(per-WG membership for the Working Groups page), the
`data-cost-stat` figures on `about.html` + `press-kit.html` (the "N
representatives / M countries" numbers, rewritten from the roster),
and `data/bios.json` Working-Group chips (reconciled per WG). The PR
body lists each. Two things to skim in particular:

- **WG reconciliation flags.** WG changes are *additive* by design
  (members add WGs more often than they drop them). A line reading
  *"WGn from the form is not on cost.eu yet (pending formal
  catch-up)"* is expected and self-clears once cost.eu publishes it;
  a line reading *"WGn stands on cost.eu but their newer form
  submission omits it"* is a possible deliberate removal being held
  for you — confirm by editing the bio if the drop was intended. The
  observation clocks live in `data/cost-wg-state.json` (generated;
  don't hand-edit).
- **Country-grid drift.** If the MC roster gains or loses a country
  or representative, the report flags that the hand-authored country
  grid on `about.html` no longer matches; apply the grid edit by hand
  in all three locales (the statistics numbers update themselves).

### Manually triggering a sync

When you can't wait for Monday morning:

1. Go to *Actions* in the GitHub repo.
2. Pick `Sync member bios from Google Form` or
   `Sync WG membership from cost.eu`.
3. Click **Run workflow** → **main** → **Run**.
4. Watch the run; if it opens a PR, review and merge.

### Removing a member at their request

1. Open `data/bios.json` (or the PR if a sync just added them).
2. Delete the relevant `members[]` entry, then rebuild the file's keyword, theme and region aggregates.
3. Delete the headshots at `assets/images/people/<slug>.jpg`, `assets/images/people/<slug>.webp` and `assets/images/people/map/<slug>.webp`, and their entry under `works` in `data/orcid-works.json`.
4. Run `python3 scripts/what-to-rebuild.py` and the builders it lists (the bio search stubs, the directory index, the network map and the sitemap). `python3 scripts/build-profile-pages.py` drops their profile pages at `people/<slug>{,.fr,.de}.html` (#762).
5. **Lock the source.** In the "NetSec Directory export" Apps Script project (workspace-ops `directory-export/`), add the person's account email to the script property `EXCLUDED_EMAILS` and their full name to `EXCLUDED_NAMES`. The export then leaves out every row they have sent and every row they send later, under that address or that name. The sync never re-adds a member whose rows have left the export, so the removal holds. Do this before the removal PR merges, or the next daily sync adds them back as a new member.
6. Commit with message `bios: remove <slug> on request`.

### Updating the MC roster

`data/mc-members.json` is generated by `sync-cost.py` from cost.eu's
Management Committee table, so the normal path is to let the weekly
sync do it. Edit by hand only when cost.eu hasn't caught up yet (and
expect the next sync to reconcile your edit against cost.eu):

1. Edit `data/mc-members.json` directly — add/remove the person.
2. Edit the country-grid block on `about.html` (all three locales) —
   same change. The "N representatives / M countries" statistics are
   rewritten automatically by the sync from the roster, so don't edit
   those numbers by hand; the country-grid drift check will flag a
   mismatch if you forget step 2.
3. PR + merge.
4. The next `sync-bios.py` run uses the new roster when auto-tagging
   "MC member · Country" on form submissions.

### Editing static page copy

No tooling required:

1. `git checkout -b copy/<short-description>`.
2. Edit the relevant `*.html` file.
3. Preview locally: `python3 -m http.server 8000` → open
   <http://localhost:8000>.
4. Open a PR. Merge once review is in.

GitHub Pages rebuilds in ~30 seconds after merge.

### Setting up a conference on Indico (ESSC and future editions)

A few one-off steps on the Indico event reduce the recurring email
load described in [#332](https://github.com/EISSeuropa/netsec.github.io/issues/332).
The public guidance for panelists lives in the FAQ *At a NetSec
conference* section; these are the organiser-side actions that back
it up.

1. **Give chairs editing rights over their own session.** Being listed
   as a session convener is display-only and carries no rights. The
   fastest grant is the bulk one: *Participant Roles → Privileges →
   Modification rights → **Grant modification rights to all session
   conveners***. With that, every chair, from *My Sessions* on the
   event page, can reorder talks, adjust timing, **and edit each
   contribution's content** (title, description, speakers, and author
   affiliations). Verified against the live ESSC 2026 event: a chair
   logged in this way sees *My Sessions* and the full *Edit
   contribution* dialog for every talk in their panel. The per-session
   alternative is *Sessions → shield icon → Coordination* plus the
   *Session coordinator rights* toggles, but the bulk grant is simpler.
   Re-apply each edition; it is not inherited. This makes the chair the
   reliable correction route for the whole panel, which is what the FAQ
   tells panelists.
2. **Optionally let authors self-edit their own contribution.** Turn on
   *Contributions → Settings (gear) → Submitter privileges → **Edit
   (basic)*** (lets submitters edit title, description, speakers, and
   authors; *Edit (custom)* is harmless to leave on). Then grant the
   submitter role with *Participant Roles → Privileges → **Submission
   rights*** so authors actually hold it on their contribution. Authors
   then edit under *My Contributions*. Two limits to know. The **Call
   for Abstracts** pencil greys out once a paper is accepted: that is
   the abstract, which stays locked by design, whereas the
   **contribution** is what is editable and what feeds the programme
   (name and affiliation ride on the per-event author record, so a
   personal-profile change does not propagate). And authors **without
   an Indico account** (the *N users with no Indico account* warning on
   the Participant Roles page) cannot self-edit at all, so they fall
   back to their chair or the contact form. Because of those two
   limits, treat author self-edit as a convenience on top of the chair
   route in step 1, not the primary path.

   **Deep-links for the FAQ.** Indico exposes per-user shortcuts that
   skip the menu hunt, so the FAQ links them directly:
   `https://indico.eiss-europa.com/event/<event-id>/contributions/mine`
   (a speaker's own contributions) and
   `…/event/<event-id>/sessions/mine` (a chair's own sessions). For
   ESSC 2026 the event id is `22`. These are per-edition, so swap the
   id and refresh the two FAQ links (`essc-edit-details`, `essc-chair`)
   each year. Both were checked on the live event: a speaker reaches
   the editable contribution, a chair reaches *My Sessions*. To change
   a name or affiliation the speaker opens the contribution, finds
   themselves in the *People* section, and clicks the small pencil
   beside their name, then edits the affiliation. That pencil is a few
   clicks deep, so the FAQ spells the path out.
3. **Invitation letters via document generation.** We issue visa
   invitation letters through Indico's document-generation module
   (decided for ESSC 2026). Build an HTML/Jinja template once under
   the event or category *Customisation → Document Templates* (admin
   right required), then bulk-generate from the registrations list
   (*Actions → Generate Documents*) and publish each letter to the
   registrant's own registration page for self-download. This keeps
   letters off the manual-drafting pile. The signatory is still to be
   confirmed (likely the Action Chair, Dr Moritz Weiss). The public
   FAQ answer stays signatory-agnostic until then, and the request
   channel for applicants remains the contact form. This template work
   is deferred to September 2026, tracked in
   [#374](https://github.com/EISSeuropa/netsec.github.io/issues/374).

### Canned replies for recurring panelist emails

Copy-paste responses for the emails that arrive every cycle, each one
pointing the sender at the FAQ answer that carries the full detail.
Keep them short and friendly. The matching public answers live in the
FAQ *At a NetSec conference* section. These carry the event id and the
`essc-<year>` URLs, so they are part of the per-edition rollover below.

**Correcting a name, affiliation, or paper title** (FAQ `#essc-edit-details`)

> Thanks for flagging this. If you have an Indico account you can fix it
> yourself: open your talk under My Contributions
> (https://indico.eiss-europa.com/event/22/contributions/mine) and edit
> the title, or click the small pencil next to your name to change your
> affiliation. The pencil on the Call for Abstracts page is locked once
> a paper is accepted, which is normal, so edit the contribution
> instead. The full steps are at
> https://netsec-cost.eu/faq.html#essc-edit-details. If you would rather
> we make the change, just reply with the correction. Either way the
> website refreshes overnight, so it shows the next morning.

**Finding the printable or PDF programme** (FAQ `#essc-programme-pdf`)

> The official programme is a one-click download from the top of
> https://netsec-cost.eu/essc-2026.html (the Download programme (PDF)
> button). If you would rather print the page from your browser, it
> works well in Safari, but Chrome can cut the long programme short, so
> the download is the reliable option. More at
> https://netsec-cost.eu/faq.html#essc-programme-pdf.

**A chair wanting to reorganise their panel** (FAQ `#essc-chair`)

> As chair you can manage your own session directly. Open My Sessions
> (https://indico.eiss-europa.com/event/22/sessions/mine) to reorder the
> talks, adjust their timing, and correct any talk's title or author
> affiliations. Anything that reaches beyond your session, such as
> moving the panel to a different slot or changing the room, comes to
> us. Details at https://netsec-cost.eu/faq.html#essc-chair.

**A visa letter of invitation** (FAQ `#essc-visa`)

> Happy to help. Please reply with your full name exactly as it appears
> in your passport, your affiliation, the title of your contribution if
> you have one, and the dates you plan to attend, and we will prepare a
> letter of invitation. If your visa appointment is soon, say so and we
> will prioritise it. Background at
> https://netsec-cost.eu/faq.html#essc-visa.

### The downloadable programme PDF

The programme page offers a *Download programme (PDF)* button that
hands over the official, tailored conference programme. The file lives
at `assets/programme/eiss-2026-programme.pdf` and is supplied by the
EISS organisers. To refresh it for a new edition, replace that file
(keep the name, or update the `pdfFile` value in the three
`essc-2026*.html` renderers and the FAQ link) and the button picks it
up. The button label is localised EN/FR/DE; all three point at the same
file, since the official programme is one document.

**Why a download exists at all.** Chrome's interactive *Save as PDF*
truncates the long programme mid-document. The print preview itself
stops part-way through, so it is a Chrome print-fragmentation defect,
not a page-layout problem we can fix from CSS: by measurement no
element on the page is too tall to break, and headless Chrome paginates
the whole thing correctly. **Safari prints the page fine.** The
in-browser print stylesheet still works (panels expand, abstracts
drop), but the download is the reliable path for Chrome users. Tracked
in [#364](https://github.com/EISSeuropa/netsec.github.io/issues/364).

### Adding a photograph to a conference gallery

Drop the JPEG into `assets/images/essc-<year>/`, then run:

```bash
python3 scripts/build-photo-derivatives.py
```

That writes a 1000 px `.webp` and a 600 px `-600.webp` beside it and prints
what it saved. Wrap the new `<img>` in the `<picture>` the others use, with the
webp as the `<source>` and the JPEG as the fallback, in all three locale pages.
Where the photograph renders at 300 CSS px or less, list both files in the
`<source>` `srcset` with `600w` and `1000w` descriptors and a `sizes`
attribute, as the home page strip does (#1919).

The gallery renders each photograph at most 327x240 CSS px, so a
full-resolution camera export is a hundredfold more detail than the page
can show. Four of them put `/essc-2026.html` 1.38 MB over the 500 KB image
budget until this landed (#1615), which is the same reading as the Network
Map's faces in #1480.

`seo-asset-check.yml` runs the script's `--check` mode on every PR, so a
photograph added without its derivative fails there rather than surfacing
later as a Lighthouse warning nobody reads.

### The three states of an ESSC page

An ESSC page `essc-<year>.html` (+ `.fr`, `.de`) goes through three states in one cycle. Each state replaces the one before it on the same file, so the two earlier states exist only as templates under `docs/templates/`. Never rename or overwrite an earlier edition's page to start a new one: that page is the edition's archive, and the sitemap and other pages link to it.

| State | From, to | Template | What marks it |
| --- | --- | --- | --- |
| Call for papers | Announcement, until the programme is on Indico | `docs/templates/essc-call-state.html.txt` (+ `.fr`, `.de`) | `.ecs-nav` section bar, `.ecs-panel` closed panels, `.ecs-timeline` key dates |
| Live programme | Programme on Indico, until the conference ends | `docs/templates/essc-programme-state.html.txt` (+ `.fr`, `.de`) | `#programme-root` with `data-year` and `data-indico`, no `data-src`, the "Live programme" heading with its pulse |
| Archive | After the conference, for good | `essc-2026.html` is the example | `#programme-root` with `data-src="data/essc-<year>-programme.json"` and `data-archived="1"`, the "has concluded" aside |

`assets/js/essc-programme.js` renders the programme in the last two states and reads everything edition-specific from `#programme-root`: `data-year`, `data-src`, `data-archived` and `data-indico` (the event's Indico URL, used in the error message). It needs no edit between editions.

The call state is described in *The call-for-papers state of an ESSC page* below.

**Moving to the live programme**

1. Copy the three `essc-programme-state` templates over `essc-<year>.*` and remove the `.txt` suffix.
2. Follow the header comment in each file: set `data-year` and `data-indico`, remove the "has concluded" aside, replace what names 2026 or Stockholm, and drop the `?v=` tokens.
3. Carry over from the call-state page what still applies: the chairs, the Training School section and the practical-information cards, which replace the template's "Plan your visit" section.
4. Do the rows marked *live* in the hand-edit table below.
5. Check the page at phone and desktop widths in both themes with the live `data/indico.json`.

**Moving to the archive**

1. Freeze the programme: copy the edition's entry from `data/indico.json` into `data/essc-<year>-programme.json`.
2. On `#programme-root`, add `data-src` pointing at that file and `data-archived="1"`.
3. Change the heading from "Live programme" to "Full programme" and drop the live pulse, take down the practical information and the registration links, and add the "has concluded" aside. `essc-2026.html` shows the result.
4. Save next year's starting point under `docs/templates/` if the templates changed during the cycle. Do not park a next-year page at the repository root: the parked `essc-2027.*` was overwritten by the save-the-date in #1972, and with it the only copy of the live state.

### Rolling over to next year's ESSC edition

Most of the site refreshes itself once `scripts/sync-indico.py` is
looking at the new event, but a handful of values are hand-edited and
carry the year or the Indico event id. This is the one place that lists
them, so a rollover is a find-and-replace plus the Indico-side steps in
*Setting up a conference on Indico* above.

**Indico URL templates.** Replace `<id>` with the new event's id (the
number in the Indico event URL once you have duplicated the event). For
ESSC 2026 the id is `22`.

- Event home and registration: `https://indico.eiss-europa.com/event/<id>/`
- A speaker's own talks (FAQ self-edit link): `https://indico.eiss-europa.com/event/<id>/contributions/mine`
- A chair's own sessions (FAQ chair link): `https://indico.eiss-europa.com/event/<id>/sessions/mine`

**What updates itself (do nothing).** The daily sync scopes to the
*Annual Conferences* category, not a fixed event, so `data/indico.json`,
the programme grid, `calendar.ics`, and the home-page event banner all
follow the new edition once it is the live one. The per-session and
per-contribution Indico URLs inside `data/indico.json` regenerate too.

**What to hand-edit.** Everything below carries `essc-2026`, the
conference dates, or `event/22`. The *State* column names the page state
(*The three states of an ESSC page* above) in which each row is done:

| Where | State | What to change |
| --- | --- | --- |
| `essc-<year>.html` + `.fr` + `.de` | call, live | Copy the state's template to `essc-<year>.*`, never rename `essc-2026.*`. Inside each: the masthead title and dates, the `@page` running-header date string, the print-footer URL, the JSON-LD dates and venue, the Indico event links, and `data-year` and `data-indico` on `#programme-root`. |
| `assets/programme/eiss-2026-programme.pdf` | live | Replace with the new official programme. The renderer builds the path from `data-year`, so name it `eiss-<year>-programme.pdf`, and update the FAQ link. |
| `faq.html` + `.fr` + `.de` (*At a NetSec conference* section) | live | `essc-edit-details` and `essc-chair` deep-links (`event/22/...`), `essc-programme-pdf` (the PDF link, the *ESSC 2026* label, the page link), and `essc-visa` (the dates and venue). Bump the FAQ footer stamp. |
| `data/events.json` | call | `indicoEventId`, the `Registration:` URL in the description, the `url` block (`essc-<year>.*`), and the dates, location, and chairpersons. The co-located Summer School has its own `events.json` entry: update its dates and rebuild the feed with `python3 scripts/build-calendar.py`. |
| `summer-school.html` + `.fr` + `.de` | call | The Summer School page is co-located with the conference but is **not** year-suffixed, so edit it in place rather than renaming: the edition dates, the *This edition* year and host, the application-status pill and deadline, and the faculty roster (names, affiliations, and which two are scientific coordinators). Faculty who are NetSec members resolve to their directory cards by name, so no `data-slug` editing is needed. |
| `data/essc-livestream.json` | live | The conference livestream. Set `url` to the Zoom webinar link and `start`/`end` to the conference window (ISO with a `+02:00` CEST offset). Inside that window each plenary and roundtable "Livestream" pill on the programme becomes the link to the webinar, and the running session's pill gets a red "live" pulse. Blank `url` (or delete the file) to take it down after the conference. The daily Indico sync does not touch this file. |
| `data/whats-new.json` | call, live | The `/essc-2026.html` links and the campaign reason, if the banner is run for the conference (it is off by default, see the whats-new-banner skill). |
| `sitemap.xml` + `sitemap.html` (+ FR + DE) | call | The `essc-2026` URL entry. Re-run `scripts/inject-seo.py` to regenerate `sitemap.xml`. |
| `scripts/indico_clean_duplicate.py` | call | The `PROTECTED_EVENTS` allow-list, so the rollover script refuses to touch the new live event. |
| `docs/admin-guide.md` (*Canned replies* above) | live | The `event/22/...` and `essc-2026` URLs inside the four reply templates. |

The stakeholder PDF pack (`docs/pdf/documentation.html`) also names
ESSC 2026, but it refreshes on the release cadence (release-cross-check
skill, step 4),
not per-conference, so leave it to the next pack update.

**Indico-side steps** (off-repo, re-apply each edition): grant chairs
modification rights, optionally enable submitter *Edit (basic)* and
submission rights, and build the visa-letter document-generation
template. All three are in *Setting up a conference on Indico* above.
After Indico duplicates the previous event, run
`scripts/indico_clean_duplicate.py` to strip the copied contributions
while keeping the configuration (see `docs/indico-patch.md`).

After the edits, run `python3 scripts/check-i18n-drift.py` and
`./scripts/check-links.sh --internal` before opening the PR.

### The call-for-papers state of an ESSC page

This is the first of the three states (*The three states of an ESSC page* above). From the announcement until the programme is out an ESSC page is in its call-for-papers state, as `essc-2027.html` was from November 2026. Once Indico holds the programme it moves to the live-programme state. The call state was designed for the 2027 edition (#2167) and is reused every year, so it is saved as a template and none of its styles or script is deleted when a page moves on to its programme.

**What it is made of**

| Piece | Where | Role |
| --- | --- | --- |
| Page template | `docs/templates/essc-call-state.html.txt` (+ `.fr`, `.de`) | The whole page in its call state, saved from `essc-2027.html`. The `.txt` suffix keeps it out of the link checker, the search index and the published pages. |
| Section bar | `<nav class="ecs-nav" data-ecs-nav data-jump-nav>` | Pinned under the header, one link per section. |
| Closed panels | `.ecs-panels` > `.ecs-panel` > `<details>` | Title as the summary, chair in `.ecs-panel-chair` outside it, description inside. |
| Key dates | `<ol class="ecs-timeline">` | Sits above the closed panels. |
| Practical information | `.ecs-practical-cards`, `.ecs-stay-slider` | Venue, entry rules, transport, money and places to stay. |
| Styles | `assets/css/site.css`, the `.ecs-*` block | Marked "Kept between editions". |
| Script | `assets/js/site.js`, "ESSC section bar" block | Marks the section on screen and opens the panels for printing. |

**Starting a new edition's call**

1. Copy the three template files to `essc-<year>.html`, `.fr.html` and `.de.html` at the repository root.
2. Replace what names 2027 or Belgrade: the `<head>` (title, description, canonical and alternate links, share card, JSON-LD), the print masthead, the hero and its quick facts, the two event uids in `data-event-date` and `data-event-deadline`, the Indico event id, the PDF link, the closed panels, the key dates, the chairs, the practical cards and the previous edition's section at the foot.
3. Keep the ids `call-for-papers`, `key-dates`, `closed-panels`, `format`, `training-school`, `chairs` and `practical`. The section bar links to them.
4. The call's text is the `cfp` data in the EISS repository's `conferences.js` (CLAUDE.md §6). The EISS page starts from its own template, `docs/templates/conference-page-call-state.njk` in `EISSeuropa.github.io`, in the same session.
5. Register the page (`scripts/check-page-registration.py`), then follow the hand-edit table in *Rolling over to next year's ESSC edition* above.

**When the programme goes live**

Follow *Moving to the live programme* above. Leave the template files, the `.ecs-nav`, `.ecs-panel` and `.ecs-timeline` styles and the section bar script in place. If the page keeps a section bar in its programme state, reuse `.ecs-nav` with that state's links. If the call-state markup changes while a page is using it, refresh the three template files from that page in the same PR.

### Pinning the member spotlight

The home page can feature one member per week ([#341](https://github.com/EISSeuropa/netsec.github.io/issues/341)).
Rotation is automatic (`scripts/rotate-spotlight.py`, weekly via the
`spotlight-rotate.yml` workflow) and stays **dormant until at least
10 members are eligible** (a member needs a photo and a written bio),
so nothing renders while the network is small. Nobody is featured
twice inside six months (`recencyDays` in the `weights` block of
`data/spotlight.json`, 183 days). On a pool too small to honour that,
the cool-off gives way to the older six-feature window and the weekly
PR body records that it did. To feature a specific member next run
(a new joiner, an award, a deliverable author), set
`"pinned": "<member-id>"` in `data/spotlight.json` and push; the
script features them and clears the pin. Do not hand-edit `current`
or `history`; let the script manage them. Gender is not part of the
rotation score by design, so the pin is also how you correct any
visible imbalance.

### The weekly welcome to new members

Every Tuesday at 10:00 Central European time, the `directory-welcome.yml`
workflow composes one LinkedIn and Bluesky post naming the members who
joined the Directory ([#2236](https://github.com/EISSeuropa/netsec.github.io/issues/2236)).
The welcome is not retroactive. It names only members who joined on or
after `since` in `data/welcome.json`, the go-live date, 13 November 2026.
Before that date each run is a preview: open it in the Actions tab and
read the post in its summary. To preview another window, run the
workflow by hand with a `since` date. To pause the welcome, set `since`
to `null`. The details are in `docs/social-publishing.md`, *Weekly
welcome to new Directory members*.

### Cutting a release

The release script handles the SemVer bump, the CHANGELOG promotion,
the annotated tag, and the GitHub Release publication in one pass:

```bash
./scripts/release.sh <X.Y.Z> "<short title>"
```

Five things to get right *before* running it (the fifth applies on
minor / major releases only):

1. **`[Unreleased]` follows the hybrid release-notes format** spelled
   out at the top of `CHANGELOG.md`. Concretely:

   - A one- to three-sentence **lede** in voice (what is this
     release *about*?).
   - An optional **`### For the team`** section after the lede: two
     to four plain sentences on what changes for EISS staff, the
     board and volunteers. The EISS dashboard's release card and the
     release email show it, or the lede when it is missing.
     `scripts/release.sh` asks for it on a minor or major release
     that has none, and puts it after the lede.
   - Two to four **themed `### sub-sections`** carrying the actual
     narrative — prose intro per theme, with bullets inside only if
     the theme has multiple distinct pieces.
   - A canonical **`### Index of changes`** at the bottom with
     `#### Added` / `#### Changed` / `#### Deprecated` /
     `#### Removed` / `#### Fixed` / `#### Security` sub-headings
     (in that order, each appearing at most once).

   **Every PR that ships a user-visible change adds at least one
   bullet to `[Unreleased]` in the same PR** (`CLAUDE.md` §4). The
   bullet goes into the *existing* index sub-heading, never in a new
   one with the same name below it. Exempt: dependabot / Renovate
   PRs, the automated `indico-sync/auto` data refresh, and any
   internal-only commit (docs-only refresh, CI tooling, working-tree
   hygiene). The lede + themes are written at release-cutting time
   for minor / major releases only. That's the moment the maintainer
   reads back through the index and shapes it into a release story.

   The release script extracts `[Unreleased]` *verbatim* into the
   GitHub Release notes. Eyeball the body before confirming the
   prompt; whatever lives in `[Unreleased]` lands on the public
   release page.

2. **Self-policing tier**:

   - **Patch releases** (`1.x.y` with no headline feature) skip the
     lede + themes. Index only. People reading patch notes care
     about specifics, not narrative.
   - **Minor / major** releases get the full hybrid.
   - If you can't write a meaningful lede about a release, it's a
     patch. The format mirrors the actual significance.

3. **Title is 3–8 words, sentence case, no trailing punctuation.**
   The title flows into the CHANGELOG heading, the GitHub Release
   name, the release commit message, and the tag. Past titles:

   - v1.4.0: *Site-wide search, infrastructure and directory improvements*
   - v1.3.0: *Introducing FAQ and Glossary pages*
   - v1.2.0: *Press kit, directory tour, compact view*
   - v1.1.0: *Release tooling and PDF SemVer*
   - v1.0.0: *Initial public release*

4. **No hard wraps in prose.** Each prose paragraph, blockquote lede,
   and multi-line bullet in `[Unreleased]` must be a single source
   line. GitHub Releases renders markdown with the *break-on-newline*
   GFM variant — every soft `\n` becomes a `<br>` and forces the
   prose to render visibly narrow on the Releases page (even though
   it looks flowing on the `github.com` file view). One long line per
   paragraph keeps both renderings correct. Editor soft-wrap is fine;
   hard line-breaks inside a paragraph are not.

5. **For minor / major releases (`X.Y.0` / `X.0.0`) — cross-check
   five surfaces.** Skip on patch releases (`X.Y.Z` where `Z > 0`);
   they're scoped to small fixes. For each, ask *"did anything in
   this release change what this surface documents?"* and either edit
   in the same release or open a tracking issue.

   - **Roadmap** — `/roadmap.html` (+ FR + DE) and
     `docs/roadmap-2026.md`. Promote the just-shipped release from
     *In progress* → *Shipped*; confirm next planned release is
     still accurate; consider whether anything in *Under watch* is
     ready to promote.
   - **Sitemap** — `sitemap.xml` and `/sitemap.html` (+ FR + DE).
     Add any new pages. Re-run `scripts/inject-seo.py` if titles /
     canonicals / hreflang changed.
   - **Translations** — `python3 scripts/check-i18n-drift.py`
     should report zero drift before cutting. Manual update on FR
     / DE for any EN copy that moved.
   - **Repo docs + PDF** — the markdown docs under `docs/` and the
     stakeholder PDF doc-pack. Cover-bump the PDF every minor /
     major release; defer the section-level catch-up via an
     explicit "gap" appendix entry when needed (see
     `docs/pdf/documentation.html` v1.7.0 entry as the canonical
     example).
   - **Members' Wiki** — <https://github.com/EISSeuropa/netsec.github.io/wiki>.
     Public FAQ / Glossary are source-of-truth (the Wiki holds
     stubs); a structural rewrite or convention change gets a row in
     the *Decisions log* sheet in the EISS Team shared drive (the
     Wiki *Decisions* page is the archive up to November 2026);
     *Templates & press kit* should match
     `/press-kit.html`.

   The full version of this checklist, with the cadence reasoning,
   lives in [`CLAUDE.md`](../CLAUDE.md) §5.

The script prints `[Unreleased]` + the proposed tag/title and prompts
for `y` confirmation before publishing. That prompt is the last
moment to abort cleanly. Re-run with `--dry-run` to preview without
the prompt.

### Rotating the Formspree project

If submission volume hits the free-tier quota, or if we move to a
self-hosted alternative:

1. Create the new endpoint on the chosen provider.
2. Search the repo for `meenwyrb` — currently only in
   `index.html` and `privacy.html`.
3. Replace with the new endpoint ID / URL.
4. Update `privacy.html` if the processor changes (legal basis,
   SCC reference).
5. PR + merge.

### Rotating the `AUTOPR_TOKEN`

The six auto-PR sync workflows (bios, cost, roadmap, indico, spotlight,
social) authenticate `peter-evans/create-pull-request` with the
`AUTOPR_TOKEN` repo secret, a fine-grained PAT. This is deliberate: a PR
opened by the built-in `GITHUB_TOKEN` does **not** trigger the required
status checks (a GitHub anti-recursion rule, issue #486), so without the
PAT the sync PRs would open unchecked. The workflows already fall back to
`GITHUB_TOKEN` when the secret is empty, which is exactly the failure to
watch for: a lapsed token does not error loudly, it silently drops the
sync PRs to unchecked and they stall behind admin-merge friction.

A fine-grained PAT expires. The `autopr-token-health.yml` workflow probes
the token every Monday and opens (or refreshes) a tracking issue when it
is missing, rejected, or within 10 days of expiry, so a rotation never
depends on spotting GitHub's own expiry email. When that issue appears:

1. Regenerate the fine-grained PAT named `AUTOPR_TOKEN` (same account) at
   <https://github.com/settings/personal-access-tokens>, scoped to this
   repo with `Contents: read+write`, `Pull requests: read+write` and
   `Workflows: read+write`. The roadmap-refresh workflow's `action-pins`
   job edits the `# vN (sha-pinned)` comments under `.github/workflows/`,
   and GitHub refuses that push from a token without the Workflows
   permission (#2260).
2. Update the `AUTOPR_TOKEN` secret under
   *Settings → Secrets and variables → Actions*.
3. Trigger any sync manually (see *Manually triggering a sync*) and
   confirm the PR it opens runs the full check suite, not just the
   deploy. Close the tracking issue.

The same PAT can back both this secret and the local automation PAT, but
they are separate slots: rotating one does not rotate the other.

### Renewing the LinkedIn access token

LinkedIn access tokens last about 60 days. The refresh token behind them
lasts about a year. When the access token lapses, `social-post.py` gets a
401, tries to swap the refresh token for a new one in-process, and retries
the post once. That renewal only works when `LINKEDIN_CLIENT_ID` and
`LINKEDIN_CLIENT_SECRET` are present in the environment alongside the
refresh token. With those two missing the pipeline cannot self-heal, and
the weekly spotlight simply stops reaching LinkedIn while Bluesky carries
on normally. That is what happened on 25 August 2026.

You will know because the spotlight workflow opens (or comments on) an
issue titled *Weekly spotlight did not reach every social channel*,
carrying the failure line and the run URL. The run itself stays green: the
post step is best-effort by design, so a social failure never holds up the
home-page rotation.

**First, try the refresh.** Run it locally, and use `/usr/bin/python3`
rather than a python.org build, which ships without CA certificates and
fails with `CERTIFICATE_VERIFY_FAILED` before it reaches LinkedIn.

```bash
/usr/bin/python3 scripts/linkedin-token.py refresh \
    --client-id <ID> --client-secret '<SECRET>' --refresh-token '<TOKEN>'
```

The client ID and primary client secret are on the **Auth** tab of the app
in the LinkedIn developer console. GitHub will not show you a stored secret
value, so if you do not have the refresh token saved locally, go straight to
the full re-authorisation below.

**Full re-authorisation**, needed when the refresh token has also lapsed:

```bash
/usr/bin/python3 scripts/linkedin-token.py auth-url \
    --client-id <ID> --redirect-uri <URL>
```

The redirect URI has to match one registered under *Auth → Authorized
redirect URLs* exactly. Open the printed URL, approve as a page admin, and
copy the `code=` value out of the address bar you land on. **Stop before the
`&`**, and quote what you copied: the authorisation URL comes back with
`&state=netsec` appended, and an unquoted `&` in zsh backgrounds the command
and silently truncates the code. Codes are single-use and expire in about
thirty minutes, so run the exchange straight away.

```bash
/usr/bin/python3 scripts/linkedin-token.py exchange \
    --client-id <ID> --client-secret '<SECRET>' \
    --redirect-uri <URL> --code '<CODE>'
```

**Then update the secrets.** Everything printed goes into *Settings →
Environments*, on **both** `social` and `social-auto`. The two environments
hold separate copies of the same five secrets, so updating one leaves the
other stale.

The EISS site posts through this app with the same two tokens, authorised on
11 November 2026 by a person who is an admin of both pages
([EISSeuropa.github.io#2207](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2207)).
After a full re-authorisation, put the new `LINKEDIN_ACCESS_TOKEN` and
`LINKEDIN_REFRESH_TOKEN` in the EISS repository's `social` environment as well,
and authorise as someone who administers both pages. Its client ID and secret
are this app's, so they stay as they are.

| Secret | Renew it? |
| --- | --- |
| `LINKEDIN_ACCESS_TOKEN` | yes, every time |
| `LINKEDIN_REFRESH_TOKEN` | yes, whenever the command prints a new one |
| `LINKEDIN_CLIENT_ID` | only if the app changed |
| `LINKEDIN_CLIENT_SECRET` | only if the app changed, or if the value leaked |
| `LINKEDIN_ORG_ID` | no, it is the page's numeric id |

**After a full re-authorisation**, set `refresh_token_issued` in
`data/linkedin-api-version.json` to that day's date (YYYY-MM-DD) in a PR,
and move the expiry entry in the *EISS internal deadlines* calendar to 365
days later. The refresh token lasts 365 days from that date, and a plain
`refresh` does not extend it. The monthly **Check LinkedIn API version**
run opens an issue titled *LinkedIn refresh token expires on <date>* at
least 30 days before expiry, and warns in its log while the date is unset.

You can confirm which secrets exist (names and timestamps, never values)
without opening the browser:

```bash
gh api repos/EISSeuropa/netsec.github.io/environments/social-auto/secrets \
  --jq '.secrets[] | "\(.name)\t\(.updated_at)"'
```

**Then verify.** A plain manual dispatch proves nothing, because the ledger
already holds the current week's dedup key and the run exits with `Nothing
pending`. To publish for real, drop that one key from
`data/social-posted.json` through a PR, then dispatch with the channel input
so the channels that already posted this week are not sent a duplicate:

```bash
gh workflow run spotlight-rotate.yml -f channel=linkedin
```

A successful run writes the key back through the usual auto-PR. If it fails
the key stays absent, which costs nothing, since the next Wednesday's rotation
picks a different member under a new week key.

Setup from scratch, including creating the developer app, is in
[`social-publishing.md`](social-publishing.md) section B.

### Chasing incomplete directory entries

Members fill the join form once and rarely return to it, so entries drift
into a half-filled state. The cost is not cosmetic: a member with no
research keywords is absent from every theme filter and from the mentorship
matcher, and a member with no published email cannot be contacted through
the directory at all.

```bash
/usr/bin/python3 scripts/report-missing-bios.py --incomplete > gaps.csv
```

The CSV is a mail-merge list, worst rows first, with columns `name`,
`source`, `email`, `missing`, and `form_link`. Split it on `source` before
writing to anyone. A `form` row is someone who submitted the join form and
holds an edit link in their confirmation email, so they need a reminder
naming the fields their own row lists. A `seed` row is an entry built from
the cost.eu roster by someone who has never filled the form, so their
`email` column is blank and their contact details come from the roster
instead. Those need an invitation rather than a reminder.

A fresh form submission merges into the existing entry and leaves blank
answers exactly as they were, so nobody has to retype what has not changed.
Write the mail as an offer rather than a chase, since several of these
blanks are deliberate and the mentorship question in particular is opt-in.

Without `--incomplete` the same script answers the opposite question, which
is who appears on the cost.eu roster or the ESSC programme but is absent
from the directory entirely.

### When a keyword reaches no research theme

`sync-bios.py` places a new unthemed keyword itself when it can:
`suggest_theme` looks for a word the keyword shares with at least two keywords
of one theme, and the sync appends the new one to that theme's array in
`data/keyword-aliases.json`. A word spread across themes ("security",
"policy") or found in a single keyword does not count, and neither does
spelling alone (#2090). The sync PR lists each placement under *Review flags →
Keywords placed in a theme by the sync*, and moving a wrong one is a one-line
edit on the PR branch before merging. A keyword with no such word, or one long
or parenthetical enough to draw the sync's warning, stays unthemed.
`scripts/check-data-shape.py` names it in a warning and passes, so the sync
PR merges and the new member appears at once. From #1955 until November 2026
the check failed instead and held the PR, with every new profile in it, until
someone placed the keyword.

On the first of each month `.github/workflows/keyword-themes-issue.yml` runs
`scripts/report-unthemed-keywords.py` and opens one `help wanted` issue
titled *N research keywords to place in themes*, under the open milestone
with the earliest due date. It lists each unplaced keyword, its members and
up to two themes whose keywords share a word with it, with instructions.
Assign it to a volunteer, who places them in one PR that edits only
`data/keyword-aliases.json`. That PR needs no builder run, and the next
nightly bios sync updates the Directory. Next month's run refreshes the same
issue if keywords remain and closes it when none do. To run it early, start
the workflow by hand from the Actions tab. Such a keyword does not cluster, its card pill renders
display-only, and its holder is missing from that filter and from the
Network Map's themes lens. The August 2026 review (#1701) took the count
from 29 to zero, and the four mechanisms it used are the ones to reach for
again:

- **A typo or a stray full stop** away from a keyword already in the
  taxonomy goes in `aliases`, which maps the submitted form onto the
  canonical one.
- **A word the sentence-case normaliser mangles**, like FIMI arriving as
  "Fimi", goes in `acronyms`.
- **A country or sub-region name** typed into the keyword box goes in
  `drop_keywords`. Geography belongs to the regions facet.
- **A phrase rather than a tag**, like "AI cyber security geopolitics",
  goes in `splits`, which expands it into the keywords it actually names.

**See the effect before the sync does.** The sync runs daily, so an edit to
`data/keyword-aliases.json` is otherwise invisible until the next morning:

```bash
python3 scripts/sync-bios.py --dry-run
```

It replays the same enrichment the sync runs, over the raw keywords already
in `data/bios.json`, and reports which canonical keywords would move and
which members would gain or lose a research theme. No network, no writes.

Read the theme lines twice. A member **losing** a theme means the keyword you
moved was that member's only route into it, which is a re-characterisation of
their work rather than a tidy-up. That is how moving `Energy security`
between themes turned out to take a member out of *Economic security and
geoeconomics* rather than adding her to another.

Anything left is a genuine keyword that needs a theme, or a cluster with
no theme to join. `_watch` at the top of the file carries the rule for
promoting a cluster to a new theme, at roughly four members, along with
the record of when that rule was followed and when it was not.

### The two mentorship states nobody sets

`parse_mentorship` in `sync-bios.py` defines four states, two of which
exist to retire the first two: `mentor-full` for a mentor at capacity, and
`matched` for a mentee who has found one. Against the committed
`data/bios.json`, one member of 82 carries either, while 27 offer
mentoring and 27 seek it. The panel therefore ranks mentors who may have
taken on three mentees already and mentors who have taken none, without
being able to tell them apart (#1627).

The cause is the cost of saying otherwise. The only way to set either
state is a fresh form submission, which is a five-minute task to
communicate one word, so nobody does it.

The mentorship panel now says so in the page, under both its views: how
the first contact works, and where to record a full roster or a completed
match. Copy does not refresh anything by itself. What does is a round of
maintainer mail to the 27 mentors carrying their form edit link and one
question, still available or at capacity. A reply by email is enough: the
maintainer records it as one list entry in `data/bios-overrides.json`
(see *Durable corrections* in `docs/bios-setup.md`), which sets
`mentor-full` or `matched` without the member touching the form. Worth
re-running whenever the roster grows enough to matter, rather than
building a reminder for it.

## Escalation

If something breaks:

| Symptom                                               | First port of call                                              |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| Site returns 404 / 500                                | <https://www.githubstatus.com>                                  |
| Sync workflow fails                                   | *Actions* tab → click the failed run → scroll to the red step   |
| Form submissions stop arriving                        | <https://formspree.io/forms/meenwyrb> dashboard                 |
| New bio doesn't appear after Monday's sync            | Check the Google Sheet (consent ticked? row present?) → manually trigger `Sync member bios` |
| Sync PRs open but run no checks / syncs stall unmerged | `AUTOPR_TOKEN` has likely lapsed → *Rotating the `AUTOPR_TOKEN`* above (a tracking issue from `autopr-token-health.yml` usually flags this first) |
| Suspected security issue                              | Follow [`../SECURITY.md`](../SECURITY.md) — **do not open a public issue** |
| DNS / domain issue                                    | Registrar admin (TBC); GitHub Pages settings as a sanity check  |

## Handover checklist

When admin responsibility moves to a new person, walk through the
checklist in order. The branch-protection ruleset's bypass is keyed
to the repo `Admin` role, so the role transfer specifically needs
care — get this wrong and `release.sh` will start failing for
everyone.

### Access grants (new admin)

- [ ] Add them to the `EISSeuropa` org with **`Admin`** role on this
      repo (not `Maintain` or `Write`). This is what permits the
      `release.sh` bypass against the `protect-main` ruleset; without
      it they can still merge PRs but cannot cut releases.
- [ ] If a second person will stay on as a non-release-cutting
      maintainer, give them `Maintain` separately — the `Admin` role
      is for the release-cutter.
- [ ] Grant them ownership of the Google Form + linked Sheet.
- [ ] Grant them access to the Formspree project (or migrate the
      project to their account).
- [ ] Make sure they have edit rights to the DNS registrar entry
      for `netsec-cost.eu`.

### Automation handover

- [ ] If automation tooling (`release.sh`, `gh api` scripts) is to
      keep running, provision a fresh PAT in the new admin's name
      with these Repository permissions on this repo:
      `Contents: read+write`, `Pull requests: read+write`,
      `Issues: read+write`, `Workflows: read+write`,
      `Administration: read+write`. Verify by listing rulesets:
      `gh api /repos/EISSeuropa/netsec.github.io/rulesets`.
- [ ] Once the new admin has verified the rulesets are visible and
      correct via the API listing above, **downgrade
      `Administration` to `Read` only**. This is the least-privilege
      steady-state: the token can still inspect rulesets (useful for
      future verification) but cannot create, modify, or delete
      them. Re-grant `Administration: read+write` temporarily only
      when a ruleset adjustment is actually needed (and prefer the
      Settings → Rules UI for one-off tweaks).
- [ ] Revoke the previous admin's PAT immediately after the new one
      is verified.

> **Why two-step on `Administration`.** The bypass that lets
> `release.sh` push the changelog-promotion commit through the
> `protect-main` ruleset is keyed to the user's *repository role*
> (`Admin`), not to the PAT's `Administration` permission. So
> downgrading the PAT to `Administration: Read` leaves the release
> pipeline working unchanged, while shrinking the blast radius of a
> leaked token: a compromised read-only token can no longer silently
> disable the rulesets that guard against catastrophic action.

### Verification

- [ ] Walk the new admin through this document and the
      [architecture overview](./architecture.md).
- [ ] Have them run `scripts/release.sh 0.0.0 --dry-run` from a
      synced `main`. Pre-flight should report
      *"✓ On main, clean, in sync with origin, v0.0.0 is fresh"*
      and stop there. (Nothing is changed by a dry-run.)
- [ ] Have them visit
      <https://github.com/EISSeuropa/netsec.github.io/settings/rules>
      and confirm both rulesets are listed as **Active**.

### Revocation (previous admin)

- [ ] Remove the previous admin's repo access. Their bypass capability
      against `protect-main` disappears the moment their `Admin` role
      is removed — verified by GitHub on every push.
- [ ] Remove or downgrade their org membership per policy.
- [ ] Update the **Owner / login** column above with the new owner.
