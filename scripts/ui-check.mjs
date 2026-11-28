// Contrôle automatique « comme un utilisateur » (lancé par GitHub à chaque envoi de code).
// Ouvre chaque page d'une société de démonstration simulée (aucune vraie donnée), pour chaque
// rôle, sur ordinateur et sur téléphone. Échoue si une page plante, reste blanche ou déborde
// de l'écran sur téléphone.
//   node scripts/ui-check.mjs <adresse> "<pages séparées par des virgules>" "<rôles>" [route-en-paramètre]
import { chromium } from 'playwright-core';

const [base, routesArg, rolesArg = '', mode = ''] = process.argv.slice(2);
const routes = routesArg.split(',').filter(Boolean);
const roles = rolesArg.split(',').filter(Boolean);
if (!roles.length) roles.push('');
const url = (route, role) =>
  mode === 'query'
    ? `${base}/?route=${encodeURIComponent(route)}${role ? `&role=${role}` : ''}`
    : `${base}${route}${role ? `?role=${role}` : ''}`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const problems = [];
for (const [vp, size] of [['ordinateur', { width: 1440, height: 900 }], ['téléphone', { width: 390, height: 844 }]]) {
  for (const role of roles) {
    const context = await browser.newContext({ viewport: size, locale: 'fr-FR' });
    const page = await context.newPage();
    let crash = [];
    page.on('pageerror', (e) => crash.push(String(e).slice(0, 200)));
    for (const route of routes) {
      crash = [];
      try {
        await page.goto(url(route, role), { waitUntil: 'networkidle', timeout: 30000 });
      } catch {
        /* réseau extérieur coupé dans la simulation : on regarde quand même la page */
      }
      await page.waitForTimeout(800);
      const s = await page.evaluate(() => ({
        text: document.body.innerText.trim().length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      const where = `${route} — ${role || 'compte'} — ${vp}`;
      if (crash.length) problems.push(`${where} : la page plante (${crash[0]})`);
      if (s.text < 40) problems.push(`${where} : page blanche`);
      if (vp === 'téléphone' && s.overflow > 2) problems.push(`${where} : déborde de ${s.overflow} px sur le côté`);
    }
    await context.close();
  }
}
await browser.close();
const checked = routes.length * roles.length * 2;
if (problems.length) {
  console.error(`✗ ${problems.length} problème(s) sur ${checked} pages ouvertes :\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`✓ ${checked} pages ouvertes, aucun problème.`);
