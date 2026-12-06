# SENOVA POS - Handover Notes

Ye project open-source FloCafe (MIT license) se liya gaya hai aur SENOVA Digital Labs ke liye rebrand kiya gaya hai. Is file mein likha hai ki kya ho chuka hai, kya baaki hai, aur kahan dhyan rakhna hai.

Original MIT license aur original copyright line `LICENSE` mein rakhi gayi hai. Ye license ki shart hai, ise mat hatana. Neeche agency ki apni copyright line judi hui hai.

Agent rules aur repo ke niyam `AGENTS.md` mein hain. Pehle use padho.

## Project chalane ke liye

- Node.js 22 ya usse naya chahiye.
- `npm install` karo, phir `npm run dev` se poora Electron app chalta hai.
- Ports 3001 (API), 3002 (KDS), 3003 (Server App) use hote hain. `EADDRINUSE` aaye to `npm run clean` chalao.
- Frontend `frontend/` mein hai (Next.js). Backend `main/` mein hai (Electron + Express + SQLite).

## Jo ho chuka hai

- Naam FloCafe, Flo Cafe, FloPOS aur Flo se badal kar SENOVA POS kiya gaya (code, UI, 32 languages ki translations, receipts, docs, scripts, CI files).
- `package.json` mein name `senova-pos`, productName `SENOVA POS`, appId `com.senovadigitallabs.pos`, aur author aur description agency ke hisaab se set hain.
- Window title "SENOVA POS - Restaurant Manager" hai (`main/window-options.ts`).
- Logo aur saare icons (Windows, Mac, Linux, Windows Store tiles, favicon, PWA) naye logo se bane hain. Login screen par poora logo aur setup screen par chhota icon hai.
- Receipt footer ab "Powered by SENOVA Digital Labs" hai (`frontend/src/lib/printer/branding.ts` aur `main/printers/formatting-helpers.ts`).
- Settings ke About section mein agency ka text aur "Developed and maintained by SENOVA Digital Labs." hai.
- Website `https://www.senovadigital.xyz/` aur email `info@senovadigital.xyz` set hain.
- Anonymous telemetry ke liye `SENOVA_TELEMETRY_URL` mein SENOVA collector ka HTTPS URL chahiye.
- Tables mein **Order QR** se active table ka PNG download kar sakte hain. Customer restaurant Wi-Fi par order deta hai aur usi table ka check billing aur KDS mein dikhta hai.
- **GitHub ka asli naam lag gaya hai.** `SenovaDigitalLabs/senova-pos` placeholder ab `NaveenChavan/senova-pos` (asli repo) se badal diya gaya hai — `package.json` (`repository`, `bugs`, `build.publish`), `main/tax-packs/catalog.ts`, `main/downgrade-recovery.ts`, Settings ka About page, saari `README*.md`, `SECURITY.md`, `CONTRIBUTING.md`, `.github/` (workflows, issue templates, `FUNDING.yml`), `scripts/uninstallers/`, `scripts/tax-packs/prepare-release.cjs`, `assets/com.senovadigitallabs.pos.metainfo.xml`, kuch `docs/` pages, aur in naamon ko assert karne wale tests (`tests/release-config.test.ts` aur tax-pack tests) sab mein. Tax packs ka sibling repo `senova-pos-plugins` abhi tak bana nahi hai (neeche point 3 dekho), isliye uska owner bhi placeholder se `NaveenChavan` kiya gaya hai par repo khud create karna baaki hai.

## Baaki kaam: pehle ye karo

1. **Cloud service aur telemetry.** SENOVA cloud backend aur HTTPS collector deploy karna baaki hai. Core POS aur table QR local network par chalti hai. Anonymous telemetry ke liye production mein collector URL configure karein.

2. **Tax packs.** Tax packs `NaveenChavan/senova-pos-plugins` naam ke repo se download hote hain (owner naam update ho gaya hai, par repo khud abhi bana nahi hai). Saath mein packs original author ki signing key se verify hote hain (`main/tax-packs/trusted-signing-key.ts`). Apni key banao, uski public key is file mein lagao, aur private key ko CI secret `TAX_PACK_SIGNING_KEY` mein rakho. Tab tak online tax pack download kaam nahi karega. `docs/guides/adding-a-tax-pack.md` padho.
3. **Signing aur store identities.** `package.json` mein ye abhi original company ke hain: `Codify Apps Private Limited`, `BKDY677XJA` (Apple Team ID), aur Windows Store `publisher` aur `identityName` (lines 510 se 515 aur 539, 558, 585 ke aas-paas). Inhe apne Apple aur Microsoft Partner accounts ke values se badlo, ya jo store builds nahi chahiye unke targets hata do. `fastlane/Fastfile` bhi dekho.
4. **CI secrets.** `.github/workflows/` ye secrets maangta hai: `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `MAC_CERTS`, `MAC_CERTS_PASSWORD`, `WINDOWS_CERTS`, `WINDOWS_CERTS_PASSWORD`, `SNAPCRAFT_STORE_CREDENTIALS`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `POSTHOG_CLI_API_KEY`, `POSTHOG_PROJECT_TOKEN`, `TAX_PACK_RELEASE_TOKEN`, `TAX_PACK_SIGNING_KEY`. Release workflows tab tak nahi chalenge jab tak ye apne repo mein set na hon.
5. **Google Drive backup.** Apna Google Cloud OAuth app banao aur client ID aur secret build mein do. Steps `docs/google-drive-setup.md` mein hain.
6. **Website par legal pages publish karo.** Setup screen par `https://www.senovadigital.xyz/terms`, `/privacy` aur `/disclaimer` ke links hain. In pages ke content aur website publish access chahiye.

## Baaki kaam: baad mein

- **Theme assets.** Main README mein sample menu ke saath SENOVA POS ka naya screenshot hai. PWA ke liye padded maskable icon add ho gaya hai. Alag light/dark logos baaki hain.
- **WhatsApp PDF.** Existing WhatsApp flow bill message bhejta hai. PDF attachment ke liye `main/services/whatsapp-billing.ts` stub baaki hai.
- **Cloud webhook.** `main/services/cloud-sync-webhook.ts` ko SENOVA endpoint aur authentication contract chahiye.
- **Public QR.** Table QR restaurant LAN par available hai. External access ke liye Cloudflare Tunnel ka stub baaki hai.
- **Linux menu.** Main window native menu ko auto-hide karti hai. Linux desktop par visual verification baaki hai.

## Naam jo badle (purane installs par asar)

Naye product ke liye ye theek hai. Par FloCafe ke purane install, backup ya export in naamon par naye app mein nahi milenge. Agar purane users ka data le jaana ho to migration likhna padega.

- Linux data folder `~/.config/flo-desktop` se `~/.config/senova-pos` hua (`main/index.ts`).
- Local backup folder `SENOVA POS/Backups` hai (`main/services/local-backup.ts`).
- Google Drive folder `SENOVA POS Backups` hai. Drive ke andar ki keys `flocafe_menu`, `flocafe_backups`, `flocafe` ab `senova_menu`, `senova_backups`, `senova-pos` hain (`main/services/google-drive.ts`).
- Browser storage keys `flocafe:*` ab `senova:*` hain.
- Ticket QR prefix `FLOCAFE-TICKET:` ab `SENOVA-TICKET:` hai. Purane chhape QR tickets scan nahi honge.
- Merchant print template ka format `senova-pos-merchant-print-template` aur export file ka suffix `.senova-pos-template.json` hai. FloCafe se export ki gayi template files import nahi hongi.
- Env variables `FLOCAFE_*` ab `SENOVA_*` hain.
- Windows par `.exe` ka naam `productName` se aata hai, yani `SENOVA POS.exe`.

## Naam jo jaan-boojh kar nahi badle

Ye andar ke naam hain. Inhe badalne se data ya compatibility toot sakti hai, isliye chhode gaye:

- Database file `flo.db`.
- `FLO_*` env variables (jaise `FLO_E2E_USER_DATA_DIR`).
- Google Drive property key `flo_destination_kind`.
- Tax pack ke fields jaise `minFloVersion`.
- `CHANGELOG.md` (automated hai, `git-cliff` se banta hai).

## Verification

- Table QR, billing check, KDS routing, retry aur code disable ke liye `npm run test:tables-string-ids`.
- Database ke liye `npm run test:schema-health` aur `npm run test:upgrade-path`.
- Release se pehle `npm test` aur `npm run test:e2e:browser` chalayein.

## Git

- Remote `origin` aapka repo `NaveenChavan/senova-pos` hai.
- Original author ka repo `upstream` naam se rakha hai aur uska push band hai. Us par kuch push mat karna.
- Commit messages Conventional Commits mein likho (`feat:`, `fix:`, `docs:`, ...). Detail `AGENTS.md` mein hai.
