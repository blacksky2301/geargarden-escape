// Geargarden Escape — hand-in program (Node 22, standard library only).
// Copies game/ plus exactly the screenshots named in shots.json to /output
// (MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with the
// vendored make.fun library. Extra files left in screenshots/ by a web
// upload are ignored, so a stale image can never break the hand-in.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8')) as { name: string }[];
mkdirSync(join(out, 'screenshots'), { recursive: true });
for (const shot of shots) {
  const from = join(here, 'screenshots', shot.name);
  if (!existsSync(from)) {
    console.error('main.ts: shots.json names a missing screenshot: ' + shot.name);
    process.exit(1);
  }
  copyFileSync(from, join(out, 'screenshots', shot.name));
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}
void DOSSIER_MAX_BYTES;
void DOSSIER_MAX_IMAGES;
