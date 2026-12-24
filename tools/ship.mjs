// The release checks, as code rather than habit.
//
//   node tools/ship.mjs gate <pr>     exits 0 only when unit CI, browser CI and the Vercel preview are all green on the
//                                     pull request's head commit, nothing else is red or still running, and the
//                                     branch already contains everything on main
//   node tools/ship.mjs merge <pr>    runs the gate, then squash-merges exactly the commit the gate looked at
//   node tools/ship.mjs live [url]    exits 0 only when the deployed studio serves exactly the files in dist/
//
// Both talk to this repository by name, never to whatever `gh` picks by default: on a fork that can be the upstream.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const REPO = pkg.repository.url.match(/github\.com\/(.+?)(?:\.git)?$/)[1];
const STUDIO = new URL('studio/', pkg.homepage).href;
// The checks a merge needs, by the name GitHub reports them under.
const REQUIRED = ['test', 'lint', 'browser', 'Vercel'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function checksOf(pr) {
  const fields = 'headRefOid,isDraft,baseRefName,statusCheckRollup,url';
  const view = JSON.parse(execFileSync('gh', ['pr', 'view', String(pr), '--repo', REPO, '--json', fields]).toString());
  const checks = view.statusCheckRollup.map((check) => ({
    name: check.name || check.context,
    // Check runs report a status and a conclusion; commit statuses (Vercel) report a state.
    state: check.state || (check.status === 'COMPLETED' ? check.conclusion : 'PENDING'),
  }));
  return { ...view, checks };
}

function gate(pr) {
  const view = checksOf(pr);
  const problems = [];
  if (!view.url.includes(`github.com/${REPO}/`)) problems.push(`this pull request is not on ${REPO}`);
  if (view.baseRefName !== 'main') problems.push(`it targets ${view.baseRefName}, not main`);
  if (view.isDraft) problems.push('it is still a draft');
  for (const name of REQUIRED) {
    const check = view.checks.find((c) => c.name === name);
    if (!check) problems.push(`${name}: missing`);
  }
  for (const check of view.checks) {
    const fine = check.state === 'SUCCESS' || check.state === 'NEUTRAL' || check.state === 'SKIPPED';
    if (!fine) problems.push(`${check.name}: ${check.state.toLowerCase()}`);
  }
  // A branch that is behind main was tested against an older main than the one it would land on.
  const compare = `repos/${REPO}/compare/main...${view.headRefOid}`;
  const behind = Number(execFileSync('gh', ['api', compare, '--jq', '.behind_by']).toString());
  if (behind) problems.push(`it is ${behind} commits behind main: rebase and retest`);
  console.log(`${view.url} at ${view.headRefOid.slice(0, 7)}`);
  for (const check of view.checks) console.log(`  ${check.state.padEnd(9)} ${check.name}`);
  if (problems.length) {
    console.error(`Not ready to merge:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('Ready to merge.');
  return view;
}

// Merges only the commit the gate judged: if anything is pushed in between, GitHub refuses.
function merge(pr) {
  const view = gate(pr);
  const args = ['pr', 'merge', String(pr), '--repo', REPO, '--squash', '--match-head-commit', view.headRefOid];
  execFileSync('gh', args, { stdio: 'inherit' });
  console.log(`Merged ${view.url}`);
}

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Compares every file in dist/ with what the deployed studio serves. A new deploy takes a moment to go live, so it
// keeps asking for a few minutes before giving up.
async function live(base = STUDIO) {
  const dist = join(ROOT, 'dist');
  const local = files(dist).filter((file) => !file.endsWith('.DS_Store'));
  const deadline = Date.now() + 8 * 60_000;
  for (;;) {
    const different = [];
    for (const file of local) {
      const path = relative(dist, file);
      const response = await fetch(new URL(path, base), { cache: 'no-store' });
      const body = response.ok ? Buffer.from(await response.arrayBuffer()) : null;
      if (!body || sha(body) !== sha(readFileSync(file))) different.push(path);
    }
    if (!different.length) {
      console.log(`${base} serves all ${local.length} files of ${pkg.name} ${pkg.version}.`);
      return;
    }
    if (Date.now() > deadline) {
      console.error(
        `${base} differs from dist/ in ${different.length} files:\n  ${different.slice(0, 20).join('\n  ')}`,
      );
      process.exit(1);
    }
    console.log(`Waiting for the deploy: ${different.length} files differ (${different.slice(0, 3).join(', ')} ...)`);
    await sleep(15_000);
  }
}

const [command, argument] = process.argv.slice(2);
if (command === 'gate' && argument) gate(argument);
else if (command === 'merge' && argument) merge(argument);
else if (command === 'live') await live(argument);
else {
  console.error('Usage: node tools/ship.mjs gate <pr> | merge <pr> | live [url]');
  process.exit(2);
}
