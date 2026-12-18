const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const publish = require('./publish-releases.cjs');

const root = path.resolve(__dirname, '../..');
const config = JSON.parse(readFileSync(path.join(root, 'release-please-config.json')));

const firstBeta = '1.0.0-beta.1';

function fixture({
  status = 'ahead', before = {}, after = { '.': firstBeta },
  existing = null, tagSha = existing ? 'release-sha' : null,
} = {}) {
  const calls = { created: [], labelled: [], removed: [] };
  const pr = {
    merged_at: '2026-10-28T00:00:00Z', merge_commit_sha: 'release-sha',
    base: { ref: 'main' },
    head: { ref: 'release-please--branches--main', repo: { full_name: 'org/IPES' } },
  };
  const issues = [{ number: 12, pull_request: {} }];
  const args = {
    context: { ref: 'refs/heads/main', sha: 'production-sha', repo: { owner: 'org', repo: 'IPES' } },
    core: { info() {} },
    read(ref, file) {
      if (file === '.release-please-manifest.json') {
        assert.ok(['release-sha^1', 'release-sha'].includes(ref));
        return JSON.stringify(ref.endsWith('^1') ? before : after);
      }
      assert.deepEqual([ref, file], ['release-sha', 'CHANGELOG.md']);
      return `# Changelog\n\n## [${after['.']}](https://example.com/compare)\n\n### Features\n\n* added feature\n`;
    },
    github: {
      async paginate() { return issues; },
      rest: {
        pulls: { async get() { return { data: pr }; } },
        git: {
          async getRef({ ref }) {
            assert.equal(ref, `tags/v${after['.']}`);
            if (tagSha) return { data: { object: { sha: tagSha } } };
            throw Object.assign(new Error('Not found'), { status: 404 });
          },
        },
        repos: {
          async compareCommitsWithBasehead(input) {
            assert.equal(input.basehead, 'release-sha...production-sha');
            return { data: { status } };
          },
          async getReleaseByTag({ tag }) {
            assert.equal(tag, `v${after['.']}`);
            if (existing) return { data: existing };
            throw Object.assign(new Error('Not found'), { status: 404 });
          },
          async createRelease(input) {
            calls.created.push(input);
          },
        },
        issues: {
          listForRepo() {},
          async addLabels(input) { calls.labelled.push(input); },
          async removeLabel(input) { calls.removed.push(input); },
        },
      },
    },
  };
  return { args, calls, pr, issues };
}

test('one root package starts at beta.1 and uses prerelease increments', () => {
  assert.deepEqual(Object.keys(config.packages), ['.']);
  assert.equal(config.packages['.']['release-type'], 'simple');
  assert.equal(config.packages['.']['changelog-path'], 'CHANGELOG.md');
  assert.equal(config.packages['.']['version-file'], 'version.txt');
  assert.equal(config['include-component-in-tag'], false);
  assert.equal(config['include-v-in-tag'], true);
  assert.equal(config['initial-version'], firstBeta);
  assert.equal(config.versioning, 'prerelease');
  assert.equal(config.prerelease, true);
  assert.equal(config['prerelease-type'], 'beta');
  assert.equal(config['make-latest'], false);
  assert.ok(config['changelog-sections'].some(section => section.type === 'docs' && !section.hidden));
});

test('the manifest, changelog, app version and npm metadata agree', () => {
  const read = file => readFileSync(path.join(root, file), 'utf8');
  const manifest = JSON.parse(read('.release-please-manifest.json'));
  const version = read('version.txt').trim();
  if (Object.keys(manifest).length) {
    publish.betaNumber(manifest);
    assert.equal(manifest['.'], version);
    assert.ok(publish.releaseNotes(read('CHANGELOG.md'), version));
  } else {
    assert.equal(version, firstBeta);
  }
  assert.equal(JSON.parse(read('frontend/package.json')).version, version);
  const lock = JSON.parse(read('frontend/package-lock.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
});

test('release PRs target main after publication and validation covers main', () => {
  const workflow = readFileSync(path.join(root, '.github/workflows/release-please.yml'), 'utf8');
  assert.match(workflow, /branches: \[main\]/);
  assert.match(workflow, /release-prs:\s+needs: publish-releases\s+if: github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /target-branch: main/);
  assert.match(workflow, /skip-github-release: true/);
  assert.doesNotMatch(workflow, /target-branch: dev/);
  assert.match(config['pull-request-header'], /PR into `main`/);
  const validation = readFileSync(path.join(root, '.github/workflows/pr-validate.yml'), 'utf8');
  assert.match(validation, /branches:\s+- dev\s+- main/);
});

test('main branch policy admits same-repository promotion and release PRs only', () => {
  const workflow = readFileSync(path.join(root, '.github/workflows/pr-branch-check.yml'), 'utf8');
  const script = workflow.split('script: |')[1];
  const check = new Function('context', 'core', script);
  for (const [branch, repo, allowed] of [
    ['dev', 'org/IPES', true],
    ['release-please--branches--main', 'org/IPES', true],
    ['feat/unrelated', 'org/IPES', false],
    ['release-please--branches--dev', 'org/IPES', false],
    ['release-please--branches--main--unexpected', 'org/IPES', false],
    ['release-please--branches--main', 'fork/IPES', false],
    ['dev', 'fork/IPES', false],
  ]) {
    let failed = false;
    check({ payload: { pull_request: {
      head: { ref: branch, repo: { full_name: repo } },
      base: { repo: { full_name: 'org/IPES' } },
    } } }, { setFailed() { failed = true; }, info() {} });
    assert.equal(!failed, allowed, `${repo}:${branch}`);
  }
});

test('publishes the first unified beta as one prerelease at the release commit', async () => {
  const { args, calls } = fixture();
  await publish(args);
  assert.deepEqual(calls.created, [{
    owner: 'org', repo: 'IPES', tag_name: 'v1.0.0-beta.1', target_commitish: 'release-sha',
    name: 'IPES v1.0.0-beta.1', body: '### Features\n\n* added feature',
    prerelease: true, make_latest: 'false',
  }]);
  assert.deepEqual(calls.labelled[0].labels, ['autorelease: tagged']);
  assert.equal(calls.removed[0].name, 'autorelease: pending');
});

test('increments the beta counter across multiple digits', async () => {
  const { args, calls } = fixture({ before: { '.': '1.0.0-beta.9' }, after: { '.': '1.0.0-beta.10' } });
  await publish(args);
  assert.deepEqual(calls.created.map(release => release.tag_name), ['v1.0.0-beta.10']);
});

test('rejects stable releases, component manifests and invalid or skipped beta numbers', async () => {
  for (const after of [
    {}, { frontend: '4.3.2' }, { '.': firstBeta, docs: '1.0.10' }, { '.': [firstBeta] },
    ...['1.0.0', '4.3.2', '2.0.0-beta.1', '1.0.0-beta.01', '1.0.0-beta.2', '1.0.0-rc.1']
      .map(version => ({ '.': version })),
  ]) {
    const { args, calls } = fixture({ after });
    await assert.rejects(publish(args), /Expected/);
    assert.equal(calls.created.length, 0);
    assert.equal(calls.removed.length, 0);
  }
  const { args } = fixture({ before: { '.': firstBeta } });
  await assert.rejects(publish(args), /Expected beta.2/);
});

test('ahead-of-main and diverged releases remain pending', async () => {
  for (const status of ['behind', 'diverged']) {
    const { args, calls } = fixture({ status });
    await publish(args);
    assert.equal(calls.created.length, 0);
    assert.equal(calls.labelled.length, 0);
  }
});

test('a release commit identical to main is publishable', async () => {
  const { args, calls } = fixture({ status: 'identical' });
  await publish(args);
  assert.equal(calls.created.length, 1);
});

test('a conflicting tag, draft or full release keeps publication pending', async () => {
  for (const options of [
    { tagSha: 'other-commit' },
    { existing: { draft: true, prerelease: true } },
    { existing: { prerelease: false } },
  ]) {
    const { args, calls } = fixture(options);
    await assert.rejects(publish(args), /does not point|Unexpected release/);
    assert.equal(calls.created.length, 0);
    assert.equal(calls.removed.length, 0);
  }
});

test('a release creation failure keeps the pending label for retry', async () => {
  const { args, calls } = fixture();
  args.github.rest.repos.createRelease = async () => { throw new Error('GitHub unavailable'); };
  await assert.rejects(publish(args), /GitHub unavailable/);
  assert.equal(calls.labelled.length, 0);
  assert.equal(calls.removed.length, 0);
});

test('a retry after label permission failure reuses the release and finalizes labels', async () => {
  const first = fixture();
  first.args.github.rest.issues.addLabels = async () => {
    throw Object.assign(new Error('Resource not accessible by integration'), { status: 403 });
  };
  await assert.rejects(publish(first.args), /Resource not accessible/);
  assert.deepEqual(first.calls.created.map(release => release.tag_name), ['v1.0.0-beta.1']);
  assert.equal(first.calls.removed.length, 0);

  const retry = fixture({ existing: { prerelease: true } });
  await publish(retry.args);
  assert.equal(retry.calls.created.length, 0);
  assert.deepEqual(retry.calls.labelled[0].labels, ['autorelease: tagged']);
  assert.equal(retry.calls.removed[0].name, 'autorelease: pending');
});

test('permission and server errors are not treated as absent releases', async () => {
  const { args, calls } = fixture();
  args.github.rest.repos.getReleaseByTag = async () => {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  };
  await assert.rejects(publish(args), /Forbidden/);
  assert.equal(calls.created.length, 0);
  assert.equal(calls.removed.length, 0);
});

test('ignores issues, unmerged PRs, foreign branches, forks and other targets', async () => {
  for (const mutation of [
    f => { delete f.issues[0].pull_request; },
    f => { f.pr.merged_at = null; },
    f => { f.pr.base.ref = 'feature'; },
    f => { f.pr.head.ref = 'feat/unrelated'; },
    f => { f.pr.head.ref = 'release-please--branches--development'; },
    f => { f.pr.head.ref = 'release-please--branches--dev'; },
    f => { f.pr.head.ref = 'release-please--branches--main--components--web'; },
    f => { f.pr.base.ref = 'dev'; f.pr.head.ref = 'release-please--branches--dev'; },
    f => { f.pr.head.repo.full_name = 'fork/IPES'; },
  ]) {
    const f = fixture();
    mutation(f);
    await publish(f.args);
    assert.equal(f.calls.created.length, 0);
    assert.equal(f.calls.labelled.length, 0);
  }
});

test('refuses beta publication from dev', async () => {
  const { args } = fixture();
  args.context.ref = 'refs/heads/dev';
  await assert.rejects(publish(args), /must run on main/);
});

test('missing or mismatched notes fail before publication', async () => {
  const { args, calls } = fixture();
  const original = args.read;
  args.read = (ref, file) => file === 'CHANGELOG.md'
    ? '## 1.0.0-beta.10\n\n* wrong release' : original(ref, file);
  await assert.rejects(publish(args), /Missing changelog entry/);
  assert.equal(calls.created.length, 0);
  assert.equal(calls.removed.length, 0);
});

test('parses major, minor and initial release headings without leaking older notes', () => {
  for (const heading of ['# [1.0.0](https://example.com)', '## [1.0.0](https://example.com)', '## 1.0.0 (2026-10-28)']) {
    assert.equal(publish.releaseNotes(`${heading}\n\n### Features\n\n* change\n\n## 0.1.0\n\n* old`, '1.0.0'), '### Features\n\n* change');
  }
  assert.throws(() => publish.releaseNotes('## 1.0.00\n\n* wrong version', '1.0.0'), /Missing/);
  assert.throws(() => publish.releaseNotes('## 1.0.0\n\n## 0.1.0\n\n* old', '1.0.0'), /Empty/);
});
