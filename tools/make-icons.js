#!/usr/bin/env node
// Icons fuer Linkvorschau und Startbildschirm (Ticket #317).
// Zeichnet die Motive vektoriell per Canvas 2D in einem Chromium ohne Fenster
// und speichert PNGs. Alle Groessen kommen aus derselben Zeichnung im
// Einheitsquadrat (0..1), skaliert auf die Zielgroesse.
//
// Aufruf:
//   node tools/make-icons.js --motiv A|B|C|D|D2 [--out assets/icons] [--preview datei.png]
//   node tools/make-icons.js --motiv A,B,C --overview datei.png
//
// --out      schreibt icon-192.png, icon-512.png, icon-maskable-192.png,
//            icon-maskable-512.png, apple-touch-icon.png, icon-32.png (nur ein
//            Motiv; icon-32 nimmt die Kleinvariante, falls es eine gibt, bei D: Dk)
// --preview  Vorschau eines Motivs: 512, maskable mit Kreisbeschnitt,
//            64/32/16 px in Originalgroesse und 4-fach, dunkel und hell
// --overview Uebersicht mehrerer Motive (je 512 und 32 px darunter)
//
// Braucht playwright-core aus tests/node_modules und ein lokales Chromium
// (HOLDUP_CHROME, sonst /opt/pw-browsers/chromium).
'use strict';
const fs = require('fs');
const path = require('path');

function loadPW() {
  const tries = [
    path.join(__dirname, '../tests/node_modules/playwright-core'),
    '/home/user/holdup/tests/node_modules/playwright-core',
    'playwright-core',
  ];
  for (const t of tries) { try { return require(t); } catch (e) { /* weiter */ } }
  throw new Error('playwright-core nicht gefunden (cd tests && npm install)');
}

function args() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith('--')) {
      const k = a[i].slice(2), v = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
      o[k] = v;
    }
  }
  return o;
}

// ---------------------------------------------------------------- Seite
// Alles ab hier laeuft im Browser (page.evaluate), deshalb ohne Abhaengigkeiten.
function pageMain(job) {
  const COL = { bg: '#14161b', amber: '#ffb000', light: '#dde1e7', muted: '#8d95a1', paper: '#f2f3f5' };

  // ---- Bausteine im Einheitsquadrat
  // Kopf mit Sturmhaube: Kuppel, gerade Wangen, Halsschlauch (die Haube
  // reicht bis zum Kragen), darunter die Schultern der Jacke. Die Schultern
  // laufen unten ueber 1 hinaus und werden vom Icon-Rand beschnitten.
  // wide: Haube faellt unten breit auf den Kragen (kein eingezogener Hals)
  function headPath(wide) {
    const p = new Path2D();
    p.moveTo(0.5, 0.04);
    p.bezierCurveTo(0.71, 0.04, 0.80, 0.19, 0.80, 0.38);
    if (wide) {
      p.bezierCurveTo(0.80, 0.56, 0.77, 0.66, 0.74, 0.72);
      p.bezierCurveTo(0.73, 0.76, 0.73, 0.82, 0.745, 0.86);
      p.lineTo(0.255, 0.86);
      p.bezierCurveTo(0.27, 0.82, 0.27, 0.76, 0.26, 0.72);
      p.bezierCurveTo(0.23, 0.66, 0.20, 0.56, 0.20, 0.38);
    } else {
      p.bezierCurveTo(0.80, 0.55, 0.76, 0.64, 0.70, 0.70);
      p.bezierCurveTo(0.67, 0.74, 0.67, 0.80, 0.67, 0.86);
      p.lineTo(0.33, 0.86);
      p.bezierCurveTo(0.33, 0.80, 0.33, 0.74, 0.30, 0.70);
      p.bezierCurveTo(0.24, 0.64, 0.20, 0.55, 0.20, 0.38);
    }
    p.bezierCurveTo(0.20, 0.19, 0.29, 0.04, 0.5, 0.04);
    p.closePath();
    return p;
  }
  function shoulderPath() {
    const p = new Path2D();
    p.moveTo(-0.8, 2.2);
    p.lineTo(-0.8, 1.2);
    p.bezierCurveTo(-0.7, 1.2, -0.5, 1.1, -0.3, 1.0);
    p.bezierCurveTo(-0.1, 0.90, 0.12, 0.85, 0.32, 0.83);
    p.lineTo(0.68, 0.83);
    p.bezierCurveTo(0.88, 0.85, 1.1, 0.90, 1.3, 1.0);
    p.bezierCurveTo(1.5, 1.1, 1.7, 1.2, 1.8, 1.2);
    p.lineTo(1.8, 2.2);
    p.closePath();
    return p;
  }
  function eyeHole(s) { return rrect(s < 0 ? 0.275 : 0.525, 0.30, 0.20, 0.135, 0.06); }
  function rrect(x, y, w, h, r) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    return p;
  }

  function drawHead(c, o) {
    o = o || {};
    c.fillStyle = o.jacket || COL.muted;
    c.fill(shoulderPath());
    // Kragen: dunkle Fuge zwischen Haube und Jacke
    c.save();
    c.strokeStyle = COL.bg; c.lineWidth = 0.06; c.lineJoin = 'round';
    if (o.jacketLine) {
      // Kontur der Jacke (trennt sie vom Sack dahinter)
      c.stroke(shoulderPath());
      c.fillStyle = o.jacket || COL.muted; c.fill(shoulderPath());
    }
    c.stroke(headPath(o.wide));
    c.restore();
    c.fillStyle = COL.amber;
    c.fill(headPath(o.wide));
    // Augenschlitze, darin helle Augen mit dunklem Kern
    c.fillStyle = COL.bg;
    c.fill(eyeHole(-1)); c.fill(eyeHole(1));
    for (const s of [-1, 1]) {
      const cx = 0.5 + s * 0.12;
      c.fillStyle = COL.light;
      c.beginPath(); c.ellipse(cx, 0.3675, 0.074, 0.046, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = COL.bg;
      c.beginPath(); c.arc(cx - s * 0.014, 0.3675, 0.034, 0, Math.PI * 2); c.fill();
    }
    // Brauen: die Haube schneidet die Schlitze innen oben schraeg an (grimmig)
    c.fillStyle = COL.amber;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(0.5, 0.29);
      c.lineTo(0.5 + s * 0.24, 0.29);
      c.lineTo(0.5 + s * 0.24, 0.30);
      c.lineTo(0.5 + s * 0.03, 0.355);
      c.lineTo(0.5, 0.355);
      c.closePath(); c.fill();
    }
    if (!o.noMouth) {
      c.fillStyle = COL.bg;
      c.fill(rrect(0.415, 0.545, 0.17, 0.07, 0.035));
    }
  }

  // Geldsack. Inhalt fuellt etwa 0.06..0.98.
  function bagBody() {
    const p = new Path2D();
    p.moveTo(0.41, 0.36);
    p.bezierCurveTo(0.17, 0.44, 0.05, 0.62, 0.08, 0.79);
    p.bezierCurveTo(0.11, 0.94, 0.28, 0.98, 0.5, 0.98);
    p.bezierCurveTo(0.72, 0.98, 0.89, 0.94, 0.92, 0.79);
    p.bezierCurveTo(0.95, 0.62, 0.83, 0.44, 0.59, 0.36);
    p.closePath();
    return p;
  }
  function bagTop() {
    const p = new Path2D();
    p.moveTo(0.42, 0.30);
    p.bezierCurveTo(0.34, 0.24, 0.24, 0.14, 0.27, 0.08);
    p.bezierCurveTo(0.31, 0.03, 0.39, 0.08, 0.44, 0.12);
    p.bezierCurveTo(0.46, 0.05, 0.54, 0.05, 0.56, 0.12);
    p.bezierCurveTo(0.61, 0.08, 0.69, 0.03, 0.73, 0.08);
    p.bezierCurveTo(0.76, 0.14, 0.66, 0.24, 0.58, 0.30);
    p.closePath();
    return p;
  }
  function bagTie() { return rrect(0.355, 0.285, 0.29, 0.085, 0.04); }
  function dollar(c, cx, cy, sz, lw) {
    // S aus zwei Kreisboegen (keine Spitzen an engen Kurven), senkrechter
    // Strich; sz = halbe Hoehe des S ohne Strichbreite
    const r = 0.5;
    c.save();
    c.translate(cx, cy); c.scale(sz, sz);
    c.lineWidth = lw / sz; c.lineCap = 'butt'; c.lineJoin = 'round';
    c.save(); c.scale(1.12, 1);
    c.beginPath();
    c.arc(0, -r, r, -0.15 * Math.PI, 0.5 * Math.PI, true);
    c.arc(0, r, r, -0.5 * Math.PI, 0.85 * Math.PI, false);
    c.stroke();
    c.restore();
    c.lineWidth = lw * 0.78 / sz;
    c.beginPath();
    c.moveTo(0, -1.3); c.lineTo(0, 1.3);
    c.stroke();
    c.restore();
  }
  function drawBag(c, o) {
    o = o || {};
    if (o.outline) {
      c.save();
      c.strokeStyle = COL.bg; c.lineWidth = o.outline; c.lineJoin = 'round';
      c.stroke(bagBody()); c.stroke(bagTop()); c.stroke(bagTie());
      c.restore();
    }
    c.fillStyle = COL.amber;
    c.fill(bagTop());
    c.fill(bagBody());
    // Fugen ober- und unterhalb des Bandes
    c.save();
    c.strokeStyle = COL.bg; c.lineWidth = o.gap || 0.035;
    c.stroke(bagTie());
    c.restore();
    c.fillStyle = COL.amber;
    c.fill(bagTie());
    c.strokeStyle = COL.bg;
    dollar(c, 0.5, 0.70, o.dsz || 0.165, o.dlw || 0.062);
  }


  // Pistole in Seitenansicht, eigene Koordinaten: Lauf zeigt nach +x,
  // Laenge 1. Hell mit dunkler Kontur, Handschuh dunkel mit grauer Kante.
  function gunPath() {
    const p = new Path2D();
    // Schlitten
    p.roundRect(0, -0.24, 1.0, 0.24, 0.04);
    // Griff, nach hinten geneigt
    p.moveTo(0.06, -0.02); p.lineTo(0.36, -0.02);
    p.lineTo(0.28, 0.50); p.quadraticCurveTo(0.27, 0.56, 0.20, 0.56);
    p.lineTo(0.02, 0.56); p.quadraticCurveTo(-0.04, 0.56, -0.03, 0.50);
    p.closePath();
    // Rahmen unter dem Schlitten vor dem Abzug
    p.rect(0.30, -0.04, 0.58, 0.10);
    return p;
  }
  function guardPath() {
    const p = new Path2D();
    p.moveTo(0.34, 0.04);
    p.lineTo(0.34, 0.20); p.quadraticCurveTo(0.34, 0.26, 0.42, 0.26);
    p.lineTo(0.52, 0.26); p.quadraticCurveTo(0.58, 0.26, 0.58, 0.18);
    p.lineTo(0.58, 0.04);
    return p;
  }
  function glovePath() {
    const p = new Path2D();
    // Faust um den Griff, Zeigefinger am Abzugsbuegel
    p.roundRect(-0.07, 0.10, 0.40, 0.34, 0.12);
    p.roundRect(0.24, 0.10, 0.26, 0.11, 0.055);
    return p;
  }
  // Hand um den Griff (fuer D2), eigene Koordinaten wie gunPath: Aermel
  // von hinten unten, Faust um den Griff, drei Finger vorn quer um den
  // Griff, Zeigefinger lang im Abzugsbuegel.
  function handParts() {
    const sleeve = new Path2D();
    sleeve.moveTo(0.02, 0.22); sleeve.lineTo(0.30, 0.42);
    sleeve.lineTo(-0.10, 1.10); sleeve.lineTo(-0.50, 0.90);
    sleeve.closePath();
    const palm = new Path2D();
    palm.roundRect(-0.06, 0.12, 0.36, 0.38, 0.12);
    const fingers = [0, 1, 2].map(i => {
      const p = new Path2D();
      p.roundRect(0.10 - i * 0.02, 0.215 + i * 0.10, 0.30, 0.10, 0.05);
      return p;
    });
    const index = new Path2D();
    index.roundRect(0.24, 0.10, 0.34, 0.095, 0.0475);
    return { sleeve, palm, fingers, index };
  }
  function drawHand(c, k, o) {
    const h = handParts(), glove = o.glove || '#2b303a';
    c.lineJoin = 'round';
    c.strokeStyle = COL.bg; c.lineWidth = (o.ol || 0.035) * k * 2;
    for (const p of [h.palm, h.index, ...h.fingers]) c.stroke(p);
    c.fillStyle = glove;
    c.fill(h.palm);
    // Finger von unten nach oben, jeder mit feiner Fuge
    c.lineWidth = (o.fg || 0.012) * k * 2;
    for (const p of [...h.fingers].reverse().concat([h.index])) {
      c.strokeStyle = COL.bg; c.stroke(p); c.fillStyle = glove; c.fill(p);
    }
  }
  function drawSleeve(c, k, o) {
    const h = handParts();
    c.lineJoin = 'round';
    c.strokeStyle = COL.bg; c.lineWidth = (o.ol || 0.035) * k * 2;
    c.stroke(h.sleeve);
    c.fillStyle = o.jacket || COL.muted; c.fill(h.sleeve);
  }
  function drawGun(c, x, y, len, ang, flip, o) {
    o = o || {};
    c.save();
    c.translate(x, y); c.rotate(ang); c.scale(len * (flip ? -1 : 1), len);
    const k = 1 / len;
    c.lineJoin = 'round';
    if (o.hand) drawSleeve(c, k, o);
    // dunkle Kontur um alles
    c.strokeStyle = COL.bg; c.lineWidth = (o.ol || 0.035) * k * 2;
    c.stroke(gunPath()); c.stroke(guardPath()); if (!o.hand) c.stroke(glovePath());
    c.fillStyle = COL.light; c.fill(gunPath());
    c.strokeStyle = COL.light; c.lineWidth = 0.07; c.stroke(guardPath());
    if (!o.simple) {
      // Fuge zwischen Schlitten und Rahmen, Muendung
      c.fillStyle = COL.muted;
      c.fillRect(0.30, -0.035, 0.62, 0.025);
      c.fillStyle = COL.bg;
      c.fillRect(0.94, -0.17, 0.06, 0.10);
    }
    if (o.hand) drawHand(c, k, o);
    else {
      c.strokeStyle = COL.bg; c.lineWidth = (o.gl || 0.012) * k * 2;
      c.stroke(glovePath());
      c.fillStyle = o.glove || '#2b303a';
      c.fill(glovePath());
    }
    c.restore();
  }

  const MOTIV = {
    A(c) { drawHead(c); },
    B(c) { drawBag(c); },
    C(c) {
      // Kopf links hinten, Sack rechts vorn
      c.save();
      c.translate(-0.04, 0.0); c.scale(0.80, 0.80);
      drawHead(c);
      c.restore();
      c.save();
      c.translate(0.38, 0.37); c.scale(0.62, 0.62);
      drawBag(c, { outline: 0.11, gap: 0.05, dsz: 0.19, dlw: 0.085 });
      c.restore();
    },
    D(c) {
      // Geldsack hinter der rechten Schulter, dann Figur, dann Pistole
      c.save();
      c.translate(0.67, 0.25); c.scale(0.40, 0.40); c.rotate(0.12);
      drawBag(c, { outline: 0.13, gap: 0.06, dsz: 0.20, dlw: 0.09 });
      c.restore();
      c.save();
      c.translate(0.09, 0.01); c.scale(0.72, 0.72);
      drawHead(c, { wide: true, jacketLine: true });
      c.restore();
      drawGun(c, 0.67, 0.86, 0.33, 0.36, true);
    },
    // Kleinvariante fuer 32 und 16 px: nur Kopf und Pistole
    Dk(c) {
      c.save();
      c.translate(0.08, 0.0); c.scale(0.84, 0.84);
      drawHead(c, { wide: true, jacketLine: true });
      c.restore();
      drawGun(c, 0.74, 0.86, 0.42, 0.36, true, { simple: true, ol: 0.045 });
    },
    // D2 (Tills Wahl): grosse Pistole mit sichtbarer Hand, Kopf links,
    // Sack rechts oben hinter der Schulter
    D2(c) {
      c.save();
      c.translate(0.64, 0.12); c.scale(0.38, 0.38); c.rotate(0.12);
      drawBag(c, { outline: 0.13, gap: 0.06, dsz: 0.20, dlw: 0.09 });
      c.restore();
      c.save();
      c.translate(0.07, -0.04); c.scale(0.64, 0.64);
      drawHead(c, { wide: true, jacketLine: true });
      c.restore();
      drawGun(c, 0.83, 0.84, 0.50, 0.38, true, { hand: true, ol: 0.028 });
    },
    D2k(c) {
      c.save();
      c.translate(0.04, -0.02); c.scale(0.74, 0.74);
      drawHead(c, { wide: true, jacketLine: true });
      c.restore();
      drawGun(c, 0.86, 0.84, 0.56, 0.38, true, { hand: true, simple: true, ol: 0.04, fg: 0.018 });
    },
  };

  // ---- Icon-Varianten
  function mk(n) { const cv = document.createElement('canvas'); cv.width = cv.height = n; return cv; }
  function icon(m, n, kind) {
    const cv = mk(n), c = cv.getContext('2d');
    c.scale(n, n);
    let inner;
    if (kind === 'any') {
      const tile = rrect(0, 0, 1, 1, 0.22);
      c.fillStyle = COL.bg; c.fill(tile); c.clip(tile);
      inner = 0.86;
    } else {
      c.fillStyle = COL.bg; c.fillRect(0, 0, 1, 1);
      c.beginPath(); c.rect(0, 0, 1, 1); c.clip();
      inner = kind === 'maskable' ? 0.80 * 0.86 : 0.90 * 0.86;
    }
    c.translate((1 - inner) / 2, (1 - inner) / 2); c.scale(inner, inner);
    MOTIV[m](c);
    return cv;
  }
  // Verkleinern wie ein Browser: in Halbschritten mit hoher Glaettung
  function shrink(src, n) {
    let cur = src;
    while (cur.width / 2 >= n) {
      const nx = mk(cur.width / 2), c = nx.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(cur, 0, 0, nx.width, nx.height); cur = nx;
    }
    if (cur.width !== n) {
      const nx = mk(n), c = nx.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(cur, 0, 0, n, n); cur = nx;
    }
    return cur;
  }
  function blitPix(c, src, x, y, f) {
    c.imageSmoothingEnabled = false;
    c.drawImage(src, x, y, src.width * f, src.height * f);
    c.imageSmoothingEnabled = true;
  }
  function label(c, t, x, y, col, sz, align) {
    c.fillStyle = col; c.font = (sz || 15) + 'px ui-monospace, Menlo, Consolas, monospace';
    c.textAlign = align || 'left'; c.textBaseline = 'alphabetic';
    c.fillText(t, x, y);
  }
  function maskedPreview(m) {
    const src = icon(m, 512, 'maskable'), cv = mk(512), c = cv.getContext('2d');
    c.save();
    c.beginPath(); c.arc(256, 256, 256, 0, Math.PI * 2); c.clip();
    c.drawImage(src, 0, 0);
    c.restore();
    // Sicherheitszone (Kreis 80 %) andeuten
    c.setLineDash([6, 6]); c.strokeStyle = 'rgba(141,149,161,0.55)'; c.lineWidth = 2;
    c.beginPath(); c.arc(256, 256, 0.4 * 512, 0, Math.PI * 2); c.stroke();
    return cv;
  }

  // Motive mit eigener Kleinvariante fuer 32 und 16 px
  const SMALL = { D: 'Dk', D2: 'D2k' };
  function smallIcon(m, n) { return shrink(icon(SMALL[m] || m, 512, 'any'), n); }

  function preview(m) {
    const big = icon(m, 512, 'any');
    const mask = maskedPreview(m);
    const k = SMALL[m];
    // Spalten: [Groesse, Bild, Titel]; bei Kleinvariante 32 und 16 doppelt
    const cols = [[64, shrink(big, 64), '64 px']];
    for (const n of [32, 16]) {
      cols.push([n, shrink(big, n), n + ' px' + (k ? ' voll' : '')]);
      if (k) cols.push([n, smallIcon(m, n), n + ' px klein']);
    }
    const G = 32, rowH = 512 + 56, f = 4;
    const W = G + 512 + G + 512 + G + cols.reduce((a, [n]) => a + Math.max(n * f, 120) + G, 0);
    const H = 70 + rowH * 2 + G;
    const cv = mk(W); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#0d0e11'; c.fillRect(0, 0, W, H);
    label(c, 'Holdup Icon, Entwurf ' + m + (k ? ' (32/16 px auch als Kleinvariante)' : ''), G, 44, COL.amber, 26);
    [['dunkel', COL.bg, COL.muted], ['hell', COL.paper, '#5b626d']].forEach(([nm, bgc, lc], r) => {
      const y0 = 70 + r * rowH;
      c.fillStyle = bgc; c.fillRect(0, y0, W, rowH);
      const y = y0 + 40;
      let x = G;
      label(c, 'any 512 (' + nm + ')', x, y0 + 26, lc);
      c.drawImage(big, x, y); x += 512 + G;
      label(c, 'maskable 512, rund', x, y0 + 26, lc);
      c.drawImage(mask, x, y); x += 512 + G;
      cols.forEach(([n, s, t]) => {
        label(c, t, x, y0 + 26, lc);
        c.drawImage(s, x, y);
        blitPix(c, s, x, y + n + 16, f);
        label(c, '4x', x, y + n + 16 + n * f + 18, lc, 13);
        x += Math.max(n * f, 120) + G;
      });
    });
    return cv;
  }

  function overview(ms) {
    const G = 40, W = G + ms.length * (512 + G), H = 60 + 512 + 30 + 160 + G;
    const cv = mk(W); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#0d0e11'; c.fillRect(0, 0, W, H);
    ms.forEach((m, i) => {
      const x = G + i * (512 + G), big = icon(m, 512, 'any'), s = smallIcon(m, 32);
      label(c, m, x + 256, 46, COL.amber, 34, 'center');
      c.drawImage(big, x, 60);
      const y = 60 + 512 + 30;
      // 32 px auf dunkel und hell, dazu 4-fach
      c.fillStyle = COL.bg; c.fillRect(x, y, 256, 160);
      c.fillStyle = COL.paper; c.fillRect(x + 256, y, 256, 160);
      c.drawImage(s, x + 24, y + 64);
      blitPix(c, s, x + 80, y + 16, 4);
      c.drawImage(s, x + 256 + 24, y + 64);
      blitPix(c, s, x + 256 + 80, y + 16, 4);
    });
    return cv;
  }

  const out = {};
  if (job.icons) {
    const m = job.icons;
    out['icon-192.png'] = icon(m, 192, 'any').toDataURL('image/png');
    out['icon-512.png'] = icon(m, 512, 'any').toDataURL('image/png');
    out['icon-maskable-192.png'] = icon(m, 192, 'maskable').toDataURL('image/png');
    out['icon-maskable-512.png'] = icon(m, 512, 'maskable').toDataURL('image/png');
    out['apple-touch-icon.png'] = icon(m, 180, 'apple').toDataURL('image/png');
    out['icon-32.png'] = smallIcon(m, 32).toDataURL('image/png');
  }
  if (job.preview) out.preview = preview(job.preview).toDataURL('image/png');
  if (job.overview) out.overview = overview(job.overview).toDataURL('image/png');
  return out;
}

// ---------------------------------------------------------------- Node
function save(file, dataUrl) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('geschrieben', file);
}

async function main() {
  const o = args();
  const ms = String(o.motiv || '').toUpperCase().split(',').filter(Boolean);
  if (!ms.length || ms.some(m => !['A', 'B', 'C', 'D', 'D2'].includes(m))) {
    console.error('Aufruf: node tools/make-icons.js --motiv A|B|C|D|D2 [--out assets/icons] [--preview datei.png] [--overview datei.png]');
    process.exit(2);
  }
  if ((o.out || o.preview) && ms.length !== 1) {
    console.error('--out und --preview brauchen genau ein Motiv'); process.exit(2);
  }
  const { chromium } = loadPW();
  const browser = await chromium.launch({
    executablePath: process.env.HOLDUP_CHROME || '/opt/pw-browsers/chromium',
    headless: true, args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
    const job = {
      icons: o.out ? ms[0] : null,
      preview: o.preview ? ms[0] : null,
      overview: o.overview ? ms : null,
    };
    if (!o.out && !o.preview && !o.overview) job.icons = ms[0], o.out = 'assets/icons';
    const res = await page.evaluate(`(${pageMain.toString()})(${JSON.stringify(job)})`);
    if (job.icons) for (const k of Object.keys(res)) if (k.endsWith('.png')) save(path.join(o.out, k), res[k]);
    if (res.preview) save(o.preview, res.preview);
    if (res.overview) save(o.overview, res.overview);
  } finally {
    await browser.close();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
