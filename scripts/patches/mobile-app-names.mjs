// The mobile SDK runs this before signing, using the same tables as t("app-name").
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function localizedAppNames(appDir) {
  const tables = join(appDir, 'strings');
  const names = Object.fromEntries(readdirSync(tables).filter(file => file.endsWith('.json')).map(file => {
    const name = JSON.parse(readFileSync(join(tables, file), 'utf8'))['app-name'];
    if (typeof name !== 'string' || !name.trim()) throw new Error(`Missing app-name in strings/${file}`);
    return [file.slice(0, -5), name];
  }));
  // Both platforms match Chinese by script. The brand uses the same spelling
  // across Chinese locales unless a separate Hant translation is provided.
  if (names.zh) names['zh-Hant'] ??= names.zh;
  return names;
}

export function writeAndroidAppNames(appDir, resources, variant) {
  const names = localizedAppNames(appDir);
  for (const [locale, name] of Object.entries({ '': names.en, ...names })) {
    const qualifier = locale.includes('-') ? 'b+' + locale.replaceAll('-', '+') : locale;
    const dir = join(resources, locale ? 'values-' + qualifier : 'values');
    mkdirSync(dir, { recursive: true });
    // Android quotes preserve spaces and punctuation, XML entities protect markup.
    const label = variant === 'debug' ? name + ' Debug' : name;
    const text = label.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    writeFileSync(join(dir, 'app_name.xml'), `<resources><string name="app_name" formatted="false">"${text}"</string></resources>\n`);
  }
}
