// Linkvorschau (#317): Beschreibung, Manifest und Icons im head, Manifest mit gueltigen Icons, GitHub Pages kopiert das Manifest.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

// Breite und Hoehe aus dem PNG-Kopf (IHDR steht immer direkt nach der Signatur)
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('hex', 0, 8) !== '89504e470d0a1a0a' || b.toString('ascii', 12, 16) !== 'IHDR') return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

module.exports = [
  {
    name: 'Linkvorschau: Beschreibung, Farbe, Manifest und Icons stehen im head, Titel genau "Holdup"',
    async run(t) {
      const r = await t.page.evaluate(() => {
        const h = document.head, q = s => h.querySelector(s);
        const icons = [...h.querySelectorAll('link[rel="icon"]')].map(l => [l.getAttribute('href'), l.getAttribute('sizes'), l.getAttribute('type')]);
        return {
          title: document.title,
          titleInHead: !!q('title'),
          desc: q('meta[name="description"]') && q('meta[name="description"]').getAttribute('content'),
          theme: q('meta[name="theme-color"]') && q('meta[name="theme-color"]').getAttribute('content'),
          manifest: q('link[rel="manifest"]') && q('link[rel="manifest"]').getAttribute('href'),
          apple: q('link[rel="apple-touch-icon"]') && q('link[rel="apple-touch-icon"]').getAttribute('href'),
          icons,
        };
      });
      t.eq(r.title, 'Holdup', 'Titel');
      t.ok(r.titleInHead, 'title steht im head');
      t.eq(r.desc, 'Top-down-Überfälle im Browser: auskundschaften, zuschlagen, fliehen. Allein oder im Coop.', 'Beschreibung');
      t.eq(r.theme, '#14161b', 'theme-color');
      t.eq(r.manifest, 'manifest.webmanifest', 'Manifest-Link');
      t.eq(r.apple, 'assets/icons/apple-touch-icon.png', 'apple-touch-icon');
      t.eq(r.icons, [['assets/icons/icon-32.png', '32x32', 'image/png'], ['assets/icons/icon-192.png', '192x192', 'image/png']], 'Favicons');
      // Im Quelltext steht der Titel genau so, die neuen Zeilen direkt darunter
      const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      t.ok(/\n<title>Holdup<\/title>\n<meta name="description"/.test(src), 'Beschreibung direkt unter <title>Holdup</title>');
      for (const f of ['assets/icons/icon-32.png', 'assets/icons/icon-192.png', 'assets/icons/apple-touch-icon.png'])
        t.ok(fs.existsSync(path.join(ROOT, f)), f + ' fehlt');
    },
  },
  {
    name: 'Linkvorschau: Manifest ist gueltiges JSON, Icons vorhanden mit passender Groesse',
    async run(t) {
      const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
      t.eq([m.id, m.name, m.short_name, m.lang, m.start_url, m.scope, m.display, m.orientation], ['./', 'Holdup', 'Holdup', 'de', './', './', 'standalone', 'landscape'], 'Grundfelder');
      t.eq([m.background_color, m.theme_color], ['#14161b', '#14161b'], 'Farben');
      t.eq(m.categories, ['games'], 'Kategorie');
      t.ok(typeof m.description === 'string' && m.description.length > 20, 'Beschreibung');
      t.eq(m.icons.map(i => i.purpose + ' ' + i.sizes).sort(), ['any 192x192', 'any 512x512', 'maskable 192x192', 'maskable 512x512'], 'Icon-Satz');
      for (const i of m.icons) {
        const f = path.join(ROOT, i.src);
        t.ok(fs.existsSync(f), i.src + ' fehlt');
        t.eq(i.type, 'image/png', i.src + ' Typ');
        t.eq(pngSize(f), i.sizes.split('x').map(Number), i.src + ' Groesse');
      }
      t.eq(pngSize(path.join(ROOT, 'assets/icons/icon-32.png')), [32, 32], 'icon-32.png');
      t.eq(pngSize(path.join(ROOT, 'assets/icons/apple-touch-icon.png')), [180, 180], 'apple-touch-icon.png');
      // Die Seite liefert das Manifest aus (gleicher Ordner wie index.html)
      const ok = await t.page.evaluate(async () => (await fetch('manifest.webmanifest', { cache: 'no-store' })).ok);
      t.ok(ok, 'manifest.webmanifest nicht abrufbar');
    },
  },
  {
    name: 'Linkvorschau: pages-site.sh kopiert das Manifest nach main, die Vorschauen bleiben unveraendert',
    async run(t) {
      const sh = fs.readFileSync(path.join(ROOT, 'tools', 'pages-site.sh'), 'utf8').split('\n');
      const cp = sh.filter(l => /^cp -r /.test(l));
      t.eq(cp, ['cp -r index.html manifest.webmanifest assets js "$out/"'], 'cp-Zeile');
      const arch = sh.filter(l => /git archive/.test(l) && !/^\s*#/.test(l));
      t.eq(arch.length, 1, 'eine git-archive-Zeile');
      t.ok(!/manifest/.test(arch[0]), 'git archive der Vorschauen ohne Manifest');
    },
  },
];
