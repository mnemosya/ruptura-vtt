"use client";

/**
 * Gaveta do MONTAR na mesa: as peças de `./montar` (conferidas contra as
 * pranchetas em `/dev/montar`) ancoradas no botão Montar do trilho.
 *
 * Traduz a peça escolhida para o que o mapa entende: traço (parede ou
 * grade), vão numa parede (porta ou janela), preset de objeto ou modo do
 * pincel de terreno. Selecionar não arma nada: pega o que está no mapa. Conferir aparece em toda cena: percorre as frestas,
 * liga a Planta e põe o olho de teste.
 */

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { CategoriaObjeto, PresetObjeto } from "@/lib/vtt/sceneStorage";
import type { TipoTerreno } from "../dominio/movimento";
import { PRESETS_OBJETO } from "../dominio/presetsObjeto";
import { Gaveta, PECAS_MONTAR } from "./montar/Gaveta";
import { ChevronLeft, ChevronRight, Crosshair, DoorClosed, DoorClosedLocked, DoorOpen, EyeOff, Link, Spline, SquareDashed, Trash2, Waypoints } from "lucide-react";
import type { ModoTraco } from "../mapa/CamadaParedes";
import {
  type AberturaParede, comprimentoMetros, type EstadoPorta, formatarMetros, PASSO_LARGURA_ABERTURA, type ParedeCena,
  type TipoAbertura, type TipoTraco,
} from "../dominio/paredes";
import { BotaoIcone, BotaoQuieto, Chave, Dica, Divisoria, Fita, Passo, Segmentado, Seta, Sub } from "./montar/PecasMontar";
import type { Fresta } from "../dominio/visao";

export type CategoriaMontar = "selecionar" | "estrutura" | "obstaculos" | "terreno" | "conferir";

export type PecaMontar =
  | { tipo: "traco"; traco: TipoTraco }
  | { tipo: "abertura"; abertura: TipoAbertura }
  | { tipo: "objeto"; preset: PresetObjeto }
  | { tipo: "terreno"; modo: TipoTerreno | null }
  /** Nada na mão: o clique no mapa seleciona o que já está lá. */
  | { tipo: "selecionar" }
  /** Conferir não arma peça: Planta e Olho ligam e desligam. */
  | { tipo: "conferir" };

const PECA_POR_NOME: Record<string, PecaMontar> = {
  Parede: { tipo: "traco", traco: "parede" },
  Porta: { tipo: "abertura", abertura: "porta" },
  Janela: { tipo: "abertura", abertura: "janela" },
  Grade: { tipo: "traco", traco: "grade" },
  "Contêiner": { tipo: "objeto", preset: "caixa" },
  Entulho: { tipo: "objeto", preset: "entulho" },
  Mesa: { tipo: "objeto", preset: "mesa" },
  "Veículo": { tipo: "objeto", preset: "veiculo" },
  Barricada: { tipo: "objeto", preset: "barricada" },
  Coluna: { tipo: "objeto", preset: "coluna" },
  Livre: { tipo: "objeto", preset: "personalizado" },
  "Difícil": { tipo: "terreno", modo: "dificil" },
  Bloqueado: { tipo: "terreno", modo: "bloqueado" },
  Apagar: { tipo: "terreno", modo: null },
};

const mesma = (a: PecaMontar, b: PecaMontar) =>
  a.tipo === "conferir" || a.tipo === "selecionar" ? b.tipo === a.tipo
  : a.tipo === "traco" ? b.tipo === "traco" && a.traco === b.traco
    : a.tipo === "abertura" ? b.tipo === "abertura" && a.abertura === b.abertura
      : a.tipo === "objeto" ? b.tipo === "objeto" && a.preset === b.preset : b.tipo === "terreno" && a.modo === b.modo;

export const nomeDaPeca = (peca: PecaMontar) => Object.keys(PECA_POR_NOME).find((n) => mesma(PECA_POR_NOME[n], peca)) ?? "Contêiner";

export function categoriaDaPeca(peca: PecaMontar): CategoriaMontar {
  if (peca.tipo === "conferir" || peca.tipo === "selecionar") return peca.tipo;
  const nome = nomeDaPeca(peca);
  return (["estrutura", "obstaculos", "terreno"] as const).find((c) => PECAS_MONTAR[c].includes(nome)) ?? "obstaculos";
}

export const primeiraPeca = (c: CategoriaMontar): PecaMontar => c === "conferir" || c === "selecionar" ? { tipo: c } : PECA_POR_NOME[PECAS_MONTAR[c][0]];

/** Fita (40) + vão (8) acima da gaveta, e a gaveta (5 categorias: 146 + 2 × 10 + 2). */
const ALTURA_FITA = 48;
const ALTURA_GAVETA = 168;

const GRAU: Record<string, string> = { parcial: "Cobertura parcial", maior: "Cobertura maior", total: "Cobertura total" };
const CATEGORIA_PD: Record<string, string> = { fragil: "Frágil", media: "Média", resistente: "Resistente" };
const FATO_TERRENO: Record<string, string> = { dificil: "Cada passo custa ×2", bloqueado: "Impede a passagem", apagar: "Remove o terreno pintado" };

/** O que as fitas de Estrutura precisam da mesa: traço, ímã, vão e o que está selecionado. */
export interface ControleParede {
  modo: ModoTraco;
  onModo: (m: ModoTraco) => void;
  ima: boolean;
  onIma: (v: boolean) => void;
  selecionada: ParedeCena | null;
  onBloqueia: (v: boolean) => void;
  onRemover: () => void;
  /** Largura do vão armado (Porta, Janela). */
  largura: number;
  onLargura: (m: number) => void;
  aberturaSelecionada: AberturaParede | null;
  onEstado: (e: EstadoPorta) => void;
  onLarguraSelecionada: (m: number) => void;
  onRemoverAbertura: () => void;
}

/** Ajustes do obstáculo antes de colocar: durabilidade e encaixe. */
export interface ControleObjeto {
  /** null = sem PD. */
  pd: number | null;
  categoria: CategoriaObjeto | null;
  onPd: (pd: number | null) => void;
  encaixar: boolean;
  /** Ausente na cena sem grade: não há onde encaixar. */
  onEncaixar?: (v: boolean) => void;
}

/** O que o Conferir precisa da mesa. */
export interface ControleConferir {
  frestas: readonly Fresta[];
  atual: number;
  onAtual: (i: number) => void;
  onIr: () => void;
  onUnir: () => void;
  /** Nome da parede da fresta da vez ("Parede", "Grade"). */
  nomeDaParede: string;
  planta: boolean;
  onPlanta: () => void;
  olho: boolean;
  onOlho: () => void;
}

const TRACOS: { modo: ModoTraco; rotulo: string; icone: typeof Waypoints }[] = [
  { modo: "pontos", rotulo: "Pontos", icone: Waypoints },
  { modo: "sala", rotulo: "Sala", icone: SquareDashed },
  { modo: "livre", rotulo: "Mão livre", icone: Spline },
];

const ESTADOS: { estado: EstadoPorta; rotulo: string; icone: typeof DoorOpen }[] = [
  { estado: "aberta", rotulo: "Aberta", icone: DoorOpen },
  { estado: "fechada", rotulo: "Fechada", icone: DoorClosed },
  { estado: "trancada", rotulo: "Trancada", icone: DoorClosedLocked },
  { estado: "secreta", rotulo: "Secreta", icone: EyeOff },
];

const NOME_TRACO: Record<TipoTraco, string> = { parede: "Parede", grade: "Grade" };
const NOME_ABERTURA: Record<TipoAbertura, string> = { porta: "Porta", janela: "Janela" };
const LARGURA_MAX = 20;

function Largura({ valor, onValor }: { valor: number; onValor: (m: number) => void }) {
  return (
    <>
      <Dica>Largura</Dica>
      <Passo valor={formatarMetros(valor)} noMinimo={valor <= PASSO_LARGURA_ABERTURA}
        onMenos={() => onValor(Math.max(PASSO_LARGURA_ABERTURA, valor - PASSO_LARGURA_ABERTURA))}
        onMais={() => onValor(Math.min(LARGURA_MAX, valor + PASSO_LARGURA_ABERTURA))} />
    </>
  );
}

function FitaDaEstrutura({ peca, c }: { peca: PecaMontar & { tipo: "traco" | "abertura" | "selecionar" }; c: ControleParede }) {
  const ab = c.aberturaSelecionada;
  if (ab) {
    return (
      <Fita nome={NOME_ABERTURA[ab.tipo]}>
        <Divisoria />
        {ab.tipo === "porta" && <>
          <Segmentado rotulo="Estado da porta" opcoes={ESTADOS.map((e) => ({ rotulo: e.rotulo, icone: e.icone, ativa: ab.estado === e.estado, onClick: () => c.onEstado(e.estado) }))} />
          <Divisoria />
        </>}
        <Largura valor={ab.larguraM} onValor={c.onLarguraSelecionada} />
        <Divisoria /><BotaoIcone icone={Trash2} rotulo="Tirar" perigo onClick={c.onRemoverAbertura} />
      </Fita>
    );
  }
  if (c.selecionada) {
    return (
      <Fita nome={NOME_TRACO[c.selecionada.tipo]}>
        <Divisoria /><Sub>{formatarMetros(comprimentoMetros(c.selecionada.pontos))}</Sub><Divisoria />
        <Chave rotulo="Bloqueia passagem" ligada={c.selecionada.bloqueiaMovimento} onClick={() => c.onBloqueia(!c.selecionada!.bloqueiaMovimento)} />
        <Divisoria /><BotaoIcone icone={Trash2} rotulo="Tirar" perigo onClick={c.onRemover} />
      </Fita>
    );
  }
  if (peca.tipo === "selecionar") return null;
  if (peca.tipo === "abertura") {
    return (
      <Fita nome={NOME_ABERTURA[peca.abertura]}>
        <Sub>Clique numa parede</Sub><Divisoria /><Largura valor={c.largura} onValor={c.onLargura} />
      </Fita>
    );
  }
  return (
    <Fita nome={NOME_TRACO[peca.traco]}>
      <Divisoria />
      <Segmentado rotulo="Traço" opcoes={TRACOS.map((t) => ({ rotulo: t.rotulo, icone: t.icone, ativa: c.modo === t.modo, onClick: () => c.onModo(t.modo) }))} />
      <Chave rotulo="Ímã" ligada={c.ima} onClick={() => c.onIma(!c.ima)} />
    </Fita>
  );
}

/** Percorre as frestas. Unir fecha a da vez. Sem fresta, sem fita. */
function FitaConferir({ c }: { c: ControleConferir }) {
  const n = c.frestas.length;
  const f = c.frestas[c.atual];
  if (!n || !f) return null;
  const alvo = f.alvo.tipo === "ponta" ? "pontas" : "ponta e parede";
  return (
    <Fita nome={n === 1 ? "1 fresta" : `${n} frestas`} tom="fresta">
      <Divisoria />
      <BotaoIcone icone={ChevronLeft} rotulo="Anterior" onClick={() => c.onAtual((c.atual - 1 + n) % n)} />
      <Dica cor="#eaf6ff">{c.atual + 1}/{n}</Dica>
      <BotaoIcone icone={ChevronRight} rotulo="Próxima" onClick={() => c.onAtual((c.atual + 1) % n)} />
      <Sub>{c.nomeDaParede} · {alvo} a {formatarMetros(f.distanciaM)}</Sub>
      <Divisoria /><BotaoIcone icone={Crosshair} rotulo="Ir até a fresta" onClick={c.onIr} />
      <BotaoQuieto icone={Link} altura={30} onClick={c.onUnir}>Unir</BotaoQuieto>
    </Fita>
  );
}

function FitaDaPeca({ peca, parede, objeto: o, conferir }: { peca: PecaMontar; parede: ControleParede; objeto: ControleObjeto; conferir: ControleConferir }) {
  if (peca.tipo === "conferir") return <FitaConferir c={conferir} />;
  if (peca.tipo === "traco" || peca.tipo === "abertura" || peca.tipo === "selecionar") return <FitaDaEstrutura peca={peca} c={parede} />;
  const nome = nomeDaPeca(peca);
  if (peca.tipo === "terreno") {
    return <Fita nome={nome}><Sub>{FATO_TERRENO[peca.modo ?? "apagar"]}</Sub><Divisoria /><Dica>arraste para pintar</Dica></Fita>;
  }
  const d = PRESETS_OBJETO[peca.preset];
  const fatos = [d.grauCobertura && GRAU[d.grauCobertura], o.categoria && CATEGORIA_PD[o.categoria]].filter(Boolean);
  return (
    <Fita nome={nome}>
      <Divisoria /><Sub>{fatos.length ? fatos.join(" · ") : "Bloqueia a passagem"}</Sub><Divisoria />
      <Dica>PD</Dica>
      <Passo valor={o.pd === null ? "Sem" : String(o.pd)} noMinimo={o.pd === null}
        onMenos={() => o.onPd(o.pd === null || o.pd <= 1 ? null : o.pd - 1)}
        onMais={() => o.onPd(Math.min(99, (o.pd ?? 0) + 1))} />
      {o.onEncaixar && <><Divisoria /><Chave rotulo="Na grade" ligada={o.encaixar} onClick={() => o.onEncaixar?.(!o.encaixar)} /></>}
    </Fita>
  );
}

export function GavetaMontar({ peca, parede, objeto, conferir, onPeca, onCategoria, ancora }: {
  peca: PecaMontar;
  parede: ControleParede;
  objeto: ControleObjeto;
  conferir: ControleConferir;
  onPeca: (p: PecaMontar) => void;
  onCategoria: (c: CategoriaMontar) => void;
  ancora: RefObject<HTMLButtonElement | null>;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const categoria = categoriaDaPeca(peca);
  const nomes = PECAS_MONTAR[categoria];

  // Acima do botão com o trilho deitado, ao lado dele com o trilho em pé.
  useLayoutEffect(() => {
    const el = raiz.current;
    const palco = el?.offsetParent;
    const botao = ancora.current;
    const trilho = botao?.closest(".rv-ferramentas");
    if (!el || !(palco instanceof HTMLElement) || !botao || !trilho) return;
    const posicionar = () => {
      const base = palco.getBoundingClientRect();
      const alvo = botao.getBoundingClientRect();
      const barra = trilho.getBoundingClientRect();
      const horizontal = barra.width > barra.height * 2;
      el.dataset.eixo = horizontal ? "x" : "y";
      const gaveta = el.querySelector<HTMLElement>(".rv-mt-gaveta");
      if (gaveta) gaveta.style.marginLeft = "0px"; // a margem de antes não entra na medida
      const largura = el.offsetWidth;
      const altura = el.offsetHeight;
      const cx = alvo.left + alvo.width / 2 - base.left;
      const cy = alvo.top + alvo.height / 2 - base.top;
      let x = horizontal ? cx - largura / 2 : barra.right - base.left + 12;
      let y = horizontal ? alvo.top - base.top - altura - 12 : cy - ALTURA_FITA - ALTURA_GAVETA / 2;
      // O painel lateral aberto cobre a direita do palco (mesma conta da barra contextual).
      const painel = Number.parseFloat(getComputedStyle(el).getPropertyValue("--rv-painel-aberto-ocupa")) || 0;
      x = Math.max(6, Math.min(x, palco.clientWidth - painel - largura - 6));
      y = Math.max(6, Math.min(y, palco.clientHeight - altura - 6));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      // Fita mais larga que a gaveta (Selecionar): a lista fica sobre o botão, sem pular quando a fita aparece.
      if (gaveta) gaveta.style.marginLeft = horizontal
        ? `${Math.max(0, Math.min(cx - gaveta.offsetWidth / 2 - x, largura - gaveta.offsetWidth))}px` : "0px";
      el.style.setProperty("--rv-montar-bico", `${horizontal ? cx - x : cy - y}px`);
    };
    posicionar();
    const observer = new ResizeObserver(posicionar);
    for (const alvo of [el, palco, trilho, botao]) observer.observe(alvo);
    trilho.addEventListener("scroll", posicionar);
    window.addEventListener("resize", posicionar);
    return () => {
      observer.disconnect();
      trilho.removeEventListener("scroll", posicionar);
      window.removeEventListener("resize", posicionar);
    };
  }, [ancora, categoria]);

  // 1–9 arma a peça da categoria aberta.
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const alvo = document.activeElement as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > nomes.length) return;
      e.preventDefault();
      escolher(nomes[n - 1]);
    };
    window.addEventListener("keydown", ouvir);
    return () => window.removeEventListener("keydown", ouvir);
  });

  // Em Conferir, as prévias ligam e desligam em vez de armar.
  const escolher = (nome: string) => {
    if (nome === "Planta") conferir.onPlanta();
    else if (nome === "Olho") conferir.onOlho();
    else onPeca(PECA_POR_NOME[nome]);
  };
  const acesas = categoria === "conferir"
    ? [conferir.planta && "Planta", conferir.olho && "Olho"].filter((n): n is string => !!n)
    : [nomeDaPeca(peca)];

  return (
    <div ref={raiz} className="rv-montar rv-mt" data-testid="vtt-gaveta-montar">
      <FitaDaPeca peca={peca} parede={parede} objeto={objeto} conferir={conferir} />
      <Gaveta categoria={categoria} armadas={acesas} seta={false} frestas={conferir.frestas.length}
        onCategoria={onCategoria} onPeca={escolher} />
      <Seta />
    </div>
  );
}
