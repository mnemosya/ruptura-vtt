import "server-only";

/**
 * Quem ainda pode mexer no dano rolado antes de ele entrar.
 *
 * Marcar Ponto Fraco não muda o dano, então não segura nada: fica
 * disponível no cartão, na mesma rodada, com o dano já aplicado.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { applyGmDamage, normalizeCharacter } from "@/lib/character";
import { classResource, progression, reached, readClassPlay } from "@/lib/character/classManagement";
import { getCharacterForCampaign } from "@/lib/character/storage";
import type { Character } from "@/lib/character/types";
import type { Campaign, TableLogEntry } from "@/lib/table";
import { lerTrilhaDaCenaAtiva } from "@/lib/vtt/sceneStorage";
import { projetarEntrada, type VezNoDano } from "../feed/contratos";
import { calcularDano } from "./calculoDano";
import { seguirSem } from "@/lib/logger";

export type OpcaoHabilidadeClasse = {
  id: string; nome: string; confirmacao?: string; dados?: number[];
  /** Só nas habilidades de ataque: o que o cartão diz e o botão faz. */
  custo?: string; texto?: string; botao?: string;
  /** PV do alvo com e sem a redução. */
  previa?: { pv: number; sem: number; usando: number };
};

type Progressao = NonNullable<ReturnType<typeof progression>>;
type Estado = ReturnType<typeof readClassPlay>;
type Trilha = { rodada?: number } | null;

const REGIAO: Record<string, string> = { cabeca: "cabeça", tronco: "tronco", bracos: "braços", pernas: "pernas" };
const COM_ARTIGO: Record<string, string> = { cabeca: "a cabeça", tronco: "o tronco", bracos: "os braços", pernas: "as pernas" };
const COMPROMETIDA: Record<string, string> = {
  bracos: "Braços: −1 em ataques e manobras com os membros atingidos.",
  pernas: "Pernas: metade do deslocamento, sem deslocamento gratuito.",
  tronco: "Tronco: sem recuperação de PV nem redução de dano.",
  cabeca: "Cabeça: −1 em ações ofensivas, sem Reações ofensivas.",
};

function rodadaDe(campanha: Pick<Campaign, "current_round">, rodadaDaFicha: number | undefined, rodadaDaTrilha: number | undefined): number {
  return rodadaDaTrilha ?? Math.max(campanha.current_round, rodadaDaFicha ?? 1);
}
/** Cena e rodada do ataque: "uma vez por rodada" não vale para um cartão antigo. */
export function momentoDoAtaque(campanha: Pick<Campaign, "current_scene" | "current_round">, rodadaDaFicha?: number, rodadaDaTrilha?: number): string {
  return `${campanha.current_scene}:${rodadaDe(campanha, rodadaDaFicha, rodadaDaTrilha)}`;
}
/** A ficha situada na cena e na rodada da mesa — é nelas que os usos se renovam. */
export function situarFicha(ficha: Character, campanha: Pick<Campaign, "current_scene" | "current_round">, trilha: Trilha): Character {
  return { ...ficha, current_scene: campanha.current_scene, current_round: rodadaDe(campanha, ficha.current_round, trilha?.rodada) };
}
export const lerTrilha = (campaignId: string) => lerTrilhaDaCenaAtiva(campaignId).catch(seguirSem("decisaoDano.lerTrilhaDaCenaAtiva", null)) as Promise<Trilha>;

/** Habilidades que mudam o dano já rolado, na ordem em que o cartão as mostra. */
export function opcoesDoAtaque(log: TableLogEntry, characterId: string, p: Progressao, st: Estado, dadoDeManobra?: number): OpcaoHabilidadeClasse[] {
  const cartao = projetarEntrada(log);
  if (cartao?.kind !== "ataque" || !cartao.contestado) return [];
  const rank = p.ranking;
  const regiao = typeof log.payload.regiao === "string" && REGIAO[log.payload.regiao] ? log.payload.regiao : null;
  const usados = new Set(cartao.efeitosClasse?.map((efeito) => efeito.id));
  const opcoes: OpcaoHabilidadeClasse[] = [];
  const aguardando = cartao.estado === "aguardando_aplicacao";
  const dissecador = cartao.atacanteCharacterId === characterId && p.classe_id === "combatente" && p.subclasse_id === "dissecador" &&
    reached(rank, "E") && !!cartao.alvoCharacterId && !!regiao;
  const marca = dissecador ? st.marcas?.[cartao.alvoCharacterId!] : undefined;

  if (aguardando && cartao.atacanteCharacterId === characterId) {
    if (p.classe_id === "cacador" && p.subclasse_id === "assassino" && reached(rank, "E") && !st.uses["round:preciso"] && !usados.has("golpe_preciso")) {
      opcoes.push({ id: "golpe_preciso", nome: "Golpe Preciso", confirmacao: "O alvo não estava ciente da presença do atacante",
        texto: "O alvo não estava ciente da sua presença.", botao: `Somar ${reached(rank, "A") ? 3 : reached(rank, "C") ? 2 : 1}d4` });
    }
    if (p.classe_id === "combatente" && p.subclasse_id === "brutalista" && reached(rank, "E") && !st.uses["round:maoPesada"] && !usados.has("rerrolar_dano")) {
      const dados = [...cartao.dadosDano, ...(cartao.dadosDanoClasse ?? []).map((dado) => dado.valor)];
      if (dados.length) opcoes.push({ id: "rerrolar_dano", nome: "Rerrolar Dano", dados,
        texto: dados.length > 1 ? "Escolha um dado para rolar de novo. Fica o maior resultado." : "Rola o dado de novo. Fica o maior resultado." });
    }
    if (dissecador && reached(rank, "C") && st.resource > 0 && !st.uses["round:comprometer"] && !usados.has("comprometer_regiao") &&
        marca?.regiao === regiao && !log.payload.pontoFracoMarcadoNesteAtaque) {
      opcoes.push({ id: "comprometer_regiao", nome: "Comprometer Região", custo: "1 Dado de Manobra",
        texto: COMPROMETIDA[regiao!], botao: `Somar 1d${dadoDeManobra ?? 6} e comprometer` });
    }
  }
  if (dissecador && !st.uses["round:pontoFraco"] && !usados.has("marcar_ponto_fraco") && marca?.regiao !== regiao &&
      (aguardando ? !cartao.danoDireto : log.payload.momento === `${st.scene}:${st.round}`)) {
    opcoes.push({ id: "marcar_ponto_fraco", nome: "Marcar Ponto Fraco", texto: `Marca ${COM_ARTIGO[regiao!]} até o fim da cena.`, botao: `Marcar ${REGIAO[regiao!]}` });
  }
  if (aguardando && cartao.alvoCharacterId === characterId && p.classe_id === "vanguarda" && !log.payload.reducaoClasse && Number(log.payload.dano) > 0) {
    if (p.subclasse_id === "colosso" && reached(rank, "E") && st.vanguarda?.centro !== st.round && st.resource > 0 && !st.uses["round:absorver"]) {
      opcoes.push({ id: "absorver_impacto", nome: "Absorver Impacto", custo: "1 Ímpeto", botao: "Absorver" });
    }
    if (p.subclasse_id === "berserker" && reached(rank, "C") && st.resource >= 2 && st.vanguarda?.furia && !st.uses["scene:negar"]) {
      opcoes.push({ id: "negar_a_dor", nome: "Negar a Dor", confirmacao: "O ataque veio de uma criatura hostil",
        custo: "2 Ímpetos", texto: "Você sofre metade da perda de PV.", botao: "Negar a Dor" });
    }
  }
  return opcoes;
}

/** As opções de uma ficha neste ataque, já com a prévia de PV de quem vai se defender. */
export async function opcoesDaFicha(log: TableLogEntry, characterId: string, ficha: Character): Promise<OpcaoHabilidadeClasse[]> {
  const p = progression(ficha);
  if (!p) return [];
  const opcoes = opcoesDoAtaque(log, characterId, p, readClassPlay(ficha), classResource(ficha).die);
  const defensivas = opcoes.filter((o) => o.id === "absorver_impacto" || o.id === "negar_a_dor");
  if (!defensivas.length) return opcoes;
  const personagem = normalizeCharacter(ficha);
  const dano = Number(log.payload.dano);
  const escopo = { cena: ficha.current_scene ?? 1, rodada: ficha.current_round ?? 1 };
  const pvCom = async (reducaoClasse?: string) => {
    const c = await calcularDano(personagem, { ...log.payload, reducaoClasse }, dano, escopo);
    return applyGmDamage(c.personagem, "pv", c.danoFinal, new Date().toISOString());
  };
  const sem = await pvCom();
  // A armadura segurou tudo: não há perda de PV para reduzir.
  if (sem.after === sem.before) return opcoes.filter((o) => !defensivas.includes(o));
  for (const o of defensivas) {
    o.previa = { pv: sem.before, sem: sem.after, usando: (await pvCom(o.id)).after };
    if (o.id === "absorver_impacto") o.texto = `Reduz a perda de PV em ${Math.max(0, personagem.atributos.corpo)} (Corpo).`;
  }
  return opcoes.filter((o) => !o.previa || o.previa.usando > o.previa.sem);
}

/** De quem é a vez antes de o dano entrar. Quem atacou decide primeiro; quem se defende vê o dano final. */
export async function decisaoPendente(campaignId: string, log: TableLogEntry, campanha: Campaign): Promise<VezNoDano | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select("character_id")
    .eq("campaign_id", campaignId).eq("type", "attack_ability_declined")
    .eq("payload->>workflowId", String(log.payload.workflowId ?? log.id));
  if (error) throw new Error(error.message);
  const dispensaram = new Set((data ?? []).map((d) => d.character_id as string));
  const trilha = await lerTrilha(campaignId);
  for (const [papel, id] of [["atacante", log.payload.atacanteCharacterId], ["alvo", log.payload.alvoCharacterId]] as const) {
    if (typeof id !== "string" || dispensaram.has(id)) continue;
    const registro = await getCharacterForCampaign(campaignId, id);
    if (!registro || registro.archived_at) continue;
    const opcoes = await opcoesDaFicha(log, id, situarFicha(registro.payload, campanha, trilha));
    if (opcoes.some((o) => o.id !== "marcar_ponto_fraco")) {
      return { characterId: id, nome: registro.name, papel, ehPn: registro.payload.metadados?.tipo_personagem === "pn" };
    }
  }
  return null;
}
