// Audit « mise en page et défilement » : pour chaque page, sur grand écran et sur téléphone,
// vérifie que chaque bouton / champ / lien peut être atteint en défilant et n'est pas caché
// par un autre élément, que rien n'est coupé par une boîte sans défilement, qu'il n'y a
// qu'un seul défilement vertical utile, et que la page ne déborde pas en largeur.
//   node layout-audit.mjs <adresse> <query|path> "<pages,...>" [out.json]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [base, mode, routesArg, out = '/tmp/layout-audit.json'] = process.argv.slice(2);
const routes = routesArg.split(',').filter(Boolean);
const url = (r) => (mode === 'query' ? `${base}/?route=${encodeURIComponent(r)}&role=direction` : `${base}${r}${r.includes('?') ? '&' : '?'}role=direction`);
const SCREENS = [{ name: 'ordinateur', width: 1440, height: 900 }, { name: 'téléphone', width: 390, height: 844 }];

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const issues = [];
let checked = 0;
for (const screen of SCREENS) {
  const ctx = await b.newContext({ viewport: { width: screen.width, height: screen.height }, isMobile: screen.name === 'téléphone', hasTouch: screen.name === 'téléphone' });
  const page = await ctx.newPage();
  for (const route of routes) {
    try { await page.goto(url(route), { waitUntil: 'networkidle', timeout: 25000 }); } catch { /* réseau */ }
    await page.waitForTimeout(1500);
    // Fenêtre d'accueil (tutoriel du premier lancement) : fermée comme le ferait l'utilisateur.
    await page.locator('button[aria-label="Plus tard"]').first().click({ timeout: 500 }).catch(() => {});
    for (let k = 0; k < 2 && await page.evaluate(() => !!document.querySelector('[role=dialog],[role=alertdialog]')); k++) {
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    }
    const r = await page.evaluate(async () => {
      const found = [];
      const vis = (el) => { const s = getComputedStyle(el); const rc = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && rc.width > 2 && rc.height > 2; };
      const label = (el) => (el.getAttribute('aria-label') || el.title || el.innerText || el.placeholder || el.name || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
      // 1. Débordement horizontal de la page
      const doc = document.documentElement;
      if (doc.scrollWidth > innerWidth + 4) found.push({ kind: 'page-trop-large', detail: `${doc.scrollWidth}px pour un écran de ${innerWidth}px` });
      // 2. Défilements verticaux (zones qui défilent réellement)
      const scrollers = [...document.querySelectorAll('*')].filter((el) => {
        const s = getComputedStyle(el); return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 80 && vis(el) && !el.closest('[role=dialog],[role=listbox],[data-radix-popper-content-wrapper]');
      });
      const big = scrollers.filter((el) => el.clientHeight > innerHeight * 0.35 && !el.matches('pre, textarea, .leaflet-container *'));
      if (big.length > 1) found.push({ kind: 'plusieurs-défilements', detail: big.map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ').slice(0, 3).join('.')}`).join(' + ') });
      // 3. Contenu coupé : boîte overflow hidden/clip dont les éléments interactifs sortent du cadre
      // Menu de téléphone fermé (tiroir glissé hors de l'écran) et bandeau « service indisponible » des builds démo : ignorés.
      const offDrawer = (el) => { const a = el.closest('aside, [role=dialog]'); if (!a) return false; const r = a.getBoundingClientRect(); return r.right <= 0 || r.left >= innerWidth; };
      const controls = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=combobox]')].filter((el) => vis(el) && !offDrawer(el) && !el.closest('[role=dialog],[aria-hidden=true],[data-radix-popper-content-wrapper],.leaflet-container'));
      for (const el of controls) {
        let p = el.parentElement;
        while (p && p !== document.body) {
          const s = getComputedStyle(p);
          if (/(hidden|clip)/.test(s.overflowY) && !/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 4) {
            const pr = p.getBoundingClientRect(); const er = el.getBoundingClientRect();
            if (er.top >= pr.bottom - 2 || er.bottom <= pr.top + 2) { found.push({ kind: 'bouton-coupé', detail: `« ${label(el)} » caché sous une boîte sans défilement` }); }
            break;
          }
          p = p.parentElement;
        }
      }
      // 4. Chaque contrôle atteignable en défilant, et pas recouvert
      let n = 0;
      for (const el of controls.slice(0, 250)) {
        n++;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        await new Promise((r) => requestAnimationFrame(() => r()));
        const rc = el.getBoundingClientRect();
        const cx = Math.min(innerWidth - 1, Math.max(0, rc.left + rc.width / 2));
        const cy = Math.min(innerHeight - 1, Math.max(0, rc.top + rc.height / 2));
        if (rc.bottom < 0 || rc.top > innerHeight || rc.right < 0 || rc.left > innerWidth) { found.push({ kind: 'hors-écran', detail: `« ${label(el)} » ne peut pas être amené à l'écran` }); continue; }
        const top = document.elementFromPoint(cx, cy);
        if (top && /indisponible/i.test(top.closest('[class]')?.innerText || '') && top.closest('[class*=fixed],[class*=sticky]')) continue;
        if (top && top !== el && !el.contains(top) && !top.contains(el) && !(el.tagName === 'INPUT' && top.closest('svg') && top.closest('svg').parentElement === el.parentElement)) {
          const who = top.closest('[class]');
          const fixed = (() => { let q = top; while (q && q !== document.body) { const p = getComputedStyle(q).position; if (p === 'fixed' || p === 'sticky') return true; q = q.parentElement; } return false; })();
          found.push({ kind: fixed ? 'recouvert-par-bandeau' : 'recouvert', detail: `« ${label(el)} » sous « ${label(who || top)} »` });
        }
      }
      window.scrollTo(0, 0);
      return { found, n };
    });
    checked += r.n;
    for (const f of r.found) issues.push({ route, screen: screen.name, ...f });
  }
  await ctx.close();
}
await b.close();
// regroupe les doublons
const key = (i) => `${i.route}|${i.screen}|${i.kind}|${i.detail}`;
const uniq = [...new Map(issues.map((i) => [key(i), i])).values()];
fs.writeFileSync(out, JSON.stringify(uniq, null, 2));
const byKind = uniq.reduce((m, i) => ((m[i.kind] = (m[i.kind] || 0) + 1), m), {});
console.log(`${routes.length} pages × 2 écrans, ${checked} contrôles vérifiés, ${uniq.length} problème(s) ${JSON.stringify(byKind)} → ${out}`);
// Contrôle GitHub (ROBOT_STRICT=1) : échec s'il reste un problème, avec la liste dans le journal.
if (process.env.ROBOT_STRICT && uniq.length) {
  console.log(JSON.stringify(uniq.slice(0, 30), null, 1));
  process.exitCode = 1;
}
