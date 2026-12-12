// Audit « comme un utilisateur » : pour chaque page, chaque rôle, ordinateur et téléphone,
// ouvre la page, puis clique un à un tous les boutons visibles (sauf suppressions et
// déconnexion), ouvre chaque fenêtre, et note tout ce qui casse.
//   node user-audit.mjs <adresse> <query|path> "<pages>" "<rôles>" [langue] [sortie.json]
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const [base, mode, routesArg, rolesArg, lang = 'fr', out = 'audit.json'] = process.argv.slice(2);
const routes = routesArg.split(',').filter(Boolean);
const roles = rolesArg.split(',').filter(Boolean);
const url = (route, role) =>
  mode === 'query' ? `${base}/?route=${encodeURIComponent(route)}&role=${role}` : `${base}${route}?role=${role}`;

// Boutons jamais cliqués : suppressions, déconnexion, envois réels, impression.
const DANGER = /supprim|effac|delete|retir|révoq|revoq|déconnex|deconnex|logout|vider|annuler la facture|réinitialiser|reset|imprimer|print|envoyer|send|publier|corbeille|désactiver|desactiver|fusionner|archiv/i;


const CREATE = /nouve|ajout|créer|creer|add|new|saisir|déclarer|declarer|immobiliser|bon de palettes|importer|cotation|devis|facture/i;
const SUBMIT = /^(enregistr|créer|creer|ajout|valider|confirm|save|générer|generer|calculer|immobiliser|enregistrer et|suivant|continuer)/i;
async function fillAndSubmit(page, where, add) {
  const filled = await page.evaluate(() => {
    const dlg = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop();
    if (!dlg) return 0;
    const today = new Date().toISOString().slice(0, 10);
    let n = 0;
    const set = (el, v) => {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    for (const el of dlg.querySelectorAll('input, textarea')) {
      const r = el.getBoundingClientRect(); if (!r.width || el.disabled || el.readOnly) continue;
      const t = (el.type || 'text').toLowerCase(); const name = (el.name + ' ' + el.id + ' ' + (el.placeholder || '')).toLowerCase();
      if (['checkbox', 'radio', 'file', 'hidden', 'submit', 'button', 'range', 'color'].includes(t)) continue;
      if (el.value) continue;
      let v = 'Test Robot';
      if (t === 'email' || /mail/.test(name)) v = 'robot@exemple.fr';
      else if (t === 'tel' || /phone|tél|tel/.test(name)) v = '0612345678';
      else if (t === 'number') v = '12';
      else if (t === 'date') v = today;
      else if (t === 'time') v = '08:30';
      else if (t === 'datetime-local') v = today + 'T08:30';
      else if (t === 'month') v = today.slice(0, 7);
      else if (/siren|siret/.test(name)) v = '552100554';
      else if (/plaque|immat|plate|ab-123/.test(name)) v = 'AB-123-CD';
      else if (/postal|code postal|cp/.test(name)) v = '31000';
      else if (/ville|city|origine|destination|adresse|address|départ|arrivée|lieu/.test(name)) v = 'Toulouse';
      set(el, v); n++;
    }
    for (const sel of dlg.querySelectorAll('select')) { if (sel.options.length > 1 && !sel.value) { sel.selectedIndex = 1; sel.dispatchEvent(new Event('change', { bubbles: true })); n++; } }
    return n;
  });
  // Listes déroulantes « shadcn » (boutons role=combobox) : premier choix.
  const combos = page.locator('[role=dialog] [role=combobox]');
  const nc = Math.min(await combos.count(), 6);
  for (let i = 0; i < nc; i++) {
    try {
      const c = combos.nth(i); const txt = (await c.innerText()).trim();
      if (txt && !/choisir|sélection|select|—/i.test(txt)) continue;
      await c.click({ timeout: 1500 }); await page.waitForTimeout(250);
      const opt = page.locator('[role=option]').first();
      if (await opt.count()) await opt.click({ timeout: 1500 }); else await page.keyboard.press('Escape');
    } catch { /* */ }
  }
  const btns = page.locator('[role=dialog] button');
  const n = await btns.count(); let submit = null;
  for (let i = n - 1; i >= 0; i--) { const tx = ((await btns.nth(i).innerText().catch(() => '')) || '').trim(); if (SUBMIT.test(tx) && !DANGER.test(tx)) { submit = btns.nth(i); break; } }
  if (!submit) return 'pas de bouton de validation';
  try { await submit.click({ timeout: 2000 }); } catch { return 'bouton de validation inactif'; }
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => {
    const dlg = [...document.querySelectorAll('[role=dialog]')].pop();
    const toasts = [...document.querySelectorAll('[data-sonner-toast],[role=status],li[data-type]')].map((t) => t.innerText.trim()).filter(Boolean);
    const errToast = [...document.querySelectorAll('[data-sonner-toast][data-type=error],li[data-type=error]')].map((t) => t.innerText.trim());
    const invalid = dlg ? [...dlg.querySelectorAll('[aria-invalid=true], .text-destructive')].map((e) => e.textContent.trim()).filter(Boolean).slice(0, 3) : [];
    return { open: !!dlg, toasts: toasts.slice(-2), errToast, invalid };
  });
  // Message de saisie incomplète (le robot ne sait pas ajouter de lignes) : refus normal, pas une panne.
  const VALIDATION = /^(ajoutez|veuillez|renseignez|saisissez|indiquez|choisissez|sélectionnez|selectionnez)|obligatoire|requis/i;
  const realErr = after.errToast.filter((m) => !VALIDATION.test(m));
  if (realErr.length) add(where, 'erreur à l’enregistrement', realErr.join(' / '));
  return after.open ? ('fenêtre restée ouverte' + (after.invalid.length ? ' : ' + after.invalid.join(' / ') : '')) : 'enregistré';
}

const created = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const issues = [];
const add = (where, kind, detail) => issues.push({ where, kind, detail: String(detail).slice(0, 300) });
let clicks = 0;

for (const [vp, size] of [['ordinateur', { width: 1440, height: 900 }], ['téléphone', { width: 390, height: 844 }]]) {
  for (const role of roles) {
    const context = await browser.newContext({ viewport: size, locale: 'fr-FR' });
    await context.addInitScript((l) => { try { localStorage.setItem('opti_lang', l); } catch { /* */ } }, lang);
    const page = await context.newPage();
    let errs = [];
    page.on('pageerror', (e) => errs.push('plantage : ' + String(e.message || e)));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      if (/Failed to load resource|net::ERR|ERR_|fetch|NetworkError|websocket|Load failed|tiles|favicon|404|401|403|AbortError|HERE API key/i.test(t)) return; // démo sans serveur : pas de clé de carte
      errs.push('console : ' + t);
    });
    for (const route of [...routes, ...routes]) {
      const where = `${route} — ${role} — ${vp}`;
      errs = [];
      try { await page.goto(url(route, role), { waitUntil: 'networkidle', timeout: 25000 }); } catch { /* réseau coupé */ }
      await page.waitForTimeout(700);
      // Invitation « Visite guidée » du premier lancement : « Plus tard », comme un utilisateur.
      await page.locator('button[aria-label="Plus tard"]').first().click({ timeout: 500 }).catch(() => {});
      const s = await page.evaluate(() => ({ text: document.body.innerText.trim().length, overflow: document.documentElement.scrollWidth - window.innerWidth }));
      if (s.text < 40) add(where, 'page blanche', '');
      if (vp === 'téléphone' && s.overflow > 2) add(where, 'débordement', `${s.overflow} px`);
      for (const e of errs) add(where, 'erreur à l’ouverture', e);
      if (lang !== 'fr') {
        const fr = await page.evaluate(() => {
          const out = new Set();
          const walk = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
          const FR = /\b(Ajouter|Enregistrer|Supprimer|Modifier|Annuler|Aucun|Aucune|Nouveau|Nouvelle|Chargement|Livraison|Conducteur|Véhicule|Facture|Rechercher|Tous les|Toutes les|Société|Paramètres|Valider|Fermer|Créer|Télécharger|Importer|Exporter|Semaine|Mois|Jour|Total|Prix|Montant|Date|Statut|Client|Clients|Tournée|Tournées|Affrètement|Affrètements)\b/;
          while (walk.nextNode()) {
            const t = walk.currentNode.nodeValue.trim();
            const el = walk.currentNode.parentElement;
            if (!t || t.length < 3 || !el || !el.getBoundingClientRect().width) continue;
            if (FR.test(t)) out.add(t.slice(0, 60));
          }
          return [...out].slice(0, 12);
        });
        if (fr.length) add(where, 'texte non traduit', fr.join(' | '));
      }

      // Boutons de la page (zone principale), uniques par libellé.
      const labels = await page.evaluate((danger) => {
        const root = document.querySelector('main') || document.body;
        const seen = new Set(); const res = [];
        for (const b of root.querySelectorAll('button, [role=tab], a[href^="#"]')) {
          const r = b.getBoundingClientRect();
          if (!r.width || !r.height || b.disabled || b.closest('[role=dialog]')) continue;
          const lab = (b.getAttribute('aria-label') || b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60);
          if (!lab || seen.has(lab) || new RegExp(danger, 'i').test(lab)) continue;
          seen.add(lab); res.push(lab);
        }
        return res.slice(0, 30);
      }, DANGER.source);

      for (const lab of labels) {
        errs = [];
        const before = page.url();
        try {
          const loc = page.locator('main button, main [role=tab], button, [role=tab]').filter({ hasText: lab }).first();
          const byAria = page.locator(`[aria-label="${lab.replace(/"/g, '\\"')}"]`).first();
          const target = (await byAria.count()) ? byAria : loc;
          if (!(await target.count())) continue;
          await target.click({ timeout: 2500 });
          clicks++;
          await page.waitForTimeout(600);
          const d = await page.evaluate(() => {
            const dlg = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop();
            if (!dlg) return null;
            const r = dlg.getBoundingClientRect();
            return { text: dlg.innerText.trim().length, right: r.right - window.innerWidth, left: r.left, bottom: r.bottom - window.innerHeight, scroll: dlg.scrollHeight > dlg.clientHeight + 4 };
          });
          if (d && vp === 'ordinateur' && CREATE.test(lab)) {
            const r = await fillAndSubmit(page, `${where} › « ${lab} »`, add);
            created.push(`${route} › ${lab} : ${r}`);
          }
          if (d) {
            if (d.text < 5) add(`${where} › « ${lab} »`, 'fenêtre vide', '');
            if (d.right > 2 || d.left < -2) add(`${where} › « ${lab} »`, 'fenêtre hors écran', `${Math.max(d.right, -d.left)} px`);
          }
          for (const e of errs) add(`${where} › « ${lab} »`, 'erreur au clic', e);
          await page.keyboard.press('Escape'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
          const stillOpen = await page.evaluate(() => !!document.querySelector('[role=dialog],[role=alertdialog]'));
          if (stillOpen || page.url() !== before) {
            try { await page.goto(before, { waitUntil: 'networkidle', timeout: 20000 }); } catch { /* */ }
            await page.waitForTimeout(400);
          }
        } catch (e) {
          if (!/Timeout|intercepts pointer|not visible|detached|outside of the viewport/i.test(String(e))) add(`${where} › « ${lab} »`, 'clic impossible', e.message);
          await page.keyboard.press('Escape').catch(() => {});
          try { await page.goto(before, { waitUntil: 'networkidle', timeout: 20000 }); } catch { /* */ }
        }
      }
      // Ouvrir la première ligne d'une liste (fiche détaillée) et en tester les boutons.
      if (vp === 'ordinateur') {
        errs = [];
        const before = page.url();
        try {
          const row = page.locator('main tbody tr').filter({ hasNotText: /Aucun|aucune/ }).first();
          if (await row.count()) {
            await row.click({ timeout: 2000 });
            await page.waitForTimeout(900);
            const moved = page.url() !== before;
            const dlg = await page.evaluate(() => !!document.querySelector('[role=dialog]'));
            if (moved || dlg) {
              const sub = await page.evaluate((danger) => {
                const root = document.querySelector('[role=dialog]') || document.querySelector('main') || document.body;
                const seen = new Set(); const res = [];
                for (const b of root.querySelectorAll('button')) {
                  const r = b.getBoundingClientRect(); if (!r.width || b.disabled) continue;
                  const lab = (b.getAttribute('aria-label') || b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60);
                  if (!lab || seen.has(lab) || new RegExp(danger, 'i').test(lab)) continue; seen.add(lab); res.push(lab);
                }
                return res.slice(0, 25);
              }, DANGER.source);
              const here = page.url();
              for (const lab of sub) {
                errs = [];
                try {
                  const t2 = page.locator('button').filter({ hasText: lab }).first();
                  if (!(await t2.count())) continue;
                  await t2.click({ timeout: 2000 }); clicks++;
                  await page.waitForTimeout(500);
                  for (const e of errs) add(`${where} › fiche › « ${lab} »`, 'erreur au clic', e);
                  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
                  if (page.url() !== here) { try { await page.goto(here, { waitUntil: 'networkidle', timeout: 15000 }); } catch { /* */ } }
                } catch { await page.keyboard.press('Escape').catch(() => {}); }
              }
            }
            for (const e of errs) add(`${where} › fiche`, 'erreur à l’ouverture', e);
          }
        } catch { /* pas de ligne cliquable */ }
        if (page.url() !== before) { try { await page.goto(before, { waitUntil: 'networkidle', timeout: 15000 }); } catch { /* */ } }
      }
    }
    await context.close();
  }
}
await browser.close();
writeFileSync(out, JSON.stringify({ clicks, issues, created }, null, 1));
console.log(`${routes.length} pages × ${roles.length} rôles × 2 écrans, ${clicks} clics, ${issues.length} problème(s) → ${out}`);
// Contrôle GitHub (ROBOT_STRICT=1) : échec s'il reste un problème, avec la liste dans le journal.
if (process.env.ROBOT_STRICT && issues.length) {
  console.log(JSON.stringify(issues.slice(0, 30), null, 1));
  process.exitCode = 1;
}
