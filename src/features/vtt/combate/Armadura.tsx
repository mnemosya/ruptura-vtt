"use client";

/** A armadura fora da ficha: uma peça por Região, ao lado do cartão de recursos. */

import { FilledIcon, type FilledIconName } from "@/components/icons/FilledIcon";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Hammer, Minus, Plus, UserRound, Wrench } from "lucide-react";
import { BODY_REGIONS, type BodyRegion } from "@/lib/character/attack";
import type { ArmaduraDoToken } from "@/lib/vtt/armadura";
import type { HudMutationInput } from "@/lib/vtt/hudTypes";
import { MenuContextual, type ItemMenuContextual } from "../shell/MenuContextual";
import { Cabecalho, Caixa } from "./Cartao";
import type { BlocoDaDescricao } from "./descricao";

export const NOME_DA_REGIAO: Record<BodyRegion, string> = { cabeca: "Cabeça", tronco: "Tronco", bracos: "Braços", pernas: "Pernas" };

const ICONE_DA_REGIAO: Record<BodyRegion, FilledIconName> = { cabeca: "helmet", tronco: "armor", bracos: "noun_equipmentglovearmor_2360083", pernas: "noun_equipmentlegarmor_2360077" };

/** Os mesmos desenhos que o Mercado usa para a armadura de cada Região. */
export function IconeDaRegiao({ regiao, tam = 16 }: { regiao: BodyRegion; tam?: number; traco?: number }) {
  return <FilledIcon icon={ICONE_DA_REGIAO[regiao]} size={tam} />;
}

/** Quanto a peça fica acesa depois de perder MIT. */
const BATIDA_MS = 1100;

const NOME_DA_PROTECAO: Record<string, string> = { fisica: "Física", energetica: "Energética", hibrida: "Híbrida" };

/** O Reparar do Kit de Reparo de quem está agindo. Com `motivo`, não dá agora, e o motivo aparece. */
export interface Reparar { pa: number; /** Os PA não chegam: o custo sai cortado e dá para reparar assim mesmo. */ falta: boolean; usos: number; motivo?: string; fazer: (oQue: "pd" | "mit") => void }
export const itemDeReparar = (r: Reparar, oQue: "pd" | "mit", fechar: () => void): ItemMenuContextual => ({
  id: "reparar", rotulo: "Reparar", detalhe: r.motivo ?? `Kit de Reparo · ${r.usos} de 3 usos`, icone: <Wrench size={14} />, pa: r.pa, falta: r.falta, desabilitado: !!r.motivo, onSelecionar: () => { fechar(); r.fazer(oQue); },
});

export function PecasDaArmadura({ armadura, de, editavel, onMudar, onConsertar, onReparar, onAbrirFicha, descrever }: {
  armadura: ArmaduraDoToken; /** De quem é. */ de: string; editavel: boolean; onMudar: (m: HudMutationInput) => void; /** Quem está agindo tem Consertar: as peças danificadas levam o atalho. */ onConsertar?: () => void;
  onReparar?: Reparar; onAbrirFicha?: () => void; /** O texto do item no catálogo. */ descrever?: (itemSlug: string) => BlocoDaDescricao[];
}) {
  const [menu, setMenu] = useState<{ r: BodyRegion; x: number; y: number } | null>(null), [vendo, setVendo] = useState<BodyRegion | null>(null);
  const [aberta, setAberta] = useState<BodyRegion | null>(null);
  const [batida, setBatida] = useState<{ regiao: BodyRegion; perdeu: number } | null>(null);
  const antes = useRef<Partial<Record<BodyRegion, number>>>({}), abertaRef = useRef(aberta);
  abertaRef.current = aberta;
  const chave = BODY_REGIONS.map((r) => armadura.pecas[r]?.mit ?? "-").join(",");
  useEffect(() => {
    const era = antes.current, agora: Partial<Record<BodyRegion, number>> = {};
    let caiu: { regiao: BodyRegion; perdeu: number } | null = null;
    for (const r of BODY_REGIONS) {
      const p = armadura.pecas[r];
      if (!p) continue;
      agora[r] = p.mit;
      // O que a própria pessoa ajustou à mão não é golpe.
      if (era[r] !== undefined && p.mit < era[r]! && abertaRef.current !== r) caiu = { regiao: r, perdeu: era[r]! - p.mit };
    }
    antes.current = agora;
    if (!caiu) return;
    setBatida(caiu);
    const t = setTimeout(() => setBatida(null), BATIDA_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  // O menu e a janela saem do cartão: lá dentro o estilo dos recursos pega neles.
  const coluna = useRef<HTMLDivElement>(null), [fora, setFora] = useState<{ em: HTMLElement; left: number; top: number } | null>(null);
  const abertos = !!menu || !!vendo;
  useLayoutEffect(() => {
    const el = coluna.current, em = el?.closest<HTMLElement>(".cr")?.parentElement;
    if (!abertos || !el || !em) return;
    const a = el.getBoundingClientRect(), b = em.getBoundingClientRect();
    setFora({ em, left: a.left - b.left, top: a.bottom - b.top + 8 });
  }, [abertos]);
  if (!BODY_REGIONS.some((r) => armadura.pecas[r])) return null;
  // Um item que cobre várias Regiões: a mesma marca na borda diz que é uma peça só.
  const juntas = new Map<string, number[]>();
  BODY_REGIONS.forEach((r, i) => { const p = armadura.pecas[r]; if (p) juntas.set(p.instanceId, [...(juntas.get(p.instanceId) ?? []), i]); });
  const menuDe = menu ? armadura.pecas[menu.r] ?? null : null, vista = vendo ? armadura.pecas[vendo] ?? null : null;
  // O kit divide o que recupera entre as Regiões danificadas: basta uma estar abaixo do máximo.
  const danificada = BODY_REGIONS.some((r) => { const x = armadura.pecas[r]; return !!x && x.mit < x.max; });
  const itensDoMenu: ItemMenuContextual[] = menu && menuDe ? [
    { id: "ver", rotulo: "Ver a peça", icone: <BookOpen size={14} />, onSelecionar: () => { setVendo(menu.r); setMenu(null); } },
    ...(onConsertar && menuDe.mit < menuDe.max ? [{ id: "consertar", rotulo: "Consertar", icone: <Hammer size={14} />, onSelecionar: () => { setMenu(null); onConsertar(); } }] : []),
    ...(onReparar && danificada ? [itemDeReparar(onReparar, "mit", () => setMenu(null))] : []),
    ...(onAbrirFicha ? [{ id: "ficha", rotulo: "Abrir na ficha", icone: <UserRound size={14} />, separadorAntes: true, onSelecionar: () => { setMenu(null); onAbrirFicha(); } }] : []),
  ] : [];
  return (
    <div className="pcs" ref={coluna} role="group" aria-label={`Armadura de ${de}`} data-testid="combate-armadura"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAberta(null); }}
      onKeyDown={(e) => { if (e.key === "Escape" && (aberta || vendo)) { e.stopPropagation(); setAberta(null); setVendo(null); } }}>
      {BODY_REGIONS.map((r) => {
        const p = armadura.pecas[r], nome = NOME_DA_REGIAO[r];
        if (!p) return <div key={r} className="pc nada" aria-label={`${nome}: sem armadura`}><IconeDaRegiao regiao={r} /><b>0</b><small>/0</small></div>;
        const pju = (juntas.get(p.instanceId)?.length ?? 0) > 1 ? " pju" : "";
        const mudar = (value: number) => onMudar({ type: "mit", instanceId: p.instanceId, regiao: r, value });
        if (aberta === r) {
          return (
            <div key={r} className={`pc aj${pju}`} data-testid={`combate-armadura-${r}`}>
              <button type="button" className="u" autoFocus aria-label={`Tirar 1 de MIT: ${nome}`} disabled={p.mit <= 0} onClick={() => mudar(p.mit - 1)}><Minus size={12} strokeWidth={2.8} /></button>
              <b>{p.mit}</b>
              <button type="button" className="u" aria-label={`Somar 1 de MIT: ${nome}`} disabled={p.mit >= p.max} onClick={() => mudar(p.mit + 1)}><Plus size={12} strokeWidth={2.8} /></button>
            </div>
          );
        }
        const abrirMenu = (e: React.MouseEvent) => { e.preventDefault(); setAberta(null); setMenu({ r, x: e.clientX, y: e.clientY }); };
        const classe = `pc${pju}${p.mit <= 0 ? " zero" : ""}${batida?.regiao === r ? " bate" : ""}`, rotulo = `${nome}: ${p.mit} de ${p.max} de MIT, ${p.nome}`;
        const dentro = <><IconeDaRegiao regiao={r} /><b>{p.mit}</b><small>/{p.max}</small>{batida?.regiao === r && <span className="tic">–{batida.perdeu}</span>}</>;
        const conserta = onConsertar && p.mit < p.max && batida?.regiao !== r
          ? <button type="button" className="u pmais" aria-label={`Consertar a armadura de ${de}`} data-testid={`combate-consertar-${r}`} onClick={onConsertar}><Plus size={10} strokeWidth={3.2} /></button> : null;
        return editavel
          ? <div key={r} className={`${classe} ed`} data-testid={`combate-armadura-${r}`} onContextMenu={abrirMenu}><button type="button" className="u pcn" aria-label={rotulo} onClick={() => setAberta(r)}>{dentro}</button>{conserta}</div>
          : <div key={r} className={classe} aria-label={rotulo} data-testid={`combate-armadura-${r}`} onContextMenu={abrirMenu}>{dentro}{conserta}</div>;
      })}
      {fora && menuDe && createPortal(<div className="pcf"><MenuContextual posicao={menu} alvo={menuDe.nome} onFechar={() => setMenu(null)} itens={itensDoMenu} /></div>, fora.em)}
      {fora && vista && createPortal(
        <div className="pcf"><Caixa className="lei lpc" style={{ left: fora.left, top: fora.top }} role="dialog" aria-label={vista.nome} data-testid="combate-armadura-descricao">
          <Cabecalho icone={<IconeDaRegiao regiao={vendo!} tam={22} />} titulo={vista.nome} sub={["Armadura", vista.protecao ? `Proteção ${NOME_DA_PROTECAO[vista.protecao] ?? vista.protecao}` : null].filter(Boolean).join(" · ")} onFechar={() => setVendo(null)} />
          <div className="lr">
            <dl>{BODY_REGIONS.filter((r) => armadura.pecas[r]?.instanceId === vista.instanceId).map((r) => <div key={r}><dt>{NOME_DA_REGIAO[r]}</dt><dd>{armadura.pecas[r]!.mit} de {armadura.pecas[r]!.max} de MIT</dd></div>)}</dl>
            {(descrever?.(vista.itemSlug) ?? []).map((b, i) => ("cabeca" in b ? (
              <table key={i} className="ltb"><thead><tr>{b.cabeca.map((c, j) => <th key={j} scope="col">{c}</th>)}</tr></thead><tbody>{b.linhas.map((l, j) => <tr key={j}>{l.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody></table>
            ) : <p key={i} className={b.c}>{b.b && <b>{b.b}</b>}{b.t && <span>{b.t}</span>}</p>))}
          </div>
        </Caixa></div>, fora.em,
      )}
    </div>
  );
}
