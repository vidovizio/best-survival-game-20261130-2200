// EMBERFALL survival game — custom build entrypoint.
// Resolves paths from import.meta.url so it runs from any cwd.
// Copies game/ and screenshots/ into the output dir, then writes dossier.json via buildDossier.

import { cpSync, existsSync, mkdirSync, writeFileSync, lstatSync, readdirSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const fsMod = { lstatSync, readdirSync, openSync, readSync, closeSync };
const pathMod = { join };

/** Absolute path of the directory containing this script. */
function scriptDir(): string {
  return fileURLToPath(new URL('.', import.meta.url));
}

/** Output directory — MAKEFUN_OUTPUT_DIR env overrides the default /output. */
function outputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

/** Ensure a directory exists (recursive). */
function ensureDir(path: string): void {
  mkdirSync(path, { recursive: true });
}

/** Copy the game/ and screenshots/ folders from source into dest. */
function copyAssets(srcRoot: string, destRoot: string): void {
  const gameSrc = join(srcRoot, 'game');
  const gameDest = join(destRoot, 'game');
  cpSync(gameSrc, gameDest, { recursive: true });

  const shotsSrc = join(srcRoot, 'screenshots');
  const shotsDest = join(destRoot, 'screenshots');
  ensureDir(shotsDest);
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDest, { recursive: true });
  }
}

/** Dossier validation caps — mirrors the scorer's reference gate.json limits. */
function dossierCaps(): DossierCaps {
  return {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
}

/** Build and write dossier.json; exit non-zero on refusal. */
function writeDossier(out: string, caps: DossierCaps): void {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(formatRefusalReport(out, 'game', caps, err));
    process.exitCode = 1;
  }
}

/** Format all dossier refusals into a readable stderr block. */
function formatRefusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  const found = collectRefusals(dir, root, caps);
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

/** Gather every dossier rule violation under dir/root (mirrors buildDossier's checks). */
function collectRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const { lstatSync, readdirSync, openSync, readSync, closeSync } = fsMod;
  const { join: j } = pathMod;

  const n = (v: number) => v.toLocaleString('en-US');
  const cap = (k: string) => (caps as Record<string, number | undefined>)[`${root}_${k}`];
  const isDir = (p: string) => { try { return lstatSync(p).isDirectory(); } catch { return false; } };
  const list = (p: string, shown: string) => {
    try { return readdirSync(p, { withFileTypes: true }); }
    catch { return []; }
  };

  const found: string[] = [];
  const treeDir = j(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? 1000;

  if (!isDir(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const dirs: string[] = [];
    const longPaths: string[] = [];
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];

    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of list(rel === '' ? treeDir : j(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(j(treeDir, path));
        if (st.isDirectory()) { dirs.push(path); stack.push(path); }
        else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }

    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (dirs.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (!index) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > 200000) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(200000)})`);
  }

  // screenshots/ validation
  const shotsDir = j(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? 4, 4);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? 262144, 262144);
  if (!isDir(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = list(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = j(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(pngSig) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

// ---- main execution ----
const src = scriptDir();
const out = outputDir();
ensureDir(out);
copyAssets(src, out);
writeDossier(out, dossierCaps());