"use client";

/**
 * Bando — prancheta F-Bando-P3-Navegavel (canvas), portada.
 *
 * Faixa (nome, Rank pelo Cobalto, Alerta), inventário do bando com a
 * caixa, e o cartão do caderno. Um item pego vai para a ficha de quem
 * pegou e continua na lista "com Fulano": é do bando. A ficha do item, o
 * rodapé e o menu de botão direito são os do Console.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ChevronRight, Coins, Hand, Minus, NotebookPen, Package, Plus, Undo2, X } from "lucide-react";
import { ItemCategoryIcon } from "@/components/icons/itemIcons";
import { estiloCategoria } from "@/styles/itemCategoryColors";
import { FichaItemModal } from "@/features/ficha/console/panels/hud/EquipamentoHud";
import { RodapeItem, type DestinoHud } from "@/features/inventario/InventarioHud";
import { MenuContextoHud, type AncoraMenuHud } from "@/features/ficha/console/panels/hud/MenuContextoHud";
import { subscribeToBandoRealtime } from "@/lib/realtime/tableRealtime";
import type { DadosConsole } from "@/lib/console/dadosConsole";
import { buscarCatalogos } from "./janelas/ConsoleNoVtt";
import { useDicaPortal } from "./ui/DicaPortal";
import { DialogoConfirmar } from "./ui/Dialogo";
import { EsqueletoLista, EstadoErro } from "./Estados";
import {
  ajustarItemBandoAction, devolverAoBandoAction, entregarItemAction, lerBandoAction, salvarFaixaAction,
  type Bando, type BandoFaixa, type ItemDoBando,
} from "./acoes/bandoPainel";
import { ALERTAS, OPERACOES, apiDeCatalogo, fichaDoItem, hudDoItem, primeiroNome, rankDe, saldoDoTexto, sigla } from "./bandoModelo";
import "./bando.css";

/** Traz o editor de texto inteiro: só desce quando alguém abre o caderno. */
const BandoCaderno = dynamic(() => import("./BandoCaderno").then((m) => m.BandoCaderno), {
  ssr: false,
  loading: () => <div className="bd" aria-busy="true" />,
});

const fmt = (n: number) => n.toLocaleString("pt-BR");

/** Botão de ícone com a dica padrão da mesa (portal: o painel rola e recortaria). */
function BotaoIcone({ rotulo, dica, lado = "acima", className = "bd-ib", children, ...resto }: {
  rotulo: string; dica?: string; lado?: "acima" | "abaixo" | "direita"; className?: string; children: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">) {
  const { alvo, dica: balao } = useDicaPortal(dica ?? rotulo, { lado });
  return (
    <>
      <button type="button" className={className} aria-label={rotulo} {...resto} {...alvo}>{children}</button>
      {balao}
    </>
  );
}

export function BandoTab({ campaignId, visivel }: { campaignId: string; visivel: boolean }) {
  const [dados, setDados] = useState<Bando | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [catalogos, setCatalogos] = useState<DadosConsole | null>(null);
  const [caderno, setCaderno] = useState(false);
  const [sinalCaderno, setSinalCaderno] = useState(0);
  const [modal, setModal] = useState<string | null>(null);
  const [ctx, setCtx] = useState<{ id: string; ancora: AncoraMenuHud } | null>(null);
  const [entrega, setEntrega] = useState<string | null>(null);
  const [descartar, setDescartar] = useState<string | null>(null);
  const [pop, setPop] = useState(false);
  const [cxTexto, setCxTexto] = useState<string | null>(null);
  const [cxAviso, setCxAviso] = useState(false);
  const [nome, setNome] = useState("");
  const carregou = useRef(false);
  const raiz = useRef<HTMLDivElement>(null);

  const recarregar = useCallback(async () => {
    const r = await lerBandoAction(campaignId);
    if (!r.ok || !r.dados) { setErro(r.erro ?? "Falha ao carregar o bando."); return; }
    setErro(null);
    setDados(r.dados);
    setNome((n) => (document.activeElement?.classList.contains("bd-nome") ? n : r.dados!.faixa.nome));
  }, [campaignId]);

  useEffect(() => {
    if (!visivel || carregou.current) return;
    carregou.current = true;
    void recarregar();
    void buscarCatalogos(campaignId).then(setCatalogos);
  }, [visivel, recarregar, campaignId]);

  // Qualquer mudança no bando (de qualquer pessoa) relê; o caderno relê o dele.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const sair = subscribeToBandoRealtime({
      campaignId,
      onChange: (tabela) => {
        if (tabela === "campaign_bando_entradas") setSinalCaderno((n) => n + 1);
        if (t) clearTimeout(t);
        t = setTimeout(() => { void recarregar(); }, 150);
      },
    });
    const foco = () => { if (carregou.current) void recarregar(); };
    window.addEventListener("focus", foco);
    return () => { sair(); if (t) clearTimeout(t); window.removeEventListener("focus", foco); };
  }, [campaignId, recarregar]);

  // "Entregar a…" e o popover fecham com clique fora e Esc.
  useEffect(() => {
    if (!entrega && !pop) return;
    const fora = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".bd-entrega, .bd-pop, [data-bd-abre]")) return;
      setEntrega(null); setPop(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setEntrega(null); setPop(false); } };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", esc, true); };
  }, [entrega, pop]);

  // Esc fecha a ficha do item (um menu aberto do rodapé fecha antes).
  useEffect(() => {
    if (!modal) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".hx-modal-ficha-veu .ih-modal-acoes-menu")) return;
      e.stopPropagation(); setModal(null);
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [modal]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  const api = useMemo(
    () => (catalogos && dados ? apiDeCatalogo(catalogos, dados.itens.map((i) => i.instancia)) : null),
    [catalogos, dados],
  );

  if (!dados) {
    if (erro) return <EstadoErro mensagem={erro} onTentarDeNovo={() => void recarregar()} testId="painel-bando-erro" />;
    return (
      <div className="bd">
        <div className="bd-corpo">
          <EsqueletoLista forma="linha" rotulo="Carregando o bando" testId="painel-bando-carregando" />
        </div>
      </div>
    );
  }

  const { faixa, itens, integrantes, souNarrador } = dados;
  const meus = integrantes.filter((i) => i.meu);
  const idsMeus = new Set(meus.map((m) => m.id));

  async function faixaMuda(campos: Partial<BandoFaixa>) {
    setDados((d) => (d ? { ...d, faixa: { ...d.faixa, ...campos } } : d));
    const r = await salvarFaixaAction(campaignId, campos);
    if (!r.ok) { setAviso(r.erro ?? "Não foi possível salvar."); void recarregar(); }
  }
  async function agir(p: Promise<{ ok: boolean; erro?: string }>) {
    const r = await p;
    if (!r.ok) setAviso(r.erro ?? "Não foi possível completar.");
    void recarregar();
  }
  const pegar = (it: ItemDoBando, para: string) => agir(entregarItemAction(campaignId, it.id, para));
  const devolver = (it: ItemDoBando) => agir(devolverAoBandoAction(campaignId, it.id));
  const descartarItem = async (it: ItemDoBando) => {
    if (it.comId) {
      const r = await devolverAoBandoAction(campaignId, it.id);
      if (!r.ok) { setAviso(r.erro ?? "Não foi possível descartar."); return; }
    }
    await agir(ajustarItemBandoAction(campaignId, it.id, null));
  };

  /** O que esta conta pode fazer com o item. */
  function poderes(it: ItemDoBando) {
    const livre = !it.comId;
    const meu = !!it.comId && idsMeus.has(it.comId);
    return {
      livre, meu,
      pegar: !souNarrador && livre && meus.length > 0,
      entregarA: souNarrador && livre ? integrantes : !souNarrador && livre && meus.length > 1 ? meus : [],
      devolver: !!it.comId && (souNarrador || meu),
    };
  }

  const cxConfirmar = () => {
    if (cxTexto == null) return;
    const v = saldoDoTexto(cxTexto, faixa.caixa);
    if (v == null) { setCxAviso(true); return; }
    setCxTexto(null); setCxAviso(false);
    if (Math.max(0, v) !== faixa.caixa) void faixaMuda({ caixa: Math.max(0, v) });
  };

  if (caderno) {
    return (
      <div className="bd" ref={raiz} data-testid="painel-bando">
        <BandoCaderno campaignId={campaignId} sinal={sinalCaderno} itens={itens} integrantes={integrantes} meuId={dados.meuId}
          api={api} onVoltar={() => setCaderno(false)} onErro={setAviso} />
        {aviso && <div className="bd-erro" role="alert" style={{ margin: "0 15px 12px" }}>{aviso}</div>}
      </div>
    );
  }

  const rk = rankDe(faixa.cobalto);
  const itemModal = modal ? itens.find((i) => i.id === modal) ?? null : null;
  const itemCtx = ctx ? itens.find((i) => i.id === ctx.id) ?? null : null;
  const itemDescartar = descartar ? itens.find((i) => i.id === descartar) ?? null : null;
  const soltas = dados.entradas.filter((e) => !e.fixada);
  const ultimas = (soltas.length ? soltas : dados.entradas).slice(0, 2);
  const nEntradas = dados.entradas.length;

  return (
    <div className="bd" ref={raiz} data-testid="painel-bando">
      <div className="bd-corpo">
        {/* ── Faixa ── */}
        <div className="bd-faixa">
          <div className="bd-emb" data-vazio={!faixa.nome.trim() || undefined}>{faixa.nome.trim() ? sigla(faixa.nome) : "?"}</div>
          <div style={{ minWidth: 0 }}>
            <div className="bd-linha">
              <input className="bd-nome" aria-label="Nome do bando" placeholder="Nome do bando" value={nome} maxLength={80}
                onChange={(e) => setNome(e.target.value)}
                onBlur={() => { if (nome.trim() !== faixa.nome) void faixaMuda({ nome: nome.trim() }); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setNome(faixa.nome); e.currentTarget.blur(); } }} />
              <RankComDica letra={rk.letra} titulo={rk.titulo} />
            </div>
            <div className="bd-cob">
              <span className="bd-cob-n mono"><b>{faixa.cobalto}</b> Cobalto</span>
              <span className="bd-barra"><i style={{ width: `${rk.pct}%` }} /></span>
              <span className="bd-prox mono">{rk.prox}</span>
              {souNarrador && (
                <BotaoIcone className="bd-ctl" rotulo="Fim da operação" aria-expanded={pop} data-bd-abre onClick={() => setPop((p) => !p)}>
                  <Plus size={11} aria-hidden="true" />
                </BotaoIcone>
              )}
            </div>
            <div className="bd-al">
              <span className="bd-pips">{[1, 2, 3].map((i) => <span key={i} className="bd-pip" data-on={faixa.alerta >= i || undefined} />)}</span>
              <span className="bd-al-nome" data-on={faixa.alerta > 0 || undefined}>Alerta · {ALERTAS[faixa.alerta] ?? ALERTAS[0]}</span>
              {souNarrador && (
                <span className="bd-ctls">
                  <BotaoIcone className="bd-ctl" rotulo="Reduzir alerta" disabled={faixa.alerta <= 0} onClick={() => void faixaMuda({ alerta: Math.max(0, faixa.alerta - 1) })}>
                    <Minus size={10} aria-hidden="true" />
                  </BotaoIcone>
                  <BotaoIcone className="bd-ctl" rotulo="Aumentar alerta" disabled={faixa.alerta >= 3} onClick={() => void faixaMuda({ alerta: Math.min(3, faixa.alerta + 1) })}>
                    <Plus size={10} aria-hidden="true" />
                  </BotaoIcone>
                </span>
              )}
            </div>
          </div>
        </div>

        {pop && (
          <div className="bd-pop" role="dialog" aria-label="Fim da operação" style={{ left: 104, top: 96 }}>
            <div className="bd-pop-h">Fim da operação
              <BotaoIcone className="bd-ctl" rotulo="Fechar" lado="abaixo" style={{ marginLeft: "auto" }} onClick={() => setPop(false)}>
                <X size={10} aria-hidden="true" />
              </BotaoIcone>
            </div>
            {OPERACOES.map(([d, t]) => (
              <button key={d} type="button" className="bd-opr" style={{ ["--k" as string]: d > 0 ? "#4fae82" : d < 0 ? "#ff8a99" : "#7f95b3" }}
                onClick={() => { setPop(false); if (d) void faixaMuda({ cobalto: Math.max(0, faixa.cobalto + d) }); }}>
                <span className="bd-opr-d">{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "0"}</span><span>{t}</span>
              </button>
            ))}
          </div>
        )}

        {/* ── Inventário do bando ── */}
        <div className="bd-sec">Inventário do bando<i /><small>{itens.length ? `${itens.length} ${itens.length > 1 ? "itens" : "item"}` : "vazio"}</small></div>

        <CaixaDoBando faixa={faixa} cxTexto={cxTexto} cxAviso={cxAviso}
          onAbrir={() => { if (cxTexto == null) setCxTexto(String(faixa.caixa)); }}
          onDigitar={(v) => { setCxTexto(v); setCxAviso(false); }}
          onConfirmar={cxConfirmar} onCancelar={() => { setCxTexto(null); setCxAviso(false); }} />

        {itens.length === 0 ? (
          <div className="bd-vazio">
            <Package size={22} strokeWidth={1.6} aria-hidden="true" />
            <span>Nada no inventário do bando.<br />Itens chegam pelo inventário de cada personagem, em “Mandar para o bando”.</span>
          </div>
        ) : (
          <div className="bd-itens">
            {itens.map((it) => {
              const hud = api ? hudDoItem(api, it.instancia) : null;
              const pd = poderes(it);
              const nomeItem = hud?.nome ?? it.instancia.itemNome;
              return (
                <div key={it.id} className="bd-it" style={estiloCategoria(hud?.temaCategoria ?? hud?.categoria ?? it.instancia.categoria, hud?.vertente)}
                  onContextMenu={(e) => { e.preventDefault(); setEntrega(null); setCtx({ id: it.id, ancora: { x: e.clientX, y: e.clientY, alvo: e.currentTarget } }); }}
                  data-testid="painel-bando-item">
                  <button type="button" className="bd-it-abrir" aria-label={`Abrir ${nomeItem}`} onClick={() => { setEntrega(null); setModal(it.id); }}>
                    <span className="bd-ico">
                      <ItemCategoryIcon category={hud?.categoria ?? it.instancia.categoria} weaponName={hud?.weaponName ?? nomeItem} itemType={hud?.tipo} armorRegions={hud?.regioes} size={20} strokeWidth={1.6} />
                    </span>
                    <span style={{ minWidth: 0, display: "block" }}>
                      <span className="bd-nm">{nomeItem}{it.instancia.quantidade > 1 && <span className="bd-q">×{it.instancia.quantidade}</span>}</span>
                      <span className="bd-sub">
                        <span className="bd-cat">{hud?.categoriaRotulo ?? it.instancia.categoria}</span>
                        <span className="bd-blk">{Array.from({ length: Math.max(1, hud?.espacosPorItem ?? 1) }, (_, k) => <i key={k} />)}</span>
                      </span>
                    </span>
                  </button>
                  <div className="bd-dir">
                    {it.comId && <span className="bd-com"><span className="bd-av">{sigla(it.comNome ?? "")}</span>{primeiroNome(it.comNome)}</span>}
                    {pd.pegar && meus.length === 1 && (
                      <BotaoIcone rotulo={`Pegar ${nomeItem}`} dica="Pegar" onClick={() => void pegar(it, meus[0].id)}><Hand size={14} aria-hidden="true" /></BotaoIcone>
                    )}
                    {pd.entregarA.length > 0 && (
                      <BotaoIcone rotulo={souNarrador ? `Entregar ${nomeItem}` : `Pegar ${nomeItem}`} dica={souNarrador ? "Entregar a…" : "Pegar para…"}
                        aria-haspopup="menu" aria-expanded={entrega === it.id} data-bd-abre onClick={() => setEntrega((e) => (e === it.id ? null : it.id))}>
                        <Hand size={14} aria-hidden="true" />
                      </BotaoIcone>
                    )}
                    {pd.devolver && (
                      <BotaoIcone rotulo={`Devolver ${nomeItem} ao inventário do bando`} dica="Devolver" onClick={() => void devolver(it)}><Undo2 size={14} aria-hidden="true" /></BotaoIcone>
                    )}
                  </div>
                  {entrega === it.id && (
                    <div className="ih-modal-acoes-menu bd-entrega" role="menu">
                      {pd.entregarA.map((d) => (
                        <button key={d.id} type="button" role="menuitem" className="ih-modal-acoes-item" onClick={() => { setEntrega(null); void pegar(it, d.id); }}>
                          <span className="bd-av2">{sigla(d.nome)}</span><span>{souNarrador ? `Entregar a ${d.nome}` : `Pegar para ${d.nome}`}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Caderno ── */}
        <button type="button" className="bd-cad" onClick={() => setCaderno(true)} data-testid="painel-bando-caderno">
          <span className="bd-sec"><NotebookPen size={13} aria-hidden="true" />Caderno<i /><small>{nEntradas} {nEntradas === 1 ? "entrada" : "entradas"}</small><ChevronRight className="bd-cad-seta" size={14} aria-hidden="true" /></span>
          {ultimas.length ? ultimas.map((e) => (
            <span key={e.id} className="bd-cad-ult"><b>{e.titulo.trim() || "Sem título"}</b><span>{e.fixada ? "fixada" : e.autorNome ?? ""}</span></span>
          )) : <span className="bd-cad-nada">Contratos, contatos, dívidas, o QG: o que o bando precisa lembrar.</span>}
        </button>

        {aviso && <div className="bd-erro" role="alert">{aviso}</div>}
      </div>

      {/* Ficha do item: o modal do inventário do Console. */}
      {itemModal && api && (() => {
        const pd = poderes(itemModal);
        const destinos: DestinoHud[] = [
          ...pd.entregarA.map((d) => ({ id: `entregar:${d.id}`, rotulo: d.nome, motivo: null, acao: souNarrador ? `Entregar a ${d.nome}` : `Pegar para ${d.nome}`, icone: <span className="bd-av2">{sigla(d.nome)}</span> })),
          ...(pd.devolver ? [{ id: "devolver", rotulo: "Bando", motivo: null, acao: "Devolver ao bando", icone: <Undo2 aria-hidden="true" /> }] : []),
        ];
        const acao = pd.pegar && meus.length === 1 ? { rotulo: "Pegar", agir: () => void pegar(itemModal, meus[0].id) }
          : pd.meu ? { rotulo: "Devolver", agir: () => void devolver(itemModal) } : undefined;
        return (
          <FichaItemModal fixo p={fichaDoItem(api, itemModal.instancia, itemModal.comNome)} onFechar={() => setModal(null)}
            rodape={<RodapeItem item={hudDoItem(api, itemModal.instancia)} podeCrescer destinos={destinos} acao={acao} travarQuantidade={!pd.livre}
              onUsar={() => undefined}
              onAjustar={(d) => void agir(ajustarItemBandoAction(campaignId, itemModal.id, itemModal.instancia.quantidade + d))}
              onMover={(d) => {
                if (d === "devolver") void devolver(itemModal);
                else if (d.startsWith("entregar:")) void pegar(itemModal, d.slice(9));
              }}
              onDescartar={() => { setModal(null); void descartarItem(itemModal); }} />} />
        );
      })()}

      {/* Botão direito: o menu de item do Console. */}
      {itemCtx && ctx && (() => {
        const pd = poderes(itemCtx);
        const hud = api ? hudDoItem(api, itemCtx.instancia) : null;
        const ver = () => setModal(itemCtx.id);
        const principal = pd.pegar && meus.length === 1 ? { rotulo: "Pegar", agir: () => void pegar(itemCtx, meus[0].id) }
          : pd.meu ? { rotulo: "Devolver", agir: () => void devolver(itemCtx) }
            : { rotulo: "Ver item", agir: ver };
        return (
          <MenuContextoHud ancora={ctx.ancora} titulo={hud?.nome ?? itemCtx.instancia.itemNome}
            cor={(estiloCategoria(hud?.temaCategoria ?? hud?.categoria ?? itemCtx.instancia.categoria, hud?.vertente) as Record<string, string> | undefined)?.["--k"] ?? "#00d4ff"}
            icone={<ItemCategoryIcon category={hud?.categoria ?? itemCtx.instancia.categoria} weaponName={hud?.weaponName} itemType={hud?.tipo} armorRegions={hud?.regioes} size={18} strokeWidth={1.6} />}
            detalhes={<><span>{hud?.categoriaRotulo ?? itemCtx.instancia.categoria}</span>{itemCtx.instancia.quantidade > 1 && <span>×{itemCtx.instancia.quantidade}</span>}{itemCtx.comNome && <span>com {primeiroNome(itemCtx.comNome)}</span>}</>}
            principal={principal}
            itens={[
              ...(principal.rotulo !== "Ver item" ? [{ rotulo: "Ver item", icone: <Package aria-hidden="true" />, agir: ver }] : []),
              ...pd.entregarA.map((d) => ({ rotulo: souNarrador ? `Entregar a ${d.nome}` : `Pegar para ${d.nome}`, icone: <Hand aria-hidden="true" />, agir: () => void pegar(itemCtx, d.id) })),
              ...(pd.devolver && !pd.meu ? [{ rotulo: "Devolver ao bando", icone: <Undo2 aria-hidden="true" />, agir: () => void devolver(itemCtx) }] : []),
              { rotulo: "Descartar", icone: <X aria-hidden="true" />, perigo: true, agir: () => setDescartar(itemCtx.id) },
            ]}
            onFechar={() => setCtx(null)} />
        );
      })()}

      <DialogoConfirmar aberto={!!itemDescartar} titulo="Descartar item"
        mensagem={itemDescartar ? <>O item <b>{itemDescartar.instancia.itemNome}</b> sai do inventário do bando{itemDescartar.comNome ? ` e da ficha de ${primeiroNome(itemDescartar.comNome)}` : ""}.</> : null}
        rotuloConfirmar="Descartar" onCancelar={() => setDescartar(null)}
        onConfirmar={() => { const it = itemDescartar; setDescartar(null); if (it) void descartarItem(it); }} testId="painel-bando-descartar" />
    </div>
  );
}

function RankComDica({ letra, titulo }: { letra: string; titulo: string }) {
  const { alvo, dica } = useDicaPortal(`Rank ${letra} · ${titulo}`, { lado: "abaixo" });
  return <><span className="bd-rk" tabIndex={0} aria-label={`Rank ${letra}, ${titulo}`} {...alvo}>{letra}</span>{dica}</>;
}

function CaixaDoBando({ faixa, cxTexto, cxAviso, onAbrir, onDigitar, onConfirmar, onCancelar }: {
  faixa: BandoFaixa; cxTexto: string | null; cxAviso: boolean;
  onAbrir: () => void; onDigitar: (v: string) => void; onConfirmar: () => void; onCancelar: () => void;
}) {
  const { alvo, dica } = useDicaPortal("Editar · aceita +250, −150, 3000−555");
  return (
    <div className="bd-cx" onClick={onAbrir} {...(cxTexto == null ? alvo : {})}>
      <Coins size={15} color="#4fae82" aria-hidden="true" />
      <span className="bd-cx-rot">Caixa</span>
      <span className="bd-cx-val">
        <span className="bd-cxv" data-moeda>Ⱥ</span>
        {cxTexto == null ? (
          <button type="button" className="bd-cxv" aria-label={`Caixa: ${fmt(faixa.caixa)} aretz. Editar`}>{fmt(faixa.caixa)}</button>
        ) : (
          <input className="bd-cxin" autoFocus aria-label="Caixa em aretz — um número, ou uma conta como +250, -150 ou 3000-555"
            value={cxTexto} onChange={(e) => onDigitar(e.target.value)} onBlur={onConfirmar}
            onFocus={(e) => { const n = e.target.value.length; e.target.setSelectionRange(n, n); }}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); onConfirmar(); } if (e.key === "Escape") { e.preventDefault(); onCancelar(); } }} />
        )}
      </span>
      {cxTexto == null && dica}
      {cxAviso && <span className="bd-cxav" role="alert">Use um número ou uma conta: +250, -150, 3000-555</span>}
    </div>
  );
}
