// Składa /protokol z dodatkami: bierze nietkniętą kopię public/protokol-app/index.html,
// dopisuje jeden tag <script> z public/protokol-dodatki/dodatki.js i zapisuje wynik
// do public/protokol-dodatki/index.html (plik generowany, w .gitignore).
// Uruchamiane automatycznie przed `npm run dev` i `npm run build`.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const katalog = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

const kopia = readFileSync(katalog('public/protokol-app/index.html'), 'utf8')
const skrypt = readFileSync(katalog('public/protokol-dodatki/dodatki.js'))
const wersja = createHash('sha256').update(skrypt).digest('hex').slice(0, 10)

for (const znacznik of ['</head>', '</body>']) {
  if (kopia.split(znacznik).length !== 2) {
    throw new Error(`protokol-dodatki: w kopii protokołu oczekiwano dokładnie jednego ${znacznik}`)
  }
}

// Stary nagłówek i stopka (z niepotwierdzonymi treściami) znikają od pierwszej klatki;
// nowe wstawia dodatki.js z /protokol-ramka/. Miejsce na nagłówek jest zarezerwowane, żeby strona nie skakała.
const styl =
  '<style id="pgd-ramka-styl">body>header,body>footer{display:none!important}' +
  'body::before{content:"";display:block;height:60px;border-bottom:1px solid #d7dce7;background:#fff}' +
  '@media (min-width:768px){body::before{height:72px}}' +
  'body.pgd-ramka::before{content:none}' +
  '@media print{body::before{content:none}}</style>'
const tag = `<script src="/protokol-dodatki/dodatki.js?v=${wersja}" defer></script>`
writeFileSync(
  katalog('public/protokol-dodatki/index.html'),
  kopia.replace('</head>', `${styl}</head>`).replace('</body>', `${tag}</body>`)
)
console.log(`protokol-dodatki: zbudowano /protokol z dodatkami (v=${wersja})`)
