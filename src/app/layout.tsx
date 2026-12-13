import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Exo_2, Orbitron, JetBrains_Mono, Teko, Oxanium } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SemDicaNativa } from "./_design/SemDicaNativa";
import "./globals.css";

/**
 * Tipografia da identidade Ruptura (Orbitron / Exo 2 / JetBrains Mono).
 * Servidas por `next/font` (auto-hospedadas, sem requisição externa em
 * runtime) e expostas como variáveis CSS — as folhas de estilo em
 * `src/app/_design/*.css` referenciam `var(--font-orbitron)` etc.
 *
 * Ficam no layout raiz porque tanto a tela de autenticação quanto a área
 * autenticada global as usam; as páginas de /dev e /admin continuam com
 * a fonte de sistema (não referenciam essas variáveis).
 */
const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["500", "700", "900"],
  variable: "--font-orbitron",
  display: "swap",
});

/**
 * Corpo de texto do VTT inteiro (`--font-corpo`). Era Rajdhani: estreita e
 * quadrada, cansava na leitura longa. A Forja e o Códex trocaram primeiro
 * (03/10/2026); o resto da mesa, o Console e a área global seguiram em
 * 05/10/2026, e a Rajdhani saiu do produto.
 */
const exo2 = Exo_2({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-corpo",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-mono",
  display: "swap",
  // Reserva monoespaçada medida (fontes-reserva.css): a da Arial saía até
  // 26% mais larga nas maiúsculas e o texto encolhia quando a fonte chegava.
  adjustFontFallback: false,
  fallback: ["Ruptura Mono Reserva", "Ruptura Mono Reserva Consolas", "Ruptura Mono Reserva Courier", "monospace"],
});

/**
 * Tipografia do design de dados (`chat % dice tray`): Chakra Petch para
 * display, Exo 2 (`--font-corpo`) para corpo — a mesma do resto da mesa.
 *
 * Inter saía daqui e foi REMOVIDA do produto: ela era o corpo do VTT
 * enquanto o Console escrevia em outra fonte, e as duas apareciam lado a
 * lado toda vez que alguém abria a ficha por cima do mapa. Uma fonte a
 * menos pra baixar também.
 */
const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-chakra",
  display: "swap",
});

/**
 * Tipografia do board "Chat Log" portada ao pé da letra: Teko (números
 * grandes dos cards do feed) e Oxanium (rótulos de estado). São as
 * fontes do protótipo que a autora refinou — o feed replica o board.
 */
const teko = Teko({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-teko",
  display: "swap",
  // Uma reserva por peso, medida em maiúsculas (fontes-reserva.css): a
  // única da Arial errava até 16% no 700 e os títulos mudavam de largura.
  adjustFontFallback: false,
  fallback: ["Ruptura Teko Reserva", "sans-serif"],
});

const oxanium = Oxanium({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-oxanium",
  display: "swap",
  // Reserva medida por peso (fontes-reserva.css), como em _design/oxanium.ts.
  adjustFontFallback: false,
  fallback: ["Ruptura Oxanium Reserva", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Ruptura VTT",
  description: "Ruptura VTT — mesa virtual de Ruptura.",
};

/**
 * No celular, a barra do navegador (e a área atrás do notch no iOS)
 * pinta com `theme-color`. Sem ele vinha branca/cinza por cima de um app
 * todo escuro — o mesmo #07090f do fundo do login e da área global.
 * Largura/escala continuam os padrões do Next (`device-width`, 1).
 */
export const viewport: Viewport = {
  themeColor: "#07090f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${orbitron.variable} ${jetbrainsMono.variable} ${chakraPetch.variable} ${exo2.variable} ${teko.variable} ${oxanium.variable}`}>
      {/* suppressHydrationWarning: extensões de navegador (ex.: ColorZilla/Grammarly)
          injetam atributos no <body> antes do React hidratar (ex.: cz-shortcut-listen) —
          falso positivo de mismatch, não um bug do app. Ver https://react.dev/link/hydration-mismatch */}
      <body suppressHydrationWarning>
        {children}
        <SemDicaNativa />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
