/**
 * Fontes das peles dos handouts (prancheta E5-4). Só a página do
 * handout as usa; `next/font` hospeda e o navegador baixa ao abrir.
 */
import { Bebas_Neue, Cedarville_Cursive, Courier_Prime, Homemade_Apple, Kalam, Playfair_Display, Source_Serif_4 } from "next/font/google";

const cedarville = Cedarville_Cursive({ subsets: ["latin"], weight: "400", variable: "--hd-cedarville", display: "swap" });
const homemade = Homemade_Apple({ subsets: ["latin"], weight: "400", variable: "--hd-homemade", display: "swap" });
const kalam = Kalam({ subsets: ["latin"], weight: "400", variable: "--hd-kalam", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["700", "900"], variable: "--hd-playfair", display: "swap" });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--hd-source-serif", display: "swap" });
const bebas = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--hd-bebas", display: "swap" });
const courier = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], variable: "--hd-courier", display: "swap" });

export const fontesHandout = [cedarville, homemade, kalam, playfair, sourceSerif, bebas, courier].map((f) => f.variable).join(" ");
