import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const command = args[0] || 'audit';

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function scanImages(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...scanImages(full));
    } else if (/\.(png|jpe?g|webp|gif)$/i.test(entry.name)) {
      const stat = fs.statSync(full);
      files.push({
        path: path.relative(root, full),
        ext: path.extname(entry.name).toLowerCase(),
        size: stat.size
      });
    }
  }
  return files;
}

if (command === 'audit') {
  const publicDir = path.join(root, 'public');
  const images = scanImages(publicDir);
  const totalBytes = images.reduce((sum, f) => sum + f.size, 0);
  const largePngs = images
    .filter((f) => f.ext === '.png' && f.size > 1024 * 1024)
    .sort((a, b) => b.size - a.size);

  console.log(`Public image assets: ${images.length} files, total ${formatMB(totalBytes)}`);
  console.log(`Large PNG files (> 1 MB): ${largePngs.length}`);
  if (largePngs.length > 0) {
    const largeBytes = largePngs.reduce((sum, f) => sum + f.size, 0);
    console.log(`Estimated size after WebP (~75% reduction on large PNGs): ${formatMB(totalBytes - largeBytes * 0.75)}`);
    console.log('Top 5 largest assets:');
    for (const item of largePngs.slice(0, 5)) {
      console.log(`  - ${item.path} (${formatMB(item.size)})`);
    }
  }
} else if (command === 'scaffold') {
  const packId = args[1];
  if (!packId || !/^[a-zA-Z0-9_-]{1,64}$/.test(packId)) {
    console.error('Usage: node scripts/pack-cli.mjs scaffold <pack-id> [output-dir]');
    console.error('pack-id must match /^[a-zA-Z0-9_-]{1,64}$/');
    process.exit(1);
  }
  const outDir = path.resolve(root, args[2] || path.join('.output', 'pack-scaffolds', packId));
  fs.mkdirSync(path.join(outDir, 'assets', 'avatars'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'assets', 'wallpapers'), { recursive: true });

  const manifest = {
    schemaVersion: 1,
    id: packId,
    source: 'local',
    name: `${packId} Theme Pack`,
    shortName: packId,
    version: '1.0.0',
    author: 'Your Name',
    description: 'Custom resource pack for the browser newtab framework.',
    assets: {
      logo: { type: 'archive', path: 'assets/logo.webp' },
      title: { type: 'archive', path: 'assets/title.webp' }
    },
    defaultThemeId: 'theme-1',
    themes: [
      {
        id: 'theme-1',
        displayName: 'Default Theme',
        color: '#4B7BEC',
        group: 'Default',
        avatar: { type: 'archive', path: 'assets/avatars/theme-1.webp' },
        wallpaper: { type: 'archive', path: 'assets/wallpapers/theme-1.webp' },
        link: 'https://example.com'
      }
    ],
    capabilities: {
      feeds: { enabled: false },
      events: { enabled: false },
      effects: { defaultEffect: 'none' }
    }
  };

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Scaffold created at: ${outDir}`);
  console.log('Add your images under assets/ and zip the folder contents (manifest.json + assets/) to import in Pack Studio.');
} else {
  console.error(`Unknown command: ${command}. Supported commands: audit, scaffold`);
  process.exit(1);
}
