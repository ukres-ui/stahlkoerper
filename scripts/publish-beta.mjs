// Builds the beta channel of the app and publishes it to its own repository (GitHub Pages), next to the real app.
//
//   node scripts/publish-beta.mjs            build and publish to the existing beta repository
//   node scripts/publish-beta.mjs --create   first time: also creates the (public) repository and turns on Pages
//   node scripts/publish-beta.mjs --build    only build into .sim/beta-dist, publish nothing
//
// Only the built files of the beta are pushed, never the source, never server/wrangler.toml.
// The beta has its own database and storage keys and does not talk to the sync server (see src/channel.ts).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OWNER = 'ukres-ui';
const NAME = 'stahlkoerper-beta';
const REPO = `${OWNER}/${NAME}`;
const args = new Set(process.argv.slice(2));
const root = resolve('.');
const dist = join(root, '.sim', 'beta-dist');
const work = join(root, '.sim', 'beta-repo');

function run(cmd, cmdArgs, options = {}) {
  const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: options.cwd ?? root, env: { ...process.env, MSYS_NO_PATHCONV: '1', ...(options.env ?? {}) }, shell: false });
  if (result.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(' ')} failed (${result.status})`);
}
function out(cmd, cmdArgs, cwd = root) {
  const result = spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8', shell: false });
  return { ok: result.status === 0, text: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() };
}

// 1. Build.
rmSync(dist, { recursive: true, force: true });
run(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], {
  env: { BASE_PATH: `/${NAME}/`, VITE_CHANNEL: 'beta' },
});
writeFileSync(join(dist, '.nojekyll'), '');

// 2. Private strings must not be in what goes public.
// The private words (own name, e-mail address, user folder) are NOT written in this file, because it is public: they
// live one per line in .sim/private-patterns.txt (ignored by git, case does not matter).
const privateFile = join(root, '.sim', 'private-patterns.txt');
const forbidden = existsSync(privateFile)
  ? readFileSync(privateFile, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((word) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'))
  : [];
if (!forbidden.length) console.warn('warning: .sim/private-patterns.txt is missing, the check for private text is skipped');
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
for (const file of walk(dist)) {
  if (!/\.(js|css|html|json|webmanifest|txt|svg)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const pattern of forbidden) if (pattern.test(text)) throw new Error(`private text ${pattern} found in ${file}`);
}
console.log('build ok, privacy check ok');
if (args.has('--build')) process.exit(0);

// 3. Repository.
const exists = out('gh', ['repo', 'view', REPO]).ok;
if (!exists) {
  if (!args.has('--create')) throw new Error(`${REPO} does not exist yet; run with --create`);
  run('gh', ['repo', 'create', REPO, '--public', '--description', 'Beta of Stahlkörper 2 (built files only). The source is in ukres-ui/stahlkoerper.']);
}

// 4. Clone, replace the files, push.
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
if (exists && out('gh', ['api', `repos/${REPO}/branches/main`]).ok) run('gh', ['repo', 'clone', REPO, work]);
else run('git', ['init', '-b', 'main'], { cwd: work });
for (const entry of readdirSync(work)) if (entry !== '.git') rmSync(join(work, entry), { recursive: true, force: true });
cpSync(dist, work, { recursive: true });
writeFileSync(
  join(work, 'README.md'),
  `# Stahlkörper Beta\n\nDie Beta von Stahlkörper 2. Sie liegt neben der echten App, hat eigene Daten und kein Konto.\nHier liegen nur die fertig gebauten Dateien, der Quelltext ist in [${OWNER}/stahlkoerper](https://github.com/${OWNER}/stahlkoerper).\n\nAufrufen: https://${OWNER}.github.io/${NAME}/\n`,
);
if (!existsSync(join(work, '.git', 'config')) || !out('git', ['remote'], work).text.includes('origin')) run('git', ['remote', 'add', 'origin', `https://github.com/${REPO}.git`], { cwd: work });
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
const head = out('git', ['rev-parse', '--short', 'HEAD']).text;
run('git', ['add', '-A'], { cwd: work });
const changed = out('git', ['status', '--porcelain'], work).text;
if (changed) {
  run('git', ['-c', 'user.name=Stahlkoerper Beta', '-c', 'user.email=beta@users.noreply.github.com', 'commit', '-q', '-m', `Beta build ${stamp} (v2 ${head})`], { cwd: work });
  run('git', ['push', '-u', 'origin', 'main'], { cwd: work });
} else console.log('nothing changed');

// 5. Pages.
const pages = out('gh', ['api', `repos/${REPO}/pages`]);
if (!pages.ok) run('gh', ['api', '-X', 'POST', `repos/${REPO}/pages`, '-f', 'source[branch]=main', '-f', 'source[path]=/']);
console.log(`\nBeta: https://${OWNER}.github.io/${NAME}/`);
