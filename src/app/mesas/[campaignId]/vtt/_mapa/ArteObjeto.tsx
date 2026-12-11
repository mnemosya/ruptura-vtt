import { eixoDoGrupo, girarAxial, gruposContiguos, type CelulaObjeto } from "./segmentosObjeto";
import { memo, useId, useMemo } from "react";
import type { PresetObjeto } from "../../../../../lib/vtt/sceneStorage";
import { hexKey, hexParaPixel, type Hex } from "./hex";

export type TipoDesenho = PresetObjeto | "conteiner" | "barril";

function Carga({ conteiner, largura, angulo }: { conteiner: boolean; largura: number; angulo: number }) {
  const metal = useId();
  return <g transform={`rotate(${angulo}) translate(${-largura / 2} -15)`}>
    <defs><linearGradient id={metal} x2="0" y2="1"><stop stopColor="#c78c60"/><stop offset="1" stopColor="#a86b49"/></linearGradient></defs>
    <rect width={largura} height="32" y="2" rx="2" fill="#34281f" stroke="#10191a" strokeWidth="2"/>
    <rect x="1" y="1" width={largura - 2} height="27" rx="1" fill={`url(#${metal})`} stroke="#d09869"/>
    {conteiner ? Array.from({ length: Math.floor((largura - 15) / 7) + 1 }, (_, i) => <path key={i} d={`M${8+i*7} 4v20`} stroke="#774a38" strokeWidth="3"/>) :
      <path d={`M4 4L${largura-4} 25M${largura-4} 4L4 25`} stroke="#855839" strokeWidth="4"/>}
    <path d={`M3 3h${largura-6}M3 26h${largura-6}`} stroke="#ebae72" strokeWidth="1.6"/>
    {[3, largura-5].map(x => <g key={x} fill="#4f4942"><rect x={x} y="2" width="3" height="25"/><path d={`M${x} 4h3m-3 19h3`} stroke="#dfc3a4"/></g>)}
    <rect x={largura-16} y="6" width="7" height="3" fill="#ecddbb"/>
  </g>;
}

/** Peças retas desenhadas em coordenadas locais, da esquerda para a direita. */
function Estrutura({ tipo, largura: w, aberta }: { tipo: string; largura: number; aberta: boolean }) {
  switch (tipo) {
    case "porta": {
      const folha = (w - 8) / 2;
      const larguraVisivel = aberta ? Math.min(7, folha) : folha;
      return <g>
        <path d={`M2 8h${w-4}`} stroke="#6b736d" strokeWidth="2"/>
        {[4, w-4-larguraVisivel].map(x => <g key={x}>
          <rect x={x} y="-6" width={larguraVisivel} height="13" fill="#76573e" stroke="#bd9872"/>
          <path d={`M${x+larguraVisivel/2} -5v10`} stroke="#a67b55"/>
        </g>)}
        {!aberta && <path d={`M${w/2-5} 2h3m4 0h3`} stroke="#e2be89" strokeWidth="2"/>}
        {[0,w-4].map(x => <rect key={x} x={x} y="-11" width="4" height="23" fill="#9caaa3"/>)}
      </g>;
    }
    case "janela": {
      const painel = (w-6)/2;
      return <g>
        <path d={`M1 -7h${w-2}M1 7h${w-2}`} stroke="#697f85" strokeWidth="2"/>
        {[false,true].map(movel => <g key={String(movel)} transform={`translate(${3+(movel && !aberta ? painel : 0)} 0)`}>
          <rect y="-5" width={painel} height="10" fill="#629fac" fillOpacity=".65" stroke="#bad8d9"/>
          <path d={`M${painel/2-4} 3l5-6m-1 6l5-6`} stroke="#ccf2ed"/>
        </g>)}
        {[0,w-3].map(x => <rect key={x} x={x} y="-9" width="3" height="18" fill="#b7cac8"/>)}
      </g>;
    }
    case "mesa":
      return <g>
        {[4,w-9].map(x => <rect key={x} x={x} y="-14" width="5" height="31" rx="1" fill="#667673"/>)}
        <rect y="-12" width={w} height="25" rx="3" fill="#78583e" stroke="#bd9d74"/>
        <path d={`M3 -5h${w-6}M3 4h${w-6}`} stroke="#543f31"/>
        <rect x="5" y="-8" width="7" height="6" fill="#b2b4a0" transform="rotate(9 8 -5)"/>
      </g>;
    case "veiculo":
      return <g>
        {[4,w-12].map(x => <g key={x} fill="#101719" stroke="#414f52"><rect x={x} y="-17" width="8" height="34" rx="2"/></g>)}
        <path d={`M3 -13H${w-9}Q${w} -13 ${w} -6V6Q${w} 13 ${w-9} 13H3Q0 13 0 10V-10Q0 -13 3 -13Z`} fill="#70847a" stroke="#acb9a6"/>
        <rect x="3" y="-10" width={w-25} height="20" rx="2" fill="#495a54" stroke="#88978b"/>
        <path d={`M${w-17} -11l6 2v18l-6 2z`} fill="#254753" stroke="#a4c2c4"/>
        <path d={`M${w-2} -9v4m0 10v4`} stroke="#f0d395" strokeWidth="2"/>
      </g>;
    case "barricada":
      return <g>
        <rect y="-5" width={w} height="11" fill="#4e5e5f" stroke="#a4aaa1"/>
        {Array.from({ length: Math.ceil(w/16) }, (_,i) => {
          const passo = w/Math.ceil(w/16);
          return <g key={i} transform={`translate(${passo*(i+.5)} 0) rotate(${i%2 ? 9 : -7})`}>
            <rect x={-passo/2+1} y="-9" width={passo-2} height="18" fill={i%2 ? "#81644d" : "#957658"} stroke="#4d4740"/>
            <path d="M-3 4l6-8" stroke="#d8b060" strokeWidth="4"/>
          </g>;
        })}
      </g>;
    case "coluna":
      return <g>
        <rect y="-17" width={w} height="34" rx="9" fill="#53636a" stroke="#a6b6b7"/>
        <rect x="4" y="-13" width={w-8} height="26" rx="6" fill="#91a3a2" stroke="#677c80"/>
        <rect x="8" y="-9" width={w-16} height="18" rx="4" fill="#adb9b1"/>
      </g>;
    case "grade":
      return <g>
        {Array.from({length: Math.floor((w-6)/7)+1}, (_,i) =>
          <path key={i} d={`M${3+i*7} -8v16`} stroke="#9eada9" strokeWidth="2"/>)}
        <path d={`M0 -5h${w}M0 5h${w}`} stroke="#788c8c" strokeWidth="3"/>
        {[0,w-4].map(x => <rect key={x} x={x} y="-10" width="4" height="20" fill="#b0bfba"/>)}
      </g>;
    case "personalizado":
      return <g>
        <rect y="-12" width={w} height="24" rx="5" fill="#476168" stroke="#a1babe"/>
        <rect x="4" y="-8" width={w-8} height="16" rx="2" fill="#374f56" stroke="#718e93"/>
        <path d={`M${w/2} -4l4 4 -4 4 -4 -4z`} fill="none" stroke="#c9dcda"/>
      </g>;
  }
}

function Trecho({ tipo, celulas, aberta }: { tipo: TipoDesenho; celulas: Hex[]; aberta: boolean }) {
  const pontos = celulas.map(h => hexParaPixel(h, 30));
  const primeiro = pontos[0];
  if (tipo === "barril") return <g transform={`translate(${primeiro.x} ${primeiro.y})`}>
    <circle r="13" fill="#637155" stroke="#a0ad94"/><circle r="10" fill="none" stroke="#47523f"/><circle cx="5" cy="-4" r="2" fill="#343e30"/>
  </g>;
  if (tipo === "muro") {
    const apoios = pontos.length === 1 ? [{ x: primeiro.x-14, y: primeiro.y }, { x: primeiro.x+14, y: primeiro.y }] : pontos;
    const linha = apoios.map(p => p.x + "," + p.y).join(" ");
    return <g strokeLinejoin="bevel" strokeLinecap="square" fill="none">
      <polyline points={linha} transform="translate(0 3)" stroke="#263136" strokeWidth="18"/>
      <polyline points={linha} stroke="#879698" strokeWidth="16"/>
      <polyline points={linha} transform="translate(0 -2)" stroke="#acb8b3" strokeWidth="11"/>
      {apoios.map((p,i) => {
        const outro = apoios[i+1] ?? apoios[i-1];
        const angulo = Math.atan2(outro.y-p.y, outro.x-p.x) * 180 / Math.PI;
        return <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${angulo})`}>
        <rect x="-4" y="-9" width="8" height="18" fill="#647275" stroke="#b6c2bd"/>
        <path d="M-2 -5h4m-4 10h4" stroke="#464e50"/>
      </g>;})}
    </g>;
  }
  if (tipo === "entulho") {
    const montes = pontos.flatMap((p,i) => {
      const proximo = pontos[i+1];
      return proximo ? [p, { x: (p.x+proximo.x)/2, y: (p.y+proximo.y)/2 }] : [p];
    });
    return <g>{montes.map((p,i) => <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${i*113})`}>
    {[[0,0,1,30],[-15,4,.55,100],[11,10,.62,50],[6,-13,.65,-20],[-8,-12,.32,90],[-6,16,.28,60],[16,-3,.3,150]].map(([x,y,s,a],j) =>
      <g key={j} transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`}>
        <path d="M-10 -4l9 -5 12 7 -4 11 -14 -2z" fill="#505b59" stroke="#273031"/>
        <path d="M-10 -4l9 -5 12 7 -7 4 -11 -1z" fill={j%2 ? "#b3a797" : "#9da49b"}/>
        <path d="M4 2l3 7 4-11z" fill="#76827c"/>
      </g>)}
  </g>)}</g>;
  }
  const ultimo = pontos[pontos.length-1];
  const dx = ultimo.x-primeiro.x;
  const dy = ultimo.y-primeiro.y;
  const angulo = pontos.length > 1 ? Math.atan2(dy, dx) * 180 / Math.PI : tipo === "conteiner" ? -60 : 0;
  const largura = 36 + Math.hypot(dx, dy);
  return <g transform={`translate(${(primeiro.x+ultimo.x)/2} ${(primeiro.y+ultimo.y)/2})`}>
    {tipo === "caixa" || tipo === "conteiner"
      ? <Carga conteiner={tipo==="conteiner"} largura={largura} angulo={angulo}/>
      : <g transform={`rotate(${angulo}) translate(${-largura/2} 0)`}><Estrutura tipo={tipo} largura={largura} aberta={aberta}/></g>}
  </g>;
}


// As células podem chegar do banco em qualquer ordem, inclusive separadas.
function trechosDaPegada(tipo: TipoDesenho, celulas: readonly Hex[]): Hex[][] {
  const ordenadas = [...celulas].sort((a,b) => a.r-b.r || a.q-b.q);
  const restantes = new Map(ordenadas.map(h => [hexKey(h), h]));
  const direcoes = [{q:1,r:0}, {q:0,r:1}, {q:-1,r:1}];
  const trechos: Hex[][] = [];
  if (tipo === "muro" || tipo === "entulho") {
    const conectadas = new Set<string>();
    for (const h of ordenadas) {
      for (const d of direcoes) {
        const vizinho = restantes.get(hexKey({q:h.q+d.q,r:h.r+d.r}));
        if (!vizinho) continue;
        trechos.push([h, vizinho]);
        conectadas.add(hexKey(h));
        conectadas.add(hexKey(vizinho));
      }
    }
    return [...trechos, ...ordenadas.filter(h => !conectadas.has(hexKey(h))).map(h => [h])];
  }
  if (tipo === "barril") return ordenadas.map(h => [h]);
  while (restantes.size) {
    let maior: Hex[] = [];
    for (const h of restantes.values()) {
      for (const d of direcoes) {
        if (restantes.has(hexKey({q:h.q-d.q,r:h.r-d.r}))) continue;
        const linha = [h];
        let seguinte = h;
        while (true) {
          const vizinho = restantes.get(hexKey({q:seguinte.q+d.q,r:seguinte.r+d.r}));
          if (!vizinho) break;
          linha.push(vizinho);
          seguinte = vizinho;
        }
        if (linha.length > maior.length) maior = linha;
      }
    }
    for (const h of maior) restantes.delete(hexKey(h));
    trechos.push(maior);
  }
  return trechos;
}

export const ArteObjeto = memo(function ArteObjeto({ tipo, celulas, aberta = false, raio = 30, rotacao = 0 }: {
  tipo: TipoDesenho; celulas: readonly CelulaObjeto[]; aberta?: boolean; raio?: number; rotacao?: number;
}) {
  const originais = useMemo(() => rotacao ? celulas.map(c => ({ ...c, ...girarAxial(c, -rotacao) })) : celulas, [celulas, rotacao]);
  const trechos = useMemo(() => gruposContiguos(originais).flatMap(grupo => {
    const flexivel = tipo === "muro" || tipo === "entulho" || tipo === "barril";
    const eixo = flexivel && !grupo[0].segmento ? null : eixoDoGrupo(grupo);
    if (!eixo) return trechosDaPegada(tipo, grupo);
    if (tipo === "entulho" && eixo.length === 2 && grupo.length > 2) {
      const [a,b] = eixo;
      return [Array.from({ length: grupo.length }, (_,i) => ({
        q: a.q+(b.q-a.q)*i/(grupo.length-1), r: a.r+(b.r-a.r)*i/(grupo.length-1),
      }))];
    }
    return [eixo];
  }), [tipo, originais]);
  return <g pointerEvents="none" transform={`scale(${raio/30}) rotate(${rotacao*60})`}>
    {trechos.map(t => <Trecho key={t.map(hexKey).join(";")} tipo={tipo === "caixa" && t.length > 1 ? "conteiner" : tipo} celulas={t} aberta={aberta}/>)}
  </g>;
});
