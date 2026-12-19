"use client";

/**
 * Folhas de componente da gaveta do Montar, na MESMA ORDEM de amostras
 * das pranchetas (`.f-palco` de cada folha). É o que o comparador lê:
 * a n-ésima amostra daqui é medida contra o n-ésimo palco de lá.
 *
 * As amostras ficam dentro de `.rv-mesa`, com o CSS da mesa carregado,
 * para que qualquer regra global que vaze para dentro das peças
 * apareça aqui também, e não só na mesa.
 */

import type { ReactNode } from "react";
import {
  BrickWall, Box, ChevronLeft, ChevronRight, Crosshair, DoorClosed, DoorClosedLocked, DoorOpen, EyeOff, Link,
  ScanEye, Spline, SquareDashed, Trash2, Waypoints,
} from "lucide-react";
import {
  BotaoIcone, BotaoQuieto, Categoria, Chave, Dica, Divisoria, Fita, LinhaFita, Lingueta, Passo, Previa,
  Segmentado, Sub, Tecla, type OpcaoSegmentado,
} from "@/features/vtt/shell/montar/PecasMontar";
import { ColunaCategorias, Gaveta } from "@/features/vtt/shell/montar/Gaveta";

const A = ({ children }: { children: ReactNode }) => <div className="mt-palco" data-amostra>{children}</div>;
const W140 = ({ children }: { children: ReactNode }) => <div style={{ width: 140 }}>{children}</div>;

const TRACO: OpcaoSegmentado[] = [
  { rotulo: "Pontos", icone: Waypoints, ativa: true }, { rotulo: "Sala", icone: SquareDashed }, { rotulo: "Mão livre", icone: Spline },
];
const ESTADOS: OpcaoSegmentado[] = [
  { rotulo: "Aberta", icone: DoorOpen }, { rotulo: "Fechada", icone: DoorClosed, ativa: true },
  { rotulo: "Trancada", icone: DoorClosedLocked }, { rotulo: "Secreta", icone: EyeOff },
];
const Lixo = ({ forcar }: { forcar?: "h" }) => <BotaoIcone icone={Trash2} rotulo="Tirar" perigo forcar={forcar} />;

const cobertura = (o: { forcar?: "h" | "f"; on?: boolean; dis?: boolean } = {}): OpcaoSegmentado[] => [
  { rotulo: "Sem" }, { rotulo: "Parcial", ativa: !o.on }, { rotulo: "Maior", ativa: o.on, desabilitada: o.dis, forcar: o.forcar }, { rotulo: "Total" },
];

const FOLHAS: Record<string, () => ReactNode[]> = {
  botao: () => [
    <Lingueta key="1" peca="Parede" />, <Lingueta key="2" peca="Contêiner" />, <Lingueta key="3" peca="Montar" />,
    <Lingueta key="4" peca="Parede" forcar="h" />,
  ],
  gaveta: () => [
    <Gaveta semSelecionar key="1" categoria="estrutura" armadas={["Parede"]} />,
    <Gaveta semSelecionar key="2" categoria="terreno" armadas={["Difícil"]} />,
    <Gaveta semSelecionar key="3" categoria="obstaculos" armadas={["Contêiner"]} />,
    <Gaveta semSelecionar key="4" categoria="conferir" armadas={["Planta", "Olho"]} frestas={2} />,
  ],
  categoria: () => [
    <W140 key="1"><Categoria icone={Box} nome="Obstáculos" /></W140>,
    <W140 key="2"><Categoria icone={Box} nome="Obstáculos" forcar="h" /></W140>,
    <W140 key="3"><Categoria icone={BrickWall} nome="Estrutura" ativa /></W140>,
    <W140 key="4"><Categoria icone={Box} nome="Obstáculos" forcar="f" /></W140>,
    <W140 key="5"><Categoria icone={ScanEye} nome="Conferir" aviso={2} /></W140>,
    <W140 key="6"><Categoria icone={ScanEye} nome="Conferir" ativa aviso={2} /></W140>,
    <ColunaCategorias semSelecionar key="7" categoria="estrutura" frestas={2} />,
    <div key="8" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
      <Dica><Tecla>Tab</Tecla>próxima categoria</Dica>
      <Dica><Tecla>Shift</Tecla><Tecla>Tab</Tecla>anterior</Dica>
      <Dica><Tecla>1–9</Tecla>peça da categoria aberta</Dica>
    </div>,
  ],
  previa: () => [
    <Previa key="1" nome="Contêiner" tecla={1} />,
    <Previa key="2" nome="Contêiner" tecla={1} forcar="h" />,
    <Previa key="3" nome="Contêiner" tecla={1} armada />,
    <Previa key="4" nome="Contêiner" tecla={1} forcar="f" />,
    <Previa key="5" nome="Contêiner" tecla={1} armada arrastando />,
    <Previa key="6" nome="Planta" tecla={1} armada />,
  ],
  fita: () => [
    <Fita key="1" nome="Parede"><Divisoria /><Segmentado opcoes={TRACO} /><Chave rotulo="Ímã" ligada /><Divisoria />
      <Dica><Tecla>2×</Tecla>termina</Dica></Fita>,
    <Fita key="2" nome="Porta"><Sub>Clique numa parede</Sub><Divisoria /><Dica>Largura</Dica><Passo valor="1 m" /></Fita>,
    <Fita key="3" nome="Contêiner"><Divisoria /><Sub>Cobertura parcial · Frágil · PD 5</Sub><Divisoria /><Dica>arraste ou clique</Dica></Fita>,
    <Fita key="4" nome="Difícil"><Sub>Cada passo custa ×2</Sub><Divisoria /><Dica>arraste para pintar</Dica></Fita>,
    <Fita key="5" nome="Porta"><Divisoria /><Segmentado opcoes={ESTADOS} /><Divisoria /><Dica>Largura</Dica><Passo valor="1 m" />
      <Divisoria /><Lixo /></Fita>,
    <Fita key="6" dupla>
      <LinhaFita><b>3 contêineres</b><Divisoria /><Chave rotulo="Bloqueia visão" ligada /><Chave rotulo="Bloqueia movimento" ligada />
        <Chave rotulo="Terreno difícil" ligada={false} /></LinhaFita>
      <LinhaFita><Dica>Cobertura</Dica><Segmentado opcoes={cobertura()} /><Divisoria /><Dica>PD</Dica><Passo valor="5" />
        <Sub>Frágil</Sub><Divisoria /><Lixo /></LinhaFita>
    </Fita>,
    <Fita key="7" nome="2 frestas" tom="fresta"><Divisoria /><BotaoIcone icone={ChevronLeft} rotulo="Anterior" />
      <Dica cor="#eaf6ff">1/2</Dica><BotaoIcone icone={ChevronRight} rotulo="Próxima" />
      <Sub>Parede do cofre · pontas a 0,3 m</Sub><Divisoria /><BotaoIcone icone={Crosshair} rotulo="Ir até a fresta" />
      <BotaoQuieto icone={Link} altura={30}>Unir</BotaoQuieto></Fita>,
  ],
  controles: () => [
    <Segmentado key="s1" opcoes={cobertura()} />,
    <Segmentado key="s2" opcoes={cobertura({ forcar: "h" })} />,
    <Segmentado key="s3" opcoes={cobertura({ on: true })} />,
    <Segmentado key="s4" opcoes={cobertura({ forcar: "f" })} />,
    <Segmentado key="s5" opcoes={cobertura({ dis: true })} />,
    <Chave key="c1" rotulo="Ímã" ligada={false} />,
    <Chave key="c2" rotulo="Ímã" ligada />,
    <Chave key="c3" rotulo="Ímã" ligada forcar="h" />,
    <Chave key="c4" rotulo="Ímã" ligada forcar="f" />,
    <Chave key="c5" rotulo="Ímã" ligada desabilitada />,
    <BotaoIcone key="i1" icone={Crosshair} rotulo="Ir" />,
    <BotaoIcone key="i2" icone={Crosshair} rotulo="Ir" forcar="h" />,
    <Lixo key="i3" />,
    <Lixo key="i4" forcar="h" />,
    <BotaoIcone key="i5" icone={Crosshair} rotulo="Ir" forcar="f" />,
    <Passo key="p1" valor="1 m" />,
    <Passo key="p2" valor="1 m" forcarMais="h" />,
    <Passo key="p3" valor="1 m" noMinimo />,
    <BotaoQuieto key="p4" icone={Link}>Unir</BotaoQuieto>,
    <BotaoQuieto key="p5" icone={Link} forcar="h">Unir</BotaoQuieto>,
    <div key="t" style={{ display: "flex", alignItems: "center", gap: 18 }}>
      {["O", "1–9", "Esc", "2×", "Alt", "Shift", "Tab", "Q", "E"].map((t) => <Tecla key={t}>{t}</Tecla>)}
    </div>,
  ],
};

export function FolhasMontar({ folha }: { folha?: string }) {
  const nomes = Object.keys(FOLHAS);
  const atual = folha && FOLHAS[folha] ? folha : null;
  return (
    <div data-tema="forja" className="rm-root">
    <div className="mt-raiz rv-mesa">
      <nav className="mt-nav">
        {nomes.map((n) => <a key={n} href={`?folha=${n}`} aria-current={n === atual ? "page" : undefined}>{n}</a>)}
      </nav>
      <div className="rv-mt mt-amostras" data-testid="folha-montar">
        {(atual ? [atual] : nomes).flatMap((n) => FOLHAS[n]().map((amostra, i) => <A key={`${n}-${i}`}>{amostra}</A>))}
      </div>
    </div>
    </div>
  );
}
