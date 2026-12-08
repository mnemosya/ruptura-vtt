"use client";

import { ArteObjeto, type TipoDesenho } from "../../mesas/[campaignId]/vtt/_mapa/ArteObjeto";
import { useState } from "react";
import { contornoDaPegada, hexParaPixel, hexPath, type Hex } from "../../mesas/[campaignId]/vtt/_mapa/hex";

const raio = 30;
const ponto = (h: Hex) => hexParaPixel(h, raio);
const hex = hexPath(raio);
function trecho(q: number, r: number, comprimento = 4): Hex[] {
  return Array.from({ length: comprimento }, (_, i) => ({ q: q + i, r }));
}

const modelos = [
  { nome: "Caixa", tipo: "caixa", percurso: [{ q: -4, r: -1 }, { q: -3, r: -1 }, { q: -2, r: -1 }] },
  { nome: "Contêiner", tipo: "conteiner", percurso: Array.from({ length: 6 }, (_, i) => ({ q: -5+i, r: 3-i })) },
  { nome: "Muro", tipo: "muro", percurso: [{ q: 1, r: -2 }, { q: 2, r: -2 }, { q: 2, r: -1 }, { q: 2, r: 0 }, { q: 3, r: 0 }] },
  { nome: "Entulho", tipo: "entulho", percurso: [{ q: 0, r: 2 }, { q: 1, r: 2 }, { q: 2, r: 1 }, { q: 3, r: 1 }] },
  { nome: "Porta", tipo: "porta", percurso: trecho(-3, -3) },
  { nome: "Mesa / balcão", tipo: "mesa", percurso: trecho(3, -3) },
  { nome: "Veículo", tipo: "veiculo", percurso: trecho(-4, -1) },
  { nome: "Barricada", tipo: "barricada", percurso: trecho(2, -1) },
  { nome: "Coluna", tipo: "coluna", percurso: trecho(-5, 1) },
  { nome: "Grade / portão", tipo: "grade", percurso: trecho(1, 1) },
  { nome: "Livre", tipo: "personalizado", percurso: trecho(-6, 3, 6) },
  { nome: "Janela", tipo: "janela", percurso: trecho(0, 3) },
] satisfies { nome: string; tipo: TipoDesenho; percurso: Hex[] }[];
const grade = Array.from({ length: 23 * 13 }, (_, i) => {
  const r = Math.floor(i / 23) - 6;
  return ponto({ q: i % 23 - 11 - Math.floor(r / 2), r });
});

export function EstudoObjetos() {
  const [atual, setAtual] = useState(false);
  const [selecao, selecionar] = useState<number | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const [editando, setEditando] = useState(modelos.length - 1);
  const [tamanhos, setTamanhos] = useState([1, 3, 4, 2, 2, 2, 2, 3, 1, 3, 2, 2]);
  const [aberturas, setAberturas] = useState<Record<string, boolean>>({});
  const tipoEditado = modelos[editando].tipo;
  const pecas = modelos.map((modelo,i) => ({ ...modelo, celulas: modelo.percurso.slice(0, tamanhos[i]) }));
  const tamanho = tamanhos[editando];
  function ajustar(delta: number) {
    setTamanhos(anteriores => anteriores.map((n,i) => i === editando
      ? Math.max(1, Math.min(modelos[i].percurso.length, n + delta)) : n));
    selecionar(editando);
  }
  return <main className="estudo-objetos">
    <header><div><small>RUPTURA / VTT</small><h1>Objetos no mapa</h1></div>
      <div className="eo-modos" role="group" aria-label="Aparência dos objetos">{["Atual","Proposta"].map((modo,i) =>
        <button key={modo} aria-pressed={atual === (i===0)} onClick={() => setAtual(i===0)}>{modo}</button>)}</div>
    </header>
    <div className="eo-tamanho">
      <select aria-label="Objeto para redimensionar" value={editando} onChange={e => { const i = Number(e.target.value); setEditando(i); selecionar(i); setSobre(null); }}>
        {modelos.map((modelo,i) => <option key={modelo.tipo} value={i}>{modelo.nome}</option>)}
      </select>
      <button aria-label="Diminuir tamanho" disabled={tamanho === 1} onClick={() => ajustar(-1)}>−</button>
      <output>{tamanho} {tamanho === 1 ? "hexágono" : "hexágonos"}</output>
      <button aria-label="Aumentar tamanho" disabled={tamanho === modelos[editando].percurso.length} onClick={() => ajustar(1)}>+</button>
      {!atual && (tipoEditado === "porta" || tipoEditado === "janela") && (
        <div className="eo-modos" role="group" aria-label={`Estado da ${tipoEditado}`}>
          {[false, true].map(aberta => <button key={String(aberta)} type="button"
            aria-pressed={Boolean(aberturas[tipoEditado]) === aberta}
            onClick={() => { setAberturas(estados => ({ ...estados, [tipoEditado]: aberta })); selecionar(editando); }}>
            {aberta ? "Aberta" : "Fechada"}
          </button>)}
        </div>
      )}
    </div>
    <svg className="eo-mapa" viewBox="-285 -175 570 350" aria-label="Prévia interativa da cena" onClick={() => selecionar(null)}>
      <defs><radialGradient id="piso"><stop stopColor="#193740"/><stop offset="1" stopColor="#0c212a"/></radialGradient>
      </defs>
      <rect x="-285" y="-175" width="570" height="350" fill="url(#piso)"/>
      <g fill="none" stroke="#265260" strokeWidth=".55">{grade.map(({x,y},i) => <path key={i} d={hex} transform={`translate(${x} ${y})`}/>)}</g>
      {pecas.map((p,i) => (i < 4) === (editando < 4) && <g key={p.tipo} role="button" tabIndex={0} aria-label={p.nome} aria-pressed={selecao===i} className="eo-peca"
        onMouseEnter={() => setSobre(i)} onMouseLeave={() => setSobre(null)} onFocus={() => setSobre(i)} onBlur={() => setSobre(null)}
        onClick={e => { e.stopPropagation(); setEditando(i); selecionar(selecao===i ? null : i); }}
        onKeyDown={e => { if (e.key==="Enter" || e.key===" ") { e.preventDefault(); setEditando(i); selecionar(selecao===i ? null : i); } }}>
        {p.celulas.map(h => {const {x,y}=ponto(h); return <path key={x+','+y} d={hex} transform={`translate(${x} ${y})`} fill={atual?"#633340":"transparent"} fillOpacity=".7" stroke={atual?"#a95162":"none"}/>;})}
        {!atual && <g className="eo-arte"><ArteObjeto tipo={p.tipo} celulas={p.celulas} aberta={Boolean(aberturas[p.tipo])}/></g>}
        {(selecao===i || sobre===i) && contornoDaPegada(p.celulas,raio).map(d => <path key={d} d={d} fill="none" stroke={selecao===i?"#61e2e5":"#54939a"} strokeWidth="1.5"/>)}
      </g>)}
      {sobre!==null && (() => {const p=pecas[sobre]; const {x,y}=ponto(p.celulas[0]); return <g pointerEvents="none" transform={`translate(${x} ${y-32})`}><rect x="-36" y="-13" width="72" height="18" rx="2" fill="#07171f"/><text textAnchor="middle" fill="#d1e9e9" fontSize="10">{p.nome}</text></g>;})()}
    </svg>
    <footer>{selecao===null ? "Clique em uma peça para ver as células que ela ocupa." : <><strong>{pecas[selecao].nome}</strong> · {pecas[selecao].celulas.length} {pecas[selecao].celulas.length===1?"célula":"células"}</>}</footer>
  </main>;
}
