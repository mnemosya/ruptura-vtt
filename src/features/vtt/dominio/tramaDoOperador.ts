/**
 * O QUE O OPERADOR PODE FAZER: o cartão de cada peça, as ações da barra e
 * o caminho do avatar, só com o que a Sessão dele já revelou. Módulo puro;
 * quem confere de verdade é a mesa do narrador (`impedimento`).
 */
import { ACOES_TRAMA, CLASSES_TRAMA, ESPACOS_POR_PA, NOME_PERICIA_TRAMA, type AcaoTramaId } from "../../../lib/rulesetV12/trama";
import { alcance, caminhoAte, chave, distancia, ehDefesa, ehNo, espacoDe, FAMILIA, FAMILIA_CURTA, type Alcance, type Espaco, type Grade } from "./trama";
import type { NomeDaPeca, PecaDaMalha } from "./tramaDesenho";
import {
  alcanceVisto, aoLado, cdDe, custoDe, emEspacos, emRodadas, gradeVista, marcaDe, restam, rotaAte, vantagemDe,
  type AcaoPedida, type CustoTrama, type SessaoVista, type Trama, type TramaVista,
} from "./tramaSessao";

/** Tudo o que a tela precisa para desenhar e agir, a partir do que chegou do banco. */
export interface Olhar { s: SessaoVista; g: Grade; ate: Alcance; rodada: number | null; classe: TramaVista["classe"] }
export function olhar(v: Pick<TramaVista, "classe">, s: SessaoVista, rodada: number | null): Olhar {
  const g = gradeVista(s);
  return { s, g, ate: alcanceVisto(s, g), rodada, classe: v.classe };
}

export interface OpcaoDaPeca {
  /** `controle` abre a janela; `gatilho` pede o texto do vírus antes. */
  acao: AcaoPedida | "controle";
  titulo: string;
  detalhe: string;
  custo: CustoTrama | null;
  /** RAM insuficiente. */
  falta: boolean;
  alvo?: string;
  rota?: string[];
}
export interface CartaoDaPeca { nome: string; sub: string; cor: "" | "am" | "ve" | "vv" | "dg"; info: string; primaria: OpcaoDaPeca | null; lista: OpcaoDaPeca[] }

/** O que cada ação faz, em uma linha. */
const EFEITO: Partial<Record<AcaoPedida, string>> = {
  corromper_dados: "Inutiliza os arquivos · +1 Rastro", extrair_dados: "Copia para o seu inventário digital · +1 Rastro", forcar_rota: "Ignora trilha e Bloqueios",
  examinar: "Defesas, armadilhas e Conexões", instalar_virus: "Sabotagem com um gatilho · +1 Rastro", travar_acesso: "Ergue uma barreira por 6 rodadas · +1 Rastro",
  forjar_credencial: "Cria credenciais reconhecidas pela rede · +1 Rastro", modificar_assinatura: "Atribui suas ações a outro ID · +1 Rastro", apagar_rastros: "Remove o seu Rastro",
  expor_nucleo: "+1 de vantagem contra ela", ofuscar: "Não ataca por 1 rodada", despistar: "Confunde o rastreamento", senha: "Supera sem teste",
};
const PASSO_MAXIMO = ESPACOS_POR_PA + 1;

/** A Trama do jeito que o operador conhece, no formato que as regras leem. */
const conhecida = (o: Olhar): Trama => ({
  id: "", nome: "", classe: o.classe, auto: false, malha: { els: o.s.els, trs: [], cons: [] }, estado: { det: 0, alerta: false, nos: o.s.els, sessoes: {} },
}) as unknown as Trama;
/** CD e vantagem do teste desta ação. */
export function testeDe(o: Olhar, acao: AcaoTramaId, alvo?: string): { cd: number | null; contra?: string; vantagem: number } {
  const t = conhecida(o);
  return { ...cdDe(t, acao, alvo), vantagem: vantagemDe(t, o.s.privado ? { desc: o.s.privado.desc } : null, acao, alvo, o.rodada) };
}
export const bonusDe = (s: SessaoVista, acao: AcaoTramaId) => { const p = ACOES_TRAMA[acao].pericia; return p ? (s.privado?.mente ?? 0) + (s.privado?.pericias[p] ?? 0) : 0; };
const conhece = (s: SessaoVista, acao: AcaoTramaId) => !ACOES_TRAMA[acao].comando || !s.privado?.comandos || s.privado.comandos.includes(acao);

export function opcao(o: Olhar, acao: AcaoPedida, alvo?: string, detalhe?: string): OpcaoDaPeca {
  const custo = custoDe(acao, o.s.privado ?? null, alvo);
  const titulo = acao === "senha" ? "Usar uma senha" : acao === "credencial" ? "Usar uma credencial" : acao === "ordem" || acao === "desfazer" ? "" : ACOES_TRAMA[acao].nome;
  return { acao, titulo, detalhe: detalhe ?? EFEITO[acao] ?? "", custo, falta: custo.ram > o.s.ram, alvo };
}
/** "Tecnomagia +6 · +1 de vantagem · +1 Rastro" */
export function doTeste(o: Olhar, acao: AcaoTramaId, alvo?: string): string {
  const a = ACOES_TRAMA[acao], v = testeDe(o, acao, alvo).vantagem;
  return [a.pericia ? `${NOME_PERICIA_TRAMA[a.pericia]} +${bonusDe(o.s, acao)}` : "", v ? `+${v} de vantagem` : "", a.comando && acao !== "apagar_rastros" ? "+1 Rastro" : ""].filter(Boolean).join(" · ");
}
export const avancar = (rota: string[], titulo?: string): OpcaoDaPeca => {
  const r = rota.slice(0, PASSO_MAXIMO);
  return { acao: "avancar", titulo: titulo ?? `Avançar ${emEspacos(r.length - 1)}`, detalhe: "", custo: { pa: ACOES_TRAMA.avancar.pa, ram: 0 }, falta: false, rota: r };
};

const visto = (s: SessaoVista) => (k: string) => s.vista[k] !== undefined;
/** Caminho até o espaço ao lado da peça. `null` = nada leva até lá agora. */
export const rotaPara = (o: Olhar, id: string) => rotaAte(o.g, o.ate, visto(o.s), chave(o.s.els[id].c));
export const rotaAoEspaco = (o: Olhar, k: string) => (o.ate[k] ? caminhoAte(o.ate, k) : null);
export const perto = (o: Olhar, id: string) => aoLado(o.g, o.s.pos, chave(o.s.els[id].c));
export const controleDe = (o: Olhar, id: string) => { const c = o.s.privado?.ctrl.find((x) => x.no === id); return c && restam(c.prazo, o.rodada) ? c : null; };
export const controlesVivos = (s: SessaoVista, rodada: number | null) => (s.privado?.ctrl ?? []).filter((c) => restam(c.prazo, rodada) > 0);

/** Nome e legenda embaixo de cada peça. */
export function nomeDaPeca(o: Olhar, id: string): NomeDaPeca {
  const e = o.s.els[id];
  if (!e.t) return { nome: "", sub: "" };
  const c = controleDe(o, id), marca = marcaDe(e, o.rodada);
  if (c) return { nome: e.n, sub: emRodadas(restam(c.prazo, o.rodada)), cor: "vv" };
  if (marca) return { nome: e.n, sub: marca.t, cor: marca.cor, aberta: e.t === "blo" && !!e.ab };
  if (e.t === "blo") return { nome: e.n, sub: `CD ${e.cd ?? CLASSES_TRAMA[o.classe].cd}`, cor: "am" };
  if (e.doc !== undefined || o.s.privado?.ext[id]) return { nome: e.n, sub: "Dados extraídos", cor: "ve" };
  return { nome: e.n, sub: e.t === "tra" || FAMILIA_CURTA[e.t] === e.n ? "" : FAMILIA_CURTA[e.t] };
}

/** Peças fixas da malha. Sentinelas e Admins são desenhados por cima, como tokens. */
export function pecasVistas(s: SessaoVista): Record<string, PecaDaMalha> {
  return Object.fromEntries(Object.entries(s.els).filter(([, e]) => !e.t || !ehDefesa(e.t)).map(([id, e]) => [id, { t: e.t, c: e.c, nv: e.nv, muro: e.muro }]));
}
export const defesasVistas = (s: SessaoVista) => Object.entries(s.els).filter(([, e]) => e.t && ehDefesa(e.t));
export function nivelDoEspaco(s: SessaoVista): (c: Espaco) => number {
  return (c) => {
    const k = chave(c);
    if (s.vista[k] !== undefined) return s.vista[k];
    let m: string | null = null;
    for (const q of Object.keys(s.vista)) if (!m || distancia(espacoDe(q), c) < distancia(espacoDe(m), c)) m = q;
    return m ? s.vista[m] : s.nivel;
  };
}

export function cartaoDe(o: Olhar, id: string): CartaoDaPeca | null {
  const { s, rodada } = o, e = s.els[id], p = s.privado;
  if (!e) return null;
  const mente = Math.max(1, (p?.mente ?? 0) * 2), vigia = p && !restam(p.moni[id], rodada) ? [opcao(o, "monitorar", id, `Vigia por ${emRodadas(mente)}`)] : [];
  if (e.t && ehDefesa(e.t)) {
    const marca = marcaDe(e, rodada), nela = e.nv === s.nivel;
    return {
      nome: e.n, sub: marca?.t ?? `Nível ${e.nv}`, cor: marca?.cor ?? "dg", info: "", primaria: null,
      lista: [...(nela ? [
        opcao(o, "pulso_sinaptico", id, `Mente + ${restam(e.exposta, rodada) ? 2 : 1}d6 de dano psíquico`), opcao(o, "expor_nucleo", id), opcao(o, "ofuscar", id), opcao(o, "despistar", id),
      ] : []), ...vigia],
    };
  }
  const aqui = perto(o, id), rota = aqui ? null : rotaPara(o, id), lista: OpcaoDaPeca[] = [];
  let primaria: OpcaoDaPeca | null = null;
  const cmd = (a: AcaoTramaId) => (conhece(s, a) ? opcao(o, a, id) : null), comTeste = (a: AcaoTramaId) => (conhece(s, a) ? opcao(o, a, id, doTeste(o, a, id)) : null);
  const mais = (...l: (OpcaoDaPeca | null)[]) => { for (const x of l) if (x) lista.push(x); };

  if (!aqui) {
    if (rota) primaria = avancar(rota);
    else {
      // Um Bloqueio ativo está no meio do caminho: leva até ele.
      const ate = Object.keys(s.els).filter((k) => k !== id && s.els[k].t === "blo" && !s.els[k].ab).map((k) => rotaPara(o, k)).filter((r): r is string[] => !!r && r.length > 1).sort((a, b) => a.length - b.length)[0];
      if (ate) primaria = avancar(ate, "Avançar até o Bloqueio");
    }
  }
  if (!e.t) return { nome: "Não identificado", sub: rota ? `A ${emEspacos(rota.length - 1)}` : "", cor: "", info: "", primaria, lista };

  const aberto = e.t === "blo" && !!e.ab, travado = restam(e.trava, rodada) > 0, c = controleDe(o, id), abre: OpcaoDaPeca = { acao: "controle", titulo: "Abrir o controle", detalhe: "", custo: null, falta: false, alvo: id };
  if (aqui) switch (e.t) {
    case "blo": if (!aberto) { primaria = comTeste("quebrar_bloqueio"); mais(opcao(o, "senha", id)); } break;
    case "sis": primaria = c ? abre : comTeste("controlar_sistema"); break;
    case "dad": if (p?.ext[id]) mais(e.cor ? null : cmd("corromper_dados")); else { primaria = comTeste("extrair_dados"); mais(e.cor ? null : cmd("corromper_dados")); } break;
    case "ace": primaria = comTeste("forjar_credencial"); break;
    case "reg": if (!e.comp) { primaria = comTeste(s.rastro > 0 ? "apagar_rastros" : "modificar_assinatura"); mais(s.rastro > 0 || !primaria ? cmd("modificar_assinatura") : null); } break;
  }
  if (e.t === "uni") {
    if (c) primaria = abre;
    else if (e.nv === s.nivel && conhece(s, "controlar_unidade")) { if (primaria) mais({ ...primaria, detalhe: rota ? `A ${emEspacos(rota.length - 1)}` : "" }); primaria = comTeste("controlar_unidade"); }
  }
  if (c && !aqui && e.t === "sis") mais(abre);
  if (e.t !== "ent" && e.t !== "tra" && !aberto) {
    if (p?.exam[id] && !aqui && ehNo(e.t)) mais(opcao(o, "forcar_rota", id));
    if (!p?.exam[id]) mais(opcao(o, "examinar", id));
    mais(...vigia);
    if (aqui && ehNo(e.t) && !p?.virus[id]) mais(cmd("instalar_virus"));
    if (aqui && !travado) mais(cmd("travar_acesso"));
  }
  const n = nomeDaPeca(o, id), fam = `${FAMILIA[e.t]}${e.cd != null ? ` · CD ${e.cd}` : ""}`;
  return {
    nome: e.n || FAMILIA[e.t], sub: e.t === "blo" ? n.sub : e.t === "ent" || e.t === "tra" ? (e.n === FAMILIA[e.t] ? "" : FAMILIA[e.t]) : fam, cor: e.t === "blo" ? n.cor ?? "" : "",
    info: [e.conexoes, p?.virus[id] ? `Vírus: ${p.virus[id]}` : ""].filter(Boolean).join(" · "), primaria, lista,
  };
}

/** Por onde o avatar andou entre duas posições. Vazio quando não houve caminho (Forçar Rota, narrador mexeu). */
export function andou(g: Grade, de: string, para: string): string[] {
  if (de === para || !g.viz[de] || !g.viz[para]) return [];
  const v = alcance(g, de, () => false);
  if (!v[para]) return [];
  const r = caminhoAte(v, para);
  return r.length <= PASSO_MAXIMO ? r : [];
}
