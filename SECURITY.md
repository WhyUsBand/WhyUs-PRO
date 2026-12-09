# Bezpečnost WhyUs PRO

## Reporting a vulnerability / Nahlášení chyby
Please do **not** report security vulnerabilities in public issues. Use private vulnerability reporting:
https://github.com/WhyUsBand/WhyUs-PRO/security/advisories/new

Bezpečnostní chybu prosím nehlaste veřejně v Issues. Použijte soukromé hlášení přes odkaz výše (**Security → Report a vulnerability**).
Na hlášení odpovíme do 7 dnů, opravu vydáme co nejdřív (obvykle do 30 dnů) a po vydání opravy chybu zveřejníme (coordinated disclosure).

## Podporované verze
Opravy dostává vždy jen nejnovější verze. Program se aktualizuje sám (zelená lišta ve Studiu).

## Jak je program chráněný
- **Žádné cizí knihovny** (nulové závislosti z npm) – odpadá nejčastější zdroj zranitelností.
- **Jen místní síť.** Studio a nastavení jdou otevřít jen na počítači se základnou. Z ostatních zařízení v síti jen výstupy (projektor, TV) a telefon.
- **Telefon s PINem**; po 8 špatných pokusech je zařízení na 10 minut zablokované.
- **Ochrana proti cizím webům** (CSRF, DNS rebinding): kontrola hlaviček Host, Origin a Sec-Fetch-Site.
- **Content-Security-Policy** s jednorázovým klíčem (nonce) – spustí se jen skripty programu.
- **Data od týmu se kontrolují** (typy, délky, odstranění HTML) dřív, než se dostanou do programu.
- **Tajné údaje zůstávají na počítači** (token Planning Center, připojení k týmu, nastavení odposlechů) a nikdy se nenahrávají sem.
- **Aktualizace** jen z tohoto repozitáře přes HTTPS, zápis jen do složky programu, předchozí verze se zálohuje.
- **Automatické kontroly:** GitHub CodeQL a OpenSSF Scorecard při každé změně; OWASP ZAP před vydáním (`Test-bezpecnosti.bat`).
