import { build } from 'esbuild';
import fs from 'node:fs';
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
await build({
  entryPoints: ['src/server/main.ts'], outfile: 'dist/eldaheeh.mjs', bundle: true, platform: 'node', target: 'node24', format: 'esm',
  minifySyntax: true, legalComments: 'linked', define: { __VERSION__: JSON.stringify(version) },
  banner: { js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);" },
});
fs.copyFileSync('data/catalog.json', 'dist/catalog.json');
