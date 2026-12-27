/**
 * Do registro da mesa à animação: quais ataques tocam agora e como é a cena
 * de cada um para quem olha. Puro — quem sabe onde cada token está é o
 * `Contexto`, e quem desenha é o `pintorDoCombate`.
 */

import { TAMANHOS, type TamanhoCriatura } from "@/lib/vtt/hex";
import type { PontoAxial } from "../../dominio/escalaMapa";
import { ondeAVistaPara, type Segmento } from "../../dominio/visao";
import { deMetros, emMetros, type PM } from "../area";
import { type ObjetoDaCena, objetoEntre } from "../cobertura";
import { type AlvoDaTroca, COBERTURA_TOTAL, type Troca } from "../troca";
import { type CenaDeAtaque, type Corpo, type Desfecho, entre, type LinhaDeAtaque, mais, ROTULOS, type Rotulo, RT, rumo } from "./motor";

const M = Math.sqrt(3);

/** Um token na cena, para quem olha. `visto: false` = está no escuro. */
export interface NoMapa { centro: PontoAxial; /** Do centro ao contorno do desenho, em metros. */ raio: number; visto: boolean }
export interface Contexto {
  /** Quem não aparece aqui está oculto ou saiu da cena: não se mostra nem de onde veio. */
  mapa: ReadonlyMap<string, NoMapa>;
  objetos: readonly ObjetoDaCena[];
  paredes: readonly Segmento[];
  /** Onde o alvo estava quando foi atacado: o Sobressalto tira a pessoa do lugar. */
  antes: (workflowId: string) => PontoAxial | null;
}

/** Do centro ao contorno do token no mapa, em metros. A moldura da ficha passa do disco. */
export const raioDoDesenho = (tamanho: TamanhoCriatura, moldura: boolean): number => (0.82 * TAMANHOS[tamanho].escala * (moldura ? 1.2 : 1)) / M;

/** Têm desenho próprio, que ainda não está no VTT. */
const SEM_CENA: ReadonlySet<string> = new Set(["Esferas de Impacto"]);
/** Do centro da célula à face do objeto. */
const FACE = 0.37;
/** Passado este tempo, o ataque já é assunto velho e não toca mais. */
const VELHO_MS = 15_000;

// ── O que tocar ─────────────────────────────────────────────────────

/** A palavra é a da faixa; a esquiva só se vê quando a pessoa gastou a Reação. */
export function desfechoDe(a: AlvoDaTroca): { fim: Desfecho; rotulo: Rotulo } {
  const e = (fim: keyof typeof ROTULOS) => ({ fim, rotulo: ROTULOS[fim] }), nome = a.defesa?.nome ?? "";
  if (a.acertou) return e("acerta");
  if (a.bloqueou) return e("bloqueia");
  // Errou por pouco e ficou no escudo de quem se defendia.
  if (a.naCobertura && !a.naCobertura.id) return { fim: "bloqueia", rotulo: { ...ROTULOS.cobre, icone: "escudo" } };
  if (a.naCobertura || nome === COBERTURA_TOTAL) return e("cobre");
  if (nome.startsWith("Defletir")) return { fim: "desvia", rotulo: ROTULOS.erra };
  if (nome === "Sobressalto") return { fim: "esquiva", rotulo: ROTULOS.erra };
  if (a.defesa?.tipo === "aparar") return e("apara");
  return e(a.defesa?.tipo === "esquivar" && a.defesa.reacao ? "esquiva" : "erra");
}

/** Falta alguém se defender, ou quem errou ainda pode trocar o dado. Atacar de novo é ficar com o que saiu. */
function decidida(t: Troca, trocas: readonly Troca[]): boolean {
  if (t.fase === "cancelada" || t.alvos.some((a) => a.fase === "defesa")) return false;
  return t.fase !== "sobrecarga" || trocas.some((x) => x.em > t.em && x.fase !== "cancelada" && x.atacante.tokenId === t.atacante.tokenId);
}
const resultadoDe = (t: Troca): string => t.alvos.map((a) => `${a.chave}:${desfechoDe(a).fim}:${a.defesa?.por?.tokenId ?? ""}`).join("|");

/**
 * Lê o registro a cada mudança e diz o que tocar e o que tirar da tela. O que
 * já estava decidido ao abrir a cena não toca. A defesa corrigida toca de
 * novo; o mesmo resultado, não.
 */
export function criarRoteiro() {
  let cena: string | null | undefined, atraso = Infinity;
  const tocadas = new Map<string, string>();
  return (trocas: readonly Troca[], sceneId: string | null, agora: number): { tocar: Troca[]; tirar: string[] } => {
    const primeira = cena !== sceneId, tocar: Troca[] = [];
    if (primeira) { cena = sceneId; tocadas.clear(); }
    // O relógio desta máquina pode estar errado: a idade conta a partir do registro que chegou mais depressa.
    for (const t of trocas) atraso = Math.min(atraso, agora - t.mudou);
    for (const t of trocas) {
      const r = decidida(t, trocas) ? resultadoDe(t) : null;
      if (r === null || tocadas.get(t.grupoId) === r) continue;
      tocadas.set(t.grupoId, r);
      if (!primeira && agora - t.mudou - atraso <= VELHO_MS) tocar.unshift(t);
    }
    return { tocar, tirar: trocas.filter((t) => t.fase === "cancelada" || t.alvos.some((a) => a.aplicado?.desfeito)).map((t) => t.grupoId) };
  };
}

// ── Como é a cena ───────────────────────────────────────────────────

const mundo = (p: PM) => ({ x: p.x * M, y: p.y * M });
/** Onde a reta bate numa parede; sem parede, o fim dela. */
export function ateAParede(paredes: readonly Segmento[]) {
  return (de: PM, ate: PM): PM => { const b = ondeAVistaPara(mundo(de), mundo(ate), paredes); return b ? { x: b.ponto.x / M, y: b.ponto.y / M } : ate; };
}

/** O tiro passa por cima, longe da barra; a esquiva sai por baixo, longe da etiqueta. Troca se só daquele lado houver alguém ou parede. */
function ladoDe(origem: PM, alvo: Corpo, fim: Desfecho, c: Contexto): 1 | -1 {
  const u = rumo(origem, alvo.em), n = { x: -u.y, y: u.x }, sai = fim === "esquiva";
  const melhor: 1 | -1 = Math.abs(n.y) < 0.35 || (sai ? n.y > 0 : n.y < 0) ? 1 : -1, ate = ateAParede(c.paredes);
  const livre = (lado: 1 | -1) => {
    const p = mais(alvo.em, n, lado * (sai ? 1.2 * RT : alvo.raio + RT / 2)), folga = sai ? alvo.raio * 0.9 : 0.1;
    if (ate(alvo.em, p) !== p) return false;
    for (const [id, o] of c.mapa) if (id !== alvo.id && o.visto && entre(emMetros(o.centro), p) < o.raio + folga) return false;
    return true;
  };
  return !livre(melhor) && livre(-melhor as 1 | -1) ? (-melhor as 1 | -1) : melhor;
}

/** Onde a cobertura segura o golpe: na face do objeto, na parede ou logo à frente do alvo. */
function coberturaDe(a: AlvoDaTroca, origem: PM, alvo: Corpo, c: Contexto): NonNullable<LinhaDeAtaque["cobertura"]> {
  const L = entre(origem, alvo.em), u = rumo(origem, alvo.em);
  const o = a.naCobertura?.id ? c.objetos.find((x) => x.id === a.naCobertura!.id) : objetoEntre(deMetros(origem), deMetros(alvo.em), c.objetos);
  if (o) {
    // A primeira célula dele no caminho; fora do caminho, a mais perto.
    const cel = o.pontos.map((q) => { const p = emMetros(q), t = (p.x - origem.x) * u.x + (p.y - origem.y) * u.y; return { t, d: Math.hypot(origem.x + u.x * t - p.x, origem.y + u.y * t - p.y) }; }).filter((x) => x.t > 0 && x.t < L + FACE);
    const perto = cel.filter((x) => x.d < 0.62).sort((x, y) => x.t - y.t)[0] ?? cel.sort((x, y) => x.d - y.d)[0];
    if (perto) return { ponto: mais(origem, u, Math.max(0.2, perto.t - Math.sqrt(Math.max(0, FACE * FACE - perto.d * perto.d)))), objeto: o.id };
  }
  const parede = ateAParede(c.paredes)(origem, alvo.em);
  return { ponto: parede !== alvo.em ? parede : mais(alvo.em, u, -Math.min(1, L / 2)), objeto: null };
}

/** `null`: esta pessoa não vê nada deste ataque, ou ele ainda não tem desenho. */
export function cenaDaTroca(t: Troca, c: Contexto): CenaDeAtaque | null {
  if (SEM_CENA.has(t.arma)) return null;
  const corpo = (id: string): (Corpo & { visto: boolean }) | null => { const l = c.mapa.get(id); return l ? { id, em: emMetros(l.centro), raio: l.raio, visto: l.visto } : null; };
  const de = corpo(t.atacante.tokenId), quina = t.quique && !t.corpoACorpo ? emMetros(t.quique.ponto) : null;
  const linhas = t.alvos.flatMap((a): LinhaDeAtaque[] => {
    const { fim, rotulo } = desfechoDe(a), agora = corpo((a.bloqueou && a.defesa?.por ? a.defesa.por : a.alvo).tokenId);
    if (!agora) return [];
    const saiu = a.defesa?.nome === "Sobressalto" ? c.antes(a.workflowId) : null, alvo = saiu ? { ...agora, em: emMetros(saiu) } : agora;
    const origem = quina ?? de?.em ?? alvo.em;
    return [{
      alvo, fim, disparos: Math.max(1, a.disparos), lado: ladoDe(origem, alvo, fim, c), rotulo: agora.visto ? rotulo : null, quina,
      cobertura: fim === "cobre" ? coberturaDe(a, origem, alvo, c) : null, parado: !agora.visto || !!saiu,
    }];
  });
  if (!linhas.length || (!de && linhas.every((l) => !l.rotulo))) return null;
  // Rajada em vários: de um lado ao outro, sem pular.
  if (de && linhas.length > 1) {
    const ang = (l: LinhaDeAtaque) => Math.atan2(l.alvo.em.y - de.em.y, l.alvo.em.x - de.em.x), meio = Math.atan2(linhas.reduce((s, l) => s + Math.sin(ang(l)), 0), linhas.reduce((s, l) => s + Math.cos(ang(l)), 0));
    const doMeio = (l: LinhaDeAtaque) => Math.atan2(Math.sin(ang(l) - meio), Math.cos(ang(l) - meio));
    linhas.sort((x, y) => doMeio(x) - doMeio(y));
  }
  return { id: t.grupoId, golpe: t.corpoACorpo, de: de && linhas.every((l) => l.alvo.id !== de.id) ? de : null, linhas };
}
