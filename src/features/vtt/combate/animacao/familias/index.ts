/** Qual cena cada habilidade do Arsenal 1.5 toca. */

import type { FamiliaMontada, Montador, NomeDaFamilia, ParaMontar } from "./base";
import { brasa, espectro, fulminante, labareda, ruina, sombra, vibora, vigilia, voragem } from "./cristal";
import { disruptor, feixe, neurochoque, voltaica } from "./energia";
import { ariete, martelo, punho, sismico, uppercut, varredura } from "./knockout";
import { chamada, revenant, sintonia } from "./laminas";
import { aberto, aftershock, concentrado, deadlock, serpentina, striker } from "./tiros";

/** Numa função: o motor e as cenas se importam um ao outro. */
const familias = (): Record<NomeDaFamilia, Montador> => ({
  sintonia, revenant, chamada, striker, serpentina, aftershock, deadlock, aberto, concentrado, punho, varredura, uppercut, ariete, martelo, sismico, feixe, disruptor, voltaica, neurochoque, vibora, espectro, brasa, labareda, voragem, fulminante, vigilia, sombra, ruina,
});
/** `null`: neste desfecho, vale a cena comum da arma. */
export const montarFamilia = (x: ParaMontar): FamiliaMontada | null => familias()[x.f.nome](x);
