"use client";

/**
 * APRESENTAÇÃO DE UM RESULTADO DE ROLAGEM — as peças visuais que a
 * ferramenta "Rolar Dados" usa pra mostrar o que saiu, extraídas daqui
 * pra que o Console do Personagem mostre EXATAMENTE a mesma coisa em
 * vez de uma segunda versão parecida.
 *
 * Só o que é PURO mora aqui: tokens do design, as seis faixas de
 * margem, a fileira de dados já parados e a faixa de resultado. Nada
 * de física, servidor ou contexto de mesa — é isso que deixa o Console
 * (que também roda fora do VTT, em `/ficha` e no harness da ficha)
 * importar este arquivo sem arrastar a mesa 3D junto.
 *
 * Quem ROLA continua sendo de quem chama: a ferramenta pede a física
 * pro palco e o Console resolve na própria ficha. As duas terminam com
 * um resultado, e um resultado se desenha de um jeito só.
 */

import { Fragment, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CARGA_MAX_MS } from "./lancamento";
import { Check, Chevron, Cross, Dice, DoubleCheck, Half, Warn } from "./icones";
import { X } from "lucide-react";
import "./seletor.css";
import type { TableLogVisibility } from "@/lib/table";
import { ehEnter } from "@/components/ui/teclado";

/* ---- tokens do design ------------------------------------------- */

export const DISPLAY = "var(--font-chakra), 'Chakra Petch', sans-serif";
export const MONO = "var(--font-mono), 'JetBrains Mono', monospace";
export const BODY = "var(--font-corpo), sans-serif";
/* Fontes do board "Chat Log" (portadas ao pé da letra): Teko nos números
   grandes do resultado, Oxanium no rótulo do veredito. */
export const TEKO = "var(--font-teko), 'Teko', sans-serif";
export const OXANIUM = "var(--font-oxanium), 'Oxanium', sans-serif";

export const INK = "#b9c9dc";
export const INK_DIM = "#7f95b3";
export const INK_FAINT = "#4f6285";

export type Accent = { key: string; hex: string; soft: string };

export const ACCENTS: Record<string, Accent> = {
  cyan: { key: "cyan", hex: "#00d4ff", soft: "rgba(0,212,255,0.09)" },
  amber: { key: "amber", hex: "#ff8a1f", soft: "rgba(255,138,31,0.09)" },
  danger: { key: "danger", hex: "#d15068", soft: "rgba(209,80,104,0.09)" },
  magenta: { key: "magenta", hex: "#c25a8c", soft: "rgba(194,90,140,0.09)" },
  arcane: { key: "arcane", hex: "#8878d6", soft: "rgba(136,120,214,0.09)" },
  good: { key: "good", hex: "#4fae82", soft: "rgba(79,174,130,0.09)" },
  slate: { key: "slate", hex: "#6f83a3", soft: "rgba(111,131,163,0.07)" },
};

/**
 * As SEIS faixas de margem do sistema (`lib/dice/types.ts`), não as
 * cinco que este arquivo inventava. A antiga faltava "falha crítica" e
 * tratava "maior dado = 8" como crítico automático — regra que não
 * existe em lugar nenhum do sistema.
 */
export type ResultKey =
  | "falha_critica"
  | "falha_padrao"
  | "falha_limitada"
  | "sucesso_limitado"
  | "sucesso_padrao"
  | "sucesso_critico";

/**
 * As seis faixas.
 *
 * VERDE é o topo, não o meio: `sucesso_critico` leva o acento `good` e
 * `sucesso_padrao` fica com o ciano estrutural. Antes era o contrário, e
 * o resultado era um feed em que a linha mais verde da tela não era a
 * melhor coisa que tinha acontecido — o crítico saía na mesma cor que o
 * chassi usa pra tudo, de borda de painel a rótulo de seção.
 */
export const RESULTS: Record<ResultKey, { label: string; accent: Accent; Icon: typeof Check }> = {
  sucesso_critico: { label: "Sucesso Crítico", accent: ACCENTS.good, Icon: DoubleCheck },
  sucesso_padrao: { label: "Sucesso Padrão", accent: ACCENTS.cyan, Icon: Check },
  sucesso_limitado: { label: "Sucesso Limitado", accent: ACCENTS.amber, Icon: Half },
  /* ÂMBAR, e não magenta: as duas faixas LIMITADAS são o mesmo lugar da
     régua — o meio, onde nada se resolve de vez —, e o magenta punha a
     falha limitada numa família de cor que não aparece em mais nada da
     leitura de resultado. O que separa uma da outra é o ícone (meia
     marca no sucesso, aviso na falha) e a palavra. */
  falha_limitada: { label: "Falha Limitada", accent: ACCENTS.amber, Icon: Warn },
  falha_padrao: { label: "Falha Padrão", accent: ACCENTS.danger, Icon: Cross },
  falha_critica: { label: "Falha Crítica", accent: ACCENTS.danger, Icon: Cross },
};

/**
 * HOVER para quem é desenhado INLINE.
 *
 * A bandeja e seus controles não têm folha de estilo própria: são
 * estilos inline, porque os mesmos componentes rodam no VTT, no Console
 * da ficha e na página `/dev/dados`, e nenhuma folha cobre as três. Sem
 * um `:hover` possível, tudo ali era mudo ao mouse — só os dados
 * respondiam, e por um `onMouseEnter` escrito à mão (o mesmo truque,
 * repetido).
 *
 * Guarda o valor anterior NO ELEMENTO (via `WeakMap`) e o devolve na
 * saída — apagar a propriedade não serviria: ela veio do `style` do
 * React, que não a reescreve se as props não mudaram.
 */
const estiloAnterior = new WeakMap<HTMLElement, Record<string, string>>();
export function aoPassarMouse(estilos: Record<string, string>) {
  return {
    onMouseEnter: (e: { currentTarget: HTMLElement }) => {
      const el = e.currentTarget;
      const antes: Record<string, string> = {};
      for (const [prop, valor] of Object.entries(estilos)) {
        antes[prop] = el.style.getPropertyValue(prop);
        el.style.setProperty(prop, valor);
      }
      estiloAnterior.set(el, antes);
    },
    onMouseLeave: (e: { currentTarget: HTMLElement }) => {
      const el = e.currentTarget;
      const antes = estiloAnterior.get(el);
      for (const prop of Object.keys(estilos)) el.style.setProperty(prop, antes?.[prop] ?? "");
    },
  };
}

/** Pilha vertical (equivalente ao `space-y-*` do design). */
export function Stack({ gap, children, style }: { gap: number; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: "flex", flexDirection: "column", gap, ...style }}>{children}</div>;
}

/** Etiqueta de grupo do design — título à esquerda, régua e um extra opcional à direita. */
export function GroupLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontFamily: DISPLAY, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.24em", color: "rgba(53,199,216,0.7)" }}>{children}</span>
      <span style={{ height: 1, flex: 1, background: "linear-gradient(90deg,var(--fj-fundo-7, #18263f),transparent)" }} />
      {right}
    </div>
  );
}

/**
 * Gêmeo SOMENTE-LEITURA do `Select` do rolador — mesma etiqueta, mesma
 * caixa, sem a seta e sem foco. É o que substitui os dois dropdowns
 * quando quem mostra o resultado não pode mudá-lo: no Console, atributo
 * e perícia já foram decididos pelo clique que disparou a rolagem, e a
 * rolagem já aconteceu (com talentos e condições aplicados). Um select
 * ali seria um controle que promete refazer a conta e não refaz.
 */
export function Leitura({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "block", minWidth: 0 }}>
      <span style={{ fontFamily: DISPLAY, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.16em", color: INK_FAINT }}>{label}</span>
      <div style={{
        marginTop: 4, borderRadius: 0, border: "1px solid var(--fj-fundo-7, #1c2b45)", background: "transparent",
        padding: "9px 10px", fontFamily: BODY, fontSize: 12, color: INK,
        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
      }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Fileira de dados JÁ PARADOS, com o maior aceso.
 *
 * O maior é localizado por ÍNDICE (`indexOf`), não comparando valor a
 * valor: com dois oito na mesa os dois acenderiam, e o teste usa um
 * dado só. A ferramenta usa isto no estado "pousou" e o Console usa
 * sempre — quando o modal abre, a rolagem já aconteceu.
 */
/**
 * Ciano estrutural do dado — o estado de quem AINDA não tem resultado
 * classificado (pool montado, dados no ar, teste sem CD). Não é o ciano
 * de `ACCENTS.cyan`: aquele é a cor de uma FAIXA de margem, esta é a do
 * chassi.
 */
const DADO_SEM_RESULTADO: Accent = { key: "dado", hex: "#00d4ff", soft: "rgba(0,212,255,0.14)" };

/** Ficha de um dado (board "Chat Log"): o número num quadrinho; o que
    VALEU acende na cor do veredito. Substitui o d8 em polígono na leitura
    de resultado em todo lugar — ferramenta, Console e chat usam a MESMA
    leitura. Estilo inline porque o Console roda em /ficha, sem as
    variáveis do VTT. */
function FichaDado({ valor, keep, cor }: { valor?: number; keep: boolean; cor: string }) {
  return (
    <span
      className="rv-ficha-dado"
      data-keep={keep ? "true" : undefined}
      style={{
        display: "inline-grid", placeItems: "center", minWidth: 20, height: 20, padding: "0 4px",
        border: `1px solid ${keep ? cor : "rgba(127,149,179,.3)"}`,
        background: keep ? `color-mix(in srgb, ${cor} 20%, transparent)` : "rgba(127,149,179,.06)",
        color: keep ? cor : INK_DIM, fontFamily: MONO, fontSize: 11, fontWeight: 700, lineHeight: 1,
      }}
    >{valor == null ? "" : valor}</span>
  );
}

export function DadosRolados({ dados, maiorDado, faces = 10, dim = false, acento }: {
  dados: number[];
  maiorDado: number;
  /** Faces do dado do teste: d10 (cap. 13); logs antigos da regra em d8 passam 8. */
  faces?: number;
  /** Mantidos por compatibilidade das chamadas; a ficha é estática. */
  size?: number;
  landed?: boolean;
  /** Mostra só a notação do pool enquanto ainda não há resultado. */
  dim?: boolean;
  /** Acento do dado que VALEU (cor do veredito); sem ele, o ciano do chassi. */
  acento?: Accent;
}) {
  const cor = (acento ?? DADO_SEM_RESULTADO).hex;
  const maiorIdx = dados.indexOf(maiorDado);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, minHeight: 20 }}>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.06em", color: INK_DIM, marginRight: 2 }}>{dados.length}d{faces}</span>
      {!dim && dados.map((valor, i) => (
        <FichaDado key={i} valor={valor} keep={i === maiorIdx} cor={cor} />
      ))}
    </div>
  );
}

/**
 * Fileira de dados de uma rolagem LIVRE — faces mistas (`2d6 + 1d4`),
 * cada peça desenhada com o número de lados que ela realmente tem.
 *
 * Separada de `DadosRolados` porque aquela é a fileira do TESTE de
 * Ruptura, onde o teste é um d10 só. Aqui os
 * dados são somados e nenhum vale mais que o outro — por isso nenhum
 * acende, a menos que a rolagem diga que o modo foi "maior".
 */
export function DadosLivres({ termos, maior, acento }: {
  termos: readonly { faces: number; valor: number }[];
  /** Valor que "venceu" no modo maior-dado; `null`/ausente na soma. */
  maior?: number | null;
  /** Mantidos por compatibilidade das chamadas; a ficha é estática. */
  size?: number;
  landed?: boolean;
  /** Acento dos dados que VALEM (cor do veredito); sem ele, o arcano. */
  acento?: Accent;
}) {
  const cor = (acento ?? ACCENTS.arcane).hex;
  const maiorIdx = maior == null ? -1 : termos.findIndex((t) => t.valor === maior);
  /* SOMA leva "+" entre os dados; MAIOR não. Na soma os dados formam
     uma conta, e o "+" é o que diz que o número grande à direita saiu
     dali — sem ele a fileira lia como uma coleção de resultados soltos.
     No modo maior não há conta nenhuma: um dado vence, e um "+" ali
     afirmaria uma soma que não vai acontecer.

     O vão encolhe de 8 pra 5 quando o sinal entra: com 8 de cada lado o
     "+" ficava boiando entre os dados em vez de ligar os dois. */
  const somando = maior == null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: somando ? 5 : 8 }}>
      {termos.map((t, i) => (
        <Fragment key={i}>
          {/* "+" liga os dados na SOMA (não no modo maior). */}
          {somando && i > 0 && (
            <span aria-hidden="true" style={{ flex: "none", fontFamily: MONO, fontSize: 13, fontWeight: 400, lineHeight: 1, color: "#43597c" }}>+</span>
          )}
          {/* Board: na SOMA as fichas ficam neutras (o "+" e o total já dizem
              que todas contam); no modo maior, só o vencedor acende. */}
          <FichaDado valor={t.valor} keep={!somando && i === maiorIdx} cor={cor} />
        </Fragment>
      ))}
    </div>
  );
}

/**
 * FAIXA DA SOMA — o resultado de uma rolagem livre.
 *
 * MESMO desenho da faixa de teste (`FaixaChassi`): hachura, ícone,
 * título, linha de parcelas e total à direita. O que muda é só a
 * CONTA: soma (ou maior) dos dados, modificador e CD — nunca perícia,
 * que aqui não existe.
 *
 * Sem CD o título é "Sem CD definida", igualzinho ao teste sem CD:
 * uma rolagem livre também é um número sem veredito até alguém dizer
 * contra o que ele corre. Com CD, vira sucesso ou falha — e nada de
 * margem, que é regra do teste de d10, não de uma soma qualquer.
 */
export function FaixaSoma({ base, modificador, total, cd, modo = "sum", nota, testId }: {
  /** Soma (ou maior) dos dados, ANTES do modificador. */
  base: number;
  modificador: number;
  total: number;
  cd?: number | null;
  modo?: "sum" | "high" | "low";
  nota?: ReactNode;
  testId?: string;
}) {
  const temCd = cd != null;
  const passou = temCd && total >= cd;
  /* CIANO no sucesso, e não verde. É a mesma regra do teste de Ruptura
     logo acima (`RESULTS`): o VERDE é o TOPO — `sucesso_critico` —, e o
     sucesso comum fica com o ciano estrutural. Uma soma contra CD não
     tem crítico, então ela nunca chega no verde: passar da CD aqui é
     sucesso padrão, e pintá-lo de verde dizia "crítico" pra qualquer
     acerto raspado. A falha continua vermelha, como lá. */
  const acento = !temCd ? ACCENTS.slate : passou ? ACCENTS.cyan : ACCENTS.danger;
  /* O MESMO ÍCONE DE VEREDITO do teste (`RESULTS`): ✓ pra sucesso, ✗ pra
     falha. O dado fica só pro caso SEM CD, que é o único aqui que não
     tem veredito nenhum — e aí ele diz "isto é uma rolagem, não um
     resultado", que é exatamente o que a faixa neutra significa.

     Antes a soma trazia o dado sempre: ao lado de um teste no feed, o
     mesmo "passou da CD" aparecia com dois desenhos diferentes, como se
     fossem respostas de naturezas distintas. São a mesma resposta — o
     teste só tem mais degraus. */
  const Icone = !temCd ? Dice : passou ? Check : Cross;
  return (
    <FaixaChassi
      acento={acento}
      icone={<Icone width={17} height={17} style={{ color: acento.hex, flexShrink: 0 }} />}
      titulo={temCd ? (passou ? "Sucesso" : "Falha") : "Sem CD definida"}
      nota={nota}
      total={total}
      testIdTotal={testId}
      parcelas={<>
        {/* Mesma regra do teste: a base e a CD seguem o acento da faixa. */}
        <Parcela>{modo === "high" ? "maior" : modo === "low" ? "menor" : "soma"} {seg(String(base), acento.hex)}</Parcela>
        <Parcela>+ mod {seg(modificador >= 0 ? `+${modificador}` : String(modificador), acento.hex)}</Parcela>
        {temCd && <Parcela>· cd {seg(String(cd), acento.hex)}</Parcela>}
      </>}
    />
  );
}

/** Uma rolagem já resolvida, no vocabulário que a faixa desenha. */
export interface RolagemExibida {
  /** O Dado Normal (d10) que entrou no resultado. */
  maiorDado: number;
  /** Faces do dado: 10; logs antigos em d8 passam 8. */
  faces?: number;
  /**
   * Atributo somado ao resultado (cap. 13). `null` nos logs antigos em
   * d8, em que o atributo decidia a quantidade de dados e não somava.
   */
  atributo?: { nome: string; valor: number } | null;
  /** Nome da perícia, ou `null` quando o teste é de atributo puro. */
  pericia: string | null;
  periciaValor: number;
  modificador: number;
  total: number;
  cd: number | null;
  classificacao: ResultKey | null;
}

/**
 * Faixa de resultado. Sem CD não existe sucesso nem margem
 * (`resolverPericia` devolve o total e para ali) — a faixa diz "sem CD
 * definida" e mostra só o total, em vez de fingir uma classificação que
 * a regra não produziu.
 *
 * Não confundir com o "TESTE ABERTO" do card do Chat
 * (`_painel/feed/contratos.ts`): lá a palavra rotula uma rolagem que não
 * é de perícia nem de atributo. Duas coisas diferentes — por isso esta
 * aqui deixou de usar aquele nome.
 */
/** Uma parcela da conta — rótulo e número nunca se separam. */
function Parcela({ children }: { children: ReactNode }) {
  return <span style={{ whiteSpace: "nowrap" }}>{children}</span>;
}

/**
 * CHASSI DA FAIXA DE RESULTADO — a moldura única: hachura diagonal na
 * canhoneira esquerda, ícone, título em display caixa alta, a linha de
 * PARCELAS em mono e o total grande à direita.
 *
 * Existe pra que teste e soma sejam literalmente o mesmo desenho: o
 * que muda entre eles é o título, o ícone e quais parcelas entram —
 * nunca a moldura. Enquanto a soma tinha faixa própria, as duas
 * divergiam a cada ajuste.
 */
function FaixaChassi({ acento, icone, titulo, parcelas, nota, total, testIdTotal }: {
  acento: Accent;
  icone: ReactNode;
  titulo: string;
  parcelas: ReactNode;
  nota?: ReactNode;
  total: number;
  testIdTotal?: string;
}) {
  /* Estilo board: o TOTAL vira um número grande à esquerda; ao lado, o
     veredito (ícone + título) e a conta compacta (parcelas). Cada parcela
     continua num `nowrap`, pra quebra cair entre parcelas, nunca entre o
     rótulo e o número ("CD" numa linha e "7" órfão na outra). */
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "11px 13px", border: `1px solid ${acento.hex}44`, background: acento.soft }}>
      <div className="rup-countpop" data-testid={testIdTotal} style={{ flex: "none", fontFamily: TEKO, fontSize: 46, fontWeight: 600, lineHeight: 0.75, color: acento.hex }}>{total}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          {icone}
          <span style={{ fontFamily: OXANIUM, fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.12em", lineHeight: 1, color: acento.hex }}>{titulo}</span>
        </div>
        <div style={{ marginTop: 5, display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 2, fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", color: INK_FAINT }}>
          {parcelas}
        </div>
        {nota}
      </div>
    </div>
  );
}

/** Parcela em mono forte — o número dentro de uma parcela da conta. */
function seg(v: string, c = "#8ea0bd") {
  return <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, color: c }}>{v}</span>;
}

export function FaixaResultado({ r, nota, testIdTotal }: {
  r: RolagemExibida;
  /** Marca o NÚMERO do total, não a faixa inteira — quem lê espera só o número. */
  testIdTotal?: string;
  /**
   * Linha extra abaixo da conta — hoje só o talento que PROMOVEU a
   * margem. Sem ela, a faixa anunciaria "Sucesso Crítico" sem dizer que
   * quem produziu aquilo foi um talento, e não os dados.
   */
  nota?: ReactNode;
}) {
  const res = r.classificacao ? RESULTS[r.classificacao] : null;
  const acento = res?.accent ?? ACCENTS.slate;
  return (
    <FaixaChassi
      acento={acento}
      icone={res
        ? <res.Icon width={17} height={17} style={{ color: acento.hex, flexShrink: 0 }} />
        : <Dice width={17} height={17} style={{ color: acento.hex, flexShrink: 0 }} />}
      titulo={res ? res.label : "Sem CD definida"}
      nota={nota}
      total={r.total}
      testIdTotal={testIdTotal}
      parcelas={<>
        {/* TODA a conta sai no acento da FAIXA, não num ciano e num
            âmbar fixos. Os números são de onde o veredito nasce —
            pintados de outra cor, a faixa dizia "falha limitada" em
            âmbar com um "5" ciano de sucesso logo abaixo. Os RÓTULOS
            ("maior", "+ mod", "· cd") ficam no cinza: é o contraste
            entre eles e os números que faz a linha ser lida como uma
            conta, e não como um bloco colorido. */}
        <Parcela>d{r.faces ?? 10} {seg(String(r.maiorDado), acento.hex)}</Parcela>
        {r.atributo && <Parcela>+ {r.atributo.nome.toLowerCase()} {seg(`+${r.atributo.valor}`, acento.hex)}</Parcela>}
        {r.pericia
          ? <Parcela>+ {r.pericia.toLowerCase()} {seg(`+${r.periciaValor}`, acento.hex)}</Parcela>
          : <Parcela>· sem perícia</Parcela>}
        <Parcela>+ mod {seg(r.modificador >= 0 ? `+${r.modificador}` : String(r.modificador), acento.hex)}</Parcela>
        {r.cd != null && <Parcela>· cd {seg(String(r.cd), acento.hex)}</Parcela>}
      </>}
    />
  );
}

/* ================================================================== */
/*  MOLDURA DA FERRAMENTA — a mesma casca da janela flutuante do VTT   */
/*  (`.rv-fp` em `vtt.css`), aqui em estilo inline.                     */
/*                                                                     */
/*  Por que inline e não a classe: `vtt.css` (e os tokens de           */
/*  `styles/vtt-chassi.css` que ela importa) só é carregada nas rotas */
/*  do VTT. O Console também roda em `/ficha` e no harness da ficha,   */
/*  onde aquelas variáveis não existem — usar a classe ali daria uma   */
/*  janela sem cor nenhuma. Os valores abaixo são os MESMOS da folha,  */
/*  já resolvidos.                                                     */
/* ================================================================== */

/** Quanto da janela precisa continuar dentro da tela depois de arrastada. */
const MARGEM_ALCANCAVEL = 48;

/**
 * Arrasto da janela, pelas duas alças: o cabeçalho e a espinha.
 *
 * Guarda um DESLOCAMENTO, não uma posição absoluta — quem posiciona a
 * janela continua sendo quem a montou (o Console a centraliza nele
 * mesmo), e isto só soma o quanto a pessoa a puxou. Assim a janela
 * segue o Console quando ele muda de tamanho, e mesmo assim fica onde
 * foi largada.
 *
 * `setPointerCapture` em vez de listeners no documento: o gesto não se
 * perde se o ponteiro sair da alça no meio do caminho, e acaba sozinho
 * em `pointercancel` (dedo levantado, gesto do sistema).
 */
function useArrasto() {
  const refJanela = useRef<HTMLElement | null>(null);
  const [desloc, setDesloc] = useState({ x: 0, y: 0 });
  const [arrastando, setArrastando] = useState(false);
  const gestoRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  const iniciarArrasto = useCallback((e: React.PointerEvent) => {
    // Botão do cabeçalho (fechar) clica, não arrasta.
    if (e.button !== 0 || (e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
    const alvo = e.currentTarget as HTMLElement;
    gestoRef.current = { px: e.clientX, py: e.clientY, ox: desloc.x, oy: desloc.y };
    setArrastando(true);
    try { alvo.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }

    const mover = (ev: PointerEvent) => {
      const g = gestoRef.current;
      const el = refJanela.current;
      if (!g || !el) return;
      const bruto = { x: g.ox + (ev.clientX - g.px), y: g.oy + (ev.clientY - g.py) };
      // Clamp pela posição REAL na tela: a janela pode sair da borda,
      // mas nunca inteira — sem isto dá pra perdê-la fora do viewport.
      const r = el.getBoundingClientRect();
      const semDesloc = { left: r.left - desloc.x, top: r.top - desloc.y };
      const minX = -(semDesloc.left + r.width - MARGEM_ALCANCAVEL);
      const maxX = window.innerWidth - semDesloc.left - MARGEM_ALCANCAVEL;
      const minY = -semDesloc.top;
      const maxY = window.innerHeight - semDesloc.top - MARGEM_ALCANCAVEL;
      setDesloc({
        x: Math.min(Math.max(bruto.x, minX), maxX),
        y: Math.min(Math.max(bruto.y, minY), maxY),
      });
    };
    const soltar = (ev: PointerEvent) => {
      gestoRef.current = null;
      setArrastando(false);
      try { alvo.releasePointerCapture(ev.pointerId); } catch { /* já liberado */ }
      alvo.removeEventListener("pointermove", mover);
      alvo.removeEventListener("pointerup", soltar);
      alvo.removeEventListener("pointercancel", soltar);
    };
    alvo.addEventListener("pointermove", mover);
    alvo.addEventListener("pointerup", soltar);
    alvo.addEventListener("pointercancel", soltar);
  }, [desloc.x, desloc.y]);

  return { desloc, iniciarArrasto, arrastando, refJanela };
}

/** Casca de janela de ferramenta: espinha vertical e cabeçalho. */
export function MolduraRolagem({ indice, codigo, titulo, modo, acento = ACCENTS.cyan.hex, largura = 470, aoFechar, rotuloFechar, children, testId }: {
  /** Número da espinha, no formato de dois dígitos das outras ferramentas. */
  indice: string;
  /** Palavra vertical da espinha. */
  codigo: string;
  titulo: string;
  /** Linha em mono sob o título, com o pip do acento. */
  modo?: string;
  acento?: string;
  largura?: number;
  aoFechar: () => void;
  rotuloFechar: string;
  children: ReactNode;
  testId?: string;
}) {
  const { desloc, iniciarArrasto, arrastando, refJanela } = useArrasto();
  return (
    <section
      ref={refJanela}
      role="group"
      aria-label={titulo}
      data-testid={testId}
      // Chanfro das janelas da mesa: o raio está aqui, o `corner-shape`
      // (que o React não tipa) vem da classe, em console.css.
      className="rv-moldura-rolagem"
      style={{
        transform: `translate(${desloc.x}px, ${desloc.y}px)`,
        position: "relative", width: `min(${largura}px, calc(100vw - 32px))`,
        maxHeight: "min(660px, calc(100dvh - 32px))",
        display: "flex", flexDirection: "column", overflow: "hidden",
        paddingLeft: 36, borderRadius: "0 10px 0 10px",
        background: "linear-gradient(160deg, var(--fj-fundo-4, #0b1424), var(--fj-fundo-2, #080e19))",
        border: "1px solid var(--fj-fundo-6, #182338)",
        boxShadow: "0 30px 70px rgba(0, 0, 0, 0.55)",
        fontSize: 12, color: INK,
      }}
    >
      {/* A espinha também arrasta: é a segunda alça natural da janela
          (a barra vertical inteira, à esquerda), e quem pega a janela
          por ali espera que ela venha junto. */}
      <span aria-hidden="true" onPointerDown={iniciarArrasto} style={{
        position: "absolute", left: 0, top: 0, bottom: 0, width: 36,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between",
        padding: "14px 0", borderRight: "1px solid var(--fj-fundo-6, #16233a)", background: "rgba(255, 255, 255, 0.015)",
        cursor: arrastando ? "grabbing" : "grab", touchAction: "none", userSelect: "none",
      }}>
        <span style={{ color: acento, font: `700 10px ${MONO}`, letterSpacing: "0.1em" }}>{indice}</span>
        <span style={{
          color: acento, opacity: 0.85, font: `700 10px ${DISPLAY}`, letterSpacing: "0.3em",
          textTransform: "uppercase", writingMode: "vertical-rl", transform: "rotate(180deg)",
          maxHeight: "100%", overflow: "hidden",
        }}>{codigo}</span>
        <span style={{ width: 6, height: 6, borderRadius: 999, background: acento, boxShadow: `0 0 6px ${acento}` }} />
      </span>

      <header onPointerDown={iniciarArrasto} style={{
        display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 16px 12px",
        borderBottom: "1px solid var(--fj-fundo-6, #16233a)",
        cursor: arrastando ? "grabbing" : "grab", touchAction: "none", userSelect: "none",
      }}>
        <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: "1 1 auto" }}>
          <span style={{ color: INK, font: `700 16px ${DISPLAY}`, letterSpacing: "0.12em", textTransform: "uppercase", lineHeight: 1 }}>
            {titulo}
          </span>
          {modo !== undefined && (
            <span style={{
              display: "flex", alignItems: "center", gap: 6, marginTop: 6,
              color: INK_FAINT, font: `10px ${MONO}`, letterSpacing: "0.14em", textTransform: "uppercase",
            }}>
              <span aria-hidden="true" style={{ flex: "none", width: 4, height: 4, borderRadius: 999, background: acento }} />
              {modo}
            </span>
          )}
        </span>
        <button
          type="button" aria-label={rotuloFechar} onClick={aoFechar}
          style={{
            flex: "0 0 auto", display: "flex", alignItems: "center", justifyContent: "center",
            width: 24, height: 24, border: "1px solid var(--fj-fundo-7, #1c2b45)", borderRadius: 0,
            background: "transparent", color: INK_FAINT, cursor: "pointer",
          }}
        >
          <X width={13} height={13} />
        </button>
      </header>

      <div className="rup-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 16 }}>
        {children}
      </div>
    </section>
  );
}

/* ================================================================== */
/*  PRIMITIVAS DA FERRAMENTA — moradas aqui porque o Console do        */
/*  Personagem rola pela MESMA ferramenta, e um segundo `Select`/      */
/*  `Stepper`/botão de carga seria a mesma peça em duas versões.       */
/* ================================================================== */

/* ---- efeitos visuais de carga — porte literal de
   `charge dice/src/components/dice.tsx` (o `ChargeRollButton`
   integrado, não as variantes soltas do laboratório em `chargeLab.tsx`).
   Valores e curvas exatamente como no estudo; só os nomes viraram
   português, pra combinar com o resto deste arquivo. ---- */
export function lerpHex(a: string, b: string, t: number): string {
  const p = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const [ar, ag, ab] = p(a);
  const [br, bg, bb] = p(b);
  // O estudo devolvia `rgb(r,g,b)` aqui — mas todo o resto do arquivo
  // (e o PRÓPRIO `ChargeRollButton` do estudo) compõe transparência
  // anexando sufixo hex (`${cor}55`), padrão já usado em toda parte
  // neste arquivo (`ACCENTS.cyan.hex + "88"` etc.). `rgb(...)55` é CSS
  // inválido — o navegador ignora a declaração inteira em silêncio, o
  // que apagava o brilho/fundo tingido sem erro nenhum no console.
  // Mesma matemática de interpolação, só o formato de saída vira hex.
  const canal = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${canal(ar + (br - ar) * t)}${canal(ag + (bg - ag) * t)}${canal(ab + (bb - ab) * t)}`;
}
export function corDaCarga(c: number): string {
  // Azul esverdeado → dourado → âmbar → vermelho, interpolado em OKLab
  // (espaço perceptual): em RGB o meio virava um verde-oliva apagado; em
  // HSL, um verde-limão berrante. Aqui a transição sai contínua.
  const paradas = ["#14b8a6", "#e9c46a", ACCENTS.amber.hex, ACCENTS.danger.hex];
  const t = Math.min(1, Math.max(0, c)) * (paradas.length - 1);
  const i = Math.min(paradas.length - 2, Math.floor(t));
  return lerpOklab(paradas[i], paradas[i + 1], t - i);
}
const linear = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const srgb = (c: number) => Math.round(Math.max(0, Math.min(1, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)) * 255);
function paraOklab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = linear((n >> 16) & 255), g = linear((n >> 8) & 255), b = linear(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
/** Mistura em OKLab e devolve hex (quem usa soma transparência como sufixo: `${cor}55`). */
function lerpOklab(a: string, b: string, t: number): string {
  const A = paraOklab(a), B = paraOklab(b);
  const [L, x, y] = A.map((v, i) => v + (B[i] - v) * t);
  const l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.2914855480 * y) ** 3;
  return "#" + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]
    .map((v) => srgb(v).toString(16).padStart(2, "0")).join("");
}

export function reduzirMovimentoAtivo(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

/* ================================================================== */
/*  Rolagem de Ruptura (teste): 1d10 + Atributo + Perícia +             */
/*  modificadores, comparado com a CD ou com o oponente (cap. 13).      */
/*  Bandeja livre: monta um conjunto qualquer de dados (d4…d20, vários  */
/*  do mesmo tipo) e rola somando (ou pegando o maior).                 */
/*                                                                     */
/*  Não existe tabela canônica de dificuldade no sistema — o Console    */
/*  pede a CD como número livre, e aqui é igual. Os quatro degraus      */
/*  "Fácil 8 / Padrão 10 / Difícil 13 / Extrema 16" que moravam aqui    */
/*  eram invenção da maquete e saíram junto com os atributos falsos.    */
/* ================================================================== */

export const VISIBILIDADES: { v: TableLogVisibility; label: string; dica: string }[] = [
  { v: "public", label: "Mesa", dica: "todo mundo vê" },
  { v: "private", label: "Privada", dica: "só você" },
  { v: "gm", label: "Narrador", dica: "só o narrador" },
];

/* ---- primitivas --------------------------------------------------- */

/** Select por ID (as opções vêm da ficha real, não de um array fixo). */
/**
 * Seletor das rolagens (Atributo, Perícia…) — NÃO é o `<select>` do
 * navegador, cuja lista é do sistema operacional e fura o visual da
 * mesa. O gatilho mantém o desenho de sempre (mono, caixa alta, seta);
 * a lista é própria, por portal (as janelas rolam e recortariam), com
 * o escolhido marcado pela barra de acento. Fecha com clique fora, Esc
 * ou escolha; setas ↑/↓ andam pela lista.
 */
export function Select({ label, value, onChange, options, disabled = false, labelOculto = false, className, listaClassName, testId }: {
  label: string; value: string; onChange: (id: string) => void;
  options: { id: string; rotulo: string; valor?: string; icone?: ReactNode }[]; disabled?: boolean;
  labelOculto?: boolean; className?: string; listaClassName?: string; testId?: string;
}) {
  const gatilho = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idRotulo = useId();
  const [pos, setPos] = useState<{ left: number; top: number; width: number; acima: boolean } | null>(null);
  const atual = options.find((o) => o.id === value) ?? options[0];
  const fechar = useCallback(() => setPos(null), []);
  const abrir = () => {
    const r = gatilho.current?.getBoundingClientRect();
    if (!r) return;
    const altura = Math.min(options.length * 32 + 12, 280);
    const acima = r.bottom + 6 + altura > window.innerHeight - 8;
    setPos({ left: r.left, top: acima ? r.top - 6 - altura : r.bottom + 6, width: r.width, acima });
  };
  useEffect(() => {
    if (!pos) return;
    requestAnimationFrame(() => lista.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: false }));
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!lista.current?.contains(alvo) && !gatilho.current?.contains(alvo)) fechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); gatilho.current?.focus(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const itens = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      const i = itens.indexOf(document.activeElement as HTMLButtonElement);
      itens[e.key === "ArrowDown" ? Math.min(itens.length - 1, i + 1) : Math.max(0, i - 1)]?.focus();
    };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [pos, fechar]);

  return (
    <div className={className} style={{ display: "block", minWidth: 0 }}>
      <span id={idRotulo} className={labelOculto ? "rv-sr-only" : undefined} style={labelOculto ? undefined : { fontFamily: DISPLAY, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.16em", color: INK_FAINT }}>{label}</span>
      {/* `aria-labelledby` (rótulo + valor visíveis), não `aria-label`:
          o chassi trata `button[aria-label]:has(svg)` como botão SÓ de
          ícone e tira o chanfro. */}
      <button
        ref={gatilho}
        type="button"
        className="rv-seletor-gatilho"
        aria-haspopup="listbox"
        aria-expanded={pos !== null}
        aria-controls={pos ? `${idRotulo}-lista` : undefined}
        aria-labelledby={`${idRotulo} ${idRotulo}-valor`}
        data-testid={testId}
        disabled={disabled}
        onClick={() => (pos ? fechar() : abrir())}
      >
        <span id={`${idRotulo}-valor`} className="rv-seletor-valor">
          {atual?.icone && <span className="rv-seletor-icone" aria-hidden="true">{atual.icone}</span>}
          <span className="rv-seletor-nome">{atual?.rotulo ?? "—"}</span>
          {atual?.valor && <kbd className="rv-tecla rv-seletor-medida">{atual.valor}</kbd>}
        </span>
        <Chevron width={11} height={11} className="rv-seletor-seta" style={{ transform: pos ? "rotate(180deg)" : "none" }} />
      </button>
      {pos && typeof document !== "undefined" && createPortal(
        <div
          ref={lista}
          id={`${idRotulo}-lista`}
          className={`rv-seletor-lista${listaClassName ? ` ${listaClassName}` : ""}`}
          role="listbox"
          aria-label={label}
          style={{ left: pos.left, top: pos.top, minWidth: pos.width }}
        >
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={o.id === atual?.id}
              className="rv-seletor-opcao"
              onClick={() => { onChange(o.id); fechar(); gatilho.current?.focus(); }}
            >
              {o.icone && <span className="rv-seletor-icone" aria-hidden="true">{o.icone}</span>}
              <span className="rv-seletor-nome">{o.rotulo}</span>
              {o.valor && <kbd className="rv-tecla rv-seletor-medida">{o.valor}</kbd>}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const fmt = value > 0 ? `+${value}` : `${value}`;
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(fmt);
  useEffect(() => { if (!editando) setRascunho(fmt); }, [editando, fmt]);
  return (
    <div className="rv-numero-controle rv-stepper-editavel">
      <button type="button" aria-label="Diminuir modificador" onClick={() => onChange(value - 1)}>−</button>
      <input
        type="text"
        inputMode="numeric"
        aria-label="Modificador"
        value={editando ? rascunho : fmt}
        data-sinal={value === 0 ? "zero" : value > 0 ? "positivo" : "negativo"}
        onFocus={(e) => { setEditando(true); setRascunho(fmt); e.currentTarget.select(); }}
        onChange={(e) => {
          const proximo = e.target.value.replace(/[^0-9+-]/g, "");
          if (!/^[+-]?\d*$/.test(proximo)) return;
          setRascunho(proximo);
          if (/^[+-]?\d+$/.test(proximo)) onChange(Number(proximo));
        }}
        onBlur={() => setEditando(false)}
        onKeyDown={(e) => { if (ehEnter(e)) e.currentTarget.blur(); }}
      />
      <button type="button" aria-label="Aumentar modificador" onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

/**
 * CD do teste — número livre, vazio = rolagem aberta (sem sucesso/
 * falha). Mesma semântica da aba Rolagens do Console; os degraus
 * nomeados que existiam aqui não vinham de regra nenhuma.
 */
export function CampoCD({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  const vazia = value.trim() === "";
  const ajustar = (delta: number) => {
    const atual = Number.parseInt(value, 10);
    const base = Number.isFinite(atual) ? atual : delta > 0 ? 0 : 2;
    onChange(String(Math.min(99, Math.max(1, base + delta))));
  };
  return (
    <div className="rv-cd-caixa" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 48, padding: "8px 10px", border: "1px solid var(--fj-fundo-6, #16233a)", borderRadius: 0, background: "var(--fj-fundo-3, #0a1220)" }}>
      <label htmlFor={id} style={{ display: "flex", minWidth: 0, flexDirection: "column", gap: 3, cursor: "text" }}>
        <span style={{ fontFamily: DISPLAY, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.16em", color: ACCENTS.cyan.hex }}>
          Definir CD
        </span>
        <span style={{ fontFamily: MONO, fontSize: 9, textTransform: "uppercase", letterSpacing: ".08em", color: INK_FAINT }}>
          Vazio = sem CD
        </span>
      </label>
      <div style={{ display: "flex", flex: "none", alignItems: "center", gap: 6 }}>
        <button
          type="button"
          className="rv-cd-limpar"
          aria-label="Remover CD"
          title="Remover CD"
          disabled={vazia}
          onClick={() => onChange("")}
          style={{ display: "grid", width: 30, height: 30, padding: 0, placeItems: "center", border: 0, borderRadius: 0 }}
        >
          <X width={13} height={13} strokeWidth={1.8} />
        </button>
        <div className="rv-numero-controle rv-cd-controle">
          <button type="button" aria-label="Diminuir CD" onClick={() => ajustar(-1)}>−</button>
          <input id={id} type="text" inputMode="numeric" pattern="[0-9]*" value={value}
            aria-label="Classe de dificuldade"
            onChange={(e) => {
              const digitos = e.target.value.replace(/\D/g, "").slice(0, 2);
              onChange(digitos === "" ? "" : String(Math.min(99, Math.max(1, Number(digitos)))));
            }} />
          <button type="button" aria-label="Aumentar CD" onClick={() => ajustar(1)}>+</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Botão de rolar — CARREGAR FORÇA: pressiona e segura (mouse, toque,
 * caneta — tudo via Pointer Events — ou `Space`/`Enter` no teclado) e
 * a carga sobe de 0% a 100% em `CARGA_MAX_MS`; soltar lança com a
 * força acumulada até ali. Um toque rápido solta perto de 0%, o que
 * ainda é uma rolagem válida — `parametrosDeLancamento` (em
 * `lancamento.ts`) garante um piso (`FORCA_MINIMA`) por baixo do valor
 * bruto, então "clique rápido" e "sem força nenhuma" nunca são a
 * mesma coisa pra física.
 *
 * A carga é INTERAÇÃO: `carregandoRef`/`disparadoRef` (refs, não
 * estado) são quem decide se um pointerup/keyup conta — evita disparo
 * duplo e mantém o disparo de fato síncrono com o gesto que soltou.
 *
 * O RESTO — anéis de batimento, o botão pulsando mais rápido conforme
 * carrega, o brilho crescendo, o tremor e o "CARGA MÁXIMA" no topo, o
 * flash ao soltar — é o conjunto vencedor do estudo `charge dice`
 * (`ChargeRollButton`, em `dice.tsx`), portado sem reinterpretar
 * curva, cor ou tempo nenhum. `onChargeChange` (mesmo nome/forma do
 * estudo) é o que deixa quem chama fazer o POOL de dados tremer junto
 * — ver `TestPool`/`FreePool`.
 */
export function RollButton({ label, solid = true, disabled = false, onRoll, onChargeChange, variante = "classica", detalhe }: {
  label: string; solid?: boolean; disabled?: boolean; onRoll: (forca: number) => void; onChargeChange?: (c: number) => void;
  /** Texto menor depois do rótulo, enquanto não carrega (a fórmula, na janela da ficha). */
  detalhe?: ReactNode;
  /**
   * "f" = pele da linha F (janela Rolar Dados do VTT): `botao--solid` em
   * largura inteira, chanfro no wrapper (`.rv-rolar-f`, em
   * `janela-dados.css`). SÓ a pele muda — carga, anéis, tremor,
   * teclado e disparo são exatamente os mesmos, porque o Console e o
   * card de ataque continuam no visual clássico e uma segunda cópia
   * deste botão divergiria no primeiro ajuste de comportamento.
   */
  /** "ficha" = pele da janela de rolagem da aba Personagem (`.botao--solid` neutro). */
  /** "acao" = o Confirmar da janela de ação do token. */
  variante?: "classica" | "f" | "ficha" | "acao";
}) {
  const [carga, setCarga] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [batendo, setBatendo] = useState(false);
  const [aneis, setAneis] = useState<{ id: number }[]>([]);
  /**
   * VIS-02 — os anéis do charge crescem 1,5× e eram cortados.
   *
   * Eles nasciam dentro do próprio botão, e qualquer ancestral que
   * rolasse (`.rc-body`, `.rv-dados-corpo`) recorta o que passa da
   * borda. Desenhá-los no `body`, sobre a caixa medida do botão, tira o
   * recorte sem mexer no scroll de quem os hospeda — e sem ampliar área
   * clicável, porque a camada inteira é `pointer-events: none`.
   */
  const botaoRef = useRef<HTMLButtonElement>(null);
  const [caixaBotao, setCaixaBotao] = useState<DOMRect | null>(null);
  const [estourando, setEstourando] = useState(false);
  const carregandoRef = useRef(false);
  const disparadoRef = useRef(true); // começa "já disparado": nada solto sem antes ter pressionado
  const inicioRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const cargaRef = useRef(0);
  cargaRef.current = carga;
  const idAnelRef = useRef(0);
  const timerBatidaRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const pararRaf = useCallback(() => {
    if (rafRef.current != null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
  }, []);

  const passo = useCallback(() => {
    if (!carregandoRef.current) return;
    const c = Math.min(1, (performance.now() - inicioRef.current) / CARGA_MAX_MS);
    setCarga(c);
    onChargeChange?.(c);
    if (c < 1) rafRef.current = requestAnimationFrame(passo);
  }, [onChargeChange]);

  /**
   * Anéis emanando + leve pulso de escala — o intervalo entre batidas
   * encolhe de 700ms a 140ms conforme a carga sobe (mesma rampa do
   * "charge lab v1+3", como o próprio estudo documenta). Desligado
   * inteiro sob `prefers-reduced-motion`: é reforço, não informação —
   * a barra de progresso já expõe o valor.
   */
  const agendarBatidas = useCallback(() => {
    if (reduzirMovimentoAtivo()) return;
    const bater = () => {
      const c = cargaRef.current;
      const intervalo = Math.max(140, 700 - c * 560);
      setBatendo(true);
      setTimeout(() => setBatendo(false), 80);
      const id = idAnelRef.current++;
      setCaixaBotao(botaoRef.current?.getBoundingClientRect() ?? null);
      setAneis((r) => [...r, { id }]);
      setTimeout(() => setAneis((r) => r.filter((x) => x.id !== id)), 900);
      timerBatidaRef.current = setTimeout(bater, intervalo);
    };
    timerBatidaRef.current = setTimeout(bater, 650);
  }, []);

  const iniciarCarga = useCallback(() => {
    if (disabled || carregandoRef.current) return;
    carregandoRef.current = true;
    disparadoRef.current = false;
    inicioRef.current = performance.now();
    setCarregando(true);
    setCarga(0);
    onChargeChange?.(0);
    pararRaf();
    rafRef.current = requestAnimationFrame(passo);
    agendarBatidas();
  }, [disabled, pararRaf, passo, agendarBatidas, onChargeChange]);

  const soltarCarga = useCallback(() => {
    if (!carregandoRef.current || disparadoRef.current) return;
    disparadoRef.current = true;
    carregandoRef.current = false;
    pararRaf();
    clearTimeout(timerBatidaRef.current);
    const forca = Math.min(1, (performance.now() - inicioRef.current) / CARGA_MAX_MS);
    setCarregando(false);
    setCarga(0);
    onChargeChange?.(0);
    setAneis([]);
    if (!reduzirMovimentoAtivo()) { setEstourando(true); setTimeout(() => setEstourando(false), 400); }
    onRoll(forca);
  }, [onRoll, onChargeChange, pararRaf]);

  /** `pointercancel`/desmontar: encerra sem disparar rolagem nenhuma. */
  const cancelarCarga = useCallback(() => {
    disparadoRef.current = true;
    carregandoRef.current = false;
    pararRaf();
    clearTimeout(timerBatidaRef.current);
    setCarregando(false);
    setCarga(0);
    onChargeChange?.(0);
    setAneis([]);
  }, [pararRaf, onChargeChange]);

  useEffect(() => () => { pararRaf(); clearTimeout(timerBatidaRef.current); }, [pararRaf]);

  const aoPressionar = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    iniciarCarga();
  };
  // Com o ponteiro capturado, `pointerup` chega aqui mesmo se soltar
  // fora do botão — é o pedido explícito de "soltar fora funciona".
  const aoSoltarPonteiro = () => soltarCarga();
  const aoCancelarPonteiro = () => cancelarCarga();

  const teclaDeCarga = (k: string) => k === " " || k === "Spacebar" || k === "Enter";
  const aoTeclarBaixo = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!teclaDeCarga(e.key)) return;
    // Suprime o `click` nativo de Enter/Espaço no <button> — quem
    // dispara a rolagem é `soltarCarga`, não o DOM — e impede que a
    // tecla suba até os atalhos globais da mesa (V/R/M/D/A/L/T/O).
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return; // key-repeat do SO não reinicia a carga
    iniciarCarga();
  };
  const aoTeclarCima = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!teclaDeCarga(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    soltarCarga();
  };

  const corCarga = corDaCarga(carga);
  const noMaximo = carga >= 0.995;
  const brilho = carga * 22;
  // Fundo NÃO reage à carga — só cor de texto/borda, brilho, anéis,
  // tremor e o rótulo. O tingimento do fundo era do estudo original;
  // pedido explícito: tirar.
  const fundoOcioso = solid ? ACCENTS.cyan.hex : ACCENTS.cyan.soft;
  const skin: CSSProperties = disabled
    ? { color: "#4a5a78", background: "transparent", border: "1px solid var(--fj-fundo-7, #1c2b45)" }
    : carregando
      ? solid
        // Sólido apertado: o fundo vira a cor da carga (azul esverdeado → âmbar → vermelho).
        ? { color: "#08111c", background: corCarga, border: `1px solid ${corCarga}` }
        : { color: corCarga, background: fundoOcioso, border: `1px solid ${corCarga}` }
      : solid
        // Hover: branco gelo do VTT (`--fj-gelo`).
        ? { color: "#08111c", background: sobre ? "#cfeff4" : fundoOcioso, border: `1px solid ${sobre ? "#cfeff4" : ACCENTS.cyan.hex}` }
        : { color: ACCENTS.cyan.hex, background: fundoOcioso, border: `1px solid ${ACCENTS.cyan.hex}88` };
  const rotulo = carregando ? "Solte para lançar!" : label;
  const ehF = variante !== "classica";
  // Fora da clássica, os estados vêm do pack (`.botao`); inline
  // só o que é dinâmico — a cor e o brilho da carga.
  const estiloBotao: CSSProperties = ehF
    ? {
        position: "relative", overflow: "hidden", width: "100%",
        transform: batendo && !noMaximo ? "scale(1.032)" : "scale(1)",
        // A transição é a do pack (`.botao`); o aperto é a carga, sem encolher.
        scale: "none", ...(carregando ? { transition: batendo ? "none" : "transform .09s ease-out" } : null),
        boxShadow: brilho > 0 ? `0 0 ${brilho}px ${corCarga}55, 0 0 ${brilho * 2}px ${corCarga}18` : undefined,
        touchAction: "none", userSelect: "none",
        // Na ficha a carga entra pelo fundo do pack, que respeita o chanfro do solid.
        ...(carregando && !disabled ? { ...(variante === "ficha" ? { ["--botao-f" as string]: corCarga } : { background: corCarga }), color: "#08111c" } : null),
      }
    : {
        position: "relative", overflow: "hidden",
        display: "flex", width: "100%", alignItems: "center", justifyContent: "center", gap: 8,
        borderRadius: 0, padding: "10px 0", cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: DISPLAY, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.22em",
        transform: batendo && !noMaximo ? "scale(1.032)" : "scale(1)",
        transition: batendo ? "none" : "transform .09s ease-out, color .12s, background .15s, border-color .12s",
        boxShadow: brilho > 0 ? `0 0 ${brilho}px ${corCarga}55, 0 0 ${brilho * 2}px ${corCarga}18` : undefined,
        touchAction: "none", userSelect: "none", ...skin,
        // Chanfro maior que o padrão dos controles (7px): é o botão principal.
        ["--rv-notch" as string]: "12px",
      };
  const classeBotao = variante === "ficha" || variante === "acao"
    ? `${variante === "ficha" ? "botao botao--solid botao--neutro" : "botao"}${noMaximo ? " rup-charge-shake" : ""}`
    : ehF
    ? `botao botao--solid${noMaximo ? " rup-charge-shake" : ""}`
    : noMaximo ? "rv-botao-rolar rup-charge-shake" : "rv-botao-rolar";
  return (
    <div className={variante === "f" ? "rv-rolar-f" : undefined} style={{ position: "relative" }}>
      {/* flash ao soltar */}
      {estourando && (
        <div className="rup-burst-flash" aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: 0, background: corDaCarga(cargaRef.current), zIndex: 20, pointerEvents: "none" }} />
      )}
      {/* Anéis de batimento — desenhados no `body`, sobre a caixa do
          botão, para não serem cortados pelo container que rola. */}
      {aneis.length > 0 && caixaBotao && typeof document !== "undefined" && createPortal(
        <div aria-hidden="true" style={{
          position: "fixed", left: caixaBotao.left - 2, top: caixaBotao.top - 2,
          width: caixaBotao.width + 4, height: caixaBotao.height + 4,
          pointerEvents: "none", zIndex: 940,
        }}>
          {aneis.map((anel) => (
            <div key={anel.id} style={{
              position: "absolute", inset: 0, borderRadius: 0, pointerEvents: "none",
              border: `1px solid ${corCarga}`,
              animation: `rup-charge-ring ${Math.max(0.38, 0.75 - carga * 0.37)}s ease-out forwards`,
            }} />
          ))}
        </div>,
        document.body,
      )}
      <button type="button" disabled={disabled} ref={botaoRef}
        data-testid="charge-lancar"
        data-carregando-forca={carregando ? "true" : undefined}
        onPointerDown={aoPressionar} onPointerUp={aoSoltarPonteiro}
        onPointerCancel={aoCancelarPonteiro} onLostPointerCapture={aoCancelarPonteiro}
        onKeyDown={aoTeclarBaixo} onKeyUp={aoTeclarCima}
        className={classeBotao}
        style={estiloBotao}
        onMouseEnter={(e) => { setSobre(true); if (!solid && !disabled && !carregando) e.currentTarget.style.borderColor = ACCENTS.cyan.hex; }}
        onMouseLeave={(e) => { setSobre(false); if (!solid && !disabled && !carregando) e.currentTarget.style.borderColor = ACCENTS.cyan.hex + "88"; }}>
        {carregando && (
          // Só acessível — o valor sai por `aria-valuenow`, não por um
          // preenchimento visível. Cor/borda/brilho/anéis/tremor já
          // carregam a leitura visual da força; um retângulo crescendo
          // por cima é o que pediram pra tirar.
          <span
            role="progressbar" aria-label="Força do lançamento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(carga * 100)}
            style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" }}
          />
        )}
        <span className={noMaximo ? "rup-max-pulse" : undefined} style={{ position: "relative", display: "flex", alignItems: "center", gap: 8 }}>
          {!ehF && <Dice width={16} height={16} />}
          {rotulo}
          {detalhe != null && !carregando && <small>{detalhe}</small>}
        </span>
      </button>
    </div>
  );
}

/* ================================================================== */
/*  Conjunto livre — escolha dados, vários iguais, role e some         */
/* ================================================================== */


/** Seletor de quem enxerga a rolagem. `gm` só aparece pro narrador. */
export function SeletorVisibilidade({ valor, onChange, ehNarrador }: {
  valor: TableLogVisibility; onChange: (v: TableLogVisibility) => void; ehNarrador: boolean;
}) {
  const opcoes = VISIBILIDADES.filter((o) => o.v !== "gm" || ehNarrador);
  return (
    <div role="group" aria-label="Quem vê esta rolagem" className="rv-dados-visib" style={{ display: "flex", gap: 4 }}>
      {opcoes.map((o) => {
        const on = o.v === valor;
        return (
          <button key={o.v} type="button" onClick={() => onChange(o.v)} aria-pressed={on} title={o.dica}
            style={{
              flex: 1, borderRadius: 0, padding: "5px 6px", cursor: "pointer",
              fontFamily: DISPLAY, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em",
            }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
