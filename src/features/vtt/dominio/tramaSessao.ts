/**
 * A SESSÃO: o que acontece quando alguém entra na Trama.
 *
 * Módulo puro. O jogador só PEDE; quem resolve é a mesa do narrador, que
 * tem a Trama inteira, tanto quando ele libera quanto no automático. A
 * cada gravação sai também `verTrama`, a cópia sem segredos: é a única
 * coisa que o jogador recebe.
 */
import {
  ACOES_TRAMA, CLASSES_TRAMA, DETECCAO_DA_FALHA, ESPACOS_POR_PA, ORDENS_DE_UNIDADE, PA_DA_ORDEM_DE_SISTEMA, RODADAS_DE_UM_MINUTO, passou,
  type AcaoTramaId, type ClasseTramaV12, type InterfaceTramaV12, type TesteTramaV12,
} from "../../../lib/rulesetV12/trama";
import {
  alcance, caminhoAte, chave, ehDefesa, ehNo, espacoDe, gradeDe, maisPerto, niveisDe, nivelEm,
  type Alcance, type ElementoTrama, type Grade, type LigacaoMapa, type MalhaTrama, type PontoDoMapa, type TipoElemento,
} from "./trama";

/** Duração em rodadas. `r` é a rodada em que começou; sem combate, não corre. */
export interface Prazo { n: number; r: number | null; v?: number }
export function restam(p: Prazo | undefined, rodada: number | null): number {
  if (!p) return 0;
  return p.r === null || rodada === null || rodada < p.r ? p.n : Math.max(0, p.n - (rodada - p.r));
}

/** O que mudou em um elemento durante o jogo. */
export interface EstadoElemento {
  /** Bloqueio superado. */
  ab?: 1;
  /** Dados corrompidos: a CD para recuperar. */
  cor?: number;
  /** Travar Acesso: `v` é a CD da barreira. */
  trava?: Prazo;
  virus?: { de: string; gatilho: string };
  cred?: number;
  /** Nó de Registros comprometido por uma falha em Modificar Assinatura. */
  comp?: 1;
  ofuscada?: Prazo;
  exposta?: Prazo;
  despistada?: 1;
  dano?: number;
}

export interface EfeitoTrama { t: string; c?: "am" | "dg" }
export interface UltimaAcao { id: string; nome: string; teste: TesteTramaV12 | null; efeitos: EfeitoTrama[] }

export interface SessaoTrama {
  personagem: string | null;
  nome: string;
  sigla: string;
  /** O avatar está na Trama. Depois de Desligar, a Sessão acaba e os controles continuam. */
  ativa: boolean;
  via: InterfaceTramaV12["id"];
  comandos: AcaoTramaId[] | null;
  pos: string;
  ram: number;
  ramMax: number;
  rastro: number;
  /** Mente e Perícias, para a tela dizer o total do teste. */
  mente: number;
  pericias: Record<string, number>;
  /** 1 = vulto, 2 = identificado. */
  visto: Record<string, 1 | 2>;
  vista: Record<string, 1>;
  exam: Record<string, 1>;
  /** Depois de Examinar: −1 RAM e +1 de vantagem na próxima ação contra o alvo. */
  desc: Record<string, 1>;
  moni: Record<string, Prazo>;
  ext: Record<string, 1>;
  ctrl: Record<string, Prazo>;
  vendo: { no: string; camera: string } | null;
  ult: UltimaAcao | null;
}

export type OrdemTrama =
  | { k: "porta"; no: string; id: string; abrir: boolean }
  | { k: "sala"; no: string; p: PontoDoMapa; ligar: boolean }
  | { k: "foco"; no: string; id: string; ligar: boolean }
  | { k: "ver"; no: string; camera: string }
  | { k: "girar"; no: string; camera: string; dir: number }
  | { k: "unidade"; no: string; ordem: string };

export type AcaoPedida = AcaoTramaId | "senha" | "credencial" | "ordem" | "desfazer";

export interface PedidoTrama {
  id: string;
  token: string;
  nome: string;
  acao: AcaoPedida;
  titulo: string;
  alvo?: string;
  /** Avançar: os espaços do caminho, a partir de onde o avatar está. */
  rota?: string[];
  ordem?: OrdemTrama;
  teste: TesteTramaV12 | null;
  /** O recibo do Dado de Sobrecarga usado no teste: volta com a ação. */ pagos?: string[];
  mana?: number;
  /** Instalar Vírus: quando ele dispara. */
  texto?: string;
  /** Conectar e Mergulho: a Sessão que nasce se der certo. */
  nova?: SessaoTrama;
}

export interface EstadoTrama {
  det: number;
  alerta: boolean;
  nos: Record<string, EstadoElemento>;
  sessoes: Record<string, SessaoTrama>;
}
export const estadoZero = (): EstadoTrama => ({ det: 0, alerta: false, nos: {}, sessoes: {} });

export interface Trama {
  id: string;
  nome: string;
  classe: ClasseTramaV12;
  auto: boolean;
  malha: MalhaTrama;
  estado: EstadoTrama;
}

export const limiteDe = (t: Pick<Trama, "classe">) => CLASSES_TRAMA[t.classe].limite;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export const emRodadas = (n: number) => plural(n, "rodada", "rodadas");
export const emEspacos = (n: number) => plural(n, "espaço", "espaços");

export function sessaoNova(p: Pick<SessaoTrama, "personagem" | "nome" | "sigla" | "mente" | "pericias" | "comandos" | "via"> & { pos: string; ram: number }): SessaoTrama {
  const { ram, ...resto } = p;
  return { ...resto, ativa: true, ram, ramMax: ram, rastro: 0, visto: {}, vista: {}, exam: {}, desc: {}, moni: {}, ext: {}, ctrl: {}, vendo: null, ult: null };
}

// ── ver ─────────────────────────────────────────────────────────────
/** O espaço atual e os ligados a ele aparecem; o que está ao lado do avatar é identificado. */
function alaga(s: SessaoTrama, g: Grade): void {
  if (!g.viz[s.pos]) return;
  const fila = [s.pos], ja = new Set(fila);
  for (let i = 0; i < fila.length; i++) {
    const k = fila[i];
    s.vista[k] = 1;
    for (const n of Object.keys(g.viz[k])) {
      const id = g.em[n];
      if (id) { s.visto[id] = k === s.pos ? 2 : s.visto[id] ?? 1; continue; }
      if (!ja.has(n)) { ja.add(n); fila.push(n); }
    }
  }
  if (g.em[s.pos]) s.visto[g.em[s.pos]] = 2;
}
const superado = (t: Pick<Trama, "estado">, id: string) => !!t.estado.nos[id]?.ab;
/** Bloqueio ativo: não dá para passar. */
export const barra = (t: Pick<Trama, "malha" | "estado">, g: Grade) => (k: string) => !!g.em[k] && t.malha.els[g.em[k]].t === "blo" && !superado(t, g.em[k]);
export const aoLado = (g: Grade, pos: string, c: string) => pos === c || !!g.viz[pos]?.[c];
/** Caminho até o espaço ao lado do elemento, só por onde já se viu. */
export function rotaAte(g: Grade, v: Alcance, visto: (k: string) => boolean, alvo: string): string[] | null {
  let m: string | null = null;
  for (const k of Object.keys(g.viz[alvo] ?? {})) if (v[k] && visto(k) && (!m || v[k].d < v[m].d)) m = k;
  return m ? caminhoAte(v, m) : null;
}
/** A malha mudou embaixo de quem está nela: ninguém fica fora da trilha. */
export function acomodar(t: Trama): void {
  const g = gradeDe(t.malha);
  for (const s of Object.values(t.estado.sessoes)) {
    if (!g.viz[s.pos]) s.pos = maisPerto(g.viz, espacoDe(s.pos)) ?? s.pos;
    if (s.ativa) alaga(s, g);
  }
}

// ── custo e teste ───────────────────────────────────────────────────
export interface CustoTrama { pa: number; ram: number }
export function custoDe(acao: AcaoPedida, s: Pick<SessaoTrama, "desc"> | null, alvo?: string, ordem?: OrdemTrama): CustoTrama {
  if (acao === "ordem") return { pa: ordem?.k === "unidade" ? ORDENS_DE_UNIDADE.find((o) => o.id === ordem.ordem)?.pa ?? 1 : PA_DA_ORDEM_DE_SISTEMA, ram: 0 };
  if (acao === "senha" || acao === "desfazer") return { pa: 0, ram: 0 };
  const a = ACOES_TRAMA[acao === "credencial" ? "conectar" : acao];
  return { pa: a.pa, ram: Math.max(0, a.ram - (alvo && s?.desc[alvo] ? 1 : 0)) };
}
/** Vantagem que a regra dá neste teste. */
export function vantagemDe(t: Pick<Trama, "estado">, s: Pick<SessaoTrama, "desc"> | null, acao: AcaoTramaId, alvo: string | undefined, rodada: number | null): number {
  if (!alvo) return 0;
  const e = t.estado.nos[alvo];
  return (s?.desc[alvo] ? 1 : 0) + (restam(e?.ofuscada, rodada) ? 2 : 0) + (ACOES_TRAMA[acao].contra && restam(e?.exposta, rodada) ? 1 : 0);
}
/** CD do teste. `null` = quem defende responde com um teste próprio, que o narrador informa. */
export function cdDe(t: Trama, acao: AcaoTramaId, alvo?: string): { cd: number | null; contra?: string } {
  const e = alvo ? t.malha.els[alvo] : undefined;
  if (e && ehDefesa(e.t)) return { cd: null, contra: e.n || (e.t === "sen" ? "Sentinela" : "Admin") };
  const daTrama = acao === "forcar_rota" || !e || e.t === "ent" || e.cd == null;
  return { cd: daTrama ? CLASSES_TRAMA[t.classe].cd : e.cd! };
}

/** Sair da Trama nunca espera. */
export const naoEspera = (p: Pick<PedidoTrama, "acao">) => p.acao === "desplugar" || p.acao === "desfazer";
/** O automático não decide o que depende da palavra do narrador. */
export const precisaDoNarrador = (p: Pick<PedidoTrama, "acao" | "teste">) => p.acao === "senha" || p.acao === "credencial" || (!!p.teste && p.teste.cd === null);

// ── pode? ───────────────────────────────────────────────────────────
const DOS_REGISTROS = new Set<AcaoPedida>(["apagar_rastros", "modificar_assinatura"]);
const ALVO: Partial<Record<AcaoPedida, (t: TipoElemento) => boolean>> = {
  controlar_sistema: (t) => t === "sis", controlar_unidade: (t) => t === "uni", quebrar_bloqueio: (t) => t === "blo", senha: (t) => t === "blo",
  travar_acesso: (t) => ehNo(t) || t === "blo", extrair_dados: (t) => t === "dad", corromper_dados: (t) => t === "dad", instalar_virus: ehNo,
  forjar_credencial: (t) => t === "ace", modificar_assinatura: (t) => t === "reg", apagar_rastros: (t) => t === "reg",
  examinar: (t) => ehNo(t) || t === "blo", monitorar: (t) => t !== "ent" && t !== "tra", forcar_rota: ehNo,
  despistar: ehDefesa, ofuscar: ehDefesa, expor_nucleo: ehDefesa, pulso_sinaptico: ehDefesa,
};
const NO_NIVEL = new Set<AcaoPedida>(["controlar_unidade", "despistar", "ofuscar", "expor_nucleo", "pulso_sinaptico"]);
const REVELADO = new Set<AcaoPedida>(["examinar", "monitorar", "forcar_rota"]);

/** Por que esta ação não vale agora. `null` = vale. */
export function impedimento(t: Trama, token: string, acao: AcaoPedida, p: { alvo?: string; rota?: string[]; ordem?: OrdemTrama; rodada: number | null }): string | null {
  const s = t.estado.sessoes[token], g = gradeDe(t.malha);
  if (acao === "ordem") {
    const o = p.ordem;
    if (!s || !o || !restam(s.ctrl[o.no], p.rodada)) return "O controle já terminou.";
    const l = t.malha.els[o.no]?.liga ?? [];
    if (o.k === "unidade") return ORDENS_DE_UNIDADE.some((x) => x.id === o.ordem) ? null : "Ordem desconhecida.";
    const tem = o.k === "sala" ? l.some((x) => x.k === "sala" && x.p.q === o.p.q && x.p.r === o.p.r)
      : l.some((x) => x.k === (o.k === "porta" ? "porta" : o.k === "foco" ? "foco" : "camera") && (x as { id: string }).id === (o.k === "ver" || o.k === "girar" ? o.camera : o.id));
    return tem ? null : "Este Nó não controla isso.";
  }
  if (acao === "conectar" || acao === "mergulho" || acao === "credencial") return s?.ativa ? "Já está em Sessão." : t.malha.els[p.alvo ?? ""]?.t === "ent" ? null : "Ponto de Acesso não encontrado.";
  if (!s?.ativa) return "Não está em Sessão.";
  const c = custoDe(acao, s, p.alvo);
  if (c.ram > s.ram) return "RAM insuficiente.";
  if (acao === "avancar") {
    const r = p.rota ?? [], fecha = barra(t, g), sabe = (k: string) => !!s.vista[k] || (!!g.em[k] && !!s.visto[g.em[k]]);
    if (r.length < 2 || r.length > ESPACOS_POR_PA + 1 || r[0] !== s.pos) return "Caminho inválido.";
    return r.slice(1).every((k, i) => g.viz[r[i]]?.[k] && sabe(k) && !fecha(k)) ? null : "O caminho está bloqueado.";
  }
  if (acao === "desfazer") return null;
  if (acao !== "senha" && ACOES_TRAMA[acao].comando && s.comandos && !s.comandos.includes(acao)) return "Sua interface não tem este Comando.";
  if (acao === "sondar" || acao === "criar_ruido" || acao === "desligar" || acao === "desplugar") return null;
  const e = p.alvo ? t.malha.els[p.alvo] : undefined;
  if (!e || !p.alvo || !ALVO[acao]?.(e.t)) return "Alvo inválido.";
  if (!defesaAVista(t, s, p.alvo, e) && s.visto[p.alvo] !== 2) return "Este elemento ainda não foi identificado.";
  if (NO_NIVEL.has(acao)) { const nv = niveisDe(t.malha, g); return nivelEm(nv, e.c) === nivelEm(nv, espacoDe(s.pos)) ? null : "O alvo está em outro nível."; }
  if (!REVELADO.has(acao) && !aoLado(g, s.pos, chave(e.c))) return "O avatar precisa estar ao lado.";
  if (acao === "examinar" && s.exam[p.alvo]) return "Já foi examinado.";
  if (acao === "forcar_rota" && !s.exam[p.alvo]) return "Examine o Nó antes.";
  if (DOS_REGISTROS.has(acao)) {
    if (t.estado.alerta) return "A Detecção já foi acionada.";
    if (t.estado.nos[p.alvo]?.comp) return "O Nó de Registros está comprometido.";
  }
  return null;
}

// ── resolver ────────────────────────────────────────────────────────
/** O que o servidor ainda precisa fazer fora da Trama. */
export interface Consequencias {
  pa: number;
  mana: number;
  /** Dano psíquico no operador. */
  dano: number;
  ordem: Exclude<OrdemTrama, { k: "ver" | "girar" | "unidade" }> | null;
  /** Documento que o operador acabou de extrair. */
  documento: string | null;
  efeitos: EfeitoTrama[];
}

const NOMES_DE_LIGACAO: Record<LigacaoMapa["k"], [string, string]> = { porta: ["porta", "portas"], sala: ["luz", "luzes"], foco: ["luz", "luzes"], camera: ["câmera", "câmeras"], token: ["unidade", "unidades"] };
function listar(l: string[]): string { return l.length < 2 ? l[0] ?? "" : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`; }
/** "Controla 2 portas e câmera · Conexão com Sentinela". Só depois de Examinar. */
export function conexoesDe(m: MalhaTrama, id: string): string {
  const n: Record<string, number> = {};
  for (const l of m.els[id]?.liga ?? []) { const k = l.k === "foco" ? "sala" : l.k; n[k] = (n[k] ?? 0) + 1; }
  const mapa = Object.entries(n).map(([k, q]) => { const [um, varios] = NOMES_DE_LIGACAO[k as LigacaoMapa["k"]]; return q === 1 ? um : `${q} ${varios}`; });
  const rede = m.cons.filter((c) => c.includes(id)).map((c) => m.els[c[0] === id ? c[1] : c[0]]?.n).filter(Boolean);
  return [mapa.length ? `Controla ${listar(mapa)}` : "", rede.length ? `Conexão com ${listar(rede)}` : ""].filter(Boolean).join(" · ") || "Nenhuma Conexão";
}

function alarma(t: Trama, ef: EfeitoTrama[]): void {
  if (!t.estado.alerta) ef.push({ t: "Alerta acionado", c: "dg" });
  t.estado.alerta = true; t.estado.det = limiteDe(t);
}
/** O narrador soma ou tira Detecção na mão. */
export function mudarDeteccao(t: Trama, d: number): void {
  const lim = limiteDe(t);
  t.estado.det = Math.max(0, Math.min(lim, t.estado.det + d));
  t.estado.alerta = t.estado.det >= lim;
}
const revelaElemento = (s: SessaoTrama, m: MalhaTrama, id: string) => { s.visto[id] = 2; if (!ehDefesa(m.els[id].t)) return; s.vista[chave(m.els[id].c)] = 1; };

/** Aplica o pedido na Trama recebida (que muda) e diz o que fazer fora dela. */
export function resolver(t: Trama, p: PedidoTrama, rodada: number | null, rola: (faces: number) => number): Consequencias {
  const ef: EfeitoTrama[] = [], fora: Consequencias = { pa: 0, mana: 0, dano: 0, ordem: null, documento: null, efeitos: ef };
  const g = gradeDe(t.malha), r = p.teste, ok = passou(r), margem = Math.max(1, r?.margem ?? 1);
  const prazo = (n: number, v?: number): Prazo => ({ n, r: rodada, ...(v == null ? {} : { v }) });
  const custo = custoDe(p.acao, t.estado.sessoes[p.token] ?? null, p.alvo, p.ordem);
  fora.pa = custo.pa;

  if (p.acao === "conectar" || p.acao === "mergulho" || p.acao === "credencial") {
    fora.mana = p.mana ?? 0;
    const antes = t.estado.sessoes[p.token];
    if (ok && p.nova) {
      // Reconectar preserva o progresso; a RAM volta com a nova Sessão.
      const s: SessaoTrama = antes ? { ...antes, ...p.nova, rastro: antes.rastro, visto: antes.visto, vista: antes.vista, exam: antes.exam, desc: antes.desc, moni: antes.moni, ext: antes.ext, ctrl: antes.ctrl } : p.nova;
      s.pos = chave(t.malha.els[p.alvo!].c);
      alaga(s, g); t.estado.sessoes[p.token] = s;
    }
  }
  const s = t.estado.sessoes[p.token];
  const e = p.alvo ? t.malha.els[p.alvo] : undefined, no = (): EstadoElemento => (t.estado.nos[p.alvo!] ??= {});
  if (s && p.acao !== "conectar" && p.acao !== "mergulho" && p.acao !== "credencial") {
    const acao = p.acao === "ordem" || p.acao === "senha" || p.acao === "desfazer" ? null : p.acao;
    s.ram -= custo.ram;
    if (p.alvo && acao && ACOES_TRAMA[acao].ram) delete s.desc[p.alvo];
    const comando = !!acao && !!ACOES_TRAMA[acao].comando;
    if (comando) s.rastro++;
    const contra = !!acao && !!ACOES_TRAMA[acao].contra;
    const exposta = contra && restam(t.estado.nos[p.alvo!]?.exposta, rodada) > 0;

    if (p.acao === "avancar") for (const k of (p.rota ?? []).slice(1)) { s.pos = k; alaga(s, g); }
    else if (p.acao === "ordem" && p.ordem) {
      const o = p.ordem, el = t.malha.els[o.no];
      if (o.k === "ver") s.vendo = { no: o.no, camera: o.camera };
      else if (o.k === "girar") { for (const l of el?.liga ?? []) if (l.k === "camera" && l.id === o.camera) l.dir = o.dir; }
      else if (o.k !== "unidade") fora.ordem = o;
      ef.push({ t: o.k === "porta" ? `Porta ${o.abrir ? "aberta" : "fechada"}` : o.k === "sala" || o.k === "foco" ? `Luz ${o.ligar ? "acesa" : "apagada"}` : o.k === "ver" ? "Vendo pela câmera" : o.k === "girar" ? "Câmera girada" : p.titulo });
    } else if (p.acao === "desplugar") {
      fora.dano = rola(8);
      ef.push({ t: `${fora.dano} de dano psíquico` });
      if (Object.values(s.ctrl).some((c) => restam(c, rodada))) ef.push({ t: "Comandos encerrados" });
      desconectar(s); alarma(t, ef);
    } else if (ok) switch (p.acao) {
      case "sondar": {
        const nv = niveisDe(t.malha, g), aqui = nivelEm(nv, espacoDe(s.pos)), ate = aqui + margem - 1;
        let fim = aqui;
        for (const [id, x] of Object.entries(t.malha.els)) { const n = nivelEm(nv, x.c); if (n <= ate && !(ehDefesa(x.t) && x.oc)) { revelaElemento(s, t.malha, id); fim = Math.max(fim, n); } }
        for (const k of Object.keys(g.viz)) if (nivelEm(nv, espacoDe(k)) <= ate) s.vista[k] = 1;
        ef.push({ t: fim > 1 ? `Níveis 1 a ${fim} revelados` : "Nível 1 revelado" });
        break;
      }
      case "examinar": {
        s.exam[p.alvo!] = 1; s.desc[p.alvo!] = 1;
        for (const c of t.malha.cons) if (c.includes(p.alvo!)) revelaElemento(s, t.malha, c[0] === p.alvo ? c[1] : c[0]);
        ef.push({ t: conexoesDe(t.malha, p.alvo!) });
        break;
      }
      case "monitorar": s.moni[p.alvo!] = prazo(Math.max(1, s.mente * 2)); ef.push({ t: `Vigiado por ${emRodadas(Math.max(1, s.mente * 2))}` }); break;
      case "forcar_rota": { const k = Object.keys(g.viz[chave(e!.c)] ?? {})[0]; if (k) { s.pos = k; alaga(s, g); } break; }
      case "criar_ruido": { const q = Math.min(t.estado.det, margem); t.estado.det -= q; ef.push({ t: `−${q} Detecção` }); break; }
      case "desligar": {
        s.ativa = false; s.vendo = null;
        const vivos = Object.entries(s.ctrl).filter(([, c]) => restam(c, rodada));
        ef.push({ t: vivos.length ? vivos.map(([id, c]) => `Controle de ${t.malha.els[id]?.n ?? "Nó"}: ${emRodadas(restam(c, rodada))}`).join(" · ") : "Sessão encerrada" });
        break;
      }
      case "quebrar_bloqueio": case "senha": {
        const abertos = [p.alvo!];
        // Com as Conexões reveladas, os Bloqueios que dependem deste também cedem.
        if (p.acao === "quebrar_bloqueio" && s.exam[p.alvo!]) for (let i = 0; i < abertos.length; i++) for (const c of t.malha.cons) if (c.includes(abertos[i])) {
          const o = c[0] === abertos[i] ? c[1] : c[0];
          if (t.malha.els[o]?.t === "blo" && !abertos.includes(o)) abertos.push(o);
        }
        for (const id of abertos) { (t.estado.nos[id] ??= {}).ab = 1; delete t.estado.nos[id].trava; for (const k of Object.keys(g.viz[chave(t.malha.els[id].c)] ?? {})) if (id === p.alvo) s.vista[k] = 1; }
        alaga(s, g);
        ef.push({ t: abertos.length > 1 ? `${abertos.length} Bloqueios superados` : "Bloqueio superado" });
        break;
      }
      case "travar_acesso": no().trava = prazo(RODADAS_DE_UM_MINUTO, r?.total ?? 0); ef.push({ t: `Barreira com CD ${r?.total ?? 0} por ${emRodadas(RODADAS_DE_UM_MINUTO)}` }); break;
      case "controlar_sistema": case "controlar_unidade": s.ctrl[p.alvo!] = prazo(RODADAS_DE_UM_MINUTO, r?.total ?? 0); ef.push({ t: `Controle por ${emRodadas(RODADAS_DE_UM_MINUTO)}` }); break;
      case "extrair_dados": s.ext[p.alvo!] = 1; fora.documento = e?.doc?.id ?? null; ef.push({ t: e?.doc?.n || "Cópia no seu inventário digital" }); break;
      case "corromper_dados": no().cor = r?.total ?? 0; ef.push({ t: `Recuperação com CD ${r?.total ?? 0}` }); break;
      case "forjar_credencial": { const q = s.mente + rola(4); no().cred = (no().cred ?? 0) + q; ef.push({ t: plural(q, "credencial", "credenciais") }); break; }
      case "instalar_virus": no().virus = { de: s.nome, gatilho: p.texto ?? "" }; ef.push({ t: "Vírus instalado" }); break;
      case "modificar_assinatura": ef.push({ t: "Ações atribuídas ao ID usado" }); break;
      case "apagar_rastros": s.rastro = 0; ef.push({ t: "Rastro removido" }); break;
      case "pulso_sinaptico": {
        const q = s.mente + rola(6) + (r?.faixa === "sucesso_critico" ? rola(6) : 0) + (exposta ? rola(6) : 0);
        no().dano = (no().dano ?? 0) + q; ef.push({ t: `${q} de dano psíquico` });
        break;
      }
      case "expor_nucleo": no().exposta = prazo(margem); ef.push({ t: `Exposta por ${emRodadas(margem)}` }); break;
      case "ofuscar": no().ofuscada = prazo(1); ef.push({ t: "Sem alvo por 1 rodada" }); break;
      case "despistar": no().despistada = 1; ef.push({ t: "Rastreamento confundido" }); break;
    }
    // Expor Núcleo vale para o próximo Protocolo de Ofensiva, dê certo ou não.
    if (exposta && p.acao !== "expor_nucleo") delete no().exposta;
    if (comando && s) {
      if (!ok && p.acao === "apagar_rastros") { const q = Math.floor(s.rastro / 2); s.rastro -= q; if (q) ef.push({ t: `−${q} Rastro` }); }
      else if (!(ok && p.acao === "apagar_rastros")) ef.push({ t: "+1 Rastro" });
      if (!ok && p.acao === "modificar_assinatura") { no().comp = 1; ef.push({ t: "Registros comprometidos", c: "dg" }); }
    }
  }
  if (!ok && r) {
    if (p.acao === "forcar_rota") alarma(t, ef);
    else {
      const q = r.faixa ? DETECCAO_DA_FALHA[r.faixa] ?? 0 : 0, lim = limiteDe(t);
      if (q) { t.estado.det = Math.min(lim, t.estado.det + q); ef.push({ t: `+${q} Detecção`, c: "am" }); if (t.estado.det >= lim && !t.estado.alerta) alarma(t, ef); }
    }
  }
  if (s) s.ult = { id: p.id, nome: p.titulo, teste: r, efeitos: ef };
  return fora;
}

/** O que acontece se o narrador liberar, para ele ler antes. Dado que ainda não caiu aparece como dado. */
export function previsao(t: Trama, p: PedidoTrama, rodada: number | null): EfeitoTrama[] {
  const c = structuredClone(t), dados: number[] = [], entrada = p.acao === "conectar" || p.acao === "mergulho" || p.acao === "credencial";
  const { efeitos } = resolver(c, { ...structuredClone(p), nova: undefined }, rodada, (faces) => { dados.push(faces); return 0; });
  if (entrada && passou(p.teste)) return [{ t: "Entra na Trama" }];
  if (!dados.length || !efeitos.length) return efeitos;
  const soma = [t.estado.sessoes[p.token]?.mente ?? 0, ...dados.map((f) => `1d${f}`)].join(" + ");
  return [{ ...efeitos[0], t: `${soma} ${p.acao === "forjar_credencial" ? "credenciais" : "de dano psíquico"}` }, ...efeitos.slice(1)];
}

/** O que mudou neste elemento, em poucas palavras. `null` = nada. */
export function marcaDe(e: EstadoElemento | ElementoVisto | undefined, rodada: number | null): { t: string; cor: "am" | "ve" | "vv" | "dg" } | null {
  if (!e) return null;
  if (restam(e.trava, rodada)) return { t: `Barreira · CD ${e.trava!.v ?? 0}`, cor: "am" };
  if (e.ab) return { t: "Superado", cor: "ve" };
  if (e.cor) return { t: `Corrompido · CD ${e.cor}`, cor: "dg" };
  if (e.comp) return { t: "Comprometido", cor: "dg" };
  if (restam(e.exposta, rodada)) return { t: `Exposta · ${emRodadas(restam(e.exposta, rodada))}`, cor: "vv" };
  if (restam(e.ofuscada, rodada)) return { t: "Ofuscada", cor: "vv" };
  if (e.cred) return { t: plural(e.cred, "credencial", "credenciais"), cor: "vv" };
  return null;
}

/** A conexão caiu: o avatar sai e os Comandos ativos terminam. O que já foi visto fica. */
export function desconectar(s: SessaoTrama): void { s.ativa = false; s.ctrl = {}; s.moni = {}; s.vendo = null; }

// ── o que cada um pode saber ────────────────────────────────────────
/** Sentinela ou Admin que já se mostrou para esta Sessão. */
function defesaAVista(t: Trama, s: SessaoTrama, id: string, e: ElementoTrama): boolean {
  return ehDefesa(e.t) && (t.estado.alerta || s.visto[id] === 2 || (!e.oc && !!s.vista[chave(e.c)]));
}

export interface ElementoVisto extends Pick<EstadoElemento, "ab" | "cor" | "trava" | "cred" | "ofuscada" | "exposta" | "comp"> {
  /** `null` = vulto: há algo aqui, sem dizer o quê. */
  t: TipoElemento | null;
  c: [number, number];
  n: string;
  cd?: number;
  muro?: boolean;
  nv: number;
  /** Só depois de Examinar. */
  conexoes?: string;
  doc?: string;
}
export interface ControleVisto { no: string; nome: string; tipo: "sis" | "uni"; prazo: Prazo; liga: LigacaoMapa[] }
export interface SessaoVista extends Pick<SessaoTrama, "nome" | "sigla" | "ativa" | "pos" | "ram" | "ramMax" | "rastro" | "ult"> {
  token: string;
  nivel: number;
  els: Record<string, ElementoVisto>;
  trs: [string, string][];
  vista: Record<string, number>;
  /** Só para quem controla o personagem: o banco tira dos outros (`vtt_ler_tramas`). */
  privado?: Pick<SessaoTrama, "via" | "comandos" | "mente" | "pericias" | "exam" | "desc" | "moni" | "ext" | "vendo"> & { ctrl: ControleVisto[]; virus: Record<string, string> };
}
export interface PontoVisto { id: string; n: string; ponto: PontoDoMapa }
export interface TramaVista {
  nome: string;
  classe: ClasseTramaV12;
  auto: boolean;
  det: number;
  alerta: boolean;
  /** Pontos de Acesso postos no mapa. */
  pontos: PontoVisto[];
  sessoes: SessaoVista[];
}

/** A Trama para quem joga: só o que cada Sessão já revelou. */
export function verTrama(t: Trama): TramaVista {
  const g = gradeDe(t.malha), nv = niveisDe(t.malha, g);
  return {
    nome: t.nome, classe: t.classe, auto: t.auto, det: t.estado.det, alerta: t.estado.alerta,
    pontos: Object.entries(t.malha.els).filter(([, e]) => e.t === "ent" && e.ponto).map(([id, e]) => ({ id, n: e.n, ponto: e.ponto! })),
    sessoes: Object.entries(t.estado.sessoes).map(([token, s]) => {
      const els: SessaoVista["els"] = {}, virus: Record<string, string> = {}, cels: Record<string, number> = {};
      for (const [id, e] of Object.entries(t.malha.els)) {
        const v = ehDefesa(e.t) ? (defesaAVista(t, s, id, e) ? 2 : 0) : s.visto[id] ?? 0;
        if (!v) continue;
        const base = { c: e.c, nv: nivelEm(nv, e.c) };
        if (v === 1) { els[id] = { ...base, t: null, n: "" }; continue; }
        const x = t.estado.nos[id] ?? {}, { ab, cor, trava, cred, ofuscada, exposta, comp } = x;
        if (x.virus) virus[id] = x.virus.gatilho;
        els[id] = {
          ...base, t: e.t, n: e.n, cd: e.cd, muro: e.muro, ab, cor, trava, cred, ofuscada, exposta, comp,
          ...(s.exam[id] ? { conexoes: conexoesDe(t.malha, id) } : {}), ...(s.ext[id] && e.doc ? { doc: e.doc.n } : {}),
        };
      }
      const ve = (k: string) => !!s.vista[k] || (!!g.em[k] && !!els[g.em[k]]);
      for (const k of Object.keys(s.vista)) if (g.viz[k]) cels[k] = nivelEm(nv, espacoDe(k));
      return {
        token, nome: s.nome, sigla: s.sigla, ativa: s.ativa, pos: s.pos, ram: s.ram, ramMax: s.ramMax, rastro: s.rastro, ult: s.ult,
        nivel: nivelEm(nv, espacoDe(s.pos)), els, vista: cels,
        trs: t.malha.trs.map(([a, b]): [string, string] => [chave(a), chave(b)]).filter(([a, b]) => ve(a) && ve(b) && (!!s.vista[a] || !!s.vista[b])),
        privado: {
          via: s.via, comandos: s.comandos, mente: s.mente, pericias: s.pericias, exam: s.exam, desc: s.desc, moni: s.moni, ext: s.ext, vendo: s.vendo, virus,
          ctrl: Object.entries(s.ctrl).filter(([id]) => t.malha.els[id]).map(([id, prazo]) => ({ no: id, nome: t.malha.els[id].n, tipo: t.malha.els[id].t === "uni" ? "uni" : "sis", prazo, liga: t.malha.els[id].liga ?? [] })),
        },
      };
    }),
  };
}

/** Caminhos que a tela pode oferecer, só com o que já foi visto. */
export function gradeVista(s: SessaoVista): Grade {
  const viz: Grade["viz"] = {}, em: Grade["em"] = {};
  for (const [a, b] of s.trs) { (viz[a] ??= {})[b] = 1; (viz[b] ??= {})[a] = 1; }
  viz[s.pos] ??= {};
  for (const [id, e] of Object.entries(s.els)) if (!e.t || !ehDefesa(e.t)) { em[chave(e.c)] = id; viz[chave(e.c)] ??= {}; }
  return { viz, em };
}
export const alcanceVisto = (s: SessaoVista, g: Grade): Alcance => alcance(g, s.pos, (k) => { const e = g.em[k] ? s.els[g.em[k]] : null; return !!e && (e.t === null || (e.t === "blo" && !e.ab)); });

// ── leitura do banco ────────────────────────────────────────────────
export function lerEstado(v: unknown): EstadoTrama {
  const z = estadoZero(), o = (typeof v === "object" && v !== null && !Array.isArray(v) ? v : {}) as Partial<EstadoTrama>;
  return {
    det: typeof o.det === "number" ? o.det : 0, alerta: o.alerta === true,
    nos: o.nos ?? z.nos, sessoes: o.sessoes ?? z.sessoes,
  };
}
