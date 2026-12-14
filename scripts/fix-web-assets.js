/**
 * After `expo export --platform web`: Expo puts package assets (the Inter fonts) under dist/assets/node_modules,
 * and hosts such as Vercel do not serve folders named node_modules. Move them to dist/assets/pkg and update the links.
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'pkg');
if (!fs.existsSync(from)) process.exit(0);
try {
  fs.renameSync(from, to);
} catch {
  // Windows can briefly lock a folder; copying then deleting does the same job.
  fs.cpSync(from, to, { recursive: true });
  fs.rmSync(from, { recursive: true, force: true });
}

let changed = 0;
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return walk(p);
  if (!/\.(js|html|json|css|map)$/.test(e.name)) return;
  const text = fs.readFileSync(p, 'utf8');
  if (!text.includes('/assets/node_modules/')) return;
  fs.writeFileSync(p, text.split('/assets/node_modules/').join('/assets/pkg/'));
  changed += 1;
});
walk(dist);
console.log(`Moved package assets to assets/pkg and updated ${changed} file(s).`);
