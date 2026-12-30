#!/usr/bin/env node
// Chrome Web Store'a yüklenecek zip'i üretir: dist/adban-<sürüm>.zip
// Geliştirme dosyaları (scripts, store, test, _metadata) pakete girmez.
import { readFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = [
  'manifest.json', 'background.js', 'content.js', 'LICENSE', 'NOTICES.md',
  '_locales', 'blocked', 'cosmetic', 'icons', 'kumar', 'options', 'popup', 'rules', 'sites', 'smart', 'ui', 'youtube',
];
const { version } = JSON.parse(await readFile(path.join(ROOT, 'manifest.json'), 'utf8'));
const out = path.join(ROOT, 'dist', `adban-${version}.zip`);
await mkdir(path.dirname(out), { recursive: true });
await rm(out, { force: true });
execFileSync('zip', ['-r', '-X', '-q', out, ...FILES, '-x', '*.DS_Store'], { cwd: ROOT, stdio: 'inherit' });
const size = (Number(execFileSync('stat', ['-f', '%z', out]).toString()) / 1024 / 1024).toFixed(2);
console.log(`${path.relative(ROOT, out)} (${size} MB)`);
