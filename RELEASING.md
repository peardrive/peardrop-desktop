# Workflow and releases

PearDrop uses GitFlow. `main` contains released, tagged versions only. Work happens on short-lived
branches that merge into `develop`; a release moves `develop` into `main`.

```
 issue #123 ─▶ feat/123-link-preview ─┐
 issue #124 ─▶ fix/124-duplicate-file ─┼─ squash ─▶ develop ─▶ release PR ─▶ main ─▶ tag vX.Y.Z
 issue #125 ─▶ chore/125-bump-electron ─┘                     (merge commit)        + GitHub Release
```

| Branch | Contents | Merged in by | Protected |
| --- | --- | --- | --- |
| `main` | Released versions only. Every commit is tagged `vX.Y.Z`. | Merge commit from `develop` (or `hotfix/*`) | Yes |
| `develop` | Completed and reviewed work awaiting the next release. | Squash merge | Yes |
| `<type>/<issue>-<name>` | One issue's work. Deleted after merge. | — | No |

Reading history:

- `git log --oneline develop` — one commit per issue, in Conventional Commit form.
- `git log --oneline --first-parent main` — one merge per release.

## 1. From issue to pull request

### Start with an issue

Every change starts as an issue, using one of the templates:

- **Feature request** — the problem, the proposed behaviour, and whether it is additive or breaking.
- **Bug report** — version, OS, install method, network, reproduction, and logs.
- **Task / chore** — tooling, CI, dependencies, or refactoring.

Triage the issue (`status: triage` → `status: ready`) and assign it to a milestone named after the
release it should ship in, for example `vX.Y.Z`.

### Branch from develop

Update `develop` first:

```bash
git switch develop
git pull --ff-only
```

Then create the work branch:

```bash
git switch -c feat/123-link-preview
```

Branch types: `feat/` (new behaviour), `fix/`, `docs/`, `refactor/`, `perf/`, `test/`, `build/`,
`ci/`, and `chore/`. Commit as needed; commits are squashed on merge.

### Add a changeset

Before opening the pull request, describe the change for the changelog:

```bash
npx changeset
```

Select the bump (see [`.changeset/README.md`](.changeset/README.md)) and write a short description
for people using the app. Commit the generated `.changeset/*.md` file. Repository-only changes can
skip this with the `no-changeset` label.

### Verify and push the branch

Run all checks:

```bash
npm run verify
```

This runs the Pearkit copy check, the TypeScript typecheck for main and renderer, the Vitest suite
(including the local-DHT share/download/resume roundtrip), and a full `electron-vite build`.

Push the branch:

```bash
git push -u origin feat/123-link-preview
```

### Open the pull request into develop

Open the pull request against `develop` and complete the template:

- **Title** in Conventional Commit form. The title becomes the squash commit on `develop`:
  `feat: preview a link before downloading`, `fix: keep retries from duplicating files`,
  `chore: bump electron`.
  Breaking changes use `!`, for example `feat!: move profiles to ~/.peardrop/profiles`.
- **Body** includes `Closes #123` so the issue closes on merge. Add a screenshot or clip for UI
  changes.
- CI runs `verify`, `pr-title`, and `changeset` (the last only for pull requests into `develop`).

A title that is not a valid Conventional Commit **fails the `pr-title` CI check** and must be
corrected before merge.

Merge with **Squash and merge**, then delete the branch.

## 2. Release

When `develop` contains the work for the milestone, update the branch:

```bash
git switch develop
git pull --ff-only
```

Prepare the release:

```bash
npm run release:prepare
```

This creates `release/vX.Y.Z`, runs `changeset version` (bumps `package.json`, writes
`CHANGELOG.md`, and removes the consumed changesets), syncs `package-lock.json`, and commits
`chore(release): vX.Y.Z`. Then:

1. `git push -u origin release/vX.Y.Z` and open a pull request **into develop** titled
   `chore(release): vX.Y.Z`. Review the changelog and squash-merge it.
2. Open a pull request **develop → main** titled `release: vX.Y.Z`. CI's `release-source` check
   confirms it comes from `develop`, the version is new, and no changesets remain. Merge with
   **Create a merge commit**.
3. The **Release** workflow builds the Windows and Linux installers, verifies them, tags the merge
   commit `vX.Y.Z`, and publishes a GitHub Release with that version's changelog section and the
   installers attached.
4. Close the milestone.

GitHub shows `develop` as "1 commit behind main" after each release. This is the release merge commit
and is expected; do not merge `main` back into `develop`.

### Release contents

| Platform | Assets |
| --- | --- |
| Windows (x64) | `PearDrop-<version>-win-x64.exe` installer, `PearDrop-<version>-portable.exe`, `*.blockmap`, `latest.yml` |
| Linux | `PearDrop-<version>-linux-<arch>.AppImage`, `.deb`, `latest-linux.yml` |

CI builds the Windows and Linux installers. macOS installers are built locally with the same
configuration. To build macOS in CI, add a `macos-latest` runner, the Apple signing and notarization
secrets, and a `build:mac` matrix entry; `electron-builder.config.cjs` sets `notarize: true`.

### If a release fails

Nothing is tagged until the installers build. Re-run the failed job; the tag and release steps both
tolerate an existing tag or release on the same commit and re-upload the assets. If the version was
not bumped, the job fails instead of moving a published tag.

## Hotfixes

A fix normally goes through `develop` and ships in a patch release. If `develop` contains unreleased
work that cannot ship yet, use a hotfix branch.

Create the hotfix branch from `main`:

```bash
git switch -c hotfix/71-stall-on-resume origin/main
```

Fix the issue and add a patch changeset:

```bash
npx changeset
```

Bump the version and sync the lockfile:

```bash
npx changeset version
npm install --package-lock-only
```

Commit the result as `chore(release): vX.Y.Z`, then open a pull request from
`hotfix/71-stall-on-resume` into `main`, titled `release: vX.Y.Z`, and merge with a merge commit. The
tag and Release are created automatically.

Port the fix back to `develop`:

```bash
git switch -c fix/71-port-hotfix origin/develop
git cherry-pick <hotfix commits>
```

Open a pull request into `develop` with the `no-changeset` label and squash-merge it.

## Versioning

PearDrop follows [SemVer](https://semver.org). While the project is `0.x`, a minor bump is the
breaking change; after `1.0`, a major bump is breaking. Patch releases contain bug fixes and
internal work.

## One-time GitHub setup (maintainer)

1. Create `develop` from `main`:

   ```bash
   git switch -c develop
   git push -u origin develop
   ```

   Set `develop` as the default branch if pull requests should target it by default.
2. **Settings → General → Pull Requests**: allow *merge commits* and *squash merging*, disable
   *rebase merging*; set the squash commit message to *Pull request title and description*; enable
   *Automatically delete head branches*.
3. **Settings → Rules → Rulesets → New ruleset → Import a ruleset**, once for each file in
   [`.github/rulesets/`](.github/rulesets/): `main.json`, `develop.json`, `release-tags.json`.
4. **Settings → Actions → General → Workflow permissions**: *Read and write permissions* (the
   Release workflow pushes tags and creates releases).
5. **Actions → Repo setup (labels) → Run workflow** to create the labels.
6. Create a milestone for the next release (`vX.Y.Z`).

To require approvals, raise `required_approving_review_count` in the `main` and `develop` rulesets.
