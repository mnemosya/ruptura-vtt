"use client";

/** Estudo do token fora de combate. O Riscado (3) está no mapa desde 30/12/2026. */

import { type ReactNode, useId, useState } from "react";
import { ArrowDownToLine, HeartCrack, type LucideIcon, Skull } from "lucide-react";
import { RetratoMoldurado } from "@/features/vtt/mapa/RetratoMoldurado";
import { type CenaMapa, type EstadoVisualToken, MapaHex, TAM } from "@/features/vtt/mapa/MapaHex";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";

const R = TAM * 0.82;
/** O anel de quem já agiu, como no mapa. */
const JA_AGIU = "#5f7492", VERMELHO = "#ff4b5f", OSSO = "#eaf2f6";

type Estado = "de-pe" | "agiu" | "morrendo" | "fora";
interface Peca { id: string; nome: string; sigla: string; cor: string; retrato?: string; x: number; y: number; estado: Estado; caido?: boolean }

const OPCOES: { id: string; nome: string; sobre: string }[] = [
  { id: "hoje", nome: "Antes", sobre: "O token escurecia e ficava com o check e o anel tracejado de quem já agiu na rodada." },
  { id: "selo", nome: "1 · Caveira no lugar do check", sobre: "O selo do canto vira uma caveira vermelha e o anel volta a ser inteiro. É a menor mudança: o retrato continua visível." },
  { id: "rosto", nome: "2 · Caveira no rosto", sobre: "A caveira ocupa o disco e o retrato vira fundo. Dá para ler de longe, mas quem era fica só no nome." },
  { id: "riscado", nome: "3 · Riscado", sobre: "Um X vermelho corta o token e passa da borda, como um alvo eliminado." },
  { id: "partido", nome: "4 · Partido", sobre: "O disco quebra em dois e o chão aparece no meio. A forma muda, então não depende de cor nem de ícone." },
  { id: "tombado", nome: "5 · Tombado", sobre: "O token deixa de olhar para cima e fica deitado, como uma ficha derrubada na mesa." },
  { id: "linha", nome: "6 · Linha reta", sobre: "O último batimento atravessa o token e a linha segue reta. Combina com a tecnologia do cenário." },
  { id: "marcador", nome: "7 · Vira marcador", sobre: "O token encolhe e sobra uma caveira pequena no lugar. Libera o mapa para quem ainda está lutando." },
];
const ZOOMS = [["0.6", "60%"], ["1", "100%"], ["1.5", "150%"]] as const;

const CENA: Peca[] = [
  { id: "a5", nome: "De pé", sigla: "A5", cor: "#6b7f8c", x: 62, y: 72, estado: "de-pe" },
  { id: "a6", nome: "Já agiu", sigla: "A6", cor: "#6b7f8c", x: 160, y: 72, estado: "agiu" },
  { id: "hn", nome: "Morrendo", sigla: "HN", cor: "#f07a1f", x: 258, y: 72, estado: "morrendo" },
  { id: "a4", nome: "Fora de combate", sigla: "A4", cor: "#6b7f8c", x: 378, y: 72, estado: "fora", caido: true },
  { id: "vg", nome: "Fora de combate", sigla: "VG", cor: "#e0455f", retrato: "/forja/subclasses/guardiao.webp", x: 498, y: 72, estado: "fora" },
];
const DE_PERTO: Peca[] = [{ ...CENA[3], x: 56, y: 52 }, { ...CENA[4], x: 144, y: 52 }];

/** O token do mapa: disco com silhueta e sigla, ou o retrato na moldura escolhida. */
function Corpo({ p, anel, tracejado }: { p: Peca; anel: string; tracejado?: boolean }) {
  const clip = useId();
  if (p.retrato) return <RetratoMoldurado token={{ sigla: p.sigla, retrato: p.retrato, estilo: { moldura: "circuito", cor: "ciano", brilho: false } } as unknown as TokenApresentacao} raio={R} cor={anel} />;
  return (
    <>
      <circle r={R} fill="#0d141b" stroke={anel} strokeWidth={2} strokeDasharray={tracejado ? "4 3" : undefined} />
      <circle r={R - 3.5} fill="none" stroke={anel} strokeWidth="1.4" strokeDasharray="2 3" opacity="0.9" />
      <clipPath id={clip}><circle r={R - 1} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect x={-R} y={-R} width={R * 2} height={R * 2} fill={`${p.cor}1f`} />
        <circle cy={-R * 0.18} r={R * 0.34} fill={p.cor} opacity="0.55" />
        <ellipse cy={R * 0.62} rx={R * 0.58} ry={R * 0.46} fill={p.cor} opacity="0.42" />
      </g>
      <text className="rv-token-sigla" y={R * 0.16} textAnchor="middle" style={{ fontSize: R * 0.62 }}>{p.sigla}</text>
    </>
  );
}

const Icone = ({ de: De, tam, cor, traco = 2, x = 0, y = 0 }: { de: LucideIcon; tam: number; cor: string; traco?: number; x?: number; y?: number }) =>
  <De x={x - tam / 2} y={y - tam / 2} width={tam} height={tam} color={cor} strokeWidth={traco} aria-hidden="true" />;

function Check() {
  return (
    <g transform={`translate(${R * 0.72} ${-R * 0.72})`}>
      <circle r={7.5} fill="#0b1a22" stroke={JA_AGIU} strokeWidth="1.2" />
      <path d="M-3.2 0.2 L-1 2.4 L3.3 -2" fill="none" stroke="#9fb2c9" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** Onde o disco quebra, de cima para baixo. */
const QUEBRA = "7,-34 3,-13 9,-6 -4,3 2,10 -7,34";
function Partido({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <>
      <clipPath id={`${id}e`}><polygon points={`-40,-34 ${QUEBRA} -40,34`} /></clipPath>
      <clipPath id={`${id}d`}><polygon points={`40,-34 ${QUEBRA} 40,34`} /></clipPath>
      <g className="fdc-metade-e"><g clipPath={`url(#${id}e)`}>{children}</g></g>
      <g className="fdc-metade-d"><g clipPath={`url(#${id}d)`}>{children}</g></g>
    </>
  );
}

/** O mapa de verdade, com o Riscado que foi para a mesa. */
const nada = () => {};
const doMapa = (id: string, nome: string, q: number, mais: object = {}) => ({
  id, nome, sigla: id, lado: "pn", vertente: "nenhuma", tamanho: "medio", pos: { q, r: 3 }, offset: { q: 0, r: 0 }, orientacao: 0, direcao: 0, pegadaPersonalizada: null, retrato: null, retratoImageId: null,
  origemRetrato: "nenhum", pv: null, pvMax: null, pe: null, peMax: null, mana: null, manaMax: null, condicoes: [], visivel: true, bloqueado: false, characterId: null, podeControlar: true, revision: 1, estilo: null, ...mais,
});
const FOTO = { retrato: "/forja/subclasses/guardiao.webp" };
const MESA = { nome: "Prova", largura: 24, altura: 8, objetos: [], tokens: [
  doMapa("A5", "De pé", 1), doMapa("A6", "Já agiu", 4), doMapa("HN", "Morrendo", 7, { condicoes: ["morrendo"] }), doMapa("A4", "Fora de combate", 10),
  doMapa("VG", "Com retrato", 13, FOTO), doMapa("MD", "Com moldura", 16, { ...FOTO, estilo: { moldura: "circuito", cor: "ciano", brilho: true } }), doMapa("GR", "Grande", 19, { tamanho: "grande" }),
] } as unknown as CenaMapa;
const RISCADOS = ["A4", "VG", "MD", "GR"];
/** Todos encerraram o turno, menos o A5: só o A6 pode mostrar o check. */
const estadoNaMesa = (t: TokenApresentacao): EstadoVisualToken => ({ selecionado: false, sobCursor: false, turnoAtual: false, podeAgir: false, fragmentado: false, alvo: false, origemDeAura: false, jaAgiu: t.id !== "A5", riscado: RISCADOS.includes(t.id) });

const X = R * 0.86;
const BATIMENTO = `M${-R - 9} 0H-19L-15.5 -9L-11 8L-8 0H${R + 9}`;

function ForaDeCombate({ p, opcao }: { p: Peca; opcao: string }) {
  const corpo = <Corpo p={p} anel={p.cor} />;
  switch (opcao) {
    case "hoje": return <><g className="fdc-apagado"><Corpo p={p} anel={JA_AGIU} tracejado /></g><Check /></>;
    case "selo": return (
      <><g className="fdc-apagado">{corpo}</g>
        <g transform={`translate(${R * 0.72} ${-R * 0.72})`}><g className="fdc-surge"><circle r={9.5} fill="#2b0c13" stroke={VERMELHO} strokeWidth="1.4" /><Icone de={Skull} tam={12.5} cor="#ffd3d8" traco={2.2} /></g></g></>
    );
    case "rosto": return <><g className="fdc-fundo">{corpo}</g><g className="fdc-surge"><Icone de={Skull} tam={R * 1.28} cor={OSSO} traco={1.9} /></g></>;
    case "riscado": return (
      <><g className="fdc-apagado">{corpo}</g>
        <g fill="none" strokeLinecap="butt">
          {[`M${-X} ${-X}L${X} ${X}`, `M${X} ${-X}L${-X} ${X}`].map((d, i) => <g key={d} className={`fdc-traco fdc-traco-${i}`}><path d={d} pathLength={1} stroke="#0a141b" strokeWidth="7.5" /><path d={d} pathLength={1} stroke={VERMELHO} strokeWidth="4" /></g>)}
        </g></>
    );
    case "partido": return <Partido><g className="fdc-cinza">{corpo}</g></Partido>;
    case "tombado": return (
      <g className="fdc-tombado">
        <g transform="translate(0 9) scale(1 .5)"><circle r={R} fill="#03070a" opacity=".55" transform="translate(3 16)" /><circle r={R + 1} fill="#24333d" transform="translate(0 10)" /><g className="fdc-cinza">{corpo}</g></g>
      </g>
    );
    case "linha": return (
      <><g className="fdc-fundo">{corpo}</g>
        <g className="fdc-traco" fill="none" strokeLinejoin="round"><path d={BATIMENTO} pathLength={1} stroke="#0a141b" strokeWidth="6" /><path d={BATIMENTO} pathLength={1} stroke={VERMELHO} strokeWidth="2.4" /></g></>
    );
    default: return (
      <><circle r={R} fill="none" stroke={p.cor} strokeWidth="1" strokeDasharray="2 5" opacity=".5" />
        <g className="fdc-surge"><circle r={10.5} fill="#0b1a22" stroke="#8fa3b0" strokeWidth="1.2" /><Icone de={Skull} tam={13.5} cor={OSSO} /></g></>
    );
  }
}

function Token({ p, opcao, semNome }: { p: Peca; opcao: string; semNome?: boolean }) {
  const icone = p.estado === "morrendo" ? HeartCrack : p.estado === "fora" && p.caido ? ArrowDownToLine : null;
  return (
    <g transform={`translate(${p.x} ${p.y})`} data-estado={p.estado}>
      {p.estado === "fora" ? <ForaDeCombate p={p} opcao={opcao} />
        : <g className={p.estado === "morrendo" ? "fdc-apagado" : undefined}><Corpo p={p} anel={p.estado === "agiu" ? JA_AGIU : p.cor} tracejado={p.estado === "agiu"} /></g>}
      {p.estado === "agiu" && <Check />}
      {icone && <g transform={`translate(0 ${p.estado === "fora" && opcao === "tombado" ? -14 : -R - 13})`}><circle r="9.5" fill="#1b1208" stroke="rgba(255,138,31,.75)" /><Icone de={icone} tam={11} cor="#ffcf9f" traco={2.3} /></g>}
      {p.estado === "morrendo" && [0, 1, 2].map((i) => <rect key={i} x={-25 + i * 18} y={R + 5} width="15" height="5" fill={i ? "#3a1a22" : VERMELHO} />)}
      {!semNome && <text className="fdc-nome" y={R + (p.estado === "morrendo" ? 25 : 20)} textAnchor="middle">{p.nome}</text>}
    </g>
  );
}

function Hexes({ id }: { id: string }) {
  return <pattern id={id} width="45" height="78" patternUnits="userSpaceOnUse"><path d="M22.5 0 45 13v26L22.5 52 0 39V13zM22.5 52v26" fill="none" stroke="#1a4152" strokeWidth="1" /></pattern>;
}

export function PreviewForaDeCombate() {
  const [zoom, setZoom] = useState("1"), [vez, setVez] = useState(0);
  const id = useId(), z = Number(zoom), L = 560 / z, A = 150 / z;
  return (
    <main className="fdc">
      <header>
        <h1>Fora de combate no mapa</h1>
        <p>De perto, à esquerda. À direita, no tamanho do mapa, ao lado de quem está de pé, de quem já agiu e de quem está morrendo.</p>
        <div className="fdc-botoes">
          <div role="group" aria-label="Zoom do mapa">
            {ZOOMS.map(([v, nome]) => <button key={v} type="button" className={`botao botao--p ${zoom === v ? "botao--soft" : "botao--outline"}`} aria-pressed={zoom === v} onClick={() => setZoom(v)}>{nome}</button>)}
          </div>
          <button type="button" className="botao botao--ghost botao--p" onClick={() => setVez((n) => n + 1)}>Ver a queda de novo</button>
        </div>
      </header>
      <section id="mesa">
        <h2>No mapa da mesa</h2>
        <p>O Riscado, escolhido em 30/12/2026, desenhado pelo próprio mapa.</p>
        <div className="rv-mesa fdc-mesa"><div className="rv-palco">
          <MapaHex cena={MESA} zoom={1} pan={{ x: 0, y: 0 }} onPan={nada} selecionadoId={null} hoverId={null} alvoIds={[]} estadoPorToken={estadoNaMesa} celulasRealce={[]} tipoRealce="alcance"
            onSelecionarToken={nada} ferramenta="interagir" onHoverToken={nada} onAtivarCartaoToken={nada} onFecharCartaoToken={nada} />
        </div></div>
      </section>
      {OPCOES.map((o) => (
        <section key={o.id} id={o.id}>
          <h2>{o.nome}</h2>
          <p>{o.sobre}</p>
          <div className="fdc-par" key={vez}>
            <svg viewBox="0 0 200 100" role="img" aria-label={`${o.nome}, de perto`}>{DE_PERTO.map((p) => <Token key={p.id} p={p} opcao={o.id} semNome />)}</svg>
            <svg viewBox={`${280 - L / 2} ${75 - A / 2} ${L} ${A}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${o.nome}, no mapa`}>
              <defs><Hexes id={`${id}${o.id}`} /></defs>
              <rect x="-400" y="-400" width="1400" height="1000" fill={`url(#${id}${o.id})`} />
              {CENA.map((p) => <Token key={p.id} p={p} opcao={o.id} />)}
            </svg>
          </div>
        </section>
      ))}
    </main>
  );
}
