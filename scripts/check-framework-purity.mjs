import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const errors = [];

function walkFiles(dir, filterExt) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, filterExt));
    } else if (!filterExt || filterExt.includes(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

// 1. Check src/framework/ has zero IP-specific hardcoding
const frameworkFiles = walkFiles(path.join(root, 'src', 'framework'), ['.ts', '.js']);
const forbiddenPattern = /\b(gakumasu|shinymasu|imas)\b/i;
for (const file of frameworkFiles) {
  const content = fs.readFileSync(file, 'utf8');
  if (forbiddenPattern.test(content)) {
    errors.push(`IP-specific term found in framework core: ${path.relative(root, file)}`);
  }
}

// 2. Check docs/ filenames are unique and all [[wikilinks]] resolve cleanly
const docsDir = path.join(root, 'docs');
const docFiles = walkFiles(docsDir, ['.md']);
const seenNames = new Map();
for (const file of docFiles) {
  const base = path.basename(file, '.md');
  if (seenNames.has(base)) {
    errors.push(`Duplicate doc basename "${base}": ${path.relative(root, seenNames.get(base))} and ${path.relative(root, file)}`);
  } else {
    seenNames.set(base, file);
  }
}
for (const file of docFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const matches = content.matchAll(/\[\[([^\]]+)\]\]/g);
  for (const m of matches) {
    const target = m[1];
    if (/[\\/]|\.md$/i.test(target) || !seenNames.has(target)) {
      errors.push(`Invalid wikilink [[${target}]] in ${path.relative(root, file)}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Purity check failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Purity check passed: ${frameworkFiles.length} framework files clean, ${docFiles.length} docs verified.`);
