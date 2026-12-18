const { execFileSync } = require('node:child_process');

const MANIFEST = '.release-please-manifest.json';

function readAtCommit(ref, path) {
  return execFileSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8' });
}

function releaseNotes(changelog, version) {
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Release Please uses # for major releases and ## for other releases.
  const heading = new RegExp(`^#{1,2} \\[?${escaped}(?:\\]|\\s|$)[^\\n]*\\n`, 'm');
  const match = heading.exec(changelog);
  if (!match) throw new Error(`Missing changelog entry for ${version}`);
  const rest = changelog.slice(match.index + match[0].length);
  const next = rest.search(/^#{1,2} /m);
  const notes = (next < 0 ? rest : rest.slice(0, next)).trim();
  if (!notes) throw new Error(`Empty changelog entry for ${version}`);
  return notes;
}

function betaNumber(manifest) {
  const version = manifest['.'];
  const match = typeof version === 'string' && /^1\.0\.0-beta\.([1-9]\d*)$/.exec(version);
  if (Object.keys(manifest).length !== 1 || !match || !Number.isSafeInteger(Number(match[1]))) {
    throw new Error('Expected one IPES version in the form 1.0.0-beta.N');
  }
  return Number(match[1]);
}

async function findOrNull(request) {
  try {
    return (await request()).data;
  } catch (error) {
    if (error.status !== 404) throw error;
    return null;
  }
}

async function publish({ github, context, core, read = readAtCommit }) {
  if (context.ref !== 'refs/heads/main') {
    throw new Error('IPES releases must run on main');
  }
  const repo = context.repo;
  const pending = await github.paginate(github.rest.issues.listForRepo, {
    ...repo, state: 'closed', labels: 'autorelease: pending', per_page: 100,
  });

  for (const issue of pending) {
    if (!issue.pull_request) continue;
    const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number: issue.number });
    if (!pr.merged_at || pr.base.ref !== 'main' ||
        pr.head.repo?.full_name !== `${repo.owner}/${repo.repo}` ||
        pr.head.ref !== 'release-please--branches--main') continue;

    const sha = pr.merge_commit_sha;
    // Publish the reviewed commit even when main has moved ahead.
    const { data: comparison } = await github.rest.repos.compareCommitsWithBasehead({
      ...repo, basehead: `${sha}...${context.sha}`,
    });
    if (!['ahead', 'identical'].includes(comparison.status)) {
      core.info(`Release PR #${issue.number} is outside this main revision`);
      continue;
    }

    const before = JSON.parse(read(`${sha}^1`, MANIFEST));
    const after = JSON.parse(read(sha, MANIFEST));
    // The manifest is empty until the first unified beta. Reject stable or skipped versions.
    const previous = Object.keys(before).length ? betaNumber(before) : 0;
    if (betaNumber(after) !== previous + 1) {
      throw new Error(`Expected beta.${previous + 1} in release PR #${issue.number}`);
    }
    const version = after['.'];
    const tag = `v${version}`;
    const notes = releaseNotes(read(sha, 'CHANGELOG.md'), version);

    // GitHub ignores target_commitish when the tag already exists.
    const ref = await findOrNull(() => github.rest.git.getRef({ ...repo, ref: `tags/${tag}` }));
    if (ref && ref.object.sha !== sha) throw new Error(`${tag} does not point to ${sha}`);
    const existing = await findOrNull(() => github.rest.repos.getReleaseByTag({ ...repo, tag }));
    if (existing) {
      if (!ref || existing.draft || !existing.prerelease) throw new Error(`Unexpected release for ${tag}`);
      core.info(`Prerelease ${tag} already exists`);
    } else {
      await github.rest.repos.createRelease({
        ...repo, tag_name: tag, target_commitish: sha,
        name: `IPES ${tag}`, body: notes, prerelease: true, make_latest: 'false',
      });
      core.info(`Published ${tag}`);
    }

    // Keep pending on failures so a rerun can finish publishing without duplicates.
    await github.rest.issues.addLabels({ ...repo, issue_number: issue.number, labels: ['autorelease: tagged'] });
    await github.rest.issues.removeLabel({ ...repo, issue_number: issue.number, name: 'autorelease: pending' });
  }
}

module.exports = publish;
module.exports.releaseNotes = releaseNotes;
module.exports.betaNumber = betaNumber;
