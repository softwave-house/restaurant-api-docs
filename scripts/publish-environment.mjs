import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { updateChangelog } from './schema-changes.mjs';
import { replaceApiEndpoint } from './reference-html.mjs';
import { fetchSchema } from './schema-fetch.mjs';

const ROOT = process.cwd();
const environment = process.argv[2]?.toLowerCase();
const environments = {
  testing: {
    prefix: 'TESTING',
    config: 'config/testing.yml',
    snapshot: 'snapshots/testing.json',
    candidate: 'snapshots/testing.next.json',
    changelog: 'changelog/testing.json',
    docs: 'site/testing',
  },
  production: {
    prefix: 'PRODUCTION',
    config: 'config/production.yml',
    snapshot: 'snapshots/production.json',
    candidate: 'snapshots/production.next.json',
    changelog: 'changelog/production.json',
    docs: 'site/production',
  },
};

if (!environments[environment]) {
  throw new Error('Usage: node scripts/publish-environment.mjs <testing|production>');
}

const settings = environments[environment];
const endpoint = process.env[`${settings.prefix}_GRAPHQL_URL`];
const token = process.env[`${settings.prefix}_GRAPHQL_TOKEN`];
const stagingRoot = resolve(ROOT, `.work-${environment}-${process.pid}`);
const stagedDocs = resolve(stagingRoot, 'docs');
const backupDocs = resolve(ROOT, `.work-${environment}-${process.pid}-previous`);
const snapshotPath = resolve(ROOT, settings.snapshot);
const candidatePath = resolve(ROOT, settings.candidate);
const changelogPath = resolve(ROOT, settings.changelog);
const nextChangelogPath = resolve(ROOT, `changelog/${environment}.next.json`);
let docsBackedUp = false;
let docsInstalled = false;
let snapshotBackedUp = false;
let snapshotInstalled = false;

try {
  if (!endpoint) {
    throw new Error(`Missing required environment variable ${settings.prefix}_GRAPHQL_URL.`);
  }

  await mkdir(resolve(ROOT, 'snapshots'), { recursive: true });
  await mkdir(resolve(ROOT, 'changelog'), { recursive: true });
  await mkdir(stagingRoot, { recursive: true });

  const previousSnapshot = await readJsonIfPresent(snapshotPath);
  const previousChangelog = await readJsonIfPresent(changelogPath);
  await rm(candidatePath, { force: true });
  await fetchSchema(endpoint, token, candidatePath, settings.prefix);

  const args = [
    resolve(ROOT, 'node_modules/spectaql/bin/spectaql.js'),
    '--target-dir', stagedDocs,
    '--introspection-file', candidatePath,
    resolve(ROOT, settings.config),
  ];
  const generated = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
  if (generated.error) throw new Error(`Could not start SpectaQL: ${generated.error.message}`);
  if (generated.status !== 0) {
    throw new Error(`SpectaQL failed with exit code ${generated.status ?? 'unknown'}.`);
  }

  const generatedIndexPath = resolve(stagedDocs, 'index.html');
  const generatedIndex = await readFile(generatedIndexPath, 'utf8');
  if (generatedIndex.length < 100 || !generatedIndex.includes('</html>')) {
    throw new Error('SpectaQL produced an empty or incomplete index.html; existing documentation was preserved.');
  }
  const endpointIndex = replaceApiEndpoint(generatedIndex, endpoint);
  await writeFile(generatedIndexPath, endpointIndex);
  await verifySpectaQLAssets(endpointIndex, stagedDocs);

  const nextSnapshot = await readJsonIfPresent(candidatePath);
  const nextChangelog = updateChangelog(previousSnapshot, nextSnapshot, previousChangelog);
  await writeFile(nextChangelogPath, `${JSON.stringify(nextChangelog, null, 2)}\n`, { flag: 'w' });

  await rm(backupDocs, { recursive: true, force: true });
  try {
    await rename(resolve(ROOT, settings.docs), backupDocs);
    docsBackedUp = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await rename(stagedDocs, resolve(ROOT, settings.docs));
  docsInstalled = true;

  try {
    await rename(snapshotPath, `${snapshotPath}.previous`);
    snapshotBackedUp = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await rename(candidatePath, snapshotPath);
  snapshotInstalled = true;
  await rename(nextChangelogPath, changelogPath);
  docsBackedUp = false;
  snapshotBackedUp = false;
  console.log(`${environment} API documentation and changelog generated successfully.`);
  try {
    await rm(`${snapshotPath}.previous`, { force: true });
    await rm(backupDocs, { recursive: true, force: true });
  } catch (error) {
    console.warn(`Generated successfully, but could not remove a staging backup: ${error.message}`);
  }
} catch (error) {
  if (docsInstalled) {
    await rm(resolve(ROOT, settings.docs), { recursive: true, force: true });
  }
  if (docsBackedUp) {
    await rename(backupDocs, resolve(ROOT, settings.docs));
  }
  if (snapshotInstalled) {
    await rm(snapshotPath, { force: true });
  }
  if (snapshotBackedUp) {
    await rename(`${snapshotPath}.previous`, snapshotPath);
  }
  await rm(candidatePath, { force: true });
  await rm(nextChangelogPath, { force: true });
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await rm(stagingRoot, { recursive: true, force: true });
}

async function readJsonIfPresent(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function verifySpectaQLAssets(html, outputDirectory) {
  const stylesheets = [...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+\.css(?:\?[^"']*)?)["'][^>]*>/gi)]
    .map((match) => match[1]);
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["'][^>]*>/gi)]
    .map((match) => match[1]);
  if (!stylesheets.length || !scripts.length) {
    throw new Error('SpectaQL did not emit its CSS and JavaScript assets; existing documentation was preserved.');
  }

  for (const asset of [...stylesheets, ...scripts]) {
    if (/^(?:https?:)?\/\//i.test(asset)) continue;
    const assetPath = resolve(outputDirectory, decodeURIComponent(asset.split('?')[0]));
    if (relative(outputDirectory, assetPath).startsWith('..')) {
      throw new Error('SpectaQL referenced an asset outside its output directory; existing documentation was preserved.');
    }
    try {
      await access(assetPath);
    } catch {
      throw new Error(`SpectaQL asset "${asset}" is missing; existing documentation was preserved.`);
    }
  }
}
