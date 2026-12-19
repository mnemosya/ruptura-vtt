"use client";

/**
 * Paredes no mapa: o desenho das prontas e o gesto de traçar.
 *
 * Marcas literais da prancheta "Marcas no mapa" (Comp-Mapa): ciano com
 * halo, losango em cada ponta e quina; tracejado até o próximo clique com
 * a medida acompanhando; aro ciano onde a ponta vai grudar; âmbar é
 * seleção. Os tamanhos são de TELA — divididos pelo zoom no mundo.
 *
 * Três jeitos de traçar: Pontos (clique a clique; clique duplo, Enter, Esc
 * ou voltar ao primeiro ponto termina, e o já traçado fica), Sala (arrastar um retângulo) e Mão
 * livre (arrastar). O Ímã gruda em pontas e no meio de paredes; Alt solta.
 * Shift deixa reto: deitado, em pé ou a 45°; na Sala, um quadrado; na Mão
 * livre, uma reta a partir de onde foi apertado. Vale também na quina.
 * Grade é o mesmo traço com outro desenho.
 *
 * Porta e Janela: com o vão armado, o fantasma segue o cursor sobre a
 * parede e o clique abre o vão ali. A abertura selecionada fica âmbar;
 * as pontas mudam a largura e o corpo desliza pelo trecho.
 *
 * Traçar só traça: o clique em cima de outra parede começa o traço ali
 * (junção em T). Em Selecionar, clicar num traço pronto ou num vão o
 * seleciona. A parede selecionada se edita no mapa: arrastar uma quina a move (com
 * ímã), arrastar o corpo leva a parede inteira.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { mundoParaAxial, type PontoAxial } from "../dominio/escalaMapa";
import { simplificarTraco } from "../dominio/anotacoes";
import {
  type AberturaParede, aberturaSobPonto, comprimentoMetros, comprimentoTrecho, distanciaMetros, endireitar, type Encaixe, formatarMetros,
  imantar, LARGURA_MIN_ABERTURA, lugarDaAbertura, MAX_PONTOS_PAREDE, paredeSobPonto, pontasAbertura, quadradoSala, retanguloSala,
  type ParedeCena, type TipoAbertura, type TipoTraco, tNoTrecho,
} from "../dominio/paredes";

export type ModoTraco = "pontos" | "sala" | "livre";

const CIANO = "#00d4ff";
const AMBAR = "#ff8a1f";
const GRADE = "#8fb0c2";
const FOLHA = "#eaf6ff";
const VIDRO = "#8fd8ea";
const VAO = "#0b151c";

/** O que a camada põe no mapa com o clique: um traço ou um vão. */
export type PecaEstrutura =
  | { tipo: "traco"; traco: TipoTraco }
  | { tipo: "abertura"; abertura: TipoAbertura; larguraM: number };

type Ajuste = { id: string; t: number; larguraM: number };
/** Alcance do ímã e do clique em pixels de TELA. */
const RAIO_IMA_PX = 14;
const RAIO_CLIQUE_PX = 8;

export function CamadaParedes({
  paredes, aberturas, peca, modo, ima, selecionadaId, aberturaSelecionadaId, zoom, tam, pontoMundo,
  selecionavel = false, onCriar, onSelecionar, onCriarAbertura, onSelecionarAbertura, onAjustarAbertura, onEditarPontos,
}: {
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
  /** Peça de Estrutura armada na gaveta: a camada recebe o clique esquerdo. */
  peca: PecaEstrutura | null;
  modo: ModoTraco;
  ima: boolean;
  selecionadaId: string | null;
  aberturaSelecionadaId: string | null;
  zoom: number;
  tam: number;
  pontoMundo: (clientX: number, clientY: number) => { x: number; y: number } | null;
  /** Selecionar do Montar: o clique num traço pronto o seleciona. */
  selecionavel?: boolean;
  /** Pontos novos da parede depois de arrastar uma quina ou o corpo. */
  onEditarPontos?: (id: string, pontos: PontoAxial[]) => Promise<unknown> | void;
  onCriar: (pontos: PontoAxial[]) => void;
  onSelecionar: (id: string | null) => void;
  onCriarAbertura: (dados: { paredeId: string; segmento: number; t: number; larguraM: number }) => void;
  onSelecionarAbertura: (id: string | null) => void;
  onAjustarAbertura: (id: string, patch: { t: number; larguraM: number }) => void;
}) {
  const ativa = peca !== null;
  const abrindo = peca?.tipo === "abertura" ? peca : null;
  const [ajuste, setAjuste] = useState<Ajuste | null>(null);
  const [rascunho, setRascunho] = useState<PontoAxial[]>([]);
  const [cursor, setCursor] = useState<PontoAxial | null>(null);
  const [encaixe, setEncaixe] = useState<Encaixe | null>(null);
  const [arrasto, setArrasto] = useState<PontoAxial[] | null>(null);
  /** Parede sendo arrastada: o desenho segue o cursor até o servidor confirmar. */
  const [edicao, setEdicao] = useState<{ id: string; pontos: PontoAxial[] } | null>(null);
  const rascunhoRef = useRef(rascunho);
  rascunhoRef.current = rascunho;

  const px = useCallback((p: PontoAxial) => hexParaPixel(p as Hex, tam), [tam]);
  const metrosDaTela = useCallback((pxTela: number) => pxTela / zoom / (tam * Math.sqrt(3)), [zoom, tam]);

  const axialDo = useCallback((clientX: number, clientY: number) => {
    const p = pontoMundo(clientX, clientY);
    return p ? mundoParaAxial(p.x, p.y, tam) : null;
  }, [pontoMundo, tam]);

  /** O rascunho em curso também atrai: é como se fecha uma sala clicando no primeiro ponto. */
  const alvosDoIma = useCallback((): ParedeCena[] => {
    const r = rascunhoRef.current;
    return r.length >= 2 ? [...paredes, { id: "rascunho", sceneId: "", tipo: "parede", pontos: r, bloqueiaMovimento: true, revision: 0 }] : [...paredes];
  }, [paredes]);

  /** `retaDe`: com Shift, o ponto de onde o trecho sai reto. */
  const resolver = useCallback((clientX: number, clientY: number, alt: boolean, retaDe?: PontoAxial | null): { p: PontoAxial; e: Encaixe | null } | null => {
    const p = axialDo(clientX, clientY);
    if (!p) return null;
    if (retaDe) {
      const r = rascunhoRef.current;
      const reto = endireitar(p, [retaDe], {
        paredes: alvosDoIma(), raioMetros: ima && !alt ? metrosDaTela(RAIO_IMA_PX) : 0, alinhar: r.length >= 2 ? r[0] : undefined,
      });
      return { p: reto.ponto, e: reto.encaixe };
    }
    if (!ima || alt) return { p, e: null };
    const e = imantar(p, alvosDoIma(), metrosDaTela(RAIO_IMA_PX));
    return { p: e?.ponto ?? p, e };
  }, [axialDo, ima, alvosDoIma, metrosDaTela]);

  const cancelar = useCallback(() => { setRascunho([]); setArrasto(null); setEncaixe(null); }, []);
  const terminar = useCallback((pontos: PontoAxial[]) => {
    if (pontos.length >= 2) onCriar(pontos.slice(0, MAX_PONTOS_PAREDE));
    cancelar();
  }, [onCriar, cancelar]);

  /** Refaz o último movimento: apertar ou soltar Shift vale na hora, com o mouse parado. */
  const repetirMovimento = useRef<((shift: boolean) => void) | null>(null);
  const cliqueAnterior = useRef<{ x: number; y: number; quando: number } | null>(null);
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => { if (e.key === "Shift" && !e.repeat) repetirMovimento.current?.(e.type === "keydown"); };
    window.addEventListener("keydown", ouvir);
    window.addEventListener("keyup", ouvir);
    return () => { window.removeEventListener("keydown", ouvir); window.removeEventListener("keyup", ouvir); };
  }, []);

  // Trocar de modo ou desarmar descarta o rascunho.
  useEffect(() => { cancelar(); setCursor(null); }, [ativa, modo, abrindo?.abertura, cancelar]);

  // Teclas do traço em curso — em captura, antes do Esc que fecha o Montar.
  useEffect(() => {
    if (!ativa) return;
    const ouvir = (e: KeyboardEvent) => {
      const r = rascunhoRef.current;
      if (!r.length) return;
      // Esc larga a ferramenta, não o trabalho: o que já foi traçado fica.
      if (e.key === "Escape" || e.key === "Enter") { terminar(r); }
      else if (e.key === "Backspace") { setRascunho(r.slice(0, -1)); }
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [ativa, cancelar, terminar]);

  const pressionar = (e: ReactPointerEvent<SVGRectElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const r = rascunhoRef.current;
    const solto = axialDo(e.clientX, e.clientY);
    if (!solto) return;

    if (abrindo) {
      // Onde já há um vão não cabe outro: o clique pega o que está lá.
      const ab = aberturaSobPonto(solto, paredes, aberturas, metrosDaTela(RAIO_CLIQUE_PX));
      if (ab) { onSelecionarAbertura(ab.id); return; }
      const lugar = lugarDaAbertura(solto, paredes, metrosDaTela(RAIO_IMA_PX), abrindo.larguraM);
      if (lugar) onCriarAbertura({ paredeId: lugar.parede.id, segmento: lugar.segmento, t: lugar.t, larguraM: lugar.larguraM });
      else if (aberturaSelecionadaId) onSelecionarAbertura(null);
      return;
    }

    const alvo = resolver(e.clientX, e.clientY, e.altKey, modo === "pontos" && e.shiftKey ? r[r.length - 1] : null);
    if (!alvo) return;

    if (modo === "pontos") {
      // Com Shift o ponto fica na reta, longe do cursor: o clique duplo se reconhece pela tela.
      const antes = cliqueAnterior.current;
      cliqueAnterior.current = { x: e.clientX, y: e.clientY, quando: e.timeStamp };
      if (r.length >= 2 && antes && e.timeStamp - antes.quando < 400
        && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) <= RAIO_CLIQUE_PX) { terminar(r); return; }
      if (!r.length) { setRascunho([alvo.p]); return; }
      const ultimo = r[r.length - 1];
      const tol = metrosDaTela(RAIO_CLIQUE_PX);
      if (distanciaMetros(ultimo, alvo.p) <= tol) { terminar(r); return; }
      if (r.length >= 3 && distanciaMetros(r[0], alvo.p) <= tol) { terminar([...r, r[0]]); return; }
      setRascunho([...r, alvo.p]);
      return;
    }

    // Sala e Mão livre: um arrasto só.
    const inicio = alvo.p;
    let pontos: PontoAxial[] = [inicio];
    setArrasto(pontos);
    const sala = (fim: PontoAxial, shift: boolean) => (shift ? quadradoSala : retanguloSala)(inicio, fim);
    /** Mão livre: o traço até onde o Shift foi apertado; dali sai a reta. */
    let antesDaReta: PontoAxial[] | null = null;
    type Gesto = Pick<PointerEvent, "clientX" | "clientY" | "altKey" | "shiftKey">;
    const mover = (ev: Gesto) => {
      const { clientX, clientY, altKey } = ev;
      repetirMovimento.current = (shiftKey) => mover({ clientX, clientY, altKey, shiftKey });
      if (modo === "livre" && ev.shiftKey) {
        antesDaReta ??= pontos;
        const reto = resolver(clientX, clientY, altKey, antesDaReta[antesDaReta.length - 1]);
        if (!reto) return;
        setEncaixe(reto.e);
        pontos = [...antesDaReta, reto.p];
        setArrasto(pontos);
        return;
      }
      antesDaReta = null;
      const a = resolver(clientX, clientY, altKey);
      if (!a) return;
      // O quadrado nem sempre chega ao ponto do ímã: sem aro.
      setEncaixe(modo === "sala" && ev.shiftKey ? null : a.e);
      if (modo === "sala") { pontos = sala(a.p, ev.shiftKey); setArrasto(pontos); return; }
      const ultimo = pontos[pontos.length - 1];
      if (distanciaMetros(ultimo, a.p) < metrosDaTela(3)) return;
      if (pontos.length < 4096) pontos = [...pontos, a.p];
      setArrasto(pontos);
    };
    const soltar = (ev: PointerEvent) => {
      limpar();
      const fim = resolver(ev.clientX, ev.clientY, ev.altKey)?.p;
      if (modo === "sala") {
        if (fim && distanciaMetros(inicio, fim) > 0.25) terminar(sala(fim, ev.shiftKey));
        else cancelar();
        return;
      }
      if (ev.shiftKey) mover(ev);
      else if (fim) pontos = [...pontos, fim];
      repetirMovimento.current = null;
      const simples = simplificarTraco(pontos, 0.06);
      if (simples.length >= 2 && comprimentoMetros(simples) > 0.3) terminar(simples);
      else cancelar();
    };
    const limpar = () => {
      repetirMovimento.current = null;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", aoCancelar);
    };
    const aoCancelar = () => { limpar(); cancelar(); };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", aoCancelar);
  };

  const pairar = (e: Pick<PointerEvent, "clientX" | "clientY" | "altKey" | "shiftKey">) => {
    if (arrasto) return;
    const { clientX, clientY, altKey } = e;
    repetirMovimento.current = (shiftKey) => pairar({ clientX, clientY, altKey, shiftKey });
    if (abrindo) { setCursor(axialDo(e.clientX, e.clientY)); setEncaixe(null); return; }
    const r = rascunhoRef.current;
    const a = resolver(clientX, clientY, altKey, modo === "pontos" && e.shiftKey ? r[r.length - 1] : null);
    setCursor(a?.p ?? null);
    setEncaixe(a?.e ?? null);
  };

  /** Arrasto da abertura selecionada: `lado` muda uma ponta, "corpo" desliza pelo trecho. */
  const ajustarAbertura = (e: ReactPointerEvent<SVGElement>, ab: AberturaParede, lado: 0 | 1 | "corpo") => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const w = paredes.find((x) => x.id === ab.paredeId);
    const l = w ? comprimentoTrecho(w, ab.segmento) : 0;
    if (!w || l <= 0) return;
    const meia0 = Math.min(ab.larguraM, l) / 2 / l;
    const ini0 = Math.max(0, ab.t - meia0), fim0 = Math.min(1, ab.t + meia0);
    const t0 = (() => { const p = axialDo(e.clientX, e.clientY); return p ? tNoTrecho(p, w, ab.segmento) : ab.t; })();
    const minT = LARGURA_MIN_ABERTURA / l;
    let atual: Ajuste = { id: ab.id, t: ab.t, larguraM: ab.larguraM };
    const mover = (ev: PointerEvent) => {
      const p = axialDo(ev.clientX, ev.clientY);
      if (!p) return;
      const t = tNoTrecho(p, w, ab.segmento);
      let ini = ini0, fim = fim0;
      if (lado === "corpo") {
        const d = Math.max(-ini0, Math.min(1 - fim0, t - t0));
        ini += d; fim += d;
      } else if (lado === 0) ini = Math.min(t, fim0 - minT);
      else fim = Math.max(t, ini0 + minT);
      atual = { id: ab.id, t: (ini + fim) / 2, larguraM: Math.max(LARGURA_MIN_ABERTURA, (fim - ini) * l) };
      setAjuste(atual);
    };
    const soltar = () => {
      limpar();
      setAjuste(null);
      if (Math.abs(atual.t - ab.t) > 1e-4 || Math.abs(atual.larguraM - ab.larguraM) > 1e-3) {
        onAjustarAbertura(ab.id, { t: atual.t, larguraM: Math.round(atual.larguraM * 100) / 100 });
      }
    };
    const limpar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", aoCancelar);
    };
    const aoCancelar = () => { limpar(); setAjuste(null); };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", aoCancelar);
  };

  /** Em Selecionar: clicar num traço seleciona o vão sob o cursor, ou a parede. */
  const escolher = (e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = axialDo(e.clientX, e.clientY);
    if (!p) return;
    const ab = aberturaSobPonto(p, paredes, aberturas, metrosDaTela(RAIO_CLIQUE_PX));
    if (ab) { onSelecionarAbertura(ab.id); return; }
    const w = paredeSobPonto(p, paredes, metrosDaTela(RAIO_CLIQUE_PX * 1.5));
    if (w) onSelecionar(w.id);
  };

  /** Arrasto da parede selecionada: `alvo` é a quina, ou "corpo" para levar tudo. */
  const editarParede = (e: ReactPointerEvent<SVGElement>, w: ParedeCena, alvo: number | "corpo") => {
    if (e.button !== 0 || !onEditarPontos) return;
    e.preventDefault();
    e.stopPropagation();
    const p0 = axialDo(e.clientX, e.clientY);
    if (!p0) return;
    const original = paredes.find((x) => x.id === w.id)?.pontos ?? w.pontos;
    const ultimo = original.length - 1;
    const fechada = original.length > 2 && distanciaMetros(original[0], original[ultimo]) < 1e-6;
    let atual = original;
    let moveu = false;
    const vizinhas = alvo === "corpo" ? [] : (fechada && alvo === 0 ? [original[ultimo - 1], original[1]] : [original[alvo - 1], original[alvo + 1]])
      .filter((q): q is PontoAxial => !!q);
    const mover = (ev: Pick<PointerEvent, "clientX" | "clientY" | "altKey" | "shiftKey">) => {
      const { clientX, clientY, altKey } = ev;
      repetirMovimento.current = (shiftKey) => mover({ clientX, clientY, altKey, shiftKey });
      const p = axialDo(clientX, clientY);
      if (!p) return;
      if (!moveu && distanciaMetros(p0, p) < metrosDaTela(3)) return;
      moveu = true;
      if (alvo === "corpo") {
        const dq = p.q - p0.q, dr = p.r - p0.r;
        atual = original.map((q) => ({ q: q.q + dq, r: q.r + dr }));
      } else {
        const comIma = ima && !ev.altKey;
        const reto = ev.shiftKey
          ? endireitar(p, vizinhas, { paredes, raioMetros: comIma ? metrosDaTela(RAIO_IMA_PX) : 0, ignorar: w.id }) : null;
        const enc = reto ? reto.encaixe : comIma ? imantar(p, paredes, metrosDaTela(RAIO_IMA_PX), w.id) : null;
        setEncaixe(enc);
        const ponto = reto?.ponto ?? enc?.ponto ?? p;
        atual = original.map((q, i) => i === alvo || (fechada && alvo === 0 && i === ultimo) ? ponto : q);
      }
      setEdicao({ id: w.id, pontos: atual });
    };
    const soltar = () => {
      limpar();
      setEncaixe(null);
      if (!moveu) {
        setEdicao(null);
        // Clique parado sobre um vão da parede selecionada: passa a seleção para ele.
        const ab = aberturaSobPonto(p0, paredes, aberturas, metrosDaTela(RAIO_CLIQUE_PX));
        if (ab) onSelecionarAbertura(ab.id);
        return;
      }
      void Promise.resolve(onEditarPontos(w.id, atual)).finally(() => setEdicao(null));
    };
    const limpar = () => {
      repetirMovimento.current = null;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", aoCancelar);
    };
    const aoCancelar = () => { limpar(); setEncaixe(null); setEdicao(null); };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", aoCancelar);
  };

  const s = 1 / zoom;
  const caminho = (pts: readonly PontoAxial[]) => pts.map((p, i) => { const q = px(p); return `${i ? "L" : "M"}${q.x} ${q.y}`; }).join(" ");
  const losango = (p: PontoAxial, cor: string, chave: string) => {
    const q = px(p);
    return <rect key={chave} x={q.x - 4.5 * s} y={q.y - 4.5 * s} width={9 * s} height={9 * s} fill="#06121c" stroke={cor}
      strokeWidth={1.6 * s} transform={`rotate(45 ${q.x} ${q.y})`} />;
  };
  const alca = (p: PontoAxial, chave: string) => {
    const q = px(p);
    return <rect key={chave} x={q.x - 5 * s} y={q.y - 5 * s} width={10 * s} height={10 * s} fill={AMBAR} stroke="#06121c" strokeWidth={2 * s} />;
  };
  /** Pontas e quinas, sem repetir o fecho de uma sala. */
  const vertices = (pts: readonly PontoAxial[]) => {
    const fechada = pts.length > 2 && distanciaMetros(pts[0], pts[pts.length - 1]) < 1e-6;
    return fechada ? pts.slice(0, -1) : pts;
  };
  const traco = (pts: readonly PontoAxial[], cor: string, tipo: TipoTraco = "parede") => tipo === "grade" ? (
    <>
      <path d={caminho(pts)} fill="none" stroke={cor} strokeWidth={12} strokeDasharray="1.5 3.5" vectorEffect="non-scaling-stroke" />
      <path d={caminho(pts)} fill="none" stroke={cor} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </>
  ) : (
    <>
      <path d={caminho(pts)} fill="none" stroke={cor} strokeWidth={9} strokeOpacity={0.14} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <path d={caminho(pts)} fill="none" stroke={cor} strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </>
  );

  /** O desenho de um vão, na cor dada (âmbar quando selecionado). */
  const vao = (ab: Pick<AberturaParede, "tipo" | "estado">, pontas: [PontoAxial, PontoAxial], sel: boolean, chave: string, opacidade = 1) => {
    const a = px(pontas[0]), b = px(pontas[1]);
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    const ux = dx / l, uy = dy / l;
    let nx = -uy, ny = ux;
    if (ny > 0 || (Math.abs(ny) < 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }
    const lin = (p: { x: number; y: number }, q: { x: number; y: number }, cor: string, w: number, extra?: { dash?: string; op?: number }) => (
      <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={cor} strokeWidth={w} strokeDasharray={extra?.dash}
        strokeOpacity={extra?.op} vectorEffect="non-scaling-stroke" />
    );
    const cap = (p: { x: number; y: number }, cor: string) =>
      lin({ x: p.x - nx * 6 * s, y: p.y - ny * 6 * s }, { x: p.x + nx * 6 * s, y: p.y + ny * 6 * s }, cor, 2);
    const cor = sel ? AMBAR : FOLHA;
    if (ab.tipo === "janela") {
      const o = 3 * s;
      return (
        <g key={chave} opacity={opacidade}>
          {lin(a, b, VAO, 6)}
          {lin({ x: a.x + nx * o, y: a.y + ny * o }, { x: b.x + nx * o, y: b.y + ny * o }, sel ? AMBAR : VIDRO, 1.6)}
          {lin({ x: a.x - nx * o, y: a.y - ny * o }, { x: b.x - nx * o, y: b.y - ny * o }, sel ? AMBAR : VIDRO, 1.6)}
        </g>
      );
    }
    if (ab.estado === "aberta") {
      // Folha girada 90° na dobradiça (ponta A), arco tracejado até a ponta B.
      // Abre para o lado de baixo: o de cima é da medida da seleção.
      const ponta = { x: a.x - nx * l, y: a.y - ny * l };
      const horario = -nx * uy + ny * ux > 0 ? 1 : 0;
      return (
        <g key={chave} opacity={opacidade}>
          {lin(a, b, VAO, 7)}
          <path d={`M${ponta.x} ${ponta.y} A${l} ${l} 0 0 ${horario} ${b.x} ${b.y}`} fill="none" stroke={sel ? AMBAR : "#5f7d8f"}
            strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          {lin(a, ponta, cor, 3)}
          {cap(a, cor)}{cap(b, cor)}
        </g>
      );
    }
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return (
      <g key={chave} opacity={opacidade}>
        {lin(a, b, VAO, 7)}
        {ab.estado === "secreta" ? lin(a, b, cor, 2, { dash: "4 3" }) : lin(a, b, cor, 4)}
        {cap(a, cor)}{cap(b, cor)}
        {ab.estado === "trancada" && (
          <g transform={`translate(${m.x + nx * 11 * s} ${m.y + ny * 11 * s}) scale(${s})`}>
            <path d="M-2.5 -1 V-3 A2.5 2.5 0 0 1 2.5 -3 V-1" fill="none" stroke={cor} strokeWidth={1.4} />
            <rect x={-3.5} y={-1} width={7} height={5.5} rx={1} fill="#06121c" stroke={cor} strokeWidth={1.4} />
          </g>
        )}
      </g>
    );
  };
  /** Texto de tela no mundo: o `<g>` desfaz o zoom em volta do ponto. */
  const naTela = (p: { x: number; y: number }, conteudo: React.ReactNode, chave: string, ancora: "centro" | "canto" = "centro") => (
    <g key={chave} transform={`translate(${p.x} ${p.y}) scale(${s})`} pointerEvents="none">
      <foreignObject x={ancora === "centro" ? -200 : 14} y={ancora === "centro" ? -20 : 12} width={400} height={40} overflow="visible">
        <div className={`rv-mt rv-mt-naTela${ancora === "centro" ? " is-centro" : ""}`}>{conteudo}</div>
      </foreignObject>
    </g>
  );

  /** Meio do segmento, afastado para o lado de cima (ou da esquerda, se vertical). */
  const aoLado = (a: { x: number; y: number }, b: { x: number; y: number }, d: number) => {
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (ny > 0 || (Math.abs(ny) < 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }
    const k = Math.abs(ny) > 0.5 ? d : d * 2.2; // rótulo é mais largo que alto
    return { x: (a.x + b.x) / 2 + nx * k, y: (a.y + b.y) / 2 + ny * k };
  };
  const tipoTraco: TipoTraco = peca?.tipo === "traco" ? peca.traco : "parede";
  const corTraco = tipoTraco === "grade" ? GRADE : CIANO;
  const ultimo = rascunho[rascunho.length - 1];
  const emCurso = modo === "pontos" && ultimo && cursor ? cursor : null;

  const vistas = edicao ? paredes.map((w) => w.id === edicao.id ? { ...w, pontos: edicao.pontos } : w) : paredes;
  const paredeSel = vistas.find((w) => w.id === selecionadaId) ?? null;

  return (
    <g className="rv-camada-paredes">
      {vistas.map((w) => {
        const sel = w.id === selecionadaId;
        const corBase = w.tipo === "grade" ? GRADE : CIANO;
        return (
          <g key={w.id} data-parede-id={w.id} data-tipo={w.tipo} pointerEvents="none">
            {traco(w.pontos, sel ? AMBAR : corBase, w.tipo)}
            {vertices(w.pontos).map((p, i) => sel ? alca(p, `a${i}`) : losango(p, corBase, `v${i}`))}
          </g>
        );
      })}

      {aberturas.map((ab0) => {
        const ab = ajuste?.id === ab0.id ? { ...ab0, t: ajuste.t, larguraM: ajuste.larguraM } : ab0;
        const w = vistas.find((x) => x.id === ab.paredeId);
        const pontas = w && pontasAbertura(w, ab);
        if (!pontas) return null;
        return (
          <g key={ab.id} data-abertura-id={ab.id} data-tipo={ab.tipo} data-estado={ab.estado ?? undefined} pointerEvents="none">
            {vao(ab, pontas, ab.id === aberturaSelecionadaId, "v")}
          </g>
        );
      })}

      {/* Em Selecionar: o traço pronto é alvo de clique */}
      {!ativa && selecionavel && (
        <g data-testid="vtt-paredes-alvos">
          {vistas.map((w) => w.id === selecionadaId ? null : (
            <path key={w.id} d={caminho(w.pontos)} className="rv-parede-alvo" fill="none" strokeWidth={14}
              strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="stroke"
              data-alvo-parede={w.id} onPointerDown={escolher} />
          ))}
        </g>
      )}

      {ativa && (
        <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="transparent" pointerEvents="all"
          style={{ cursor: "crosshair" }} data-testid="vtt-paredes-captura"
          onPointerDown={pressionar} onPointerMove={pairar} onPointerLeave={() => { if (!arrasto) repetirMovimento.current = null; setCursor(null); setEncaixe(null); }} />
      )}

      {/* Parede selecionada: o corpo leva tudo, cada quina se move sozinha */}
      {paredeSel && onEditarPontos && !abrindo && !rascunho.length && !arrasto && (
        <g data-testid="vtt-parede-edicao">
          <path d={caminho(paredeSel.pontos)} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round"
            strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="stroke" style={{ cursor: "move" }}
            data-testid="vtt-parede-corpo" onPointerDown={(e) => editarParede(e, paredeSel, "corpo")} />
          {vertices(paredeSel.pontos).map((p, i) => {
            const q = px(p);
            return <rect key={i} x={q.x - 8 * s} y={q.y - 8 * s} width={16 * s} height={16 * s} fill="transparent"
              pointerEvents="all" style={{ cursor: "grab" }} data-testid={`vtt-parede-quina-${i}`}
              onPointerDown={(e) => editarParede(e, paredeSel, i)} />;
          })}
        </g>
      )}

      {/* Fantasma do vão armado, preso à parede sob o cursor */}
      {abrindo && cursor && !ajuste && (() => {
        if (aberturaSobPonto(cursor, paredes, aberturas, metrosDaTela(RAIO_CLIQUE_PX))) return null;
        const lugar = lugarDaAbertura(cursor, paredes, metrosDaTela(RAIO_IMA_PX), abrindo.larguraM);
        const pontas = lugar && pontasAbertura(lugar.parede, lugar);
        if (!pontas) return null;
        return <g pointerEvents="none" data-testid="vtt-vao-fantasma">
          {vao({ tipo: abrindo.abertura, estado: abrindo.abertura === "porta" ? "fechada" : null }, pontas, false, "f", 0.6)}
        </g>;
      })()}

      {/* Abertura selecionada: corpo desliza, pontas mudam a largura */}
      {(ativa || selecionavel) && (() => {
        const ab0 = aberturas.find((x) => x.id === aberturaSelecionadaId);
        if (!ab0) return null;
        const ab = ajuste?.id === ab0.id ? { ...ab0, t: ajuste.t, larguraM: ajuste.larguraM } : ab0;
        const w = paredes.find((x) => x.id === ab.paredeId);
        const pontas = w && pontasAbertura(w, ab);
        if (!pontas) return null;
        const a = px(pontas[0]), b = px(pontas[1]);
        const meio = aoLado(a, b, 21 * s);
        return (
          <g data-testid="vtt-abertura-selecionada">
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke"
              pointerEvents="stroke" style={{ cursor: "grab" }} onPointerDown={(e) => ajustarAbertura(e, ab0, "corpo")} />
            {[a, b].map((q, i) => (
              <rect key={i} x={q.x - 5 * s} y={q.y - 5 * s} width={10 * s} height={10 * s} fill={AMBAR} stroke="#06121c" strokeWidth={2 * s}
                pointerEvents="all" style={{ cursor: "ew-resize" }} data-testid={`vtt-abertura-alca-${i}`}
                onPointerDown={(e) => ajustarAbertura(e, ab0, i as 0 | 1)} />
            ))}
            {naTela(meio, <span className="rv-mt-medida is-ambar">{formatarMetros(ab.larguraM)}</span>, "largura")}
            {naTela(px(pontas[1]), <span className="rv-mt-dica">Arraste as pontas <span className="ap">· muda a largura</span></span>, "dica-ab", "canto")}
          </g>
        );
      })()}

      {/* Traço em curso */}
      <g pointerEvents="none">
        {rascunho.length > 1 && traco(rascunho, corTraco, tipoTraco)}
        {emCurso && (() => {
          const a = px(ultimo), b = px(emCurso);
          return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={corTraco} strokeWidth={2.6} strokeDasharray="10 6" vectorEffect="non-scaling-stroke" />;
        })()}
        {arrasto && arrasto.length > 1 && traco(arrasto, corTraco, tipoTraco)}
        {vertices(rascunho).map((p, i) => losango(p, corTraco, `r${i}`))}
        {arrasto && modo === "sala" && arrasto.length > 1 && vertices(arrasto).map((p, i) => losango(p, corTraco, `s${i}`))}

        {encaixe && (() => {
          const c = px(encaixe.ponto);
          return (
            <g>
              <circle cx={c.x} cy={c.y} r={12 * s} fill="none" stroke={CIANO} strokeWidth={2 * s} />
              <circle cx={c.x} cy={c.y} r={18 * s} fill="none" stroke={CIANO} strokeWidth={1 * s} strokeOpacity={0.35} />
              <circle cx={c.x} cy={c.y} r={3 * s} fill={CIANO} />
            </g>
          );
        })()}

        {emCurso && (() => {
          const a = px(ultimo), b = px(emCurso);
          const m = distanciaMetros(ultimo, emCurso);
          if (m < 0.05) return null;
          return naTela(aoLado(a, b, 21 * s), <span className="rv-mt-medida">{formatarMetros(m)}</span>, "medida");
        })()}
        {arrasto && modo === "sala" && arrasto.length === 5 && (() => {
          const a = px(arrasto[0]), b = px(arrasto[1]), c = px(arrasto[2]);
          return <>
            {naTela({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 21 * s }, <span className="rv-mt-medida">{formatarMetros(distanciaMetros(arrasto[0], arrasto[1]))}</span>, "mx")}
            {naTela({ x: (b.x + c.x) / 2 + 36 * s, y: (b.y + c.y) / 2 }, <span className="rv-mt-medida">{formatarMetros(distanciaMetros(arrasto[1], arrasto[2]))}</span>, "my")}
          </>;
        })()}

        {encaixe && (cursor || arrasto) && naTela(px(encaixe.ponto), encaixe.tipo === "meio"
          ? <span className="rv-mt-dica">Junção em T <span className="ap">· presa no meio da parede</span></span>
          : <span className="rv-mt-dica">Gruda na parede <span className="ap">·</span> <kbd>Alt</kbd> <span className="ap">solta</span></span>,
          "dica", "canto")}
      </g>
    </g>
  );
}
