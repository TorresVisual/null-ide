// Applies VSCodium's patches/*.json actions to a VS Code source tree, like apply_actions in
// VSCodium's utils.sh. VSCodium deletes files this way, and its *.patch files assume they are gone.
// Run before the patches, in the order prepare_vscode.sh uses.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function applyActions(patchesDir, tree) {
  for (const file of fs.readdirSync(patchesDir).filter(name => name.endsWith('.json')).sort()) {
    for (const { action, paths } of JSON.parse(fs.readFileSync(path.join(patchesDir, file), 'utf8'))) {
      // Stricter than utils.sh, which ignores unknown actions: a silently skipped one breaks the compile later.
      if (action !== 'remove') throw new Error(`${file}: unknown action '${action}'`);
      for (const entry of paths) {
        const target = path.resolve(tree, entry);
        const inside = path.relative(tree, target);
        if (!inside || inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) {
          throw new Error(`${file}: '${entry}' is outside the source tree`);
        }
        fs.rmSync(target, { recursive: true });
      }
      console.log(`${file}: removed ${paths.length} paths`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [patchesDir, tree] = process.argv.slice(2);
  if (!patchesDir || !tree) { console.error('usage: apply-vscodium-actions.mjs <vscodium patches dir> <vscode-src>'); process.exit(2); }
  applyActions(patchesDir, tree);
}
