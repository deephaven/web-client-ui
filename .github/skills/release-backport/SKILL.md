---
name: release-backport
description: Cherry-pick non-breaking fixes and features from main into a release/vX branch and open the backport PR. Use when asked to backport, cherry-pick to a release branch, or prepare an LTS/hotfix release.
---

# Backporting to a release branch

`release/vX` branches are LTS/hotfix lines that the enterprise product consumes (see "Creating a hotfix/LTS branch" in `README.md`). They only take changes that are not breaking. Branch protection requires a PR, so the cherry-picks go on a branch in a fork and are opened as a PR with base `release/vX`.

## 1. Find candidates

List commits on `main` that are not on the release branch, keeping only `fix`/`feat`:

```bash
git fetch origin
MB=$(git merge-base origin/main origin/release/vX)
git cherry -v origin/release/vX origin/main "$MB" | grep '^+' | grep -E ' (fix|feat)(\(|:)'
```

- `+` means the patch is not on the release branch yet. A commit that was adjusted when it was picked earlier still shows `+`, so search for its PR number before including it: `git log origin/release/vX --oneline --grep '#1234'`.
- Exclude any commit with a `BREAKING CHANGE:` footer: `git log -1 --format=%B <sha>`.
- Ask the user whether to also include `chore` commits (e.g. `npm audit fix`) and `test` commits that reduce e2e flakiness. Both have been wanted before. Skip `ci` commits unless asked.

## 2. Trial-pick in a throwaway worktree

```bash
git worktree add ../backport-trial origin/release/vX
cd ../backport-trial && git cherry-pick -x <sha...>   # oldest first
```

Classify each commit as clean or conflicting, then remove the worktree. A conflict usually means the commit depends on a breaking change on `main` (e.g. the Sass → CSS migration). Recommend skipping it, or porting it by hand if the fix matters for LTS. Don't resolve conflicts silently.

## 3. Check for source-breaking API changes

A commit that is non-breaking on `main` can still be source-breaking for consumers of the release line. In the picked diffs, check exported types, props, and function signatures. For example, adding a **required** property to an exported type rejects existing values: in #2888, `UIViewportData` gained a required `columns` field, so `{ offset, rows }` no longer type-checks. List any such changes for the user up front, with the option of making them optional on the release branch, and let the user decide.

## 4. Create the branch and validate

Use a separate worktree so the user's `main` checkout is untouched. Name the branch `<YYYYMMDD>-vX-cherry-pick`.

```bash
git worktree add -b 20261216-v1-cherry-pick ../20261216-v1-cherry-pick origin/release/vX
cd ../20261216-v1-cherry-pick
git cherry-pick -x <sha...>      # -x records the original main commit
npm ci && npm run build:necessary && npm run types && npm run test:unit -- --maxWorkers=2
```

## 5. Open the PR

Push to the user's fork (find it with `git remote -v`; don't push branches to `origin`) and open the PR against the release branch:

```bash
git push -u <fork-remote> HEAD
gh pr create --repo deephaven/web-client-ui --base release/vX --head <fork-owner>:<branch> \
  --title "feat: Cherry-pick fixes and features into vX"
```

- Use `fix:` in the title if no `feat` commits were picked.
- In the PR body, list each picked commit with its `main` PR number, and each excluded candidate with the reason (breaking, conflicts, CI-only).

## 6. Landing it

The repo only allows squash merges, so merging from the PR page produces one changelog entry for the whole backport. If the user wants each commit (and its changelog entry) kept, an admin can fast-forward the release branch to the PR head after CI passes and the PR is approved:

```bash
git fetch origin
git push origin <pr-head-sha>:release/vX   # no --force; rejected if release/vX moved
```

GitHub then marks the PR as merged. Give the user this command rather than pushing to `release/vX` yourself. Pushing doesn't publish anything; releasing follows "Releasing a New Version" in `README.md`, including resetting the `latest` GitHub release afterwards.
