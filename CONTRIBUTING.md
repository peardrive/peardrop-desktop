# Contributing to PearDrop

Thank you for contributing to PearDrop. This guide describes the workflow for one change, from
opening an issue to merging into `develop`.

In short: branch from `develop`, keep pull requests focused, add a changeset, run `npm run verify`,
and target `develop` rather than `main`.

## Quick reference

**Create a feature branch from `develop`**

```bash
git switch develop
git pull --ff-only
git switch -c feat/42-share-link-button
```

**Work on the change**

```bash
npm run dev
npm run check
```

**Before pushing**

```bash
npx changeset
npm run verify
git push -u origin feat/42-share-link-button
```

Open a pull request against `develop` with a Conventional Commit title, such as
`feat: copy a share link from the drive menu`, and include `Closes #42` in the body. Once the checks
pass, the pull request is squash-merged and the branch is deleted.

---

## 1. From issue to pull request

### Start with an issue

Every change starts as an issue. The issue defines the scope and gives reviewers a reference for the
pull request. Use the template that fits:

- **Feature request** — the problem, the proposed behaviour, and whether the change is additive or
  breaking.
- **Bug report** — version, operating system, install method, network, reproduction steps, and logs.
- **Task / chore** — tooling, CI, dependencies, or refactoring.

If an issue already exists, comment on it to avoid duplicate work. Small fixes (typos, broken links)
may skip the issue; note this in the pull request description.

Maintainers assign accepted work to a milestone named after the release it should ship in, for
example `vX.Y.Z`. Contributors do not need to set this.

### Branch from `develop`

`develop` is the integration branch: reviewed and completed work lands there, and a release later
moves it to `main`. `main` contains tagged releases only. Do not commit to either branch directly.

```bash
git switch develop
git pull --ff-only
git switch -c feat/42-share-link-button
```

Name the branch `<type>/<issue>-<short-name>`. The type matches the change:

| Prefix | Use it for |
| --- | --- |
| `feat/` | New behaviour |
| `fix/` | Bug fix |
| `docs/` | Documentation only |
| `refactor/` | Restructuring without behaviour change |
| `perf/` | Performance work |
| `test/` | Tests only |
| `build/`, `ci/`, `chore/` | Tooling, CI, dependencies, housekeeping |

Commit as needed; the pull request is squash-merged into a single commit.

### Add a changeset

Every pull request into `develop` requires a changeset unless it is repository-only work (CI,
workflows, release scripts, labels). The changeset becomes the entry in `CHANGELOG.md` and the
GitHub Release notes.

```bash
npx changeset
```

Select the bump:

| Bump | Use it for |
| --- | --- |
| `patch` | Bug fixes, documentation, and internal cleanup without user-visible changes |
| `minor` | New features and behaviour changes (while the app is `0.x`, this is also the breaking bump) |
| `major` | Only after `1.0` |

Write for people using the app rather than for reviewers reading the diff: state what changed and
what users need to do. Commit the generated `.changeset/*.md` file with the change.

For repository-only work, a maintainer adds the `no-changeset` label to the pull request instead. CI
enforces this for pull requests into `develop`.

### Verify and push the branch

Run the same checks as CI:

```bash
npm run verify
```

This command typechecks the main and renderer processes, runs the Vitest
suite (including the local-DHT roundtrip), and performs a full `electron-vite build`. If it passes
locally, CI should pass as well.

Then push the branch:

```bash
git push -u origin feat/42-share-link-button
```

### Open the pull request

Open the pull request against **`develop`**. Check the base branch explicitly rather than accepting
the default, because `main` is reserved for releases.

Complete the pull request template:

- **Title** — Conventional Commit form with a lowercase subject. This becomes the squash commit on
  `develop`.
- **`Closes #42`** — closes the issue automatically on merge.
- **What changed** — what the application does now that it did not before, and why.
- **How to test** — commands or step-by-step instructions. Include a screenshot or short clip for UI
  changes.
- **Checklist** — branch from `develop`, changeset added (or `no-changeset` label), `npm run verify`
  passed, two-peer test completed if the engine changed, and documentation updated if behaviour
  changed.

A pull request title that is not a valid Conventional Commit **fails the `pr-title` CI job** and
cannot merge until the title is corrected.

CI runs three jobs on the pull request:

| Job | What it checks |
| --- | --- |
| `verify` | Typecheck, tests, build |
| `pr-title` | Title is a valid Conventional Commit with a lowercase subject |
| `changeset` | A new changeset exists (skipped for `no-changeset` or release pull requests) |

If a check fails, push additional commits to the same branch and CI re-runs. Address review feedback
on the pull request. Once approved and all checks pass, merge with **Squash and merge** and delete
the head branch. This keeps one commit per issue on `develop`.

## 2. Where the code lives

Place changes in the appropriate layer. The main locations are:

| What you are changing | Where it lives |
| --- | --- |
| Shared types, IPC channels, preferences, link parsing | `src/shared/` |
| Electron main process, file dialogs, window, tray | `src/main/` |
| IPC handlers | `src/main/ipc/register.ts` |
| P2P engine, download/resume/seeding | `src/engine/` |
| Screen-level UI | `src/renderer/features/` |
| Reusable UI components | `src/renderer/components/` |
| Behaviour (what happens when you click) | `src/renderer/controllers/` |
| Data held by the UI | `src/renderer/stores/` |
| Pure rules and formatting with tests | `src/renderer/lib/` |
| Themes | `src/renderer/theme/themes.ts` + `src/shared/preferences.ts` |

The following boundaries apply:

- **The renderer does not access Electron or the engine directly.** It uses
  `src/renderer/services/client.ts`, which is backed by the typed preload API.
- **Stores hold data; controllers hold behaviour.** Components read state with selectors and call
  controller functions. State used by only one component may remain local with `useState`.
- **IPC handlers remain thin.** `src/main/ipc/register.ts` validates input and delegates to a
  service, store, or `EngineHost`. Implementation belongs in `src/main/services/`,
  `src/main/stores/`, or the engine.
- **The engine is accessed through `src/engine/backend.ts`.** If a feature does not require
  Hyperdrive-specific behaviour, keep it outside the engine.
- **Pearkit first.** The UI is built from [Pearkit](https://github.com/peardrive/pearkit), installed
  from its release tag. Use its components and tokens; if one is missing or wrong, change it in
  Pearkit (issue, branch, pull request there), then move the app to the new release. Do not copy
  or rebuild a Pearkit piece in the app.

### A feature, end to end

For an issue such as "clear finished downloads from the drive menu", a typical implementation path
is:

1. **Contract** — add the channel and its argument/result types to `src/shared/ipc.ts`. The typed
   maps make TypeScript report every side that has not been updated.
2. **Preload** — expose one method on the corresponding API object in `src/preload/index.ts`. This is
   the only path from the renderer into the main process.
3. **Main** — add a `handle(...)` in `src/main/ipc/register.ts`. Keep it to validation and a call
   into a service, store, or `EngineHost`; place the implementation in a service if it is more than
   a few lines.
4. **Renderer** — add a controller function that calls `api()` (the client), update the relevant
   store, and add the button or menu item in the feature component. Do not access `window.peardrop`
   from a component.
5. **Tests** — place pure rules in `src/renderer/lib/` and test them next to the file. Engine
   behaviour belongs under `test/engine/`. See the testing section below.

Not every feature requires every step. A theme change affects one file; a download-policy change may
affect all of them. Start at the layer closest to the user and follow the types inward.

## 3. Testing

- Unit tests live next to the code as `*.test.ts` and run with `npm test` (Vitest).
- Engine tests live in `test/engine/` and cover download, resume, retries, link preview, and a full
  share → download roundtrip over a local DHT.
- Status, label, and action rules should be pure functions in `src/renderer/lib/drive-model.ts` (or
  similar) with tests, rather than conditions embedded in JSX.
- UI-only changes do not require a test, but include a screenshot or short clip in the pull request.

For a faster local loop, run:

```bash
npm run check
```

If the change affects the engine or transfer path, also perform a manual share → receive test with
two local peers. The [README](README.md#-local-test-network) describes the setup.

## 4. Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/). The pull request title becomes the
squash commit on `develop`, so it is the most important commit message:

```
feat: copy a share link from the drive menu
fix: keep retries from duplicating files
docs: explain the local bootstrapper
chore: bump electron
```

Breaking changes use `!` and include an explanation in the changeset:

```
feat!: move profiles to ~/.peardrop/profiles
```

Keep each pull request focused. An unrelated refactor in the same pull request makes review slower
and makes a regression harder to isolate.

## 5. After the merge

After merge, the change remains on `develop` until the next release. The maintainer runs
`npm run release:prepare`, opens a release pull request into `main`, and creates the tag and GitHub
Release from there. The changeset text appears in `CHANGELOG.md` and the release notes.

Delete the local branch when finished:

```bash
git switch develop
git pull --ff-only
git branch -d feat/42-share-link-button
```

After a release, GitHub shows `develop` as one commit behind `main`. This is the release merge commit
and is expected; do not merge `main` back into `develop`.

## Common reasons a pull request is blocked

- It targets `main` instead of `develop`.
- The title is not a valid Conventional Commit, or the subject starts with a capital letter, so the
  `pr-title` job fails.
- There is no changeset and no `no-changeset` label.
- `npm run verify` fails locally or in CI.
- The branch was created from `main` or an outdated `develop`, causing conflicts with current work.
- It combines a feature with a large unrelated refactor or formatting pass.
- It copies or rebuilds a Pearkit piece instead of using the package.
- It changes engine behaviour without a manual share → receive test.

## Further reading

- [RELEASING.md](RELEASING.md) — branches, releases, hotfixes, and one-time GitHub setup.
- [.changeset/README.md](.changeset/README.md) — changeset bumps and wording.
- [README.md](README.md) — development setup, local test networks, debugging, and data locations.

If you are unsure where a change belongs, open a draft pull request or ask on the issue before
completing the work.
