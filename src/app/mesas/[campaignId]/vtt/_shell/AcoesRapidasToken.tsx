"use client";
import { AcoesIcon, ICONES_CLASSE, MagiasIcon, MochilaIcon } from "../../../../ficha/_console/tabs";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { CategoriaAcaoToken } from "../_dominio/targets";

// Roda tática: cinco fatias em volta do token, na escala do mapa
// (hex de 26px, token médio ~43px). Fechar fica embaixo e as outras se
// abrem em leque simétrico. As fatias têm vão PARALELO de 8px — o vão
// angular abria em cunha pra fora. O ponteiro gira sempre pelo caminho
// mais curto.
type Fatia = CategoriaAcaoToken | "acoes" | "fechar";
const ANGULO: Record<Fatia, number> = { atacar: 324, conjurar: 36, acoes: 108, fechar: 180, item: 252 };
const MEIA = 36, VAO = 3, R_ICONE = 70;
const rad = (g: number) => (g * Math.PI) / 180;
const xy = (r: number, a: number) => [+(r * Math.sin(rad(a))).toFixed(1), +(-r * Math.cos(rad(a))).toFixed(1)] as const;
/** Ponto no círculo de raio `r`, na reta da borda `borda` deslocada `VAO` px pra dentro da fatia. */
function ponto(r: number, borda: number, sentido: 1 | -1) {
  const u = [Math.sin(rad(borda)), -Math.cos(rad(borda))], n = [sentido * Math.cos(rad(borda)), sentido * Math.sin(rad(borda))];
  const k = Math.sqrt(r * r - VAO * VAO);
  return `${(k * u[0] + VAO * n[0]).toFixed(1)} ${(k * u[1] + VAO * n[1]).toFixed(1)}`;
}
function fatia(a: number, ri: number, ro: number) {
  const ini = a - MEIA, fim = a + MEIA;
  return `M ${ponto(ro, ini, 1)} A ${ro} ${ro} 0 0 1 ${ponto(ro, fim, -1)} L ${ponto(ri, fim, -1)} A ${ri} ${ri} 0 0 0 ${ponto(ri, ini, 1)} Z`;
}
const arco = (r: number, a1: number, a2: number) => { const [x1, y1] = xy(r, a1), [x2, y2] = xy(r, a2); return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`; };
/** Cartão do nome: fio sai do aro (r 112) e dobra pro lado; Fechar desce. */
function cartao(id: Fatia) {
  const a = ANGULO[id];
  if (id === "fechar") return { fio: `M ${xy(112, a).join(" ")} L 0 136`, ponta: xy(112, a), estilo: { left: 0, top: 148, transform: "translate(-50%, -50%)" } };
  const lado = Math.sin(rad(a)) >= 0 ? 1 : -1, [bx, by] = xy(124, a), [ex, ey] = xy(112, a);
  return { fio: `M ${ex} ${ey} L ${bx} ${by} L ${bx + lado * 10} ${by}`, ponta: [ex, ey] as const,
    estilo: { left: bx + lado * 14, top: by, transform: `translate(${lado > 0 ? 0 : -100}%, -50%)` } };
}
const FATIAS = (Object.keys(ANGULO) as Fatia[]).map((id) => ({ id, a: ANGULO[id], area: fatia(ANGULO[id], 38, 98), aro: fatia(ANGULO[id], 101, 111), cartao: cartao(id) }));
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const lugar = (id: Fatia) => { const [left, top] = xy(R_ICONE, ANGULO[id]); return { left, top }; };

export function AcoesRapidasToken({tokenId,nome,onEscolher,onAbrirAcoes,onFechar}:{
  tokenId:string;nome:string;onEscolher:(categoria:CategoriaAcaoToken)=>void;onAbrirAcoes:()=>void;onFechar:()=>void;
}) {
  const [pos,setPos]=useState<{x:number;y:number}|null>(null);
  const [ativa,setAtiva]=useState<{id:Fatia;ang:number}|null>(null);
  useEffect(()=>{
    let frame=0;
    const atualizar=()=>{
      const token=document.querySelector(`[data-token-id="${CSS.escape(tokenId)}"] [data-token-disco]`)
        ??document.querySelector(`[data-token-id="${CSS.escape(tokenId)}"]`);
      if(!token){onFechar();return;}
      const r=token.getBoundingClientRect();
      const x=Math.max(130,Math.min(innerWidth-130,r.x+r.width/2));
      const y=Math.max(130,Math.min(innerHeight-130,r.y+r.height/2));
      setPos(p=>p?.x===x&&p.y===y?p:{x,y});frame=requestAnimationFrame(atualizar);
    };
    atualizar();
    const teclas=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();onFechar();}};
    const fora=(e:PointerEvent)=>{if(!(e.target as Element).closest('.rv-token-actions'))onFechar();};
    window.addEventListener('keydown',teclas);window.addEventListener('pointerdown',fora);
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',teclas);window.removeEventListener('pointerdown',fora);};
  },[tokenId,onFechar]);
  // Foco no GRUPO, não no primeiro botão: focar "Atacar" o fazia abrir
  // já aceso, como se a escolha estivesse feita. O Tab entra nos botões
  // a partir daqui e o Esc segue fechando.
  useEffect(()=>{if(pos)document.querySelector<HTMLDivElement>('.rv-token-actions')?.focus({preventScroll:true});},[!!pos]);
  if(!pos)return null;
  const apontar=(id:Fatia)=>setAtiva(a=>{
    if(a?.id===id)return a;
    const atual=a?.ang??ANGULO[id];
    return {id,ang:atual+((ANGULO[id]-atual)%360+540)%360-180};
  });
  const ROTULO:Record<Fatia,[string,string]>={atacar:["Atacar","⇧ Q"],conjurar:["Conjurar","⇧ W"],item:["Usar item","⇧ E"],acoes:["Ações","⇧ R"],fechar:["Fechar","Esc"]};
  const ICONE:Record<Fatia,React.ReactNode>={atacar:<ICONES_CLASSE.combatente size={22} aria-hidden="true"/>,conjurar:<MagiasIcon size={22} aria-hidden="true"/>,item:<MochilaIcon size={22} aria-hidden="true"/>,acoes:<AcoesIcon size={22} aria-hidden="true"/>,fechar:<X size={20} aria-hidden="true"/>};
  const TECLA:Record<Fatia,string>={atacar:"Shift+Q",conjurar:"Shift+W",item:"Shift+E",acoes:"Shift+R",fechar:"Escape"};
  const clicar=(id:Fatia)=>id==="fechar"?onFechar():id==="acoes"?onAbrirAcoes():onEscolher(id);
  return createPortal(<div className="rv-token-actions rc-cursor-scope" role="group" tabIndex={-1} aria-label={`Ações de ${nome}`} style={{left:pos.x,top:pos.y,outline:"none"}} data-testid="token-acoes-radial">
    <svg className="rv-token-actions__roda" viewBox="-140 -140 280 280" aria-hidden="true">
      <defs>
        <radialGradient id="rv-ta-disco" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="122"><stop offset=".2" stopColor="#04121b" stopOpacity=".55"/><stop offset=".8" stopColor="#06161f" stopOpacity=".92"/><stop offset="1" stopColor="#0a2230" stopOpacity=".95"/></radialGradient>
        <radialGradient id="rv-ta-luz" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="120"><stop offset=".25" stopColor="#00d4ff" stopOpacity="0"/><stop offset="1" stopColor="#00d4ff" stopOpacity=".3"/></radialGradient>
        <radialGradient id="rv-ta-luzR" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="120"><stop offset=".25" stopColor="#ff6b7d" stopOpacity="0"/><stop offset="1" stopColor="#ff6b7d" stopOpacity=".26"/></radialGradient>
        <filter id="rv-ta-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <path d="M0 -120A120 120 0 1 1 0 120A120 120 0 1 1 0 -120ZM0 -34A34 34 0 1 0 0 34A34 34 0 1 0 0 -34Z" fillRule="evenodd" fill="url(#rv-ta-disco)"/>
      {TICKS.map(g=>{const [x1,y1]=xy(123,g),[x2,y2]=xy(g%30===0?130:126,g);return <line key={g} x1={x1} y1={y1} x2={x2} y2={y2} className="rv-token-actions__tick"/>;})}
      <circle r="36" className="rv-token-actions__giro"/>
      {FATIAS.map(f=><g key={f.id} className="rv-token-actions__fatia" data-fatia={f.id} data-on={ativa?.id===f.id||undefined}>
        <path className="rv-ta-on" d={f.area} fill={f.id==="fechar"?"url(#rv-ta-luzR)":"url(#rv-ta-luz)"}/>
        <path className="rv-ta-aro" d={f.aro}/>
        <path className="rv-ta-on" d={f.aro} fill="currentColor" filter="url(#rv-ta-glow)"/>
        <path className="rv-ta-on" d={arco(116,f.a-6,f.a+6)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        <path className="rv-ta-on" d={f.cartao.fio} fill="none" stroke="currentColor" strokeOpacity=".6"/>
        <circle className="rv-ta-on" cx={f.cartao.ponta[0]} cy={f.cartao.ponta[1]} r="2" fill="currentColor"/>
      </g>)}
    </svg>
    {FATIAS.map(f=><span key={f.id} className="rv-token-actions__cartao" data-fatia={f.id} data-on={ativa?.id===f.id||undefined} style={f.cartao.estilo} aria-hidden="true">
      <b>{ROTULO[f.id][0]}</b><kbd>{ROTULO[f.id][1]}</kbd></span>)}
    {FATIAS.map(f=><button key={f.id} type="button" className={`rv-token-actions__${f.id}`} style={lugar(f.id)} data-on={ativa?.id===f.id||undefined} aria-label={ROTULO[f.id][0]} aria-keyshortcuts={TECLA[f.id]}
      onPointerEnter={()=>apontar(f.id)} onFocus={()=>apontar(f.id)} onClick={()=>clicar(f.id)}>{ICONE[f.id]}</button>)}
  </div>,document.body);
}
