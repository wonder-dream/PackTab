import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const root = process.cwd();
const args = process.argv.slice(2);
const command = args[0] || 'audit';

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function collectFiles(dir, rootDir = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full, rootDir));
    } else {
      files.push({ full, rel: path.relative(rootDir, full).split(path.sep).join('/') });
    }
  }
  return files;
}

const PACK_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const HEX_COLOR_PATTERN = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function collectAssetRefs(manifest) {
  const refs = [];
  const push = (ref, label) => {
    if (ref) refs.push({ ref, label });
  };
  push(manifest?.assets?.logo, 'assets.logo');
  push(manifest?.assets?.title, 'assets.title');
  (manifest?.themes || []).forEach((theme, index) => {
    push(theme?.avatar, `themes[${index}].avatar`);
    push(theme?.wallpaper, `themes[${index}].wallpaper`);
  });
  (manifest?.capabilities?.customTools || []).forEach((tool, index) => {
    push(tool?.icon, `capabilities.customTools[${index}].icon`);
  });
  return refs;
}

function validatePack(manifest, entries) {
  const errors = [];
  const warnings = [];

  if (manifest?.schemaVersion !== 1) errors.push('schemaVersion: must be 1');
  if (typeof manifest?.id !== 'string' || !PACK_ID_PATTERN.test(manifest.id)) {
    errors.push('id: must match /^[a-zA-Z0-9_-]{1,64}$/');
  }
  for (const field of ['name', 'shortName', 'version']) {
    if (typeof manifest?.[field] !== 'string' || manifest[field].trim().length === 0) {
      errors.push(`${field}: must be a non-empty string`);
    }
  }

  const themes = Array.isArray(manifest?.themes) ? manifest.themes : [];
  if (themes.length === 0) errors.push('themes: must be a non-empty array');
  const themeIds = new Set();
  themes.forEach((theme, index) => {
    if (!theme || typeof theme !== 'object') {
      errors.push(`themes[${index}]: must be an object`);
      return;
    }
    if (typeof theme.id !== 'string' || !PACK_ID_PATTERN.test(theme.id)) {
      errors.push(`themes[${index}].id: must match /^[a-zA-Z0-9_-]{1,64}$/`);
    } else if (themeIds.has(theme.id)) {
      errors.push(`themes[${index}].id: duplicate id "${theme.id}"`);
    } else {
      themeIds.add(theme.id);
    }
    if (typeof theme.displayName !== 'string' || theme.displayName.trim().length === 0) {
      errors.push(`themes[${index}].displayName: must be a non-empty string`);
    }
    if (typeof theme.color !== 'string' || !HEX_COLOR_PATTERN.test(theme.color.trim())) {
      errors.push(`themes[${index}].color: must be a 3 or 6 digit hex color`);
    }
  });

  if (typeof manifest?.defaultThemeId !== 'string' || !themeIds.has(manifest.defaultThemeId)) {
    errors.push('defaultThemeId: must reference an existing theme');
  }

  for (const { ref, label } of collectAssetRefs(manifest)) {
    if (!ref || typeof ref !== 'object') {
      errors.push(`${label}: is missing`);
      continue;
    }
    if (ref.type === 'url') continue;
    if (ref.type === 'idb') {
      warnings.push(`${label}: idb reference must be exported before publishing`);
      continue;
    }
    if (ref.type !== 'archive' && ref.type !== 'builtin') {
      errors.push(`${label}.type: must be archive, builtin, url or idb`);
      continue;
    }
    const assetPath = String(ref.path || '').replace(/^\/+/, '');
    if (!assetPath || assetPath.includes('..') || assetPath.includes('\\') || path.isAbsolute(assetPath)) {
      errors.push(`${label}.path: must be a safe relative path`);
      continue;
    }
    if (!entries[assetPath]) errors.push(`${label}: ${assetPath} not found in pack`);
  }

  return { errors, warnings };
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
} else if (command === 'build') {
  const packDir = args[1];
  if (!packDir) {
    console.error('Usage: node scripts/pack-cli.mjs build <pack-dir> [output.zip]');
    process.exit(1);
  }
  const absDir = path.resolve(root, packDir);
  const manifestPath = path.join(absDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(`manifest.json not found in ${absDir}`);
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    console.error(`Invalid manifest.json: ${error.message}`);
    process.exit(1);
  }
  const packId = manifest?.id;
  if (typeof packId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(packId)) {
    console.error('manifest.json: id must match /^[a-zA-Z0-9_-]{1,64}$/');
    process.exit(1);
  }

  const entries = { 'manifest.json': new Uint8Array(fs.readFileSync(manifestPath)) };
  const assetsDir = path.join(absDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const file of collectFiles(assetsDir, absDir)) {
      entries[file.rel] = new Uint8Array(fs.readFileSync(file.full));
    }
  }

  const { errors, warnings } = validatePack(manifest, entries);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  if (errors.length > 0) {
    console.error('Validation failed:');
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  const archive = zipSync(entries, { level: 6 });
  const outFile = path.resolve(root, args[2] || path.join('.output', 'packs', `${packId}.zip`));
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, archive);
  console.log(`Validation passed: ${manifest.name} (${packId}) v${manifest.version}`);
  console.log(`  themes: ${manifest.themes.length}, files: ${Object.keys(entries).length}`);
  console.log(`Pack built: ${outFile}`);
  console.log(`Final size: ${formatMB(archive.length)} (${archive.length} bytes)`);
} else {
  console.error(`Unknown command: ${command}. Supported commands: audit, scaffold, build`);
  process.exit(1);
}
