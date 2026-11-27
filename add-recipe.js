#!/usr/bin/env node
/*
 * add-recipe.js: pipe a recipe copied from an AI chat straight into the Kuhn Cookbook.
 *
 *   pbpaste | node add-recipe.js                  # macOS
 *   Get-Clipboard | node add-recipe.js            # Windows PowerShell
 *   node add-recipe.js --clip                     # read the clipboard directly (any OS)
 *   node add-recipe.js recipe.md --tags "Mains,Baking"
 *
 * Where it goes:
 *   - Private cookbook (recommended): set COOKBOOK_REPO (e.g. ja-kuhn/cookbook-data) and
 *     COOKBOOK_TOKEN (or GITHUB_TOKEN). If you use the GitHub CLI, the token is picked up from
 *     `gh auth token` automatically. Every connected device sees it on its next sync (~45 s).
 *   - Otherwise: saved to cookbook-import.json on this computer. Load it with
 *     Settings → Import JSON in the app.
 *
 * Flags:
 *   --clip            read from the system clipboard instead of stdin
 *   --tags "a,b"      add tags (merged with the auto-suggested ones)
 *   --fav             mark as favorite
 *   --source "text"   set the source field (default: "AI chat (CLI)")
 *   --file path       local JSON file to write (default: ./cookbook-import.json beside this script)
 *   --local           ignore the repo settings and write the local file
 *   --dry-run         print the parsed recipe as JSON and exit
 *
 * The parser is loaded from index.html (between CORE:BEGIN / CORE:END), so the CLI and the
 * web app always parse text identically. Requires Node 18+ (for built-in fetch).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const HERE = __dirname;
const LOCAL_FILE = 'cookbook-import.json';

function usage(code) {
  const txt = fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 28).map((l) => l.replace(/^ \* ?/, '')).join('\n');
  (code ? process.stderr : process.stdout).write(txt + '\n');
  process.exit(code);
}

function fail(msg) { process.stderr.write(`✖ ${msg}\n`); process.exit(1); }

function parseArgs(argv) {
  const o = { tags: [], fav: false, clip: false, dry: false, local: false, file: null, source: 'AI chat (CLI)', input: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => { if (i + 1 >= argv.length) fail(`${a} needs a value`); return argv[++i]; };
    if (a === '-h' || a === '--help') usage(0);
    else if (a === '--clip' || a === '-c') o.clip = true;
    else if (a === '--tags' || a === '-t') o.tags.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--fav') o.fav = true;
    else if (a === '--source') o.source = next();
    else if (a === '--file') o.file = next();
    else if (a === '--local') o.local = true;
    else if (a === '--dry-run' || a === '-n') o.dry = true;
    else if (a.startsWith('-')) fail(`Unknown flag ${a} (try --help)`);
    else o.input = a;
  }
  return o;
}

function loadCore() {
  const htmlPath = path.join(HERE, 'index.html');
  if (!fs.existsSync(htmlPath)) fail(`Can't find index.html next to this script (${htmlPath}).`);
  const html = fs.readFileSync(htmlPath, 'utf8');
  const m = html.match(/\/\* CORE:BEGIN \*\/([\s\S]*?)\/\* CORE:END \*\//);
  if (!m) fail('index.html is missing the CORE:BEGIN / CORE:END markers.');
  // eslint-disable-next-line no-new-func
  return new Function(m[1] + '\nreturn CookCore;')();
}

function readClipboard() {
  const opts = { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] };
  const tries = process.platform === 'darwin' ? ['pbpaste']
    : process.platform === 'win32' ? ['powershell -NoProfile -Command "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw"']
      : ['wl-paste --no-newline', 'xclip -selection clipboard -o', 'xsel --clipboard --output'];
  for (const cmd of tries) {
    try { return execSync(cmd, opts); } catch (e) { /* try next */ }
  }
  fail('Could not read the clipboard. Pipe the text in instead.');
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

function ghToken() {
  try { return execSync('gh auth token', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; }
}

async function gh(method, urlPath, token, body, accept) {
  if (typeof fetch !== 'function') fail('Node 18+ is required (built-in fetch). Use --local, or upgrade Node.');
  const res = await fetch(`https://api.github.com${urlPath}`, {
    method,
    headers: {
      Accept: accept || 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'kuhn-cookbook-cli',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try { const j = await res.json(); if (j.message) msg = `${j.message} (${res.status})`; } catch (e) { /* ignore */ }
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return accept ? res.text() : res.json();
}

async function saveToRepo(C, recipe, repo, token) {
  const p = `/repos/${repo}/contents/${C.DATA_FILE}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    let list = [], sha;
    try {
      const f = await gh('GET', p, token);
      sha = f.sha;
      const txt = f.content && f.encoding === 'base64' ? Buffer.from(f.content, 'base64').toString('utf8')
        : await gh('GET', p, token, null, 'application/vnd.github.raw+json');
      const d = JSON.parse(txt || '{}');
      list = Array.isArray(d) ? d : (d.recipes || []);
    } catch (e) {
      if (e.status !== 404) fail(`Couldn't read ${repo}: ${e.message}`);
    }
    const merged = C.mergeRecipes(list, [recipe]);
    const count = merged.filter((r) => !r.deleted).length;
    const body = {
      message: `Add recipe: ${recipe.title}`,
      content: Buffer.from(JSON.stringify(C.wrapData(merged), null, 1) + '\n', 'utf8').toString('base64'),
      ...(sha ? { sha } : {}),
    };
    try { await gh('PUT', p, token, body); return count; } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 2) continue;   // someone saved in between; retry
      if (e.status === 403) fail(`That token can't write to ${repo} (it may be view-only).`);
      fail(`Couldn't save to ${repo}: ${e.message}`);
    }
  }
  return 0;
}

function saveToFile(C, recipe, file) {
  let list = [];
  if (fs.existsSync(file)) {
    try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); list = Array.isArray(d) ? d : (d.recipes || []); }
    catch (e) { fail(`${file} isn't valid JSON; not overwriting it.`); }
  }
  const merged = C.mergeRecipes(list, [recipe]);
  fs.writeFileSync(file, JSON.stringify(C.wrapData(merged), null, 2) + '\n');
  return merged.filter((r) => !r.deleted).length;
}

function summary(C, r) {
  const ing = r.ingredients.filter((x) => !/^## /.test(x)).length;
  const steps = r.instructions.filter((x) => !/^## /.test(x)).length;
  const macros = C.NUTRIENTS.filter((d) => r.nutrition[d.key]).map((d) => `${d.short} ${r.nutrition[d.key]}${/^[\d.–-]+$/.test(r.nutrition[d.key]) ? d.unit : ''}`);
  const lines = [
    `  ${r.title}`,
    `     ${ing} ingredients · ${steps} steps` + (r.servings ? ` · serves ${r.servings}` : '') + (r.totalTime ? ` · ${r.totalTime}` : ''),
  ];
  if (macros.length) lines.push(`     ${macros.join(' · ')}`);
  if (r.tags.length) lines.push(`     tags: ${r.tags.join(', ')}`);
  const warn = [];
  if (r.title === 'Untitled recipe') warn.push('no title found');
  if (!ing) warn.push('no ingredients found');
  if (!steps) warn.push('no steps found');
  if (warn.length) lines.push(`     ⚠ ${warn.join(', ')}. Check it in the app (Edit)`);
  return lines.join('\n');
}

(async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const C = loadCore();

  let text;
  if (opts.input) text = fs.readFileSync(opts.input, 'utf8');
  else if (opts.clip) text = readClipboard();
  else if (process.stdin.isTTY) usage(1);
  else text = await readStdin();
  text = String(text || '').replace(/^﻿/, '');
  if (!text.trim()) fail('No recipe text received.');

  const parsed = C.parseRecipeText(text);
  const now = Date.now();
  const recipe = C.normalizeRecipe({
    ...parsed,
    id: C.newId(),
    tags: [...parsed.tags, ...opts.tags],
    favorite: opts.fav,
    source: opts.source,
    createdAt: now,
    updatedAt: now,
  });

  if (opts.dry) { process.stdout.write(JSON.stringify(recipe, null, 2) + '\n'); return; }

  const repo = (process.env.COOKBOOK_REPO || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  const token = (process.env.COOKBOOK_TOKEN || process.env.GITHUB_TOKEN || (repo && !opts.local ? ghToken() : '')).trim();

  if (repo && token && !opts.local) {
    const count = await saveToRepo(C, recipe, repo, token);
    process.stdout.write(`✔ Added to the private cookbook (${repo}, ${count} recipes)\n${summary(C, recipe)}\n`);
  } else {
    const file = path.resolve(opts.file || path.join(HERE, LOCAL_FILE));
    const count = saveToFile(C, recipe, file);
    process.stdout.write(`✔ Saved to ${path.relative(process.cwd(), file) || file} (${count} recipes)\n${summary(C, recipe)}\n`);
    if (!repo) process.stdout.write('  → Load it in the app with Settings → Import JSON,\n    or set COOKBOOK_REPO + COOKBOOK_TOKEN to send recipes straight to the private cookbook.\n');
    else if (!token) process.stdout.write('  → COOKBOOK_REPO is set but no token was found (COOKBOOK_TOKEN / GITHUB_TOKEN / gh auth), so it was saved locally.\n');
  }
})().catch((e) => fail(e && e.message ? e.message : String(e)));
