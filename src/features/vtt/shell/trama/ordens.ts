/** O que um Nó controlado mostra de cada porta, luz e câmera, e a ordem que o botão dá. */
import type { EstadoPorta } from "../../dominio/paredes";
import type { LigacaoMapa, PontoDoMapa } from "../../dominio/trama";
import type { ControleVisto, OrdemTrama } from "../../dominio/tramaSessao";

/** Como a coisa está no mapa agora. `null` = não existe mais. */
export interface EstadoNoMapa { ponto: PontoDoMapa; porta?: EstadoPorta; acesa?: boolean }
export interface OrdemPossivel { liga: LigacaoMapa; chave: string; nome: string; estado: string; cor: "" | "vv" | "tr"; ponto: PontoDoMapa; porta?: EstadoPorta; acesa?: boolean; rotulo: string; titulo: string; ordem: OrdemTrama }

const NOME = { porta: "Porta", sala: "Luz", foco: "Foco de luz", camera: "Câmera" };
const DA_PORTA: Record<EstadoPorta, string> = { aberta: "Aberta", fechada: "Fechada", trancada: "Trancada", secreta: "Fechada" };

export function ordensDe(c: ControleVisto, estado: (l: LigacaoMapa) => EstadoNoMapa | null, vendo: { no: string; camera: string } | null): OrdemPossivel[] {
  const l = c.liga.flatMap((liga) => { const e = liga.k === "token" ? null : estado(liga); return e && liga.k !== "token" ? [{ liga, e }] : []; })
    // A câmera fica junto da imagem dela.
    .sort((a, b) => Number(b.liga.k === "camera") - Number(a.liga.k === "camera"));
  const conta: Record<string, number> = {};
  return l.map(({ liga, e }): OrdemPossivel => {
    const iguais = l.filter((x) => x.liga.k === liga.k).length, i = (conta[liga.k] = (conta[liga.k] ?? 0) + 1);
    const nome = liga.k === "camera" && liga.n ? liga.n : `${NOME[liga.k]}${iguais > 1 ? ` ${i}` : ""}`, no = c.no, base = { liga, nome, ...e };
    if (liga.k === "porta") {
      const aberta = e.porta === "aberta", rotulo = aberta ? "Fechar" : "Abrir";
      return { ...base, chave: `porta:${liga.id}`, estado: DA_PORTA[e.porta ?? "fechada"], cor: aberta ? "vv" : e.porta === "trancada" ? "tr" : "", rotulo, titulo: `${rotulo} ${nome}`, ordem: { k: "porta", no, id: liga.id, abrir: !aberta } };
    }
    if (liga.k === "camera") {
      const vejo = vendo?.no === no && vendo.camera === liga.id;
      return { ...base, chave: `camera:${liga.id}`, estado: vejo ? "Você está vendo" : "Ligada", cor: vejo ? "vv" : "", rotulo: vejo ? "Girar" : "Ver", titulo: `${vejo ? "Girar" : "Ver"} ${nome}`, ordem: vejo ? { k: "girar", no, camera: liga.id, dir: liga.dir } : { k: "ver", no, camera: liga.id } };
    }
    const rotulo = e.acesa ? "Apagar" : "Acender", ligar = !e.acesa;
    return {
      ...base, chave: liga.k === "foco" ? `foco:${liga.id}` : `sala:${liga.p.q},${liga.p.r}`, estado: e.acesa ? "Acesa" : "Apagada", cor: "", rotulo, titulo: `${rotulo} ${nome}`,
      ordem: liga.k === "foco" ? { k: "foco", no, id: liga.id, ligar } : { k: "sala", no, p: liga.p, ligar },
    };
  });
}
