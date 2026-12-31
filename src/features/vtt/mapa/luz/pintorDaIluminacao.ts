/**
 * Pinta a luz da cena por baixo dos tokens, em três telas do tamanho dela:
 * a tinta (multiplica: a cor que o chão ganha), o brilho (soma) e o escuro.
 *
 * Para o narrador, o escuro é translúcido. Para quem joga com a visão ligada,
 * é opaco, e só vale onde os olhos alcançam: atrás das paredes quem manda é
 * o `pintorDaLuz`, que chama este a cada quadro com o que se vê agora.
 *
 * Fora do React: com uma luz falhando ou um token andando, cada quadro mexe
 * só aqui. Valores das pranchetas do quadro "Escuridão".
 */

import {
  corDaLuz, FORA, type Iluminacao, type LuzNoLugar, METRO, PERTO_NO_ESCURO, quantaLuz, salaDoPonto, type SalaIluminada,
} from "../../dominio/luz";
import { criarTrajeto, type LugarDaLuz, pontoDoTrajeto, type Trajeto } from "../../dominio/viagemDaLuz";
import { type Caixa, type P, paraMundo, type Segmento } from "../../dominio/visao";
import {
  ALCANCE_DOS_TRECHOS, assinatura, type Camada, CAMADAS, chaveDoFoco, type Forma, type FormaDoFoco, formaDoFoco, formaDoVao, tingir, trechosPerto,
} from "./formasDaLuz";

export const ESCURO = "#04080c";
/** Quanto do escuro sai de cima do já explorado. */
export const VEU = 0.38;
/** Quem vê no escuro enxerga tudo, um pouco apagado. */
const PENUMBRA = 0.34;
const SOBE = 200, DESCE = 150;
/** Queda de energia: as salas apagam uma depois da outra. */
const ATRASOS = [0, 60, 110, 30, 90, 130];
/** Luz falhando não precisa de mais que 30 quadros por segundo. */
const QUADRO_FALHANDO = 33;
/** Lado maior das telas, em pixels, e o máximo por unidade do mundo. */
const LADO_MAX = 1600, PX_MAX = 40;
export const escalaDaTela = (c: Caixa) => Math.min(PX_MAX, LADO_MAX / Math.max(c.maxX - c.minX, c.maxY - c.minY));

export interface CenaIluminada {
  caixa: Caixa;
  il: Iluminacao;
  segmentos: readonly Segmento[];
  /** Quanto o escuro cobre sem a visão ligada, de 0 a 1. */
  escuro: number;
  /** De onde sai a luz de cada token que carrega uma. */
  lugares: ReadonlyMap<string, LugarDaLuz>;
}
/** O que os olhos alcançam neste quadro. */
export interface Olhar {
  vista: HTMLCanvasElement;
  /** O pedaço de quem vê no escuro. */
  noEscuro: HTMLCanvasElement | null;
  /** O já explorado. */
  veu: HTMLCanvasElement;
  olhos: readonly { ponto: P; noEscuro: boolean }[];
}
type Folha = { c: HTMLCanvasElement; x: CanvasRenderingContext2D };
interface Brilho { v: number; de: number; para: number; t0: number; agora: number }
interface LuzNaTela { alvo: LuzNoLugar; ponto: P; destino: P; trajeto: Trajeto | null; direcao: number; giro: { de: number; para: number; t0: number } | null; naMao: boolean; forma: FormaDoFoco | null; saindo: boolean }
export type Iluminador = ReturnType<typeof criarPintorDaIluminacao>;

/** Quedas lentas e curtas, menos de três por segundo. */
function falha(t: number, semente: number): number {
  const u = t / 1000 + semente * 7.3 + 1.1, q = Math.max(0, Math.min(1, (Math.sin(u * 2.1) + Math.sin(u * 3.7 + 1.3) + Math.sin(u * 1.3 + 4) - 1.45) / 0.4));
  return 1 - 0.72 * q * q * (3 - 2 * q);
}
const sementeDe = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return h / 10; };
const rgbDe = (c: readonly number[]) => c.join(",");
const corteDaLuz = (c: string) => { const k = corDaLuz(c); return { brilho: rgbDe(k.luz), tinta: rgbDe((k.tinta?.cor ?? k.luz)) }; };
const CORTE_DA_LANTERNA = { brilho: "255,176,96", tinta: "255,218,176" };

export function criarPintorDaIluminacao(telas: Record<"tinta" | "brilho" | "escuro", HTMLCanvasElement>, naMao: (token: string) => P | null = () => null, acesaAntes = false) {
  const folha = (c = document.createElement("canvas")): Folha => ({ c, x: c.getContext("2d")! });
  const tinta = folha(telas.tinta), brilho = folha(telas.brilho), escuro = folha(telas.escuro);
  /** Quanto cada ponto está claro, e as cores antes do recorte dos olhos. */
  const luz = folha(), cheiaTinta = folha(), cheiaBrilho = folha(), aux = folha();
  const todas = [tinta, brilho, escuro, luz, cheiaTinta, cheiaBrilho, aux];
  const brilhos = new Map<string, Brilho>(), luzes = new Map<string, LuzNaTela>();
  const vaos = new Map<string, { chave: string; forma: Forma; cores: Map<string, Forma>; t0: number }>();
  let cena: CenaIluminada | null = null, contornos: { sala: Path2D; rasgo: Path2D }[] = [];
  let px = 0, raf = 0, ultimo = 0, sujo = true, corte = false, olhar: Olhar | null = null;
  let pedirVista: (() => void) | null = null;
  const calmo = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const limpar = ({ x, c }: Folha) => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, c.width, c.height); };
  const noMundo = ({ x }: Folha) => x.setTransform(px, 0, 0, px, -cena!.caixa.minX * px, -cena!.caixa.minY * px);
  const colar = (de: HTMLCanvasElement, { x }: Folha, alfa: number, modo: GlobalCompositeOperation) => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = alfa;
    x.globalCompositeOperation = modo;
    x.drawImage(de, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-over";
  };
  const por = (f: Forma, { x }: Folha, alfa: number) => { if (alfa < 0.01) return; x.globalAlpha = Math.min(1, alfa); x.drawImage(f.c, f.x, f.y, f.l, f.a); x.globalAlpha = 1; };

  /** Leva um brilho até o alvo. Devolve `true` enquanto não chega. */
  function andar(id: string, alvo: number, agora: number, atraso: number, falhando: boolean, nasce: number): boolean {
    let b = brilhos.get(id);
    if (!b) brilhos.set(id, b = { v: nasce, de: nasce, para: nasce, t0: agora, agora: nasce });
    if (b.para !== alvo) { b.de = b.v; b.para = alvo; b.t0 = agora + atraso; }
    const p = calmo() ? 1 : Math.max(0, Math.min(1, (agora - b.t0) / (alvo > b.de ? SOBE : DESCE)));
    b.v = p >= 1 ? alvo : b.de + (alvo - b.de) * (1 - (1 - p) ** 3);
    b.agora = b.v * (falhando && b.v ? (calmo() ? 0.8 : falha(agora, sementeDe(id))) : 1);
    return b.v !== alvo;
  }

  function mover(l: LuzNaTela, agora: number): boolean {
    const { alvo } = l, mao = alvo.token ? naMao(alvo.token) : null;
    let andando = false;
    if (mao) { l.ponto = mao; l.naMao = andando = true; l.trajeto = null; }
    else if (l.trajeto) {
      const { ponto, chegou } = pontoDoTrajeto(l.trajeto, agora);
      l.ponto = ponto;
      if (chegou) l.trajeto = null; else andando = true;
    } else if (l.naMao) {
      // Largou sem sair do lugar: volta com o token.
      l.naMao = false;
      l.ponto = l.destino;
      andando = true;
    }
    if (l.giro) {
      const p = calmo() ? 1 : Math.min(1, (agora - l.giro.t0) / 180), falta = Math.atan2(Math.sin(l.giro.para - l.giro.de), Math.cos(l.giro.para - l.giro.de));
      l.direcao = l.giro.de + falta * (1 - (1 - p) ** 3);
      if (p >= 1) { l.direcao = l.giro.para; l.giro = null; }
      andando = true;
    }
    return andando;
  }

  function formaDe(l: LuzNaTela, rapido: boolean): FormaDoFoco {
    const aqui: LuzNoLugar = { ...l.alvo, direcao: l.direcao, pontos: l.alvo.formato === "linha" ? l.alvo.pontos : [l.ponto] };
    const meio = aqui.formato === "linha" ? null : l.ponto, alcance = aqui.raio * METRO + 1;
    const perto = meio ? trechosPerto(cena!.segmentos, meio, alcance)
      : [...new Set(aqui.pontos.slice(1).flatMap((p, i) => { const q = aqui.pontos[i]; return trechosPerto(cena!.segmentos, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, alcance + Math.hypot(p.x - q.x, p.y - q.y) / 2); }))];
    const cores = aqui.lanterna ? CORTE_DA_LANTERNA : corteDaLuz(aqui.cor), chave = `${rapido}|${chaveDoFoco(aqui, perto, px, cores)}`;
    if (l.forma?.chave !== chave) l.forma = formaDoFoco(aqui, perto, px, cores, chave, rapido, l.forma);
    return l.forma!;
  }

  function vaoDe(i: number, para: 0 | 1, agora: number): { forma: Forma; cor: (rgb: string) => Forma; f: number } {
    const v = cena!.il.planta.vaos[i], id = `${v.id}|${para}`, chave = `${v.aberta}|${v.a.x.toFixed(3)},${v.a.y.toFixed(3)},${v.b.x.toFixed(3)},${v.b.y.toFixed(3)}|${sinais[i]}|${px.toFixed(2)}`;
    let g = vaos.get(id);
    if (g?.chave !== chave) {
      const mudou = !!g && g.chave.split("|")[0] !== String(v.aberta) && !calmo();
      vaos.set(id, g = { chave, forma: formaDoVao(v, para, perto[i], px), cores: new Map(), t0: mudou ? agora : -Infinity });
    }
    const guardado = g;
    return {
      forma: guardado.forma, f: Math.min(1, 0.35 + 0.65 * (1 - (1 - Math.min(1, (agora - guardado.t0) / SOBE)) ** 3)),
      cor: (rgb) => {
        let c = guardado.cores.get(rgb);
        if (!c) { if (guardado.cores.size > 8) guardado.cores.clear(); guardado.cores.set(rgb, c = tingir(guardado.forma, rgb)); }
        return c;
      },
    };
  }
  let perto: Segmento[][] = [], sinais: string[] = [];

  /** Pinta uma área com tudo o que não é sala, sem cobrir as salas. */
  const pintarFora = (destino: Folha, estilo: string, alfa: number) => {
    limpar(aux);
    aux.x.fillStyle = estilo;
    aux.x.fillRect(0, 0, aux.c.width, aux.c.height);
    noMundo(aux);
    aux.x.globalCompositeOperation = "destination-out";
    for (const { rasgo } of contornos) aux.x.fill(rasgo);
    colar(aux.c, destino, alfa, "lighter");
    noMundo(destino);
    destino.x.globalCompositeOperation = "lighter";
  };

  /** Refaz a luz e as cores. `2`: ainda muda; `1`: só falhando; `0`: parada. */
  function atualizar(agora: number): 0 | 1 | 2 {
    if (!cena || !px) return 0;
    const { il } = cena, { planta } = il;
    let vivo = false, piscando = false;
    const estado = (k: number): SalaIluminada => (k === FORA ? il.fora : il.salas[k]);
    const chaves = planta.salas.map((s) => s.chave), nome = (k: number) => (k === FORA ? "fora" : `sala:${chaves[k]}`), bv = (k: number) => brilhos.get(nome(k))!.agora;
    // Quanto as cores aparecem: some aos poucos quando a cena volta a ficar toda acesa.
    const abrindo = !brilhos.has("fora");
    vivo = andar("uso", il.emUso ? 1 : 0, agora, 0, false, il.emUso && abrindo && !acesaAntes ? 1 : 0) || vivo;
    vivo = andar("salas", il.salasPintadas ? 1 : 0, agora, 0, false, il.salasPintadas && abrindo && !acesaAntes ? 1 : 0) || vivo;
    const uso = brilhos.get("uso")!.v, usoSalas = brilhos.get("salas")!.v;
    for (let k = FORA; k < planta.salas.length; k++) {
      const s = estado(k), pisca = s.falhando && s.forca > 0;
      vivo = andar(nome(k), s.forca, agora, corte ? ATRASOS[(k + 1) % ATRASOS.length] : 0, pisca, abrindo && !acesaAntes ? s.forca : 1) || vivo;
      piscando ||= pisca && !calmo();
    }
    const acesas: { l: LuzNaTela; f: number; forma: FormaDoFoco }[] = [];
    for (const [id, l] of luzes) {
      const andando = mover(l, agora), indo = andar(`luz:${id}`, l.saindo ? 0 : l.alvo.forca, agora, 0, l.alvo.falhando, 0);
      vivo ||= andando || indo;
      const b = brilhos.get(`luz:${id}`)!;
      piscando ||= l.alvo.falhando && b.v > 0 && !calmo();
      if (l.saindo && b.v <= 0) { luzes.delete(id); brilhos.delete(`luz:${id}`); continue; }
      if (b.agora > 0.01) acesas.push({ l, f: b.agora, forma: formaDe(l, !!l.trajeto || l.naMao || !!l.giro) });
    }
    if (!vivo) corte = false;
    if (!sujo && !vivo && !piscando) return 0;
    sujo = false;

    // Quanta luz há em cada ponto.
    limpar(luz);
    pintarFora(luz, "#fff", bv(FORA));
    luz.x.fillStyle = "#fff";
    contornos.forEach(({ sala }, k) => { if (bv(k) > 0.01) { luz.x.globalAlpha = bv(k); luz.x.fill(sala, "evenodd"); } });
    const saidas = planta.vaos.flatMap((v, i) => ([0, 1] as const).map((para) => ({ i, para, v, de: v.lados[para ? 0 : 1], ate: v.lados[para] }))).filter((s) => bv(s.de) > 0.01);
    for (const { i, para, de, ate } of saidas) {
      const f = Math.min(1, Math.max(0, bv(de) - bv(ate)) * 1.15);
      if (f < 0.02) continue;
      const g = vaoDe(i, para, agora);
      if (g.f < 1) vivo = true;
      por(g.forma, luz, f * g.f);
    }
    luz.x.globalAlpha = 1;
    for (const { l, f, forma } of acesas) { luz.x.globalCompositeOperation = l.alvo.lanterna ? "lighter" : "source-over"; por(forma.ver, luz, f); }

    // A cor da luz: o que soma e o que tinge o chão.
    for (const f of [cheiaBrilho, cheiaTinta]) { limpar(f); noMundo(f); f.x.globalCompositeOperation = "lighter"; }
    if (uso > 0) {
      const Q = cheiaBrilho.x, T = cheiaTinta.x;
      if (!il.fora.dia && bv(FORA) > 0.01) {
        const C = corDaLuz(il.fora.cor);
        pintarFora(cheiaBrilho, `rgb(${rgbDe(C.luz)})`, C.forca * bv(FORA) ** 0.6 * 0.9 * uso);
        if (C.tinta) pintarFora(cheiaTinta, `rgb(${rgbDe(C.tinta.cor)})`, C.tinta.forca * Math.min(1, bv(FORA) * 1.6) * uso);
      }
      planta.salas.forEach((s, k) => {
        const b = bv(k);
        if (b <= 0.01) return;
        const C = corDaLuz(il.salas[k].cor), a = C.forca * b ** 0.6 * usoSalas, cor = rgbDe(C.luz);
        if (s.longa) Q.fillStyle = `rgba(${cor},${a * 0.9})`;
        else {
          // Uma poça de luz do tamanho da sala.
          Q.save();
          Q.clip(contornos[k].sala, "evenodd");
          Q.translate((s.minX + s.maxX) / 2, (s.minY + s.maxY) / 2);
          Q.scale((s.maxX - s.minX) / 2, (s.maxY - s.minY) / 2);
          const g = Q.createRadialGradient(0, 0, 0, 0, 0, 1.4);
          for (const [p, f] of [[0, 1.35], [0.5, 1], [1, 0.5]]) g.addColorStop(p, `rgba(${cor},${Math.min(1, a * f)})`);
          Q.fillStyle = g;
          Q.fillRect(-2, -2, 4, 4);
          Q.restore();
        }
        if (s.longa) Q.fill(contornos[k].sala, "evenodd");
        if (C.tinta) { T.globalAlpha = C.tinta.forca * Math.min(1, b * 1.6) * usoSalas; T.fillStyle = `rgb(${rgbDe(C.tinta.cor)})`; T.fill(contornos[k].sala, "evenodd"); T.globalAlpha = 1; }
      });
      for (const { i, para, v, de, ate } of saidas) {
        const b = bv(de), la = bv(ate), C = corDaLuz(estado(de).cor);
        const f = Math.min(1, Math.max(0, 1 - la / b) + (la > 0.01 && estado(ate).cor !== estado(de).cor ? 0.2 : 0)) * usoSalas;
        if (f < 0.02) continue;
        const g = vaoDe(i, para, agora);
        por(g.cor(rgbDe(C.luz)), cheiaBrilho, Math.min(1, C.forca * (v.aberta ? 1.9 : 4.2) * b * f * g.f));
        if (C.tinta) por(g.cor(rgbDe(C.tinta.cor)), cheiaTinta, Math.min(1, C.tinta.forca * Math.min(1, b * 1.4) * f * g.f));
      }
      for (const { l, f, forma } of acesas) {
        const k = salaDoPonto(planta, l.alvo.formato === "linha" ? l.alvo.pontos[0] : l.ponto), aqui = bv(k);
        if (l.alvo.lanterna) {
          por(forma.brilho, cheiaBrilho, 0.16 * f * (1 - 0.5 * aqui));
          por(forma.tinta, cheiaTinta, 0.55 * f * (1 - 0.5 * aqui));
          continue;
        }
        const C = corDaLuz(l.alvo.cor), resto = 1 - 0.7 * aqui;
        por(forma.brilho, cheiaBrilho, Math.min(0.66, C.forca * 1.35 + 0.18) * f * resto);
        if (C.tinta) por(forma.tinta, cheiaTinta, C.tinta.forca * Math.min(1, f * 1.6) * resto);
      }
    }
    return vivo ? 2 : piscando ? 1 : 0;
  }

  /** Leva o que foi pintado para as telas, com o recorte dos olhos se houver. */
  function compor(o: Olhar | null) {
    if (!cena || !px) return;
    const { il, segmentos } = cena, x = escuro.x;
    for (const [de, para] of [[cheiaTinta, tinta], [cheiaBrilho, brilho]] as const) {
      limpar(para);
      colar(de.c, para, 1, "source-over");
      if (o) colar(o.vista, para, 1, "destination-in");
    }
    limpar(escuro);
    x.globalAlpha = o ? 1 : cena.escuro;
    x.fillStyle = ESCURO;
    x.fillRect(0, 0, escuro.c.width, escuro.c.height);
    x.globalAlpha = 1;
    if (o) {
      colar(o.veu, escuro, VEU, "destination-out");
      if (o.noEscuro) colar(o.noEscuro, escuro, 1 - PENUMBRA, "destination-out");
      noMundo(escuro);
      x.globalCompositeOperation = "destination-out";
      const r = PERTO_NO_ESCURO * METRO;
      for (const { ponto, noEscuro } of o.olhos) {
        const f = noEscuro ? 0 : Math.max(0, 1 - 2.2 * quantaLuz(il, ponto, segmentos));
        if (!f) continue;
        const g = x.createRadialGradient(ponto.x, ponto.y, 0, ponto.x, ponto.y, r);
        g.addColorStop(0, `rgba(255,255,255,${0.55 * f})`);
        g.addColorStop(0.45, `rgba(255,255,255,${0.46 * f})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = g;
        x.fillRect(ponto.x - r, ponto.y - r, 2 * r, 2 * r);
      }
    }
    colar(luz.c, escuro, 1, "destination-out");
    if (o) {
      // Na beira da sombra os dois escuros se encontram: este vai um pouco além, para não sobrar uma fresta clara.
      limpar(aux);
      for (let i = 0; i < 4; i++) colar(o.vista, aux, 1, "source-over");
      colar(aux.c, escuro, 1, "destination-in");
    }
  }

  function quadro(agora: number) {
    raf = 0;
    if (pedirVista || !cena) return;
    if (agora - ultimo < QUADRO_FALHANDO && soFalhando) { pedir(); return; }
    ultimo = agora;
    const estado = atualizar(agora);
    compor(null);
    soFalhando = estado === 1;
    if (estado) pedir();
  }
  let soFalhando = false;
  function pedir() {
    if (pedirVista) { pedirVista(); return; }
    if (!raf) raf = requestAnimationFrame(quadro);
  }

  function receber(nova: CenaIluminada) {
    const antes = cena, agora = performance.now(), c = nova.caixa, a = antes?.caixa;
    if (antes && antes.il === nova.il && antes.segmentos === nova.segmentos && antes.lugares === nova.lugares && antes.escuro === nova.escuro && a!.minX === c.minX && a!.minY === c.minY && a!.maxX === c.maxX && a!.maxY === c.maxY) return;
    cena = nova;
    const outraCaixa = !a || a.minX !== c.minX || a.minY !== c.minY || a.maxX !== c.maxX || a.maxY !== c.maxY;
    if (outraCaixa) {
      px = escalaDaTela(c);
      for (const f of todas) { f.c.width = Math.ceil((c.maxX - c.minX) * px); f.c.height = Math.ceil((c.maxY - c.minY) * px); }
      vaos.clear();
    }
    if (antes?.il.planta !== nova.il.planta || antes?.segmentos !== nova.segmentos) {
      perto = nova.il.planta.vaos.map((v) => trechosPerto(nova.segmentos, v.meio, ALCANCE_DOS_TRECHOS));
      sinais = perto.map(assinatura);
      contornos = nova.il.planta.salas.map(({ sala }) => {
        const traco = (cs: readonly (readonly P[])[]) => { const p = new Path2D(); for (const ps of cs) { ps.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); p.closePath(); } return p; };
        return { sala: traco([sala.contorno, ...sala.furos]), rasgo: traco([sala.contorno]) };
      });
      const vivas = new Set(["uso", "salas", "fora", ...nova.il.planta.salas.map((s) => `sala:${s.chave}`)]);
      for (const id of brilhos.keys()) if (!id.startsWith("luz:") && !vivas.has(id)) brilhos.delete(id);
      const ids = new Set(nova.il.planta.vaos.flatMap((v) => [`${v.id}|0`, `${v.id}|1`]));
      for (const id of vaos.keys()) if (!ids.has(id)) vaos.delete(id);
    }
    // Todas as salas de uma vez: a energia caiu ou voltou.
    if (antes && nova.il.salas.filter((s, i) => s.forca !== antes.il.salas[i]?.forca).length > 1) corte = true;

    const vivas = new Set(nova.il.luzes.map((l) => l.id));
    for (const [id, l] of luzes) l.saindo = !vivas.has(id);
    for (const alvo of nova.il.luzes) {
      const lugar = alvo.token ? nova.lugares.get(alvo.token) : undefined, destino = lugar ? paraMundo(lugar) : alvo.pontos[0], l = luzes.get(alvo.id);
      if (!l) {
        luzes.set(alvo.id, { alvo, ponto: destino, destino, trajeto: null, direcao: alvo.direcao, giro: null, naMao: false, forma: null, saindo: false });
        // Ao abrir a cena, e no foco que segue o mouse, a luz já está acesa.
        if (!antes || alvo.id === SOMBRA_DO_FOCO) brilhos.set(`luz:${alvo.id}`, { v: alvo.forca, de: alvo.forca, para: alvo.forca, t0: agora, agora: alvo.forca });
        // O foco recém-posto continua de onde a sombra dele estava.
        else if (luzes.get(SOMBRA_DO_FOCO)?.saindo) { brilhos.set(`luz:${alvo.id}`, { ...brilhos.get(`luz:${SOMBRA_DO_FOCO}`)! }); luzes.delete(SOMBRA_DO_FOCO); brilhos.delete(`luz:${SOMBRA_DO_FOCO}`); }
        continue;
      }
      const mesmoDono = l.alvo.token === alvo.token, falta = Math.hypot(destino.x - l.destino.x, destino.y - l.destino.y);
      if (alvo.direcao !== l.alvo.direcao) {
        // Giro livre: a luz fica colada na mão. O salto de um lado para outro é suave.
        const salto = Math.abs(Math.atan2(Math.sin(alvo.direcao - l.direcao), Math.cos(alvo.direcao - l.direcao)));
        if (alvo.token && mesmoDono && salto > 0.35) l.giro = { de: l.direcao, para: alvo.direcao, t0: agora };
        else { l.giro = null; l.direcao = alvo.direcao; }
      }
      l.alvo = alvo;
      if (falta > 1e-9 || !mesmoDono) {
        l.destino = destino;
        if (lugar?.viagem && mesmoDono && !calmo()) {
          // Solta da mão, já está quase lá: só assenta. O resto corre a rota.
          const rota = l.naMao ? [] : lugar.viagem.rota.map(paraMundo);
          l.trajeto = criarTrajeto(l.ponto, destino, l.naMao ? { ...lugar.viagem, caminhada: null } : lugar.viagem, rota, nova.segmentos, agora);
        } else { l.trajeto = null; l.ponto = destino; }
        l.naMao = false;
      }
    }
    sujo = true;
    if (!antes && !pedirVista) { const e = atualizar(agora); compor(null); if (e) pedir(); } else pedir();
  }

  return {
    receber, atualizar, compor, pedir,
    /** Quanto cada ponto da cena está claro agora, no alfa; `null` antes da primeira pintura. */
    claridade: () => (cena && px ? luz.c : null),
    /** Com a visão ligada, quem marca os quadros é o pintor dela. */
    ligarVista: (f: (() => void) | null) => { if (pedirVista === f) return; pedirVista = f; if (f) { cancelAnimationFrame(raf); raf = 0; } sujo = true; pedir(); },
    parar: () => { cancelAnimationFrame(raf); raf = 0; },
  };
}
/** O foco que segue o mouse antes do clique. */
export const SOMBRA_DO_FOCO = "sombra";
