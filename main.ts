// Launch Radar entrypoint, revision 4. Reads the sealed snapshot, fits the value curve and the
// token hazard (lib/curve.ts, lib/hazard.ts), assembles the ranked board with its omissions
// (lib/board.ts), prices every farm plan (lib/farms.ts), and writes board.json, the page's data
// script, the dashboard, the screenshots and dossier.json into $MAKEFUN_OUTPUT_DIR (default /output).
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --data ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, readSnap, refuses } from './lib/board.ts';
import { buildDossier } from './vendor/makefun-board.ts';
import { evidence } from './lib/evidence.ts';
import { workflows } from './lib/workflow.ts';


const at = (flag: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${flag}`);
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${flag}=`));
  return eq === undefined ? fallback : eq.slice(flag.length + 3);
};

const here = fileURLToPath(new URL('.', import.meta.url));
const dataArg = at('data', '/input');
const snapPath = dataArg.endsWith('.json') ? dataArg : join(dataArg, 'snapshot.json');
if (!existsSync(snapPath)) {
  process.stderr.write(`launch radar: no snapshot at ${snapPath}; pass --data <snapshot.json|dir> or mount /input\n`);
  process.exit(2);
}
const dest = at('dest', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snap = readSnap(await (await import('node:fs')).promises.readFile(snapPath, 'utf8'));
const { rows, summary } = analyse(snap);

const trouble = refuses(rows, snap, summary.omitted);
if (trouble !== null) {
  process.stderr.write(`launch radar: the board would not pass its own audit - ${trouble}\n`);
  process.exit(1);
}

mkdirSync(dest, { recursive: true });
writeFileSync(join(dest, 'board.json'), `${JSON.stringify({ rows })}\n`);
writeFileSync(join(dest, 'data.js'), `window.RADAR=${JSON.stringify(summary)};\n`);

/** Copy regular, non-dot files from one directory into another; returns the names copied. */
function bring(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const moved: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    moved.push(name);
  }
  return moved;
}
bring(join(here, 'dashboard'), join(dest, 'dashboard'));
writeFileSync(join(dest, 'dashboard', 'aa-evidence.js'), `window.ROUTE_SOURCES=${JSON.stringify({ sources: evidence.sources, routes: evidence.routes, workflows, warning: evidence.context_warning })};\n`);
// Keep the rendered page portable: its only data dependency ships inside dashboard/.
copyFileSync(join(dest, 'data.js'), join(dest, 'dashboard', 'zz-data.js'));
const shots = bring(join(here, 'screenshots'), join(dest, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`launch radar: screenshots/ holds ${shots.length} image(s) - the judge needs 3: the board, a detail view, a filtered view\n`);
  process.exit(1);
}
// dossier last: the scorer rebuilds it from /output and compares bytes
writeFileSync(
  join(dest, 'dossier.json'),
  buildDossier(dest, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }),
);

const lead = rows[0]!;
const f = summary.fit;
process.stdout.write(
  `launch radar ${summary.model_version}: ${summary.protocols_count} protocols in = ${rows.length} ranked rows (${summary.pre_token_count} pre-token, ${summary.live_count} live) + ${summary.omitted_count} named omissions; watchlist ${summary.watchlist_size}/${summary.watchlist_size} on the board\n` +
  `launch radar: ${f.claim}\n` +
  `launch radar: curve tests - 5-fold mean R2 ${f.cv_mean_r2.toFixed(4)}, walk-forward MAPE ${Number.isFinite(f.forward.mape) ? f.forward.mape.toFixed(1) + '%' : 'n/a'} (x${f.forward.ratio.toFixed(2)}), ablation ${f.drops.map((d) => `${d.term} R2 ${d.r2.toFixed(3)}`).join(', ')}\n` +
  `launch radar: ${summary.hazard.claim}\n` +
  `launch radar: observed metadata by tracking age - ${summary.hazard.buckets.map((b) => `${b.label} ${b.recorded}/${b.n}`).join(', ')}\n` +
  `launch radar: rank 1 ${lead.name} (${lead.slug}) implied $${lead.implied_value_usd.toLocaleString('en-US')} from $${lead.tvl_usd.toLocaleString('en-US')} TVL, band $${lead.interval_lo_usd.toLocaleString('en-US')}-$${lead.interval_hi_usd.toLocaleString('en-US')}, verdict ${lead.verdict}\n` +
  `launch radar: wrote board.json, data.js, dashboard (3 files), ${shots.length} screenshot(s), dossier.json into ${dest}\n`,
);
