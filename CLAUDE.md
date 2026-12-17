# Claude project rules: netsec.github.io

Read by Claude Code on every session in this repository. Standing rules
only. The incidents behind them are in `docs/claude-rules-history.md`.
Change a rule through a PR. The maintainer (Dr Arthur Laudrain) is the
only human reader.

---

## 0. The three EISS repositories and the team workflow

Kept identical in the three repositories' `CLAUDE.md`. The full map,
with every cross-repo data contract and the cloud-session tools, is
[`docs/repositories-and-workflow.md`](https://github.com/EISSeuropa/EISSeuropa.github.io/blob/master/docs/repositories-and-workflow.md)
in the EISS site repository. Read it before a change that reads or
publishes data another repository uses.

- `EISSeuropa.github.io` (public, `master`): eiss-europa.com in
  Eleventy, with the Anthology, the conference pages and the internal
  dashboard.
- `netsec.github.io` (public, `main`): netsec-cost.eu in hand-written
  HTML (EN, FR, DE), with the NetSec Directory.
- `workspace-ops` (private, `main`): the Apps Script projects behind
  EISS's Google Workspace (joining and leaving, backups, the status web
  app). Merging to `main` deploys them.
- The three connect through published files and addresses: NetSec's
  `directory-index.json`, EISS's `authors-index.json` and
  `anthology-index.json`, NetSec data read by the EISS dashboard, EISS's
  `cohorts.json` and `board.json` read by `intern-lifecycle`, and the
  status web app read by the dashboard. A rename on one side breaks the
  other without failing its own CI.
- A change to a website, its code or an automation is a GitHub issue
  with a milestone. Team work with an owner and a date goes by email, or
  as an assigned comment in the Doc or Sheet it concerns. Never both.
  Google Chat is retired. Volunteers pick up `help wanted` issues.
- Before adding commits to an existing pull request, check that it is
  still open (`gh api repos/EISSeuropa/<repo>/pulls/<n> --jq .state`).
  A merged or closed pull request takes no more commits and no edits.
  Start a new branch from the freshly fetched default branch and open a
  new pull request.
- Notifications (mandatory, set 30 November 2026): IT alerts (a failed
  run, an error, a missed heartbeat, an expired token) go to
  admin@eiss-europa.com. Day-to-day notifications (an application, a
  draft waiting, an approval, a leaver) go to arthur.laudrain@eiss-europa.com.
  Nothing fails silently: a caught error sends an IT alert or counts as
  a problem on the status web app, never the log alone. A PR that adds
  or changes a workflow, script or trigger names both routes and adds
  its row to `docs/notifications.md` in the EISS site repository and to
  the DevOps handbook section "Notifications and failure alerts".
- How a system works goes in its repository. How EISS operates it and
  who holds access go in the EISS DevOps handbook (EISS Restricted >
  DevOps). Secrets go only in the password manager.
- Sessions run on the maintainer's Mac (`gh`, `clasp`, the desktop app)
  or in the cloud at claude.ai/code (the GitHub connector). §2 gives the
  cloud equivalents.

## 1. Language and translation

- British English in user-facing copy: site pages, the documentation
  pack, the accessibility statement, CHANGELOG release notes, GitHub
  Release bodies and PR descriptions that COST evaluators or members may
  read. Commit messages and code comments may be more relaxed, but keep
  one spelling per document.
- FR and DE copy may come from Claude, DeepL or any other tool. Merging
  the PR approves the translation, with no separate native-speaker
  sign-off. The PR body lists the machine-translated strings. The beta
  ribbon says only that the English version is authoritative ("La
  version anglaise fait foi." / "Die englische Fassung ist
  verbindlich."), never how the page was translated (#2123). The same
  rule holds on the EISS site.

## 2. Pull-request workflow

- Branch before the first edit (`git checkout -b <branch>`), never
  commit on `main`. Every change reaches `main` through a squashed PR,
  except the release commit `scripts/release.sh` writes.
  `.claude/hooks/guard-main-commit.sh` blocks a stray commit on `main`.
  Stage named paths, not `git add -A`.
- Auto-merge by default: `gh pr create`, then
  `gh pr merge --auto --squash`. The checks hold the merge if anything
  fails.
- Cloud sessions (claude.ai/code): same rules, other tools. `gh` is for
  search only (`gh api -X GET search/issues` or `search/code`). Work on
  the `claude/...` branch the session names, created from freshly
  fetched `origin/main`. Open the PR with `create_pull_request`, set
  milestone and labels with `issue_write` (method `update`), arm
  auto-merge with `enable_pr_auto_merge` (`SQUASH`) and watch it with
  `subscribe_pr_activity`. `add_repo` attaches another repository.
  `gh stack` is not available there. Full table in the EISS repository's
  `docs/repositories-and-workflow.md`.
- Set the milestone and labels when the PR opens (§10).
- Two `site.css` PRs can be open at once (`?v=` tokens are stamped at
  deploy). `build-field-guide.py` and the list region of
  `build-network-map.py` write into the tree, so PRs that run them land
  one after another: merge `main` into the next branch and re-run the
  builder once.
- Stack PRs only when the changes depend on each other and need the
  maintainer's eyes before landing, since GitHub refuses auto-merge on a
  stacked PR. Land the chain with `gh stack merge --merge-method squash`.
  Scripted use: `gh stack init <branches>` and
  `gh stack submit --auto --open` (#1497). Otherwise open ordinary PRs
  with auto-merge.
- When cutting a release with `scripts/release.sh`, show the lede,
  themes and index before confirming the publish prompt.
- Squash merges only. The release cutter writes the release commit on
  top.

## 3. An issue for every deferred item

Work that will not ship this turn (a bug out of scope, a feature need, a
root cause behind a workaround, anything tagged "later") gets a GitHub
issue before the session ends. Search first
(`gh issue list --state open --search "..."`) and comment on an existing
issue instead of opening a duplicate. No issue for work shipping now,
pure observations or trivial inline fixes.

Outside contributors use the forms in `.github/ISSUE_TEMPLATE/`. An
issue opened with `gh issue create` follows the same shape:

```markdown
## What's happening
One paragraph + a concrete repro or pointer.

## Why it matters
User impact, audit-trail context, or accessibility / compliance angle.

## Fix path (or fix options)
Code paths, file names, line numbers.

## Target
Milestone or version.
```

Set the milestone at creation (`gh issue create --milestone ...`). Use
the existing labels only (`bug`, `enhancement`, `documentation`,
`data-sync`, `news`, `a11y`, `automated`), and ask before adding one.
When an issue tracks a deferred row in an audit doc
(`docs/launch-qa-2026.md`, the Under watch section of
`docs/roadmap-2026.md`, the accessibility statement), edit that row to
read "open (tracked in #N)".

## 4. Release notes

- The format is at the top of `CHANGELOG.md`: a lede, two to four themed
  sections and an `### Index of changes`. Patch releases ship the index
  only.
- A minor ships at least one new or much improved user-visible feature.
  Everything else is a patch. When in doubt, patch.
- No hard wraps in prose: one source line per paragraph, bullet or
  quote.
- Every PR with a user-visible change adds a bullet under
  `[Unreleased]` (`#### Added`, `#### Changed` or `#### Fixed`) in the
  same PR. Exempt: Dependabot, the `indico-sync/auto` PRs and
  internal-only commits.

## 6. Voice for public-facing copy

Public-facing copy is anything on netsec-cost.eu, the beta ribbon, the
accessibility statement, the press kit and OG card descriptions. Its
readers are COST evaluators, journalists, MC representatives and
prospective members, not developers.

- Never "source of truth". Say "authoritative source", "Indico", "the
  form" or "the directory".
- Show synced data with a visual cue, never a sentence about the sync
  (the pulsing dot by "Live programme" on `/essc-2026.html`). Mechanism
  goes in the maintainer docs.
- The ESSC page here and the `/YYYY` page on eiss-europa.com carry the
  same call, panels, key dates, prize and practical information. A
  change to one goes to the other in the same session, as a PR in each
  repository. The EISS `cfp` data in `conferences.js` is the text both
  use.

## 7. Prose voice

Covers every prose I write here: site pages, the CHANGELOG, PR
descriptions, the decisions log, the documentation pack and
multi-paragraph code comments. The rules apply from now on, and old text
is changed only when it is being edited anyway.

- No em dashes and no semicolons in prose.
- No rule-of-three rhythm. Write the real count.
- No second person in the CHANGELOG, including the release title.
  "The Directory can show you who fits" becomes "The Directory shows
  who fits". Site pages keep their own voice.
- No synonym cycling. One name per thing across consecutive sentences.
- No fragments of two or three words standing alone.
- No antithesis ("went from X to Y", "not X but Y"). Write what is true
  now, and give the old state as a plain second sentence only when the
  reader needs it.
- No software personified in place of the fact. "The map learned to say
  what it shows" becomes "the map names the two groups that share the
  most people". Same for evaluative adjectives ("cleaner", "lighter"):
  give the number.
- One line per `### Index of changes` entry. A brand-new feature or page
  may take a short paragraph.
- User-facing copy only: state a fact and stop, with no trailing clause
  defending it. Grep for `because`, `so that`, `rather than`,
  `which is why` and `not something`, and cut the hits that argue for a
  choice nobody challenged. Commit messages, PR bodies, the CHANGELOG,
  the decisions log and code comments keep their reasoning.

## 8. Working tree hygiene

- Never carry a dirty tree across PRs. When a script (`sync-bios.py`,
  `build-search.sh`) changes tracked files during a check, include the
  change in the PR or revert it.
- The bios sync produces no PR when nobody changed their entry. An
  apparently empty bios-sync PR is a regression: open an issue before
  silencing it.
- Delete scratch and probe files before staging, then stage named
  paths.

## 9. Accessibility and i18n cadence

- Bump the accessibility statement (EN, FR, DE) on every release that
  changes conformance, audit results or the known limitations. Footer:
  `v<N>.<M> · prepared <date> · supersedes v<prev> · next scheduled
  review <date+1y>`.
- `scripts/check-i18n-drift.py` runs on every HTML-touching PR. Refresh
  a flagged translation (by hand or by machine, §1) before merging.

## 10. Milestones and labels

- Every open issue and every PR has exactly one milestone, set when it
  is created. When none fits, or two do, ask the maintainer. The
  milestone set and due dates are in the `milestone-tagging` skill.
- A PR carries the labels of the issue it follows, or the one label
  that fits. A label the linked issue has and this repository lacks is
  created here with the same name. Process labels (`help wanted`,
  `duplicate`, `needs-info`, `contributor A`/`B`/`C`) stay on the issue.

## 11. Documentation currency

- A PR that changes something a doc describes updates that doc in the
  same PR (`architecture.md`, `admin-guide.md`, `indico-sync.md`,
  `bios-setup.md`, the Wiki How-tos page).
- A structural decision (A chosen over a credible B) gets a row in the
  Decisions log sheet in the EISS Team shared drive within a week:
  Date, Decision, Why, Decided by, Status, Who acts on it, Source. Never
  put the sheet's URL in this repository. When the session cannot edit
  the sheet, put the row in the PR body. The Wiki Decisions page is an
  archive and takes no new entries.
- At every release, spot-check the repo docs and the Wiki page list
  against what shipped.
- `roadmap-refresh.yml` runs daily at 07:00 UTC and refreshes the
  AUTOSTAMP in `docs/roadmap-2026.md` and `data/roadmap-progress.json`
  in one auto-merged PR. `scripts/release.sh` does the same. The prose
  timeline rows stay human.
- `docs/pdf/NetSec-website-documentation.pdf` (built from
  `docs/pdf/documentation.html`) is refreshed on every minor or major
  release: the cover each time, sections every two or three minors.
  Figures stay JPEG, captured with `build.sh --shots` at
  `--force-device-scale-factor=1`.

## 15. Model and effort

Defaults live in `.claude/settings.local.json` (`opusplan`, `medium`),
and the full matrix in `docs/claude-usage.md`.

- Work spanning more than one or two files goes through plan mode
  first.
- Say when a task needs more or less effort than set. The maintainer
  decides.
- Send broad searches to an `Explore` subagent at `model: haiku`, told
  to read and report and never to run git or write.
- The floor here is `medium`, since most edits cascade into the
  locales and the generators.

## 16. Standing checks

- After a bug fix, grep for the same pattern elsewhere and fix every
  instance in the same PR.
- Grep the locale triplet (`x.html`, `x.fr.html`, `x.de.html`) for a
  string, then read only the lines found.
  `.claude/hooks/guard-bulk-read.py` refuses whole reads over 800 lines.
- Before shipping a sitewide change, walk every gate it could trip:
  i18n drift, calendar drift, the SEO asset check, the link checker.
- Delete scratch files, then stage named paths.
- Give a worktree agent only relative paths, tell it its working
  directory is the worktree, and forbid absolute paths, `cd` and git.
  Prune leftover worktrees with `git worktree remove -f -f`.
- Bind JavaScript to `data-*` attributes, never to a styling class.

## 17. Naming

Every name (file, script, directory, function, variable, class, commit,
branch) uses precise professional vocabulary, the word an engineer would
write in a specification. No slang or clever names:
`deploy_dashboards.sh`, not `push_dashboards.sh`.

---

## Lazy-loaded procedures

Procedures live in the skills under `.claude/skills/`. `.github/CLAUDE.md`
holds the SHA-pinning and release workflow rules and loads under `.github/`.
