/*
 * Dodatki do protokołu serwisowego (/protokol).
 *
 * Kopia protokołu w public/protokol-app/ zostaje nietknięta. Ten skrypt jest
 * dołączany do wygenerowanej wersji strony (scripts/protokol-dodatki.mjs) i
 * działa z zewnątrz: znajduje pola po ich podpowiedziach (placeholder) i
 * etykietach, a wartości wpisuje tak, jakby pisał człowiek, żeby React je
 * przyjął.
 *
 * 1. Kod pocztowy: po wyjściu z pola „Adres” lub „Miejscowość” pyta państwowy
 *    rejestr adresów (GUGiK UUG) i dopisuje kod za miejscowością.
 * 2. Nazwa pliku PDF: Protokol_RRRR-MM-DD_Nazwisko.
 * 3. Przycisk „+1 rok” przy terminie następnego badania.
 * 4. Klient z historii: dane klienta i kotła zapisane przy drukowaniu.
 *
 * Dane zostają w tej przeglądarce (localStorage, klucz protokolKlienci).
 * Klucza formSuggestions, którego używa protokół, skrypt nie dotyka.
 */
(function () {
  'use strict'

  var KLUCZ_HISTORII = 'protokolKlienci'
  var LIMIT_HISTORII = 300
  var UUG = 'https://services.gugik.gov.pl/uug/?request=GetAddress&address='
  // Punkt odniesienia: centrum Szczecina w układzie, w którym UUG zwraca x i y (metry).
  var SZCZECIN = [204141.77, 627275.75]
  var PROMIEN_KM = 80
  var KOD = /\b\d{2}-\d{3}\b/

  var POLA_KLIENTA = {
    clientName: 'Nazwa firmy/klienta',
    lastName: 'Nazwisko',
    firstName: 'Imię',
    address: 'Ulica i numer',
    city: 'Miasto',
    phone: '+48',
    boilerModel: 'Model kotła',
    serialNumber: 'Numer seryjny',
    yearProduction: 'Rok',
  }

  // ---------------------------------------------------------------- narzędzia

  function pole(nazwa) {
    return document.querySelector('input[placeholder="' + POLA_KLIENTA[nazwa] + '"]')
  }

  /** Pole daty w wierszu z podaną etykietą. */
  function poleDaty(etykieta) {
    var spany = document.querySelectorAll('span')
    for (var i = 0; i < spany.length; i++) {
      if (spany[i].textContent.trim() === etykieta) {
        var wiersz = spany[i].parentElement
        var input = wiersz && wiersz.querySelector('input[type="date"]')
        if (input) return input
      }
    }
    return null
  }

  function poleDatyUslugi() {
    var daty = document.querySelectorAll('input[type="date"]')
    return daty.length ? daty[daty.length - 1] : null
  }

  /** Wpisuje wartość tak, żeby React zauważył zmianę (natywny setter + zdarzenie input). */
  function ustaw(el, wartosc) {
    if (!el || el.value === wartosc) return
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, wartosc)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }

  function bezOgonkow(s) {
    return (s || '')
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
  }

  function el(tag, klasa, tekst) {
    var e = document.createElement(tag)
    if (klasa) e.className = klasa
    if (tekst != null) e.textContent = tekst
    return e
  }

  function przycisk(klasa, tekst, onClick) {
    var b = el('button', klasa, tekst)
    b.type = 'button'
    b.addEventListener('click', onClick)
    return b
  }

  function dzisiaj() {
    var d = new Date()
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  }

  function pad(n) {
    return (n < 10 ? '0' : '') + n
  }

  // ------------------------------------------------------------------- style

  function dodajStyle() {
    var css = [
      '.pgd-kod{margin:2px 0 4px 8.5rem;font-size:13px;line-height:1.35;color:#4b5563}',
      '@media (max-width:640px){.pgd-kod{margin-left:0}}',
      '.pgd-kod:empty{display:none}',
      '.pgd-kod button{display:inline-block;margin:4px 6px 0 0;padding:8px 10px;min-height:40px;border:1px solid #12245b;border-radius:4px;background:#f2f4f8;color:#12245b;font-size:13px;text-align:left;transition:background-color 150ms}',
      '.pgd-kod button:hover{background:#e3e7f0}',
      '.pgd-kod .pgd-ok{color:#166534}',
      // Nagłówek z logo: ekran i wydruk.
      '.pgd-naglowek{display:flex;align-items:center;gap:12px;margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid #d1d5db}',
      '.pgd-logo{width:56px;height:56px;object-fit:contain;flex:0 0 56px}',
      '.pgd-firma{font-size:18px;font-weight:700;color:#0b2d4a;line-height:1.2}',
      '.pgd-firma>span{display:block}',
      '.pgd-rownowaga{display:none}',
      '@media print{',
      '.pgd-naglowek{float:left;width:190px;height:36px;margin:0;padding:0;border:0;gap:8px}',
      '.pgd-logo{width:36px;height:36px;flex-basis:36px}',
      '.pgd-firma{font-size:12px;line-height:1.25}',
      '.pgd-rownowaga{display:block;float:right;width:190px;height:36px}',
      '}',
      // Sekcja części i kontroli: tylko ekran, wydruk bez zmian.
      '@media screen{',
      '.pgd-stos{flex-wrap:wrap;row-gap:4px}',
      '.pgd-stos>span:first-child{flex:1 0 100%}',
      '.pgd-stos>input[type="date"]{flex:1 1 140px;min-width:0}',
      '.pgd-stos>.relative{flex:1 1 auto}',
      '.pgd-check{min-height:40px;gap:10px}',
      '.pgd-check>input{width:22px;height:22px;flex:0 0 22px}',
      '.pgd-check>span{cursor:pointer}',
      '.pgd-czesci .space-y-1>.flex>.relative{flex:1 1 auto}',
      '}',
      '@media screen and (max-width:767px){.pgd-czesci{grid-template-columns:1fr;gap:20px}}',
      '.pgd-rok{flex:0 0 auto;padding:6px 12px;min-height:40px;border:1px solid #d7dce7;border-radius:4px;background:#fff;color:#12245b;font-size:13px;font-weight:600;white-space:nowrap;transition:background-color 150ms}',
      '.pgd-rok:hover{background:#f2f4f8}',
      '.pgd-hist-btn{padding:8px 14px;border:1px solid #d7dce7;border-radius:4px;background:#fff;color:#12245b;font-weight:600;transition:background-color 150ms}',
      '.pgd-hist-btn:hover{background:#f2f4f8}',
      // Reszta wyglądu protokołu w palecie nowej strony (DESIGN.md), tylko na ekranie.
      '@media screen{',
      '.pgd-tlo{background:#f2f4f8!important}',
      '.pgd-karta{border:1px solid #d7dce7;border-radius:8px;box-shadow:0 2px 12px rgb(11 23 56/.08)!important}',
      '.pgd-drukuj{background:#12245b!important;border-radius:4px!important;font-weight:600;transition:background-color 150ms}',
      '.pgd-drukuj:hover{background:#0b1738!important}',
      '.pgd-pasek{border-bottom-color:#d7dce7!important}',
      '}',
      '.pgd-panel{position:fixed;inset:0;z-index:1000;display:flex;align-items:flex-end;justify-content:center;background:rgba(17,24,39,.45)}',
      '@media (min-width:641px){.pgd-panel{align-items:center}}',
      '.pgd-okno{display:flex;flex-direction:column;width:100%;max-width:560px;max-height:88vh;background:#fff;border-radius:12px 12px 0 0;color:#111827}',
      '@media (min-width:641px){.pgd-okno{border-radius:12px}}',
      '.pgd-gora{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #e5e7eb}',
      '.pgd-gora strong{flex:1;font-size:16px}',
      '.pgd-zamknij{min-width:44px;min-height:44px;border:0;background:none;font-size:22px;line-height:1}',
      '.pgd-szukaj{margin:10px 14px;padding:10px 12px;border:1px solid #d7dce7;border-radius:4px;font-size:16px}',
      '.pgd-lista{flex:1;overflow-y:auto;padding:0 6px 6px}',
      '.pgd-wpis{display:flex;align-items:stretch;border-bottom:1px solid #f3f4f6}',
      '.pgd-wybierz{flex:1;padding:10px 8px;border:0;background:none;text-align:left;font-size:14px;line-height:1.4;color:inherit}',
      '.pgd-wybierz:active{background:#f2f4f8}',
      '.pgd-wybierz b{display:block;font-size:15px}',
      '.pgd-wybierz small{display:block;color:#6b7280;font-size:12px}',
      '.pgd-usun{min-width:44px;border:0;background:none;color:#b91c1c;font-size:13px}',
      '.pgd-pusto{padding:20px 14px;color:#6b7280;font-size:14px}',
      '.pgd-dol{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280}',
      '.pgd-dol button{padding:8px 10px;border:1px solid #fca5a5;border-radius:6px;background:#fff;color:#b91c1c;font-size:13px}',
      '#pgd-gora{position:sticky;top:0;z-index:40}',
      '@media print{#pgd-gora,#pgd-dol{display:none!important}}',
      '@media print{.pgd-kod,.pgd-rok,.pgd-hist-btn,.pgd-panel{display:none!important}}',
    ].join('\n')
    var s = el('style')
    s.textContent = css
    document.head.appendChild(s)
  }

  // ------------------------------------------------------------ kod pocztowy

  var ostatniAutoKod = null // kod wpisany przez skrypt; tylko taki wolno podmienić
  var pamiecZapytan = {}
  var licznikZapytan = 0
  var boxKodu = null

  /** Rozbija pole adresu na ulicę i numer domu; numer mieszkania odrzuca. */
  function rozbierzAdres(adres) {
    var a = (adres || '').trim()
    // „10/5”, „10 m. 5”, „10 m 5”, „10 lok. 5”, „10, m. 5”
    a = a.replace(/\s*\/\s*\d+\w*\s*$/, '').replace(/[\s,]+(m\.?|lok\.?|mieszk\.?)\s*\d+\w*\s*$/i, '')
    var m = a.match(/^(.*?)[\s,]*(\d+[a-zA-Z]?)$/)
    if (!m) return { ulica: a, numer: '' }
    return { ulica: m[1].trim(), numer: m[2] }
  }

  var PREFIKSY = /^(ul|al|aleja|pl|plac|os|osiedle|ks|gen|sw|im|bulw|rondo|skwer)$/

  function slowaUlicy(ulica) {
    return bezOgonkow(ulica)
      .replace(/[.,]/g, ' ')
      .split(/\s+/)
      .filter(function (w) {
        return w && !PREFIKSY.test(w)
      })
  }

  /** Czy ulica z rejestru odpowiada wpisanej (każde wpisane słowo musi tam być). */
  function ulicaPasuje(wpisana, zRejestru) {
    var szukane = slowaUlicy(wpisana)
    if (!szukane.length) return !zRejestru
    var slowa = bezOgonkow(zRejestru).replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean)
    function zgodne(s, w) {
      return s.length >= 3 ? w.indexOf(s) === 0 : w === s
    }
    // Ostatnie słowo (zwykle nazwisko patrona) musi się zgadzać: „Jana 5” nie może trafić w „Jana Pawła II 5”.
    if (!slowa.length || !zgodne(szukane[szukane.length - 1], slowa[slowa.length - 1])) return false
    return szukane.every(function (s) {
      return slowa.some(function (w) {
        return zgodne(s, w)
      })
    })
  }

  function miejscowoscBezKodu(wartosc) {
    return (wartosc || '').replace(KOD, '').replace(/\s{2,}/g, ' ').trim()
  }

  function zapytajRejestr(zapytanie) {
    if (pamiecZapytan[zapytanie]) return pamiecZapytan[zapytanie]
    var kontroler = 'AbortController' in window ? new AbortController() : null
    var czas = setTimeout(function () {
      if (kontroler) kontroler.abort()
    }, 6000)
    var p = fetch(UUG + encodeURIComponent(zapytanie), kontroler ? { signal: kontroler.signal } : {})
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status)
        return r.json()
      })
      .then(function (j) {
        clearTimeout(czas)
        var wyniki = j && j.results ? Object.keys(j.results).map(function (k) { return j.results[k] }) : []
        return wyniki.filter(function (w) {
          // Odpowiedź z zewnątrz: do formularza trafia tylko kod w formacie NN-NNN.
          if (!w || typeof w.code !== 'string' || !/^\d{2}-\d{3}$/.test(w.code)) return false
          if (typeof w.city !== 'string' || w.city.length > 80) return false
          if (w.street != null && (typeof w.street !== 'string' || w.street.length > 120)) return false
          if (String(w.number).length > 12) return false
          var km = Math.hypot(w.x - SZCZECIN[0], w.y - SZCZECIN[1]) / 1000
          return isFinite(km) && km <= PROMIEN_KM
        })
      })
    p.catch(function () {
      clearTimeout(czas)
      delete pamiecZapytan[zapytanie]
    })
    pamiecZapytan[zapytanie] = p
    return p
  }

  function opisWyniku(w) {
    return [w.street, w.number].filter(Boolean).join(' ') + ', ' + w.city
  }

  function wpiszKod(kod) {
    var city = pole('city')
    if (!city) return
    var nazwa = miejscowoscBezKodu(city.value)
    // Kolejność jak w adresie pocztowym: „71-324 Szczecin”.
    ustaw(city, nazwa ? kod + ' ' + nazwa : kod)
    ostatniAutoKod = kod
  }

  function pokazKod(tresc) {
    if (!boxKodu) return
    boxKodu.textContent = ''
    if (tresc) boxKodu.appendChild(tresc)
  }

  function sprawdzKod() {
    var adresEl = pole('address')
    var cityEl = pole('city')
    if (!adresEl || !cityEl) return
    var adres = rozbierzAdres(adresEl.value)
    var miasto = miejscowoscBezKodu(cityEl.value)
    var obecnyKod = (cityEl.value.match(KOD) || [])[0] || null

    if (!adres.numer || !miasto) {
      pokazKod(null)
      return
    }

    var zapytanie = adres.ulica ? miasto + ', ' + adres.ulica + ' ' + adres.numer : miasto + ' ' + adres.numer
    var nr = ++licznikZapytan

    zapytajRejestr(zapytanie).then(
      function (wyniki) {
        if (nr !== licznikZapytan) return // w międzyczasie zmieniono adres

        var pewne = wyniki.filter(function (w) {
          return (
            bezOgonkow(w.city) === bezOgonkow(miasto) &&
            String(w.number).toLowerCase() === adres.numer.toLowerCase() &&
            ulicaPasuje(adres.ulica, w.street)
          )
        })
        var kody = pewne
          .map(function (w) { return w.code })
          .filter(function (k, i, t) { return t.indexOf(k) === i })

        var frag = document.createDocumentFragment()

        if (kody.length === 1) {
          var kod = kody[0]
          var wolnoNadpisac = !obecnyKod || obecnyKod === ostatniAutoKod
          if (obecnyKod === kod) {
            frag.appendChild(el('span', 'pgd-ok', 'Kod ' + kod + ' zgodny z rejestrem adresów.'))
          } else if (wolnoNadpisac && document.activeElement !== cityEl) {
            wpiszKod(kod)
            frag.appendChild(el('span', 'pgd-ok', 'Dopisano kod ' + kod + ' (' + opisWyniku(pewne[0]) + ').'))
          } else {
            frag.appendChild(el('span', null, 'W rejestrze adresów: '))
            frag.appendChild(przycisk(null, 'Wpisz ' + kod, function () { wpiszKod(kod); sprawdzKod() }))
          }
          pokazKod(frag)
          return
        }

        // Niepewne albo kilka kodów: tylko propozycje do stuknięcia, z pełnym adresem z rejestru.
        var propozycje = (kody.length > 1 ? pewne : wyniki).slice(0, 4)
        if (!propozycje.length) {
          frag.appendChild(el('span', null, 'Nie znaleziono kodu dla tego adresu w rejestrze. Wpisz go ręcznie.'))
          pokazKod(frag)
          return
        }
        frag.appendChild(el('span', null, kody.length > 1 ? 'Kilka kodów, wybierz:' : 'Czy chodzi o:'))
        frag.appendChild(el('br'))
        propozycje.forEach(function (w) {
          frag.appendChild(
            przycisk(null, w.code + ' · ' + opisWyniku(w), function () {
              wpiszKod(w.code)
              pokazKod(el('span', 'pgd-ok', 'Wpisano kod ' + w.code + '.'))
            })
          )
        })
        pokazKod(frag)
      },
      function () {
        if (nr !== licznikZapytan) return
        pokazKod(el('span', null, 'Brak połączenia z rejestrem adresów. Kod można wpisać ręcznie.'))
      }
    )
  }

  function initKod() {
    var cityEl = pole('city')
    if (!cityEl) return
    // Wiersz „Miejscowość” leży w stałym kontenerze; ramka z kodem idzie zaraz pod nim.
    var wiersz = cityEl.closest('.flex.items-center') || cityEl.parentElement.parentElement
    boxKodu = el('div', 'pgd-kod')
    boxKodu.setAttribute('aria-live', 'polite')
    wiersz.parentNode.insertBefore(boxKodu, wiersz.nextSibling)

    document.addEventListener(
      'focusout',
      function (e) {
        if (e.target === pole('address') || e.target === pole('city')) {
          // Po wyborze z listy podpowiedzi React aktualizuje wartość chwilę później.
          setTimeout(sprawdzKod, 150)
        }
      },
      true
    )
  }

  // --------------------------------------------------------- nazwa pliku PDF

  var tytulOryginalny = null

  function nazwaPliku() {
    var data = (poleDatyUslugi() || {}).value || dzisiaj()
    var nazwisko = (pole('lastName') || {}).value || (pole('clientName') || {}).value || ''
    var czesc = bezOgonkow(nazwisko.trim())
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    if (czesc) czesc = czesc.charAt(0).toUpperCase() + czesc.slice(1)
    return 'Protokol_' + data + (czesc ? '_' + czesc : '')
  }

  function przedWydrukiem() {
    if (tytulOryginalny === null) tytulOryginalny = document.title
    document.title = nazwaPliku()
    zapiszKlienta()
  }

  function poWydruku() {
    if (tytulOryginalny !== null) {
      document.title = tytulOryginalny
      tytulOryginalny = null
    }
  }

  function initWydruk() {
    window.addEventListener('beforeprint', przedWydrukiem)
    window.addEventListener('afterprint', poWydruku)
    // Część przeglądarek mobilnych wywołuje beforeprint za późno: ustawiamy tytuł już przy kliknięciu.
    document.addEventListener(
      'click',
      function (e) {
        var b = e.target.closest && e.target.closest('button')
        if (b && b.textContent.indexOf('Drukuj') !== -1) przedWydrukiem()
      },
      true
    )
  }

  // ------------------------------------------------------------------ +1 rok

  function initRok() {
    var termin = poleDaty('Termin następnego badania:')
    if (!termin) return
    var b = przycisk('pgd-rok', '+1 rok', function () {
      var baza = (poleDatyUslugi() || {}).value || dzisiaj()
      var d = new Date(baza + 'T12:00:00')
      var dzien = d.getDate()
      d.setFullYear(d.getFullYear() + 1)
      if (d.getDate() !== dzien) d.setDate(0) // 29 lutego → 28 lutego
      ustaw(termin, d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()))
    })
    b.title = 'Rok od daty wykonania usługi'
    // Wiersz ma etykietę nad polem (initUklad), więc przycisk mieści się obok daty.
    termin.parentNode.appendChild(b)
  }

  // ------------------------------------------- układ sekcji części i kontroli

  /**
   * Tylko ekran: klasy pomocnicze dla stylów w @media screen. Wydruk zostaje bez zmian,
   * bo żadna z tych klas nie ma reguł dla druku, a React nie nadpisuje stałego className.
   */
  // ------------------------------------------------------- nagłówek z logo

  /**
   * Logo i nazwa firmy nad tytułem protokołu, widoczne także na wydruku (na prośbę właściciela).
   * Logo to plik, którego używa też kopia protokołu (wielkość liter ma znaczenie na Vercelu).
   */
  function initNaglowek() {
    var tytul = Array.prototype.find.call(document.querySelectorAll('h1'), function (h) {
      return h.textContent.trim() === 'Protokół Serwisowy'
    })
    if (!tytul) return
    var blokTytulu = tytul.parentElement
    var naglowek = el('div', 'pgd-naglowek')
    var logo = el('img', 'pgd-logo')
    logo.src = '/images/pol-gaz-logo.WebP'
    logo.alt = 'POL-GAZ'
    logo.width = 56
    logo.height = 56
    naglowek.appendChild(logo)
    var firma = el('span', 'pgd-firma')
    firma.appendChild(el('span', null, 'POL-GAZ'))
    firma.appendChild(document.createTextNode(' '))
    firma.appendChild(el('span', null, 'Wojciech Podporski'))
    naglowek.appendChild(firma)
    // Na wydruku nagłówek opływa tytuł z lewej, a ten pusty element z prawej, żeby tytuł
    // został na środku i protokół nie urósł (inaczej nie mieści się na jednej kartce A4).
    var rownowaga = el('div', 'pgd-rownowaga')
    rownowaga.setAttribute('aria-hidden', 'true')
    blokTytulu.parentNode.insertBefore(naglowek, blokTytulu)
    blokTytulu.parentNode.insertBefore(rownowaga, blokTytulu)
  }

  function initUklad() {
    var spany = document.querySelectorAll('span, div')
    var etykietyStos = [
      'Czas zadziałania czujnika ciągu kominowego:',
      'Termin następnego badania:',
      'Urządzenie jest:',
    ]
    for (var i = 0; i < spany.length; i++) {
      var tekst = spany[i].textContent.trim()
      if (spany[i].tagName === 'DIV' && tekst === 'Wymienione częsci:') {
        var siatka = spany[i].closest('.grid')
        if (siatka) siatka.classList.add('pgd-czesci')
      }
      if (spany[i].tagName === 'SPAN' && etykietyStos.indexOf(tekst) !== -1) {
        spany[i].parentElement.classList.add('pgd-stos')
      }
    }
    var siatkaCzesci = document.querySelector('.pgd-czesci')
    if (!siatkaCzesci) return
    Array.prototype.forEach.call(siatkaCzesci.querySelectorAll('input[type="checkbox"]'), function (box) {
      var wiersz = box.parentElement
      wiersz.classList.add('pgd-check')
      var opis = box.nextElementSibling
      // Opis nie jest <label>, więc stuknięcie w tekst niczego nie zaznaczało.
      if (opis) opis.addEventListener('click', function () { box.click() })
    })
  }

  // -------------------------------------------------------- klient z historii

  function czytajHistorie() {
    try {
      var h = JSON.parse(localStorage.getItem(KLUCZ_HISTORII) || '[]')
      return Array.isArray(h) ? h : []
    } catch (e) {
      return []
    }
  }

  function zapiszHistorie(h) {
    try {
      localStorage.setItem(KLUCZ_HISTORII, JSON.stringify(h.slice(0, LIMIT_HISTORII)))
    } catch (e) {
      /* pełna pamięć albo tryb prywatny: protokół działa dalej bez historii */
    }
    odswiezPrzyciskHistorii()
  }

  function kluczKlienta(p) {
    var osoba = bezOgonkow([p.lastName, p.firstName, p.clientName].join(' ')).replace(/\s+/g, ' ').trim()
    var adres = bezOgonkow(miejscowoscBezKodu(p.city) + ' ' + p.address).replace(/\s+/g, ' ').trim()
    return osoba + '|' + adres
  }

  function zapiszKlienta() {
    var p = {}
    Object.keys(POLA_KLIENTA).forEach(function (k) {
      var e = pole(k)
      p[k] = e ? e.value.trim() : ''
    })
    if (!p.lastName && !p.clientName && !p.address) return
    var klucz = kluczKlienta(p)
    var h = czytajHistorie().filter(function (w) {
      return kluczKlienta(w.pola || {}) !== klucz
    })
    h.unshift({ zapisano: dzisiaj(), pola: p })
    zapiszHistorie(h)
  }

  function wypelnij(p) {
    var zajete = Object.keys(POLA_KLIENTA).some(function (k) {
      var e = pole(k)
      return e && e.value.trim() && e.value.trim() !== (p[k] || '')
    })
    if (zajete && !window.confirm('W formularzu są już dane klienta. Zastąpić je danymi z historii?')) return false
    Object.keys(POLA_KLIENTA).forEach(function (k) {
      ustaw(pole(k), p[k] || '')
    })
    ostatniAutoKod = null
    pokazKod(null)
    return true
  }

  var przyciskHistorii = null

  function odswiezPrzyciskHistorii() {
    if (!przyciskHistorii) return
    var n = czytajHistorie().length
    przyciskHistorii.textContent = 'Klient z historii' + (n ? ' (' + n + ')' : '')
  }

  function opisKlienta(p) {
    var kto = [p.lastName, p.firstName].filter(Boolean).join(' ') || p.clientName || '(bez nazwiska)'
    var gdzie = [p.address, p.city].filter(Boolean).join(', ')
    var kociol = [p.boilerModel, p.phone].filter(Boolean).join(' · ')
    return { kto: kto, gdzie: gdzie, kociol: kociol }
  }

  function otworzHistorie() {
    var panel = el('div', 'pgd-panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-label', 'Klient z historii')
    var okno = el('div', 'pgd-okno')
    var gora = el('div', 'pgd-gora')
    gora.appendChild(el('strong', null, 'Klient z historii'))
    var zamknijBtn = przycisk('pgd-zamknij', '×', zamknij)
    zamknijBtn.setAttribute('aria-label', 'Zamknij')
    gora.appendChild(zamknijBtn)
    var szukaj = el('input', 'pgd-szukaj')
    szukaj.type = 'search'
    szukaj.placeholder = 'Szukaj: nazwisko, ulica, telefon, model'
    szukaj.autocomplete = 'off'
    var lista = el('div', 'pgd-lista')
    var dol = el('div', 'pgd-dol')
    dol.appendChild(el('span', null, 'Dane zapisują się przy drukowaniu, tylko na tym urządzeniu.'))
    dol.appendChild(
      przycisk(null, 'Wyczyść historię', function () {
        if (window.confirm('Usunąć wszystkich klientów z historii na tym urządzeniu?')) {
          zapiszHistorie([])
          rysuj()
        }
      })
    )

    function rysuj() {
      lista.textContent = ''
      var q = bezOgonkow(szukaj.value).replace(/\s+/g, ' ').trim()
      var h = czytajHistorie()
      var pasujace = h.filter(function (w) {
        if (!q) return true
        var p = w.pola || {}
        var tekst = bezOgonkow(Object.keys(p).map(function (k) { return p[k] }).join(' '))
        var cyfry = tekst.replace(/\s/g, '')
        return q.split(' ').every(function (s) {
          return tekst.indexOf(s) !== -1 || (/^\d+$/.test(s) && cyfry.indexOf(s) !== -1)
        })
      })
      if (!pasujace.length) {
        lista.appendChild(
          el('div', 'pgd-pusto', h.length ? 'Brak klientów pasujących do wyszukiwania.' : 'Historia jest pusta. Klient zapisze się, gdy wydrukujesz jego protokół.')
        )
        return
      }
      pasujace.forEach(function (w) {
        var p = w.pola || {}
        var o = opisKlienta(p)
        var wpis = el('div', 'pgd-wpis')
        var wybierz = przycisk('pgd-wybierz', null, function () {
          if (wypelnij(p)) zamknij()
        })
        wybierz.appendChild(el('b', null, o.kto))
        if (o.gdzie) wybierz.appendChild(el('span', null, o.gdzie))
        wybierz.appendChild(el('small', null, [o.kociol, 'ostatnio ' + (w.zapisano || '')].filter(Boolean).join(' · ')))
        var usun = przycisk('pgd-usun', 'Usuń', function () {
          if (!window.confirm('Usunąć „' + o.kto + '” z historii?')) return
          var klucz = kluczKlienta(p)
          zapiszHistorie(czytajHistorie().filter(function (x) { return kluczKlienta(x.pola || {}) !== klucz }))
          rysuj()
        })
        usun.setAttribute('aria-label', 'Usuń ' + o.kto + ' z historii')
        wpis.appendChild(wybierz)
        wpis.appendChild(usun)
        lista.appendChild(wpis)
      })
    }

    function zamknij() {
      document.removeEventListener('keydown', naKlawisz)
      panel.remove()
      if (przyciskHistorii) przyciskHistorii.focus()
    }

    function naKlawisz(e) {
      if (e.key === 'Escape') zamknij()
    }

    szukaj.addEventListener('input', rysuj)
    panel.addEventListener('click', function (e) {
      if (e.target === panel) zamknij()
    })
    document.addEventListener('keydown', naKlawisz)

    okno.appendChild(gora)
    okno.appendChild(szukaj)
    okno.appendChild(lista)
    okno.appendChild(dol)
    panel.appendChild(okno)
    document.body.appendChild(panel)
    rysuj()
    szukaj.focus()
  }

  function initHistoria() {
    var drukuj = Array.prototype.find.call(document.querySelectorAll('button'), function (b) {
      return b.textContent.indexOf('Drukuj') !== -1
    })
    if (!drukuj) return
    przyciskHistorii = przycisk('pgd-hist-btn', 'Klient z historii', otworzHistorie)
    drukuj.parentNode.insertBefore(przyciskHistorii, drukuj)
    // Klasy tylko dla stylów ekranowych (paleta nowej strony); wydruk ich nie używa.
    drukuj.classList.add('pgd-drukuj')
    drukuj.parentNode.classList.add('pgd-pasek')
    var karta = drukuj.closest('.max-w-4xl')
    if (karta) {
      karta.classList.add('pgd-karta')
      if (karta.parentElement) karta.parentElement.classList.add('pgd-tlo')
    }
    odswiezPrzyciskHistorii()
  }

  // ------------------------------------------- nagłówek i stopka nowej strony

  /*
   * Nagłówek i stopkę bierzemy z /protokol-ramka/ (zwykła strona Next.js z układem witryny),
   * więc menu i dane firmy są zawsze te same co na reszcie strony. Style nowej strony trafiają
   * do shadow DOM: nie dotykają formularza ani wydruku, a style protokołu nie psują nagłówka.
   */
  var RAMKA = '/protokol-ramka/'

  var ramkaDane = (function pobierzRamke() {
    if (!window.fetch || !document.body.attachShadow) return Promise.reject(new Error('stara przeglądarka'))
    return fetch(RAMKA, { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status)
        return r.text()
      })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html')
        var header = doc.querySelector('body > header')
        var footer = doc.querySelector('body > footer')
        if (!header || !footer) throw new Error('brak nagłówka lub stopki w ' + RAMKA)
        var arkusze = Array.prototype.map.call(doc.querySelectorAll('link[rel="stylesheet"]'), function (l) {
          return l.getAttribute('href')
        })
        // Tylko arkusze z tej samej domeny.
        arkusze = arkusze.filter(function (h) {
          return h && h.charAt(0) === '/' && h.charAt(1) !== '/'
        })
        return Promise.all(
          arkusze.map(function (h) {
            return fetch(h).then(function (r) {
              if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + h)
              return r.text()
            })
          })
        ).then(function (css) {
          return { header: header, footer: footer, css: css.join('\n') }
        })
      })
  })()
  // Błąd obsługuje initRamka; tu tylko wyciszamy „unhandled rejection” przed jej startem.
  ramkaDane.catch(function () {})

  var CSS_GOSPODARZA = [
    ':host{display:block;color:var(--color-tekst);font-family:var(--font-sans);font-size:1rem;line-height:1.6;text-align:left}',
    '@media (min-width:768px){:host{font-size:1.0625rem}}',
    // Pasek „Zadzwoń” u dołu ekranu jest dla klientów; w narzędziu właściciela zasłaniałby formularz.
    'footer{padding-bottom:0!important}',
  ].join('\n')

  function wstawWCien(host, element, css) {
    var cien = host.attachShadow({ mode: 'open' })
    var styl = document.createElement('style')
    styl.textContent = css + '\n' + CSS_GOSPODARZA
    cien.appendChild(styl)
    cien.appendChild(document.importNode(element, true))
  }

  function initRamka() {
    var staryNaglowek = document.querySelector('body > header')
    var staraStopka = document.querySelector('body > footer')
    ramkaDane.then(
      function (d) {
        // @font-face nie działa w shadow DOM (Chrome), więc kroje deklarujemy w dokumencie.
        // Nazwy rodzin (IBM Plex, Barlow) nie kolidują z krojem protokołu.
        var kroje = d.css.match(/@font-face\s*\{[^}]*\}/g) || []
        var cssCienia = d.css
          .replace(/@font-face\s*\{[^}]*\}/g, '')
          // Zmienne zadeklarowane tylko dla :root (np. rodziny krojów) muszą trafić też do :host.
          .replace(/:root(?![\w-])/g, ':host')
        var stylKrojow = el('style')
        stylKrojow.id = 'pgd-ramka-kroje'
        stylKrojow.textContent = kroje.join('\n')
        document.head.appendChild(stylKrojow)

        d.footer.querySelectorAll('a.fixed').forEach(function (a) {
          a.remove()
        })

        var gora = el('div')
        gora.id = 'pgd-gora'
        wstawWCien(gora, d.header, cssCienia)
        var dol = el('div')
        dol.id = 'pgd-dol'
        wstawWCien(dol, d.footer, cssCienia)

        if (staryNaglowek) staryNaglowek.parentNode.insertBefore(gora, staryNaglowek)
        else document.body.insertBefore(gora, document.body.firstChild)
        if (staraStopka) staraStopka.parentNode.insertBefore(dol, staraStopka.nextSibling)
        else document.body.appendChild(dol)
        document.body.classList.add('pgd-ramka')
      },
      function (e) {
        // Bez ramki protokół działa dalej; zdejmujemy tylko zarezerwowane miejsce na nagłówek.
        document.body.classList.add('pgd-ramka')
        if (window.console) console.warn('[protokol-dodatki] ramka', e)
      }
    )
  }

  // ------------------------------------------------------------------- start

  /** Czeka, aż React podepnie formularz; wcześniejsze zmiany w DOM zepsułyby hydratację. */
  function poHydratacji(gotowe) {
    var proby = 0
    ;(function sprawdz() {
      var adres = pole('address')
      var podpiety =
        adres &&
        Object.keys(adres).some(function (k) {
          return k.indexOf('__reactProps') === 0
        })
      if (podpiety) return gotowe()
      if (++proby < 200) setTimeout(sprawdz, 100)
    })()
  }

  poHydratacji(function () {
    var kroki = [dodajStyle, initRamka, initNaglowek, initUklad, initKod, initWydruk, initRok, initHistoria]
    kroki.forEach(function (krok) {
      try {
        krok()
      } catch (e) {
        // Błąd jednego dodatku nie może zablokować protokołu ani pozostałych dodatków.
        if (window.console) console.warn('[protokol-dodatki]', krok.name, e)
      }
    })
  })
})()
