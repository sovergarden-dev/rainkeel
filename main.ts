import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const expected = ['01-drop.jpg', '02-scoop.jpg', '03-landing.jpg'];
const caps = { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, game_max_files: 993, game_max_bytes: 50331648, game_path_max_bytes: 1000 };

function verifyPhotos(dir: string) {
  const names = readdirSync(dir).sort();
  if (names.join('|') !== expected.join('|')) throw Error('Expected drop, scoop and landing photographs');
  for (const name of names) {
    const path = join(dir, name);
    const info = lstatSync(path);
    if (!info.isFile() || info.size > caps.screenshots.max_bytes) throw Error('Invalid photo size or type: ' + name);
    const bytes = readFileSync(path);
    if (bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) throw Error('Incomplete JPEG: ' + name);
    let offset = 2, matched = false;
    while (offset + 8 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1], length = bytes.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        matched = bytes.readUInt16BE(offset + 5) === 800 && bytes.readUInt16BE(offset + 7) === 1280;
        break;
      }
      if (length < 2 || marker === 0xda) break;
      offset += length + 2;
    }
    if (!matched) throw Error('Expected a 1280 by 800 JPEG: ' + name);
  }
}

verifyPhotos(join(root, 'screenshots'));
if (existsSync(out) && readdirSync(out).length) throw Error('Choose an empty output directory: ' + out);
mkdirSync(out, { recursive: true });
for (const name of ['game', 'screenshots']) cpSync(join(root, name), join(out, name), { recursive: true });
const dossier = buildDossier(out, caps);
if (dossier.length > 1572864) throw Error('Dossier exceeds the flight competition limit');
writeFileSync(join(out, 'dossier.json'), dossier);
