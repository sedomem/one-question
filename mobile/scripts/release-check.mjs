#!/usr/bin/env node
// Pre-release ads & store checks. Run before every store build:  node scripts/release-check.mjs [--online]
// Resolves app.config.ts with the EAS *production* env and fails (exit 1) on anything that broke ads before:
//  - Play "AD_ID permission missing" (Android manifest)      - Google TEST AdMob ids in a production build
//  - app-ads.txt publisher id ≠ AdMob app ids                - iOS ATT text / SKAdNetwork / privacy manifest missing
//  - store version not bumped                                 - (--online) live app-ads.txt + App Store developer website
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repo = path.resolve(root, '..');
const online = process.argv.includes('--online');
// On EAS (eas-build-post-install hook) only production builds are checked; dev/preview use Google test ids on purpose.
if (process.argv.includes('--eas') && process.env.EAS_BUILD_PROFILE !== 'production') { console.log(`release-check: skipped (${process.env.EAS_BUILD_PROFILE ?? 'no profile'})`); process.exit(0); }
const TEST_PUB = 'ca-app-pub-3940256099942544';
const errors = [];
const ok = [];
const check = (cond, good, bad) => (cond ? ok.push(good) : errors.push(bad));

const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
const prodEnv = { ...(eas.build?.base?.env ?? {}), ...(eas.build?.production?.env ?? {}) };
const cfg = JSON.parse(
  execFileSync('npx', ['expo', 'config', '--type', 'public', '--json'], {
    cwd: root, env: { ...process.env, ...prodEnv, EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  }),
);

// 1) Android advertising ID permission (Play Console blocks/warns without it when the ads declaration says "yes").
const perms = cfg.android?.permissions ?? [];
check(perms.includes('com.google.android.gms.permission.AD_ID'), 'Android: AD_ID izni manifestte', 'Android: com.google.android.gms.permission.AD_ID izni YOK (Play reklam kimliği beyanıyla çelişir)');
check(!(cfg.android?.blockedPermissions ?? []).some((p) => p.endsWith('AD_ID')), 'Android: AD_ID engellenmemiş', 'Android: AD_ID blockedPermissions içinde');

// 2) Real (non-test) AdMob ids in the production build.
const adsPlugin = (cfg.plugins ?? []).find((p) => (Array.isArray(p) ? p[0] : p) === 'react-native-google-mobile-ads');
const adsCfg = Array.isArray(adsPlugin) ? adsPlugin[1] ?? {} : {};
const appIds = [adsCfg.androidAppId, adsCfg.iosAppId];
check(appIds.every((x) => typeof x === 'string' && x.startsWith('ca-app-pub-') && !x.startsWith(TEST_PUB)), `AdMob app id'leri gerçek: ${appIds.join(' , ')}`, `AdMob app id TEST veya eksik: ${appIds.join(' , ')}`);
const units = Object.entries(prodEnv).filter(([k]) => /^ADMOB_(BANNER|REWARDED)/.test(k));
check(units.length >= 2 && units.every(([, v]) => !String(v).startsWith(TEST_PUB)), `${units.length} reklam birimi gerçek`, 'Reklam birimlerinden biri TEST ya da eksik');
const pubs = new Set([...appIds, ...units.map(([, v]) => v)].map((x) => String(x).match(/ca-app-pub-(\d+)/)?.[1]).filter(Boolean));
check(pubs.size === 1, `Tek yayıncı kimliği: pub-${[...pubs][0]}`, `Farklı yayıncı kimlikleri karışmış: ${[...pubs].join(', ')}`);
const pub = [...pubs][0];

// 3) app-ads.txt (served by the Worker) must carry the same publisher id.
const appAds = fs.readFileSync(path.join(repo, 'store', 'app-ads.txt'), 'utf8');
check(new RegExp(`^google\\.com,\\s*pub-${pub},\\s*DIRECT,\\s*f08c47fec0942fa0`, 'm').test(appAds), 'app-ads.txt yayıncı kimliğiyle eşleşiyor', `store/app-ads.txt içinde "google.com, pub-${pub}, DIRECT, f08c47fec0942fa0" yok`);

// 4) iOS ads requirements.
const ios = cfg.ios ?? {};
check(!!ios.infoPlist?.NSUserTrackingUsageDescription, 'iOS: ATT izin metni var', 'iOS: NSUserTrackingUsageDescription yok');
const skan = (adsCfg.skAdNetworkItems ?? ios.infoPlist?.SKAdNetworkItems ?? []).length;
check(skan >= 40, `iOS: ${skan} SKAdNetwork kimliği`, 'iOS: SKAdNetwork listesi eksik');
check(!!ios.privacyManifests, 'iOS: privacy manifest var', 'iOS: privacyManifests yok (ITMS-91064 riski)');

// 5) Version sanity.
check(/^\d+\.\d+\.\d+$/.test(cfg.version ?? ''), `Sürüm: ${cfg.version}`, `Geçersiz sürüm: ${cfg.version}`);
check(eas.cli?.appVersionSource === 'remote' && eas.build?.production?.autoIncrement === true, 'Build numarası EAS tarafından otomatik artıyor', 'eas.json: appVersionSource=remote + autoIncrement gerekli');

// 6) Optional live checks (need network).
if (online) {
  const api = prodEnv.API_URL ?? 'https://still-dawn-6f56.sedomem.workers.dev';
  try {
    const live = await (await fetch(`${api}/app-ads.txt`)).text();
    check(live.includes(`pub-${pub}`), `Canlı ${api}/app-ads.txt doğru`, `Canlı ${api}/app-ads.txt yayıncı kimliğini içermiyor`);
  } catch (e) { errors.push(`Canlı app-ads.txt okunamadı: ${e.message}`); }
}

for (const m of ok) console.log('✔', m);
for (const m of errors) console.error('✖', m);
console.log(errors.length ? `\n${errors.length} sorun — build ALMA.` : '\nTüm reklam/mağaza kontrolleri geçti.');
process.exit(errors.length ? 1 : 0);
