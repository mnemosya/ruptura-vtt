"use client";

/**
 * Coluna do meio: a lista do menu (pranchetas E2-A, E4-3, E7-1, E7-2).
 *
 * Fixadas num grupo à parte; Lugares e Anotações em árvore, com seta
 * para abrir e fechar e arrastar uma página para cima de outra (ou para
 * a raiz). A busca do menu procura no título e no texto, no servidor.
 */

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { ArrowUpDown, CalendarPlus, ChevronRight, Pin, Plus, Search } from "lucide-react";
import {
  buscarPaginas, type InfoSessao, type MenuOrganizador, type OrdemLista, type PaginaResumo,
} from "../../../../../../../lib/campaign/narrativeActions";
import type { Ficha } from "../../../../../../../lib/campaign/fichasDoOrganizador";
import { nomeDaPele } from "./handout/partes";
import { MIME_HANDOUT } from "../../../_handouts/mime";
import { diaMes, mesAno, quando, tituloDe, type MenuDef } from "./menus";

const CY = "#00d4ff", AM = "#ff8a1f", OK = "#22d3aa", AP = "#4f7086";

interface Grupo { nome: string; cor: string; itens: { p: PaginaResumo; nivel: number }[] }

export function ListaOrganizador({
  campaignId, menu, paginas, ordem, selId, numeros, onSelecionar, onCriar, onPreparar, rotuloPreparo,
  onMover, onOrdem, onBuscarEmTudo, onImportar, importadas, sessoes, fichas, handouts, onContexto,
}: {
  /** Botão direito numa linha: o menu de ações da página. */
  onContexto?: (e: React.MouseEvent, p: PaginaResumo) => void;
  campaignId: string;
  menu: MenuDef;
  /** Só as páginas deste menu. */
  paginas: PaginaResumo[];
  ordem: OrdemLista;
  selId: string | null;
  numeros: Map<string, number>;
  onSelecionar: (id: string) => void;
  onCriar: () => void;
  onPreparar: () => void;
  rotuloPreparo: string;
  onMover: (id: string, parentId: string | null) => void;
  onOrdem: (o: OrdemLista) => void;
  onBuscarEmTudo: (termo: string) => void;
  /** Ausente nos menus que não importam Markdown (Sessões). */
  onImportar?: () => void;
  /** Páginas da última importação → quantos avisos cada uma teve (E7-5). */
  importadas?: Map<string, number>;
  sessoes: Record<string, InfoSessao>;
  fichas: Record<string, Ficha>;
  /** Pele e quem tem cada handout. */
  handouts: Record<string, { pele: string; quem: string[] }>;
}) {
  const [aba, setAba] = useState<"todos" | "pj" | "pn">("todos");
  const ehPj = (p: PaginaResumo) => !!(p.character_id && fichas[p.character_id]?.pj);
  const pjIds = Object.values(fichas).filter((f) => f.pj).map((f) => f.id);
  const quemTem = (p: PaginaResumo) => (handouts[p.id]?.quem ?? []).filter((x) => pjIds.includes(x));
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const [termo, setTermo] = useState("");
  const [achados, setAchados] = useState<PaginaResumo[] | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);

  // Trocar de menu limpa a busca dele.
  useEffect(() => { setTermo(""); setAchados(null); }, [menu.id]);

  useEffect(() => {
    const t = termo.trim();
    if (!t) { setAchados(null); return; }
    const id = setTimeout(async () => {
      const r = await buscarPaginas(campaignId, t, menu.id);
      setAchados(r.ok ? r.data : []);
    }, 220);
    return () => clearTimeout(id);
  }, [termo, campaignId, menu.id]);

  const filhos = useMemo(() => {
    const m = new Map<string, PaginaResumo[]>();
    for (const p of paginas) if (p.parent_id) m.set(p.parent_id, [...(m.get(p.parent_id) ?? []), p]);
    return m;
  }, [paginas]);

  const ordenar = (lista: PaginaResumo[]) => [...lista].sort(ordem === "az"
    ? (a, b) => tituloDe(a, numeros).localeCompare(tituloDe(b, numeros), "pt-BR")
    : (a, b) => b.atualizado_em.localeCompare(a.atualizado_em));

  const grupos = useMemo<Grupo[]>(() => {
    const todas = paginas;
    const lista = importadas?.size ? todas.filter((p) => !importadas.has(p.id) || p.fixada_em) : todas;
    const ids = new Set(lista.map((p) => p.id));
    const fixadas = lista.filter((p) => p.fixada_em).sort((a, b) => a.fixada_em!.localeCompare(b.fixada_em!));
    const gs: Grupo[] = [];
    const novas = todas.filter((p) => importadas?.has(p.id) && !p.fixada_em);
    if (novas.length) gs.push({ nome: "Importadas agora", cor: OK, itens: novas.map((p) => ({ p, nivel: 0 })) });
    if (fixadas.length) gs.push({ nome: "Fixadas", cor: AM, itens: fixadas.map((p) => ({ p, nivel: 0 })) });
    if (menu.id === "sessao") {
      const porMes = new Map<string, PaginaResumo[]>();
      const todasS = lista.filter((p) => !p.fixada_em)
        .sort((a, b) => (b.acontecida_em ?? b.criado_em).localeCompare(a.acontecida_em ?? a.criado_em));
      const vivas = todasS.filter((p) => sessoes[p.id]?.aoVivo);
      if (vivas.length) gs.push({ nome: "Ao vivo", cor: AM, itens: vivas.map((p) => ({ p, nivel: 0 })) });
      for (const s of todasS.filter((p) => !sessoes[p.id]?.aoVivo)) {
        const k = mesAno(s.acontecida_em ?? s.criado_em);
        porMes.set(k, [...(porMes.get(k) ?? []), s]);
      }
      for (const [nome, l] of porMes) gs.push({ nome, cor: CY, itens: l.map((p) => ({ p, nivel: 0 })) });
    } else if (menu.arvore) {
      const raizes = ordenar(lista.filter((p) => (!p.parent_id || !ids.has(p.parent_id)) && !p.fixada_em));
      const itens: Grupo["itens"] = [];
      const descer = (p: PaginaResumo, nivel: number) => {
        itens.push({ p, nivel });
        if (fechados.has(p.id)) return;
        for (const f of ordenar(filhos.get(p.id) ?? [])) descer(f, nivel + 1);
      };
      raizes.forEach((r) => descer(r, 0));
      if (itens.length) gs.push({ nome: menu.id === "lugar" ? "Lugares" : ordem === "az" ? "A–Z" : "Recentes", cor: CY, itens });
    } else if (menu.id === "npc") {
      const resto = lista.filter((p) => !p.fixada_em);
      const pjs = aba === "pn" ? [] : ordenar(resto.filter(ehPj)), pns = aba === "pj" ? [] : ordenar(resto.filter((p) => !ehPj(p)));
      if (pjs.length) gs.push({ nome: "PJs", cor: CY, itens: pjs.map((p) => ({ p, nivel: 0 })) });
      if (pns.length) gs.push({ nome: "PNs", cor: AM, itens: pns.map((p) => ({ p, nivel: 0 })) });
    } else if (menu.id === "handout") {
      // Por quem tem (prancheta E5-1): o grupo inteiro, alguns, ninguém.
      const resto = ordenar(lista.filter((p) => !p.fixada_em));
      const n = (p: PaginaResumo) => (handouts[p.id]?.quem ?? []).filter((x) => pjIds.includes(x)).length;
      const grupo = resto.filter((p) => pjIds.length > 0 && n(p) === pjIds.length), alguns = resto.filter((p) => n(p) > 0 && n(p) < pjIds.length), nada = resto.filter((p) => n(p) === 0);
      if (grupo.length) gs.push({ nome: "Com o grupo", cor: OK, itens: grupo.map((p) => ({ p, nivel: 0 })) });
      if (alguns.length) gs.push({ nome: "Com alguns", cor: CY, itens: alguns.map((p) => ({ p, nivel: 0 })) });
      if (nada.length) gs.push({ nome: "Ninguém ainda", cor: AP, itens: nada.map((p) => ({ p, nivel: 0 })) });
    } else {
      const resto = ordenar(lista.filter((p) => !p.fixada_em));
      if (resto.length) gs.push({ nome: menu.nome, cor: CY, itens: resto.map((p) => ({ p, nivel: 0 })) });
    }
    return gs;
  }, [paginas, menu, ordem, fechados, filhos, numeros, importadas, sessoes, aba, fichas, handouts]); // eslint-disable-line react-hooks/exhaustive-deps

  const masculino = menu.id === "lugar" || menu.id === "handout" || menu.id === "npc";
  const meta = (p: PaginaResumo) => {
    const avisos = importadas?.get(p.id);
    if (avisos !== undefined) return avisos ? `Importada · ${avisos} ${avisos === 1 ? "aviso" : "avisos"}` : "Importada";
    if (p.tipo === "sessao") {
      const info = sessoes[p.id];
      const dia = info?.aoVivo ? `Hoje · ${new Date(info.inicio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}` : diaMes(p.acontecida_em ?? p.criado_em);
      if (p.nao_conta) return `${dia} · não conta`;
      return info ? `${dia} · ${info.presentes} ${info.presentes === 1 ? "presente" : "presentes"}` : dia;
    }
    if (p.tipo === "npc") {
      const f = p.character_id ? fichas[p.character_id] : null;
      if (f?.pj) return ["PJ", f.jogador, f.classe].filter(Boolean).join(" · ");
      if (f) return `PN · ${f.classe ?? (p.publica ? "Pública" : "Privada")}`;
      return p.character_id ? "PN · Privada" : "PN · sem ficha";
    }
    if (p.tipo === "handout") {
      const q = quemTem(p);
      const quem = q.length === 0 ? "Ninguém ainda" : pjIds.length > 0 && q.length === pjIds.length ? "Grupo inteiro" : q.map((x) => fichas[x]?.nome).filter(Boolean).join(", ");
      return `${nomeDaPele(handouts[p.id]?.pele ?? "papel")} · ${quem}`;
    }
    const n = filhos.get(p.id)?.length ?? 0;
    if (n) return `${n} dentro`;
    return `${masculino ? "Editado" : "Editada"} ${quando(p.atualizado_em)}`;
  };
  const cor = (p: PaginaResumo) => {
    if (p.fixada_em) return AM;
    if (p.tipo === "sessao") return p.nao_conta ? AP : sessoes[p.id]?.aoVivo ? AM : CY;
    if (p.tipo === "npc") return !p.character_id ? AP : ehPj(p) ? CY : AM;
    if (p.tipo === "handout") { const q = quemTem(p).length; return q === 0 ? AP : pjIds.length > 0 && q === pjIds.length ? OK : CY; }
    return p.publica ? OK : CY;
  };

  /** Não deixa soltar uma página dentro dela mesma ou de uma das suas. */
  const descendeDe = (id: string, ancestral: string): boolean => {
    let cur = paginas.find((p) => p.id === id)?.parent_id ?? null;
    while (cur) { if (cur === ancestral) return true; cur = paginas.find((p) => p.id === cur)?.parent_id ?? null; }
    return false;
  };
  const podeSoltar = (alvoId: string) => !!arrastando && arrastando !== alvoId && !descendeDe(alvoId, arrastando);
  const fimArrasto = () => { setArrastando(null); setAlvo(null); };

  const linha = ({ p, nivel }: Grupo["itens"][number], chave: string) => {
    const temFilhos = menu.arvore && (filhos.get(p.id)?.length ?? 0) > 0;
    const aberta = !fechados.has(p.id);
    const arrastavel = menu.arvore;
    return (
      <div key={chave} className="og-linha" style={{ paddingLeft: nivel * 16 }}>
        {menu.arvore && (temFilhos
          ? <button type="button" className="og-seta" aria-expanded={aberta} aria-label={aberta ? "Fechar" : "Abrir"}
              onClick={() => setFechados((s) => { const n = new Set(s); if (aberta) n.add(p.id); else n.delete(p.id); return n; })}>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          : <span className="og-seta-vazia" />)}
        <button type="button" className="og-row" aria-current={p.id === selId} data-testid="organizador-item"
          data-alvo={alvo === p.id || undefined}
          draggable={arrastavel || menu.id === "handout"}
          onDragStart={arrastavel ? (e: DragEvent) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); setArrastando(p.id); }
            // Handout vai da lista até a cena e vira pino (PRD 6.4).
            : menu.id === "handout" ? (e: DragEvent) => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData(MIME_HANDOUT, p.id); requestAnimationFrame(() => { document.documentElement.dataset.arrastandoHandout = ""; }); } : undefined}
          onDragEnd={() => { fimArrasto(); delete document.documentElement.dataset.arrastandoHandout; }}
          onDragOver={arrastavel ? (e: DragEvent) => { if (podeSoltar(p.id)) { e.preventDefault(); setAlvo(p.id); } } : undefined}
          onDragLeave={() => setAlvo((a) => (a === p.id ? null : a))}
          onDrop={arrastavel ? (e: DragEvent) => { e.preventDefault(); const id = arrastando; fimArrasto(); if (id && id !== p.id && p.parent_id !== id) onMover(id, p.id); } : undefined}
          onClick={() => onSelecionar(p.id)}
          onContextMenu={onContexto ? (e) => { e.preventDefault(); onContexto(e, p); } : undefined}>
          <b style={{ background: cor(p) }} />
          <span>
            <span className="og-row-nome">{tituloDe(p, numeros)}</span>
            <span className="og-row-meta">{meta(p)}</span>
          </span>
          {p.fixada_em && <Pin size={14} aria-label="Fixada" />}
        </button>
      </div>
    );
  };

  const vazio = paginas.length === 0;
  const buscando = achados !== null;

  return (
    <section className="og-lista" aria-label={menu.nome}>
      <div className="og-lista-cab">
        <div>
          <h3>{menu.nome}</h3>
          {menu.id !== "sessao" && (
            <button type="button" className="og-quad" aria-label={ordem === "az" ? "Ordem: A–Z. Trocar para editada por último" : "Ordem: editada por último. Trocar para A–Z"}
              data-on={ordem === "az" || undefined} data-testid="organizador-ordem"
              onClick={() => onOrdem(ordem === "az" ? "recentes" : "az")}>
              <ArrowUpDown size={17} strokeWidth={1.8} aria-hidden="true" />
              <span className="og-dica" aria-hidden="true">{ordem === "az" ? "Ordem: A–Z" : "Ordem: editadas por último"}</span>
            </button>
          )}
          {menu.criar && (
            <button type="button" className="og-quad" data-acento aria-label={menu.novo} onClick={onCriar} data-testid="organizador-novo">
              <Plus size={17} strokeWidth={2} aria-hidden="true" />
              <span className="og-dica" aria-hidden="true">{menu.novo}</span>
            </button>
          )}
        </div>
        {menu.id === "npc" && (
          <div className="og-abas" role="group" aria-label="Filtrar">
            {([["todos", "Todos", paginas.length], ["pj", "PJs", paginas.filter(ehPj).length], ["pn", "PNs", paginas.filter((p) => !ehPj(p)).length]] as const).map(([id, nome, n]) => (
              <button key={id} type="button" aria-pressed={aba === id} onClick={() => setAba(id)} data-testid={`organizador-aba-${id}`}>
                <span>{nome}</span><span>{n}</span>
              </button>
            ))}
          </div>
        )}
        <label className="og-busca-menu">
          <Search size={14} strokeWidth={2} aria-hidden="true" />
          <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder={`Buscar em ${menu.nome}`} aria-label={`Buscar em ${menu.nome}`}
            onKeyDown={(e) => { if (e.key === "Escape" && termo) { e.stopPropagation(); setTermo(""); } }} />
        </label>
      </div>
      <div className="og-itens og-rol">
        {buscando ? (
          achados!.length ? (
            <>
              <div className="og-grupo"><b style={{ background: CY }} /><span>Encontradas</span><i /></div>
              {achados!.map((p) => linha({ p, nivel: 0 }, `b-${p.id}`))}
            </>
          ) : (
            <div className="og-vz">
              <div className="og-vz-t">Nada em {menu.nome}</div>
              <p className="og-vz-x">Nenhum título ou texto de {menu.nome} tem “{termo.trim()}”.</p>
              <div className="og-vz-a"><button type="button" className="og-sec" onClick={() => onBuscarEmTudo(termo.trim())}>Procurar nos cinco menus</button></div>
            </div>
          )
        ) : (
          <>
            {menu.id === "anotacao" && (
              <button type="button" className="og-preparo" onClick={onPreparar} data-testid="organizador-preparar">
                <CalendarPlus size={18} strokeWidth={1.8} aria-hidden="true" />
                <span><span>Preparar próxima sessão</span><span>{rotuloPreparo}</span></span>
                <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            {vazio ? (
              <div className="og-vz" data-testid="organizador-vazio">
                <div className="og-vz-t">{menu.vazioT}</div>
                <p className="og-vz-x">{menu.vazioX}</p>
                <div className="og-vz-a">
                  {menu.id === "anotacao"
                    ? <button type="button" className="og-sec" onClick={onCriar}>+ {menu.novo}</button>
                    : menu.id === "sessao"
                      ? <button type="button" className="og-sec" onClick={onCriar}>{menu.novo}</button>
                      : <button type="button" className="og-pri" onClick={onCriar}>+ {menu.novo}</button>}
                  {onImportar && <button type="button" className="og-sec" onClick={onImportar} data-testid="organizador-importar-vazio">Importar .md</button>}
                </div>
              </div>
            ) : grupos.map((g) => (
              <div key={g.nome}>
                <div className="og-grupo"><b style={{ background: g.cor }} /><span>{g.nome}</span><i /></div>
                {g.itens.map((it) => linha(it, `${g.nome}-${it.p.id}`))}
              </div>
            ))}
            {arrastando && paginas.find((p) => p.id === arrastando)?.parent_id && (
              <div className="og-raiz-alvo"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const id = arrastando; fimArrasto(); if (id) onMover(id, null); }}>
                Soltar aqui para tirar de dentro
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export type { MenuOrganizador };
