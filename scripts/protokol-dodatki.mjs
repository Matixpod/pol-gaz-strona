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

if (kopia.split('</body>').length !== 2) {
  throw new Error('protokol-dodatki: w kopii protokołu oczekiwano dokładnie jednego </body>')
}

const tag = `<script src="/protokol-dodatki/dodatki.js?v=${wersja}" defer></script>`
writeFileSync(katalog('public/protokol-dodatki/index.html'), kopia.replace('</body>', `${tag}</body>`))
console.log(`protokol-dodatki: zbudowano /protokol z dodatkami (v=${wersja})`)
