"use client";

/** Estudo: onde as peças da armadura ficam em relação ao cartão de recursos. */

import { useState } from "react";
import { PecasDaArmadura } from "@/features/vtt/combate/Armadura";
import type { ArmaduraDoToken, PecaDeArmadura } from "@/lib/vtt/armadura";
import type { HudMutationInput } from "@/lib/vtt/hudTypes";

const peca = (instanceId: string, nome: string, mit: number, max: number, cobre: PecaDeArmadura["cobre"]): PecaDeArmadura => ({ instanceId, itemSlug: instanceId, nome, mit, max, protecao: "fisica", cobre });
const colete = peca("colete", "Colete Composto", 8, 8, ["tronco"]), perneiras = peca("perneiras", "Perneiras Compostas", 7, 7, ["pernas"]);
const conjunto = (mit: number) => peca("conjunto", "Conjunto Composto", mit, 4, ["tronco", "bracos", "pernas"]);
const PARCIAL: ArmaduraDoToken = { pecas: { tronco: colete, pernas: perneiras }, escudo: null };
const COMPLETA: ArmaduraDoToken = { pecas: { cabeca: peca("capacete", "Capacete Composto", 4, 4, ["cabeca"]), tronco: conjunto(2), bracos: conjunto(0), pernas: conjunto(3) }, escudo: { instanceId: "escudo", nome: "Escudo balístico", pd: 9, max: 12 } };

const DISPOSICOES: { id: string; nome: string; sobre: string }[] = [
  { id: "a", nome: "1 · Linha em cima do nome", sobre: "As quatro peças numa faixa no topo; o cartão desce uma linha." },
  { id: "b", nome: "2 · Linha entre o PV e a linha de PE e Mana", sobre: "A que está na mesa hoje: PE, Mana, condições e efeitos descem uma linha." },
  { id: "c", nome: "3 · Linha à direita, na altura de PE e Mana", sobre: "Continua a linha dos recursos pequenos, depois do cartão." },
  { id: "d", nome: "4 · Linha à direita, na altura do PV", sobre: "Ao lado do número de PV, que é para onde se olha quando o golpe entra." },
  { id: "e", nome: "5 · Grade de duas colunas, ao lado", sobre: "A anterior." },
  { id: "f", nome: "6 · Coluna ao lado, na ordem do corpo", sobre: "A primeira versão: uma peça por linha." },
  { id: "g", nome: "7 · Coluna estreita entre o retrato e o nome", sobre: "Só ícone e MIT; o resto do cartão anda para a direita." },
];

function Numero({ nome, atual, max }: { nome: string; atual: number; max: number }) {
  return <span className="nu"><span className="ro">{nome}</span><span className="vl">{atual}</span><span className="mx">/{max}</span></span>;
}
const parte = (a: number, m: number) => ({ width: `${(a / m) * 100}%` });

function Cartao({ armadura, nome, sigla }: { armadura: ArmaduraDoToken; nome: string; sigla: string }) {
  const [a, setA] = useState(armadura);
  const mudar = (m: HudMutationInput) => {
    if (m.type !== "mit") return;
    setA((x) => ({ ...x, pecas: Object.fromEntries(Object.entries(x.pecas).map(([r, p]) => [r, p && r === m.regiao ? { ...p, mit: Math.max(0, Math.min(p.max, m.value)) } : p])) }));
  };
  const e = a.escudo;
  return (
    <div className="cr ra so" role="group" aria-label={`Recursos de ${nome}`} style={{ "--k": "#e08a3c" } as React.CSSProperties}>
      <div className="z pv"><Numero nome="PV" atual={15} max={15} /><span className="br"><i className="g" style={parte(15, 15)} /><i className="w" style={parte(15, 15)} /></span></div>
      <span className="ros x"><span /><b>{sigla}</b></span>
      <b className="no">{nome}</b>
      <div className={e ? "dz dz3" : "dz"}>
        <div className="z pe"><span className="f"><i className="w" style={parte(16, 16)} /></span><Numero nome="PE" atual={16} max={16} /></div>
        <div className="z mana"><span className="f"><i className="w" style={parte(17, 17)} /></span><Numero nome="Mana" atual={17} max={17} /></div>
        {e && <div className="z pd"><span className="f"><i className="w" style={parte(e.pd, e.max)} /></span><Numero nome="PD" atual={e.pd} max={e.max} /></div>}
      </div>
      <PecasDaArmadura armadura={a} de={nome} editavel onMudar={mudar} />
      <div className="chs"><span className="ch">Postura ofensiva</span></div>
    </div>
  );
}

export function PreviewArmadura() {
  return (
    <main className="dva">
      <h1>Armadura no cartão de recursos</h1>
      <p>Sete lugares para as peças. Em cada um: armadura só no Tronco e nas Pernas, e armadura completa com escudo e uma condição. Clique numa peça para ajustar a MIT.</p>
      {DISPOSICOES.map((d) => (
        <section key={d.id}>
          <h2>{d.nome}</h2>
          <p>{d.sobre}</p>
          <div className="dva-par">
            <div className={`cbt dva-palco dva-${d.id}`}><Cartao armadura={PARCIAL} nome="Hilda Norren" sigla="HN" /></div>
            <div className={`cbt dva-palco dva-${d.id}`}><Cartao armadura={COMPLETA} nome="Corvo" sigla="CO" /></div>
          </div>
        </section>
      ))}
    </main>
  );
}
