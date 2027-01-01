# SoundEra

Originalni glazbeni party kviz za iPhone, iPad, Android i računala. Radi kao PWA, bez nativnih aplikacija, instalacije iz trgovine ili obavezne pretplate. Hrvatsko sučelje, 12 igrača po sobi.

## Pravila

- Kreiraj sobu, izaberi tip igre (npr. Osamdesete, Rock i metal, Domaći hitovi) ili vlastite kriterije: godine, regiju, žanr, jezik, poznatost i Euroviziju. Kriterije možeš spremiti kao **vlastiti tip igre** (ostaje na tom uređaju). Zatim izaberi 5, 8, 12 ili 20 rundi. Prednost imaju pjesme koje na tvom uređaju još nisu odigrane.
- **Svi pogađaju:** voditelj pušta pjesmu, a svi (i voditelj) pogađaju izvođača i godinu. Naziv pjesme i izvođač nisu vidljivi dok traje pogađanje.
- **DJ:** voditelj pušta pjesme i ne pogađa; naziv pjesme može prikazati samo sebi. DJ ne osvaja bodove. Aplikacija ne struji audio na druge telefone.
- Izvođač se upisuje u polje s popisom svih izvođača iz baze, koji se filtrira prema unosu. Nije obavezan. Velika slova, kvačice, razmaci, interpunkcija i početni „The” ne utječu na točnost, a kod dueta je dovoljan jedan izvođač.
- Svi igrači zasebno šalju odgovor, bez mogućnosti izmjene. **Kad odgovori zadnji igrač, rezultati se automatski prikazuju svima.** Voditelj ih može otkriti i ranije. Otkrivene pjesme slažu se na zajedničku vremensku crtu.
- Bodovanje (najviše 300 po rundi), računa ga server:
  - godina: točna 100, odstupanje 1 godina 80, 2–3 godine 60, 4–5 godina 40, 6–10 godina 20, ostalo 0;
  - izvođač: točan 100;
  - brzina: do 50 % osvojenih bodova. Puni dodatak vrijedi prvih 5 sekundi, zatim pada do nule nakon 60 sekundi. Netočan odgovor ne dobiva ništa za brzinu. Vrijeme teče od trenutka kad voditelj prvi put pusti pjesmu u rundi.
- Pobjeđuje osoba s najviše bodova, uz prikaz izjednačenja.
- Pjesme dolaze iz baze `public/catalog.json` (vidi „Baza pjesama”). Godina je godina prvog izdanja; kod pjesama s albuma izdanih kasnije kao singl moguća je razlika od jedne godine.

## 1. Lokalni demo (bez Supabasea)

Potreban je Node.js 22 ili noviji (Windows, macOS ili Linux). Python više nije potreban.

```bash
npm start
```

Otvori http://localhost:8000 (ako je port zauzet, postavi varijablu `PORT`). Kreiraj sobu, otvori novu karticu istog preglednika i unesi kod sobe s drugim imenom. Demo koristi localStorage kao zajedničku memoriju; ne radi preko različitih uređaja, profila ili preglednika i nije siguran za natjecanje.

```bash
npm install   # samo prvi put
npm test
```

Testovi izvršavaju i `supabase/schema.sql` u ugrađenom PostgreSQL-u (PGlite) i uspoređuju ga s lokalnim engineom. Ako mijenjaš pravila igre, promijeni oboje: `public/engine.js` i `supabase/schema.sql`.

Za multiplayer test na jednom računalu (s konfiguriranim Supabaseom) koristi drugi preglednik ili privatni prozor, jer online sesija vrijedi za cijeli preglednik.

## 2. Pravi multiplayer na Supabase Free

1. Otvori https://supabase.com/dashboard i kreiraj novi **Free** projekt. Odaberi sigurnu lozinku za bazu. Ne dijeli lozinku.
2. U projektu otvori **SQL Editor → New query**. U njega kopiraj cijeli sadržaj `supabase/schema.sql` i pokreni SQL (Run).
3. U postavkama/API Keys (ili Connect) kopiraj:
   - Project URL, npr. `https://example.supabase.co`
   - Publishable key (`sb_publishable_...`) ili legacy anon key.
4. Nikad ne koristi secret key, service-role key ili lozinku baze u frontendu.
5. Za lokalnu provjeru upiši URL i javni ključ u `public/config.js`, pokreni lokalni server i otvori stranicu.

Projekt koristi JSON RPC preko HTTPS-a i sinkronizira stanje svake 2 sekunde dok je soba otvorena. Baza zaključava red sobe pri svakoj izmjeni, provjerava ulogu voditelja, runde i odgovor te ne vraća ključeve igrača, buduće pjesme ili godinu prije otkrivanja. Naziv trenutne pjesme tijekom pogađanja dobiva samo uređaj voditelja, jer on pušta glazbu. Ključevi igrača generiraju se lokalno nasumično. Kod sobe nije lozinka: bilo tko tko zna ili pogodi kod može ući u otvorenu čekaonicu. Ova MVP verzija namijenjena je privatnom društvu, ne javnom natjecanju; nema zaštitu od masovnog stvaranja soba, rate limiting ni korisničke račune.

Besplatni Supabase ima ograničenja korištenja i može pauzirati projekt nakon tjedan dana neaktivnosti; projekt je moguće ponovo aktivirati u dashboardu. Ne nadograđuj na plaćeni paket. Cijene i ograničenja: https://supabase.com/pricing .

## 3. GitHub Pages deployment — automatski nakon svakog push-a

Kreiraj prazan **public** GitHub repozitorij naziva `soundera` (besplatni GitHub Pages zahtijeva javni repozitorij).

Iz direktorija u kojem se nalazi ovaj README:

```bash
git init -b main
git add .
git commit -m "Initial SoundEra PWA"
git remote add origin https://github.com/TVOJE-IME/soundera.git
git push -u origin main
```

U GitHub repozitoriju:
1. **Settings → Secrets and variables → Actions → Variables → New repository variable**: dodaj `SUPABASE_URL` i `SUPABASE_ANON_KEY` (vrijednosti iz koraka 2; samo javni/publishable key).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Actions → Deploy SoundEra to GitHub Pages → Run workflow**, jer prvi push može biti prije konfiguracije Pages.
4. Nakon uspješnog workflowa odaberi View deployment. URL je obično `https://TVOJE-IME.github.io/soundera/`.
5. Svaki sljedeći push na `main` automatski pokreće testove i deployment.

Ako varijable nisu postavljene, deployment namjerno ostaje u lokalnom demo načinu. Kad se promijeni `supabase/schema.sql`, ponovno ga cijelog pokreni u SQL Editoru **prije** objave; postojeće sobe ostaju.

### Ažuriranje igre

Svaka objava dobiva verziju `<verzija iz package.json>+<broj builda>`, vidljivu u podnožju. Igra provjerava novu verziju pri otvaranju, povratku na nju i svakih 15 minuta te nudi gumb **Ažuriraj**. Nikad se ne ažurira sama usred igre. Pri većim promjenama povećaj verziju u `package.json`. Ako dodaš novu datoteku u `public/`, upiši je i u popis `FILES` u `public/sw.js`.

## 4. Instalacija

- iPhone / iPad: otvori URL u Safariju, Share → Add to Home Screen.
- Android: otvori URL u Chromeu, izbornik → Install app / Add to Home screen.
- Računalo: standardni preglednik ili PWA install ako je dostupan.

Mobilni demo bez interneta može koristiti prethodno učitanu aplikaciju. Pravi multiplayer zahtijeva internetsku vezu. Chrome/Safari uređaje obavezno testiraj nakon stvarnog deploymenta.

## Baza pjesama

`public/catalog.json` sadrži naslov, izvođača, godinu, državu, žanr, jezik, poznatost i video svake pjesme. Slaže je `npm run catalog -- [najviše novih] [najviše sporih provjera] [home]` (`home` traži samo izvođače s područja bivše Jugoslavije):

- podaci su s Wikidate (CC0), godinu mora potvrditi MusicBrainz, a YouTube mora potvrditi da video postoji i odgovara pjesmi;
- `scripts/domestic.json` — ručno birani domaći hitovi; ovdje dodaj nove;
- `scripts/corrections.json` — ispravci pojedinih podataka ili uklanjanje pjesme;
- `scripts/excluded.json` — videi koji se ne mogu pustiti unutar igre.

GitHub Actions (`catalog.yml`) svakog ponedjeljka uklanja pjesme čiji je video nestao, dodaje do 60 novih i objavljuje bazu ako testovi prođu. Možeš ga pokrenuti i ručno: **Actions → Refresh song database → Run workflow**. GitHub gasi zakazana pokretanja nakon 60 dana bez aktivnosti u repozitoriju.

Igra bazu osvježava u pozadini pri otvaranju, povratku na nju i kreiranju sobe. Započeta igra se ne mijenja: soba ima vlastitu kopiju pjesama, a voditeljev uređaj pamti njihove videe. Nova baza vrijedi od sljedeće igre; bez interneta vrijedi zadnja spremljena.

## Glazba s YouTubea

Pjesme iz baze sviraju u službenom ugrađenom YouTube playeru koji vidi samo voditelj, u oba načina igre. Player je skriven jer otkriva pjesmu; voditelj ga može prikazati gumbom „Prikaži YouTube player”. Ako mobitel traži dodir u samom playeru, pojavi se sam. **Napomena:** uvjeti YouTubea traže vidljiv player, pa je skrivanje na odgovornost onoga tko objavljuje igru. Zaslon mora ostati uključen. Mobitel voditelja može naziv pjesme prikazati i u sistemskoj obavijesti za medije. ID-ovi videa su u bazi; za vlastite dodatke koristi samo službene videe koji dopuštaju ugradnju. Mogući su oglasi. Za pjesme iz vlastite liste bez polja `youtube` ploča otvara Spotify.

## Glazba sa Spotifyja

Spotify je samo rezerva: poveznica se pojavi kad YouTube ne može pustiti pjesmu, a za pjesme iz vlastite liste otvara ga ploča. Bez aplikacije koristi poveznicu „Otvori u pregledniku” ispod ploče. Potreban je Spotify račun; Premium nije uvjet, ali besplatni račun ima ograničenja (oglasi, na mobitelu često nasumični redoslijed). Pjesme iz početnog kataloga imaju točan ID u `public/spotify.js`, a pjesme iz vlastite liste otvaraju pretragu po naslovu i izvođaču.

Ugrađeni Spotify player, Web API i SDK namjerno se ne koriste: njihovi uvjeti zabranjuju igre i kvizove bez pismenog odobrenja Spotifyja.

## Vlastita glazba

Kreiraj JSON datoteku prema primjeru `public/example-deck.json`, najmanje 5 pjesama i barem onoliko koliko odabranih rundi:

```json
[
  {"title":"Naslov","artist":"Izvođač","year":1985}
]
```

Neobavezna polja: `country` (ISO kod, npr. `"HR"`), `genre` (`pop`, `rock`, `metal`, `dance`, `soul`, `hiphop`, `latin`, `folk`) i `youtube` (ID videa od 11 znakova). Tipovi igre i grupe definirani su u `public/filters.js`.

Učitaj listu pri kreiranju sobe, pa u DJ načinu pusti pjesmu preko Spotifyja ili odaberi lokalni audio. Za slušanje na daljinu svaki sudionik treba imati pristup istoj glazbi preko vlastitog autoriziranog izvora; ova aplikacija ne reproducira zaštićene snimke s interneta.

## Struktura

- `public/` — PWA (HTML, CSS, JavaScript, ikone, manifest, service worker)
- `supabase/schema.sql` — tablica privatnih soba i validirane RPC funkcije
- `tests/engine.test.js` — automatski testovi bodovanja, izvođača, brzine, skrivanja odgovora, DJ načina i tijeka igre
- `tests/schema.test.js` — testovi SQL sheme i usklađenosti s lokalnim engineom
- `scripts/serve.js` — lokalni razvojni server
- `.github/workflows/deploy.yml` — CI/CD za GitHub Pages

## Status i ograničenja

Automatski su testirani lokalni engine i SQL shema (u ugrađenom PostgreSQL-u). Oba načina igre provjerena su u desktop Chromiumu, a mrežni način protiv lokalne zamjene za Supabase. Pravi Supabase projekt, GitHub Pages te fizički iOS i Android uređaji još nisu testirani. U slučaju izlaska iz sobe igrač ostaje u popisu do završetka/prestanka igre; ponovno otvaranje aplikacije vraća sesiju (u lokalnom demu samo reload istog taba). Sobe se čiste prilikom kreiranja nove sobe nakon 24 sata od posljednje promjene. Ne postoji centralni audio streaming niti automatska reprodukcija komercijalnog kataloga.
