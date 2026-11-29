// Parse browser scripts and link their imports without running browser code.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script, SourceTextModule } from 'node:vm';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
for (const page of ['index.html', 'login.html']) {
  const file = path.join(root, page);
  const html = await fs.readFile(file, 'utf8');
  const imports = {};
  const modules = new Map();
  const lazy = [];
  const entries = [];
  function locate(specifier, parent) {
    const mapped = imports[specifier];
    if (!mapped && !/^(\.|\/)/.test(specifier)) throw Error('Missing import map entry for ' + specifier);
    const target = mapped || specifier;
    if (target.startsWith('/')) return path.join(root, target);
    const url = new URL(target, pathToFileURL(mapped ? file : parent));
    return fileURLToPath(url);
  }
  async function load(file) {
    if (!modules.has(file)) modules.set(file, fs.readFile(file, 'utf8').then(source => {
      for (const match of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        lazy.push(locate(match[1], file));
      }
      return new SourceTextModule(source, { identifier: file });
    }));
    return modules.get(file);
  }
  for (const [, attrs, contents] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    const type = attrs.match(/\btype=["']([^"']+)["']/i)?.[1];
    if (type === 'importmap') Object.assign(imports, JSON.parse(contents).imports);
    else if (type === 'module') entries.push(src ? await load(locate(src.startsWith('/') ? src : './' + src, file)) : new SourceTextModule(contents, { identifier: file }));
    else {
      const filename = src ? locate(src.startsWith('/') ? src : './' + src, file) : file;
      new Script(src ? await fs.readFile(filename, 'utf8') : contents, { filename });
    }
  }
  const linker = (spec, parent) => load(locate(spec, parent.identifier));
  for (const entry of entries) if (entry.status === 'unlinked') await entry.link(linker);
  for (const item of lazy) {
    const entry = await load(item);
    if (entry.status === 'unlinked') await entry.link(linker);
  }
  console.log(page + ' scripts verified');
}
