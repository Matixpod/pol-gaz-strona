import type { Metadata } from 'next'

// Źródło nagłówka i stopki dla /protokol. Skrypt public/protokol-dodatki/dodatki.js pobiera tę stronę
// i przenosi z niej <header>, <footer> i style do kopii protokołu, więc protokół ma zawsze
// to samo menu i te same dane firmy co reszta strony. Strona nie jest przeznaczona dla odwiedzających.
export const metadata: Metadata = {
  title: 'Ramka protokołu – POL-GAZ Szczecin',
  robots: { index: false, follow: false },
}

export default function RamkaProtokolu() {
  return <div className="kontener py-10 text-tekst-2">Strona techniczna protokołu serwisowego.</div>
}
