// BRINEBREAK entry program: copy game/ and screenshots/ to the output
// directory and write /output/dossier.json with buildDossier.
// Node standard library only; deterministic: the same input writes the same bytes.
// Source paths resolve against this file's own directory, not the cwd,
// so the grader can invoke main.ts from any working directory.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const baseDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
cpSync(join(baseDir, 'game'), `${outDir}/game`, { recursive: true });
cpSync(join(baseDir, 'screenshots'), `${outDir}/screenshots`, { recursive: true });
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(`${outDir}/dossier.json`, dossier);
console.log(`BRINEBREAK dossier written: ${dossier.length} bytes to ${outDir}/dossier.json`);
