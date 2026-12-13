"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Pele "Item": um objeto que o narrador entrega. Pode ser um item do
 * Mercado (fica com o ícone da categoria e entra na mochila como o item de
 * verdade) ou um objeto da história, sem dados de jogo. A cara segue o
 * cartão de item do inventário: arte em cima, etiqueta, nome e descrição.
 * Tudo se edita no documento; a foto é opcional e usa o mesmo fluxo das
 * outras peles.
 */

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ItemCategoryIcon } from "../../../../../../../_design/itemIcons";
import { FilledIcon } from "../../../../../../../_design/FilledIcon";

const S = (o: Record<string, string>) => o as CSSProperties;
/** Altura máxima da foto do item; sem foto, a área do ícone tem altura fixa. */
const TETO_FOTO = 420;

export interface ItemMercadoOpcao { slug: string; nome: string; tag: string; cat: string; desc: string }

const IC = {
  enviar: <><path d="M12 3v12" /><path d="m17 8-5-5-5 5" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></>,
  acervo: <><path d="m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16" /><path d="M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2" /><circle cx="13" cy="7" r="1" fill="currentColor" /><rect x="8" y="2" width="14" height="14" rx="2" /></>,
  enquadrar: <><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></>,
  remover: <><path d="M10 11v6" /><path d="M14 11v6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M3 6h18" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
};
const Svg = ({ children, t = 12 }: { children: React.ReactNode; t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

/** O documento: `h` é o mesmo objeto que as outras peles leem; `ed` torna o campo editável. */
export function DocItem({ h, ed }: { h: any; ed: (caminho: string, b: { i: number } | null, valor: unknown) => Record<string, unknown> }) {
  // A foto entra na proporção original, até o teto; só a que passa dele é cortada e pode ser enquadrada.
  const [passaDoTeto, setPassaDoTeto] = useState(false);
  const medir = (img: HTMLImageElement | null) => {
    if (!img || !img.naturalWidth) return;
    setPassaDoTeto((img.naturalHeight / img.naturalWidth) * img.clientWidth > TETO_FOTO + 1);
  };
  return (
    <div style={S({ display: "flex", justifyContent: "center" })}>
      <div data-testid="handout-item" style={S({ width: "420px", maxWidth: "100%", position: "relative", background: "linear-gradient(180deg, #0c1828, #08111c)", boxShadow: "0 18px 34px rgba(0,0,0,.5)", color: "#eaf6ff" })}>
        <span aria-hidden="true" style={S({ position: "absolute", inset: "0", zIndex: "1", pointerEvents: "none", boxShadow: "inset 0 0 0 1px rgba(0,212,255,.16)" })} />
        <div className={`foto-ed ${h.fotoFc}`} style={S({ position: "relative", height: h.fotoUrl ? "auto" : "220px", overflow: "hidden", background: "radial-gradient(ellipse 70% 60% at 50% 45%, #13283a, #0a1520)" })}>
          {h.fotoUrl ? (
            <img src={h.fotoUrl} alt="" draggable={false} ref={medir} onLoad={(e) => medir(e.currentTarget)}
              style={S({ display: "block", width: "100%", height: "auto", maxHeight: `${TETO_FOTO}px`, objectFit: "cover", objectPosition: h.fotoPos })} />
          ) : (
            <span style={S({ position: "absolute", inset: "0", display: "grid", placeItems: "center", color: "rgba(127,190,220,.5)" })}>
              <ItemCategoryIcon category={h.f.cat || "objeto"} weaponName={h.f.wn || undefined} size={120} strokeWidth={0.9} />
            </span>
          )}
          <div className="so-ed foto-ov">
            <button className="u fb" onClick={h.fotoEnviar}><Svg>{IC.enviar}</Svg>Enviar</button>
            <button className="u fb" onClick={h.fotoAcervo}><Svg>{IC.acervo}</Svg>Do acervo</button>
            {h.fotoUrl && passaDoTeto ? <button className="u fb" onClick={h.fotoEnquadrar}><Svg>{IC.enquadrar}</Svg>Enquadrar</button> : null}
            {h.fotoUrl ? <button className="u fb" onClick={h.tiraFoto} style={S({ color: "#ff8fa0" })}><Svg>{IC.remover}</Svg>Remover</button> : null}
          </div>
        </div>
        <div style={S({ padding: "16px 20px 18px" })}>
          <span className="ed" style={S({ display: "inline-block", font: "700 11px var(--font-oxanium), sans-serif", letterSpacing: ".18em", textTransform: "uppercase", color: "#ff8a1f" })} {...ed("h.f.tag", null, h.f.tag)} />
          <div className="ed" style={S({ marginTop: "4px", font: "800 22px var(--font-oxanium), sans-serif", letterSpacing: ".04em", textTransform: "uppercase" })} {...ed("h.f.nome", null, h.f.nome)} />
          <div style={S({ marginTop: "10px" })}>
            {(h.doc).map((b: any, i: number) => (
              <Fragment key={i}>
                <div className={`blk ${b.fc}`} data-i={b.i}>
                  <span className={`so-ed blk-t ${b.tLado}`}>{(b.tools).map((t: any, j: number) => (
                    <button key={j} className={`u ${t.cls}`} onClick={t.act} aria-label={t.rot} title={t.rot}><Svg t={14}><path d={t.ic} /></Svg></button>
                  ))}</span>
                  {b.p ? <p className="ed" style={S({ margin: "0 0 8px", font: "400 14px/1.55 var(--font-corpo), sans-serif", color: "#b8c6cf" })} {...ed("b.x", b, b.x)} /> : null}
                </div>
              </Fragment>
            ))}
            <div className="so-ed add" style={S({ color: `${h.addCor}` })}>
              <Svg><path d="M5 12h14" /><path d="M12 5v14" /></Svg>
              <span style={S({ marginRight: "4px" })}>Adicionar</span>
              {(h.adds).map((a: any, i: number) => <button key={i} className="u addb" onClick={a.act}>{a.nome}</button>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Na barra de aparência: de qual item do Mercado é o objeto. "Objeto da
 * história" deixa sem item (não entra com dados de jogo).
 */
export function EscolhaMercado({ valor, aberto, abre, itens, onPick }: {
  valor: string; aberto: boolean; abre: () => void; itens: ItemMercadoOpcao[] | null; onPick: (o: ItemMercadoOpcao | null) => void;
}) {
  const [busca, setBusca] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => { if (aberto) { setBusca(""); setTimeout(() => campo.current?.focus(), 0); } }, [aberto]);
  const achados = useMemo(() => {
    if (!itens) return [];
    const q = busca.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const lista = q ? itens.filter((o) => (o.nome + " " + o.tag).toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "").includes(q)) : itens;
    return lista.slice(0, 60);
  }, [itens, busca]);
  return (
    <div style={S({ position: "relative" })}>
      <button className={`u bb ${aberto ? "is-on" : ""}`} data-hd-abre onClick={abre} data-testid="handout-item-mercado">
        <span className="blab">Item</span>{valor}
        <span className="chv"><Svg><path d="m6 9 6 6 6-6" /></Svg></span>
      </button>
      {aberto ? (
        <div className="ovl" role="menu" style={S({ left: "0", top: "calc(100% + 14px)", width: "320px", padding: "6px" })}>
          <input ref={campo} className="hd-busca" placeholder="Buscar no Mercado" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <div style={S({ maxHeight: "280px", overflowY: "auto", marginTop: "6px" })}>
            {/* Mesma linha dos itens: ícone da caixa, nome e etiqueta. */}
            <button className="u mi" onClick={() => onPick(null)} style={S({ padding: "7px 10px", gap: "10px" })}>
              <span style={S({ display: "grid", color: "#7f95b3" })}><FilledIcon icon="noun_Box_7752722" size={16} /></span>
              <span style={S({ flex: "1", minWidth: "0", textAlign: "left", fontSize: "13px" })}>Objeto da história</span>
              <span style={S({ font: "600 10px var(--font-mono), monospace", letterSpacing: ".1em", textTransform: "uppercase", color: "#4f7086" })}>Sem item</span>
            </button>
            {itens === null ? <div style={S({ padding: "8px 10px", fontSize: "12px", color: "#7f95b3" })}>Carregando o Mercado…</div> : null}
            {achados.map((o) => (
              <button key={o.slug} className="u mi" onClick={() => onPick(o)} style={S({ padding: "7px 10px", gap: "10px" })}>
                <span style={S({ display: "grid", color: "#7f95b3" })}><ItemCategoryIcon category={o.cat} weaponName={o.nome} size={16} strokeWidth={1.6} /></span>
                <span style={S({ flex: "1", minWidth: "0", textAlign: "left", fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" })}>{o.nome}</span>
                <span style={S({ font: "600 10px var(--font-mono), monospace", letterSpacing: ".1em", textTransform: "uppercase", color: "#4f7086" })}>{o.tag}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Miniatura da pele (menus de pele e Novo handout). */
export function MiniItem() {
  return (
    <span style={S({ position: "absolute", inset: "0", display: "grid", placeItems: "center", background: "linear-gradient(180deg, #0c1828, #08111c)", color: "rgba(127,190,220,.7)" })}>
      <FilledIcon icon="noun_Box_7752722" size={24} />
    </span>
  );
}
