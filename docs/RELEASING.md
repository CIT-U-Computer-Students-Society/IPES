# IPES beta releases

IPES has one version for the whole application. The first unified GitHub
prerelease is `IPES v1.0.0-beta.1`. The next is `IPES v1.0.0-beta.2`.
A beta can include web, backend, and documentation changes together.
Testers can report the tag from the [Releases page](https://github.com/CIT-U-Computer-Students-Society/IPES/releases).

## Release flow

```mermaid
flowchart TD
  Changes[Conventional commits on dev] --> Promote[Reviewed dev to main PR]
  Promote --> Prepare[Release Please updates one beta PR]
  Prepare --> Review[Review the version, changelog, and CI]
  Review --> Merge[Merge the release PR into main]
  Merge --> Publish[Publish one beta tag and GitHub prerelease]
  Merge --> Sync[Sync main back into dev via PR]
```

1. Promote reviewed work from `dev` to `main`. Every push to `main` runs
   the publisher first. If pending publication fails, preparation stops.
2. Release Please reads Conventional Commits across the repository, including
   documentation and tooling, and opens or updates one PR from
   `release-please--branches--main`. The root `CHANGELOG.md` groups changes
   by type. Keep breaking changes explicit so testers know what changed.
3. Review the PR before merging. The beta counter must advance by one, even
   for a breaking change. Check the root `version.txt`, the `.` entry in
   `.release-please-manifest.json`, and the frontend package and lockfile
   versions. Run both local suites and check required CI results.
4. Merge the reviewed release PR into `main` to publish. The publisher reads
   the changelog at that merge commit and creates one tag and one GitHub
   prerelease. It never marks a beta as Latest. No npm or Python package is
   published. The workflow changes `autorelease: pending` to `autorelease: tagged`
   after publication succeeds.
5. Merge the main-to-dev sync PR to bring release metadata back to `dev`.

No workflow auto-merges the release PR. To ship stable `v1.0.0`, first review
a separate change to the versioning strategy, publisher checks, prerelease
flag, and tests. A commit with a `Release-As` override alone cannot publish
a stable release.

## First beta and historical releases

The initial manifest is empty because there is no previous unified release.
The root version file and frontend metadata identify the first candidate.
Release Please uses `initial-version` to write `1.0.0-beta.1` to the manifest
and create the root changelog in the first release PR. Leave the manifest
intact after that. The `bootstrap-sha` points to the final component release
(`web-v4.3.1`). Later releases use the most recent matching beta tag.

During the switch, leave any open component release PR unmerged. Once this
configuration reaches `main`, check that Release Please has regenerated the
PR with one IPES version and no component tags before merging it.

The 39 previous GitHub releases are archived as prereleases. Entries from the
same commit share an archive number. The original tags, links, and
[web](../frontend/CHANGELOG.md), [backend](../backend/CHANGELOG.md), and
[documentation](CHANGELOG.md) changelogs remain available. The separate
`2526-sem2` release is unchanged.

## One-time GitHub setup

1. Enable GitHub Actions and allow it to create pull requests in repository
   **Settings → Actions → General → Workflow permissions**.
2. The workflow uses `RELEASE_PLEASE_TOKEN_IPES_CSS2627`, then
   `RELEASE_PLEASE_TOKEN`, then `GITHUB_TOKEN`, in that order. For a fine-grained
   personal access token, grant this repository read/write permissions for
   **Contents**, **Issues**, **Pull requests**, and **Workflows**. Check that
   PR validation runs when using the fallback token.
3. Merge this configuration into `dev` and promote it to `main` through the
   usual reviewed PR. The workflows become available on their respective branches.

The publisher uses `issues: write` to update release labels. The release token
also needs permission to create tags and prereleases.

## Verification and recovery

Run `node --test .github/scripts/publish-releases.test.cjs` from the repository
root. The Release Automation Tests workflow runs the same checks. Run
`python manage.py test` from `backend/` with the virtual environment activated
and the isolated PostgreSQL service running, and `npm run test -- --run` from
`frontend/`. See [Testing](TESTING.md) for setup.

For a failed publication, inspect the workflow logs and leave the pending
label in place. After fixing the cause, rerun **Release Please** on `main`.
Other branches skip both jobs. If a label update returned HTTP 403, check the
token permissions. Run the new workflow on `main` after promoting any workflow
fix, since a rerun of an old job uses its original revision.

Retries reuse an existing prerelease at the correct commit. A conflicting tag,
draft, or full release stops publication. Inspect the release and tag before
retrying. Do not move published tags or delete releases to clear a failure.

Upstream references include the [Release Please Action](https://github.com/googleapis/release-please-action)
and [manifest configuration](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md).
