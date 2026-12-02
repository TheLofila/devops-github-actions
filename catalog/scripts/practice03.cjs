const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const keys = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'APP_PORT'];
const mode = process.argv[2];
const output = path.resolve(process.env.ARTIFACT_DIR || 'practice03-artifacts');
const report = path.join(output, 'test-report.md');
const envFile = '.env';
const baseline = path.join(output, 'before-redeploy.json');
const sql = 'SELECT COALESCE(json_agg(json_build_object(\'id\', id, \'name\', name) ORDER BY id), \'[]\'::json) FROM items';
const docker = ['compose', '--env-file', envFile];

function command(args, timeout = 30_000) {
  const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true, timeout });
  if (result.status !== 0) {
    const errors = [result.error?.code, result.stderr, result.stdout].filter(Boolean).join('\n');
    const error = new Error(`Docker exited with status ${result.status ?? 'unavailable'}`);
    error.details = errors;
    throw error;
  }
  return result.stdout.trim();
}

function config() {
  return Object.fromEntries(fs.readFileSync(envFile, 'utf8').trimEnd().split(/\r?\n/).map(line => {
    const separator = line.indexOf('=');
    return [line.slice(0, separator), line.slice(separator + 1)];
  }));
}

function mask(text, settings) {
  const secrets = keys.map(key => settings[key]).filter(Boolean).sort((a, b) => b.length - a.length);
  return secrets.reduce((value, secret) => value.replaceAll(secret, '***'), text);
}

function write(file, content) {
  fs.writeFileSync(path.join(output, file), content + '\n', 'utf8');
}

function append(message) {
  fs.appendFileSync(report, message + '\n', 'utf8');
  console.log(message);
}

function sqlItems() {
  return JSON.parse(command([...docker, 'exec', '-T', 'db', 'sh', '-ec',
    'export PGPASSWORD="$POSTGRES_PASSWORD"; exec psql -X -w -v ON_ERROR_STOP=1 -At -c "$1"',
    'psql', sql]));
}

function container(service, status) {
  const id = command([...docker, 'ps', '-q', service]);
  assert.ok(id && !id.includes('\n'), `Expected one running container for service ${service}`);
  assert.equal(healthState(id), status, `Service ${service} health`);
  return id;
}

function healthState(id) {
  return command(['inspect', '--format', '{{.State.Status}}/{{.State.Health.Status}}', id]);
}

function configure() {
  write('test-report.md', `# Practice 03 — Deployment verification\n\nUTC: ${new Date().toISOString()}\nRunner: ${process.env.RUNNER_NAME || 'local'}\n`);
  const settings = Object.fromEntries(keys.map(key => [key, process.env[key] || '']));
  assert.ok(settings.DB_HOST === 'db', 'DB_HOST must be the Compose service name');
  for (const key of ['DB_PORT', 'APP_PORT']) {
    assert.ok(/^[1-9][0-9]{0,4}$/.test(settings[key]) && Number(settings[key]) <= 65535, `Invalid ${key}`);
  }
  for (const key of ['DB_NAME', 'DB_USER']) {
    assert.ok(/^[a-z_][a-z0-9_]{0,62}$/.test(settings[key]), `Invalid ${key}`);
  }
  assert.ok(/^[A-Za-z0-9_-]{20,128}$/.test(settings.DB_PASSWORD), 'Invalid DB_PASSWORD format');
  write('.env.sanitized', keys.map(key => `${key}=***`).join('\n'));
  fs.writeFileSync(envFile, keys.map(key => `${key}=${settings[key]}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  append('- Deployment environment generated. The artifact contains a masked copy.');
}

function deploy() {
  command([...docker, 'config', '-q']);
  append('- Docker Compose configuration validated.');
  const runningDb = command([...docker, 'ps', '-q', 'db']);
  if (runningDb && healthState(runningDb) === 'running/healthy') {
    const before = { id: runningDb, items: sqlItems() };
    fs.writeFileSync(baseline, JSON.stringify(before), 'utf8');
  } else {
    append('- No healthy PostgreSQL instance was available for a pre-deployment snapshot.');
  }
  command([...docker, 'up', '-d', '--build', '--force-recreate', '--wait', '--wait-timeout', '120'], 480_000);
  append('- Docker Compose deployment completed within the readiness timeout.');
}

async function verify() {
  container('app', 'running/healthy');
  const dbId = container('db', 'running/healthy');
  append('- Both services running and healthy: app, db.');

  const origin = `http://127.0.0.1:${config().APP_PORT}`;
  let api;
  for (const route of ['/', '/health', '/api/items']) {
    const response = await fetch(origin + route, { redirect: 'error', signal: AbortSignal.timeout(8_000) });
    assert.equal(response.status, 200, `HTTP GET ${route}`);
    if (route === '/api/items') {
      assert.match(response.headers.get('content-type') || '', /application\/json;\s*charset=utf-8/i);
      api = await response.json();
    } else {
      const body = await response.text();
      if (route === '/health') assert.equal(body.trim(), 'ok');
    }
    append(`- GET ${route} returned HTTP 200.`);
  }

  const items = sqlItems();
  assert.ok(items.length > 0, 'SQL returned an empty catalog');
  assert.ok(items.every(item => Number.isInteger(item.id) && typeof item.name === 'string'));
  assert.ok(items.some(item => /\p{Script=Cyrillic}/u.test(item.name)), 'Expected UTF-8 Cyrillic catalog data');
  append(`- Authenticated PostgreSQL query returned ${items.length} rows.`);
  assert.deepEqual(api, items, 'PostgreSQL and API IDs/names differ');
  append(`- API returned ${api.length} rows. All IDs and names match PostgreSQL.`);

  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 850 } });
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 15_000 });
    await page.getByText('Данные получены из базы', { exact: false }).waitFor({ timeout: 12_000 });
    const cards = await page.locator('#cards .item-number').evaluateAll(numbers =>
      numbers.map(number => ({
        id: Number(number.textContent.replace('№', '').trim()),
        name: number.closest('article').querySelector('h3').textContent,
      }))
    );
    assert.deepEqual(cards, items, 'Rendered cards differ from PostgreSQL');
    append(`- Chromium rendered ${cards.length} matching catalog cards, including Cyrillic names.`);
    await page.screenshot({ path: path.join(output, 'catalog-browser.png') });
    write('catalog-records.json', JSON.stringify(cards, null, 2));
  } finally {
    await browser.close();
  }

  if (fs.existsSync(baseline)) {
    const before = JSON.parse(fs.readFileSync(baseline, 'utf8'));
    assert.notEqual(dbId, before.id, 'PostgreSQL container was not recreated');
    assert.deepEqual(items, before.items, 'PostgreSQL data changed after recreation');
    append(`- PostgreSQL container recreated. All ${items.length} pre-deployment rows persisted.`);
  }
}

function diagnostics() {
  const settings = config();
  const snapshots = [
    ['deployment-logs.txt', () => command([...docker, 'logs', '--no-color', '--tail', '150'])],
    ['docker-images.txt', () => command([...docker, 'images'])],
    ['docker-ps.txt', () => command([...docker, 'ps', '--all'])],
  ];
  let failed = false;
  for (const [file, collect] of snapshots) {
    try {
      write(file, mask(collect(), settings));
    } catch (error) {
      write(file, mask(error.details || error.message, settings));
      failed = true;
    }
  }
  if (failed) throw new Error('Some Docker diagnostics could not be collected');
}

function summary() {
  const results = [
    ['Environment', 'CONFIGURE_STATUS'],
    ['Deployment', 'DEPLOY_STATUS'],
    ['Tests', 'TEST_STATUS'],
    ['Diagnostics', 'DIAGNOSTICS_STATUS'],
    ['Artifact upload', 'ARTIFACT_STATUS'],
  ];
  const heading = fs.existsSync(report) ? fs.readFileSync(report, 'utf8') : '# Romanov Catalog Deployment\n';
  const lines = [heading, '', '| Step | Result |', '| --- | --- |',
    ...results.map(([label, variable]) => `| ${label} | ${process.env[variable] || 'skipped'} |`)];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n', 'utf8');
}

async function main() {
  if (mode === 'prepare') {
    const directory = path.join(process.env.RUNNER_TEMP,
      `romanov-deployment-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`);
    fs.appendFileSync(process.env.GITHUB_ENV, `ARTIFACT_DIR=${directory}\n`, 'utf8');
    return;
  }
  if (mode === 'cleanup') {
    fs.rmSync(envFile, { force: true });
    return;
  }
  if (mode === 'summary') {
    summary();
    return;
  }
  fs.mkdirSync(output, { recursive: true });
  if (mode === 'configure') configure();
  else if (mode === 'deploy') deploy();
  else if (mode === 'verify') await verify();
  else if (mode === 'diagnostics') diagnostics();
  else throw new Error('Usage: node scripts/practice03.cjs configure|deploy|verify|diagnostics');
}

main().catch(error => {
  const message = fs.existsSync(envFile) ? mask(error.message, config()) : error.message;
  if (fs.existsSync(report)) append(`- FAILED (${mode}): ${message}`);
  else console.error(message);
  if (error.details && fs.existsSync(envFile)) write(`${mode}-error.txt`, mask(error.details, config()));
  process.exitCode = 1;
});
