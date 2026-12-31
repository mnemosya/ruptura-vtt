"use client";

/**
 * Coluna da página (pranchetas E2-A, E3-1, E3-4, E4-3, E7-3, E7-4).
 *
 * Topo: caminho, estado do salvamento, o selo de quem vê (abre o
 * popover E3-4) e o menu ⋯. Corpo: título e o editor de blocos.
 *
 * Salva sozinho. Cada mudança também fica neste aparelho
 * (`localStorage`) até o servidor confirmar: sem conexão, a página
 * continua editável, marca os blocos que faltam subir e envia quando a
 * conexão volta. Se outra aba salvou antes, mostra a faixa de conflito
 * e não grava por cima.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import {
  AlertTriangle, ChevronRight, Copy, FileText, MapPin, CornerDownRight, Eye, Lock, MoreHorizontal, Pin, PinOff, Plus, Trash2, Check,
  FileDown, FileUp, FolderDown, Hash, Unlink,
} from "lucide-react";
import { BootPanel } from "@/components/layout/boundaries/BootPanel";
import {
  definirVisibilidade, lerPagina, salvarPagina, type Blocos, type InfoSessao, type Pagina, type PaginaResumo,
} from "@/lib/campaign/narrativeActions";
import { lerJogadoresConvitesAction } from "@/features/vtt/painel/acoes/administracaoPainel";
import { menuDe, quando, tituloDe } from "./menus";
import { CabecalhoSessao } from "./CabecalhoSessao";
import { CabecalhoPersonagem } from "./CabecalhoPersonagem";
import type { Ficha } from "@/lib/campaign/fichasDoOrganizador";
import { MencionadaEm } from "./MencionadaEm";
import { HandoutsDaSessao } from "./handout/HandoutsDaSessao";
import { EditorBlocos, docDeTexto, type EditorBlocosApi } from "./editor/EditorBlocos";

interface Pessoa { userId: string; nome: string; role: string }

type Salvo = "salvo" | "salvando" | "pendente" | "offline" | "erro";

interface Rascunho { versao: number; titulo: string; blocos: JSONContent; corpo: string; em: number }
type Campos = { titulo?: string; corpo?: string; blocos?: Blocos; retrato?: string | null };

const chaveRascunho = (campaignId: string, id: string) => `og-rascunho:${campaignId}:${id}`;
function lerRascunho(chave: string): Rascunho | null {
  try { const r = localStorage.getItem(chave); return r ? (JSON.parse(r) as Rascunho) : null; } catch { return null; }
}

export function PaginaOrganizador({
  campaignId, id, paginas, numeros, onAbrir, onMudou, onCriarDentro, onDuplicar, onFixar, onMoverPara, onExcluir, onErro, onImportar, onExportar, onExportarMenu, onVoltar,
  sessao, fichas, preparo, onAbrirFicha, onAssociar, onDesassociar, onNaoConta, pedido, onPedidoLido,
}: {
  campaignId: string;
  id: string;
  /** Todas as páginas fora da lixeira (para caminho e "aqui dentro"). */
  paginas: PaginaResumo[];
  numeros: Map<string, number>;
  onAbrir: (id: string) => void;
  /** Avisa a janela do que mudou nesta página (título, visibilidade…). */
  onMudou: (id: string, campos: Partial<PaginaResumo>) => void;
  onCriarDentro: (parentId: string) => void;
  onDuplicar: (id: string) => void;
  onFixar: (id: string, fixar: boolean) => void;
  onMoverPara: (id: string, parentId: string | null) => void;
  onExcluir: (id: string) => void;
  /** Ausente nos menus que não importam Markdown (Sessões). */
  onImportar?: () => void;
  onExportar: (id: string) => void;
  onExportarMenu: () => void;
  /** Veio por uma menção: volta para a página de onde se clicou. */
  onVoltar?: () => void;
  /** Sessão online por trás desta página (Sessões). */
  sessao: InfoSessao | null;
  /** Fichas da campanha, para o cabeçalho de PN/PJs. */
  fichas: Record<string, Ficha>;
  /** Anotação de preparo desta sessão, se houver. */
  preparo: { id: string; nome: string } | null;
  onAbrirFicha: (characterId: string) => void;
  onAssociar: (id: string, characterId: string) => Promise<boolean>;
  onDesassociar: (id: string) => Promise<boolean>;
  onNaoConta: (id: string, valor: boolean) => Promise<boolean>;
  /** Pedido do botão direito na lista: abrir já num menu desta página. */
  pedido?: "mover" | null;
  onPedidoLido?: () => void;
  onErro: (m: string) => void;
}) {
  const [pagina, setPagina] = useState<Pagina | null>(null);
  const [titulo, setTitulo] = useState("");
  const [inicial, setInicial] = useState<JSONContent | null>(null);
  const [salvo, setSalvo] = useState<Salvo>("salvo");
  const [conflito, setConflito] = useState(false);
  const [aberto, setAberto] = useState<"vis" | "mais" | "mover" | null>(null);
  useEffect(() => {
    if (!pedido || !pagina) return;
    setAberto(pedido); onPedidoLido?.();
  }, [pedido, pagina]); // eslint-disable-line react-hooks/exhaustive-deps
  const [elenco, setElenco] = useState<Pessoa[] | null>(null);
  const versao = useRef(1);
  const sujo = useRef<Campos>({});
  const atual = useRef<{ titulo: string; blocos: JSONContent | null; corpo: string }>({ titulo: "", blocos: null, corpo: "" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gravando = useRef(false);
  const conflitoRef = useRef(false);
  const tituloRef = useRef<HTMLTextAreaElement>(null);
  const editorApi = useRef<EditorBlocosApi>(null);
  const ovlRef = useRef<HTMLDivElement>(null);
  const chave = chaveRascunho(campaignId, id);
  conflitoRef.current = conflito;

  function guardarRascunho() {
    try {
      const { titulo: t, blocos, corpo } = atual.current;
      localStorage.setItem(chave, JSON.stringify({ versao: versao.current, titulo: t, blocos: blocos ?? { type: "doc" }, corpo, em: Date.now() } satisfies Rascunho));
    } catch { /* aparelho sem espaço: segue só com o servidor */ }
  }

  // Carrega a página. Rascunho deste aparelho na mesma versão volta e sobe;
  // rascunho de uma versão mais velha é conflito (outra aba salvou depois).
  useEffect(() => {
    let vivo = true;
    setPagina(null); setInicial(null); setConflito(false); setAberto(null); setSalvo("salvo");
    sujo.current = {};
    lerPagina(campaignId, id).then((r) => {
      if (!vivo) return;
      if (!r.ok) { onErro(r.error); return; }
      const servidor = (r.data.blocos as JSONContent | null) ?? docDeTexto(r.data.corpo);
      versao.current = r.data.versao;
      const rasc = lerRascunho(chave);
      if (rasc && rasc.versao <= r.data.versao) {
        atual.current = { titulo: rasc.titulo, blocos: rasc.blocos, corpo: rasc.corpo };
        setPagina(r.data); setTitulo(rasc.titulo); setInicial(rasc.blocos);
        if (rasc.versao < r.data.versao) { setConflito(true); setSalvo("erro"); return; }
        sujo.current = { titulo: rasc.titulo, blocos: rasc.blocos as Blocos, corpo: rasc.corpo };
        setSalvo("pendente");
        timer.current = setTimeout(() => { void gravar(); }, 300);
        return;
      }
      if (rasc) { try { localStorage.removeItem(chave); } catch { /* */ } }
      atual.current = { titulo: r.data.titulo ?? "", blocos: servidor, corpo: r.data.corpo ?? "" };
      setPagina(r.data); setTitulo(r.data.titulo ?? ""); setInicial(servidor);
    });
    return () => { vivo = false; void gravar(); };
  }, [campaignId, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A conexão volta: envia o que ficou guardado.
  useEffect(() => {
    const volta = () => { if (Object.keys(sujo.current).length) void gravar(); };
    const cai = () => { if (Object.keys(sujo.current).length) setSalvo("offline"); };
    window.addEventListener("online", volta);
    window.addEventListener("offline", cai);
    return () => { window.removeEventListener("online", volta); window.removeEventListener("offline", cai); };
  }); // usa o `gravar` desta renderização

  async function gravar() {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const campos = sujo.current;
    if (!Object.keys(campos).length || conflitoRef.current) return;
    if (gravando.current) { timer.current = setTimeout(() => { void gravar(); }, 400); return; }
    if (typeof navigator !== "undefined" && !navigator.onLine) { setSalvo("offline"); return; }
    sujo.current = {};
    gravando.current = true;
    setSalvo("salvando");
    let r: Awaited<ReturnType<typeof salvarPagina>>;
    try {
      r = await salvarPagina(campaignId, id, versao.current, campos);
    } catch {
      // Sem resposta do servidor: fica guardado aqui e tenta de novo quando a conexão voltar.
      gravando.current = false;
      sujo.current = { ...campos, ...sujo.current };
      setSalvo("offline");
      return;
    }
    gravando.current = false;
    if (r.ok) {
      versao.current = r.versao;
      const resta = Object.keys(sujo.current).length > 0;
      if (resta) guardarRascunho();
      else { try { localStorage.removeItem(chave); } catch { /* */ } editorApi.current?.marcarSalvo(); }
      setSalvo(resta ? "pendente" : "salvo");
      onMudou(id, { ...(campos.titulo !== undefined ? { titulo: campos.titulo.trim() || null } : {}), atualizado_em: r.atualizado_em });
      if (resta) timer.current = setTimeout(() => { void gravar(); }, 700);
    } else if (r.conflito) {
      sujo.current = { ...campos, ...sujo.current };
      setConflito(true); setSalvo("erro");
    } else {
      sujo.current = { ...campos, ...sujo.current };
      setSalvo("erro"); onErro(r.error);
    }
  }

  function agendar(campos: Campos) {
    sujo.current = { ...sujo.current, ...campos };
    guardarRascunho();
    if (conflitoRef.current) return; // não grava por cima enquanto a faixa estiver aberta
    setSalvo(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "pendente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void gravar(); }, 700);
  }

  const mudarTitulo = (valor: string) => {
    setTitulo(valor);
    atual.current.titulo = valor;
    agendar({ titulo: valor });
  };
  const mudarDoc = (doc: JSONContent, texto: string) => {
    atual.current.blocos = doc; atual.current.corpo = texto;
    agendar({ blocos: doc as Blocos, corpo: texto });
  };

  async function recarregar() {
    sujo.current = {};
    const r = await lerPagina(campaignId, id);
    if (!r.ok) { onErro(r.error); return; }
    try { localStorage.removeItem(chave); } catch { /* */ }
    const doc = (r.data.blocos as JSONContent | null) ?? docDeTexto(r.data.corpo);
    atual.current = { titulo: r.data.titulo ?? "", blocos: doc, corpo: r.data.corpo ?? "" };
    setPagina(r.data); setTitulo(r.data.titulo ?? "");
    editorApi.current?.trocar(doc);
    versao.current = r.data.versao; setConflito(false); setSalvo("salvo");
    onMudou(id, { titulo: r.data.titulo, atualizado_em: r.data.atualizado_em });
  }

  // O título cresce com o conteúdo.
  useLayoutEffect(() => {
    const el = tituloRef.current;
    if (!el) return;
    el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`;
  }, [titulo, pagina]);

  // Fecha popover com clique fora e Esc (sem fechar a janela).
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ovlRef.current?.contains(t) || t.closest("[data-og-abre]")) return;
      setAberto(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setAberto(null); } };
    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", esc, true); };
  }, [aberto]);

  // Quem está na campanha: jogadores para "Só quem eu escolher" e nomes dos presentes.
  useEffect(() => {
    let vivo = true;
    lerJogadoresConvitesAction(campaignId).then((r) => {
      if (!vivo) return;
      if (!r.ok || !r.dados) { setElenco([]); return; }
      setElenco(r.dados.participantes.map((p) => ({ userId: p.userId, nome: p.displayName, role: p.role })));
    });
    return () => { vivo = false; };
  }, [campaignId]);
  const jogadores = elenco?.filter((p) => p.role === "player") ?? null;

  if (!pagina) return <article className="og-pagina"><div className="og-carregando"><BootPanel label="Carregando" /></div></article>;

  const menu = menuDe(pagina.tipo);
  const resumo = paginas.find((p) => p.id === id);
  const fixada = !!resumo?.fixada_em;

  // Caminho: Menu / pais / esta.
  const pais: PaginaResumo[] = [];
  let cur = resumo?.parent_id ?? null;
  while (cur) { const p = paginas.find((x) => x.id === cur); if (!p) break; pais.unshift(p); cur = p.parent_id; }
  const nomeAtual = tituloDe({ id, tipo: pagina.tipo, titulo: titulo || null }, numeros);
  const filhos = paginas.filter((p) => p.parent_id === id)
    .sort((a, b) => tituloDe(a, numeros).localeCompare(tituloDe(b, numeros), "pt-BR"));

  // Linha acima do título: o que é, se está fixada, quando mudou. Laranja
  // fixada, verde pública, apagada nos demais (E3-1, E3-4, E4-3).
  const feminino = pagina.tipo === "sessao" || pagina.tipo === "anotacao";
  const tag = [
    pagina.tipo === "sessao"
      ? `Sessão ${numeros.get(id) ?? ""} · ${new Date(pagina.acontecida_em ?? pagina.criado_em).toLocaleDateString("pt-BR")}`
      : pagina.tipo === "npc" ? (pagina.character_id ? "PJ" : "PN")
      : pais.length ? `${menu.singular} · dentro de ${tituloDe(pais[pais.length - 1], numeros)}` : menu.singular,
    ...(fixada ? [feminino ? "Fixada" : "Fixado"] : []),
    `${feminino ? "Editada" : "Editado"} ${quando(resumo?.atualizado_em ?? pagina.atualizado_em)}`,
  ].join(" · ");
  const corTag = fixada ? "var(--og-am)" : pagina.publica ? "var(--og-ok)" : "var(--og-apagado)";

  const ficha = resumo?.character_id ? fichas[resumo.character_id] ?? null : null;
  // Com ficha, o título é o nome do personagem: muda na ficha, não aqui (PRD 5.3).
  const tituloTravado = pagina.tipo === "npc" && !!ficha;
  const campoTitulo = (
    <textarea ref={tituloRef} className="og-titulo" rows={1} value={titulo} aria-label="Título" readOnly={tituloTravado}
      placeholder={pagina.tipo === "sessao" ? `Sessão ${numeros.get(id) ?? ""}` : "Sem título"}
      onChange={(e) => mudarTitulo(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter" || (e.key === "ArrowDown" && e.currentTarget.selectionStart === e.currentTarget.value.length)) {
          e.preventDefault(); editorApi.current?.focar();
        }
      }}
      onBlur={() => void gravar()} data-testid="organizador-titulo" />
  );

  const escolhidos = pagina.escolhidos;
  const nomeDe = (uid: string) => jogadores?.find((j) => j.userId === uid)?.nome ?? "…";
  const quemVe = !pagina.publica ? "só você"
    : escolhidos.length ? `você, ${escolhidos.map(nomeDe).join(", ")}` : "você e toda a mesa";
  const rotuloVis = !pagina.publica ? "Privada" : escolhidos.length ? `Pública · ${escolhidos.length}` : "Pública · todos";

  async function aplicarVis(publica: boolean, lista: string[]) {
    const antes = pagina!;
    setPagina({ ...antes, publica, escolhidos: publica ? lista : [] });
    onMudou(id, { publica });
    const r = await definirVisibilidade(campaignId, id, publica, publica && lista.length ? lista : null);
    if (!r.ok) { setPagina(antes); onMudou(id, { publica: antes.publica }); onErro(r.error); }
  }

  const textoSalvo = salvo === "salvo" ? "Salvo"
    : salvo === "salvando" || salvo === "pendente" ? "Salvando…"
    : salvo === "offline" ? "Sem conexão · guardando neste aparelho" : "Não salvo";

  // Destinos de "Mover para dentro de…": mesmo menu, não ela nem as de dentro dela.
  const descendentes = new Set<string>();
  const marcar = (pid: string) => paginas.filter((p) => p.parent_id === pid).forEach((p) => { descendentes.add(p.id); marcar(p.id); });
  marcar(id);
  const destinos = paginas.filter((p) => p.tipo === pagina.tipo && p.id !== id && !descendentes.has(p.id))
    .sort((a, b) => tituloDe(a, numeros).localeCompare(tituloDe(b, numeros), "pt-BR"));

  return (
    <article className="og-pagina" data-testid="organizador-pagina">
      <div className="og-topo">
        {onVoltar && (
          <button type="button" className="og-voltar" onClick={onVoltar} data-testid="organizador-voltar">
            <ChevronRight size={13} style={{ transform: "rotate(180deg)" }} aria-hidden="true" />Voltar
          </button>
        )}
        <span className="og-tag og-caminho">
          {menu.nome}{pais.map((p) => <span key={p.id}> / {tituloDe(p, numeros)}</span>)} / <b>{nomeAtual}</b>
        </span>
        <i />
        <span className="og-tag og-salvo" data-tom={salvo === "erro" || salvo === "offline" ? "am" : undefined} data-testid="organizador-salvo">
          {salvo === "offline" && <i className="og-salvo-dot" aria-hidden="true" />}{textoSalvo}
        </span>
        <button type="button" className="og-vis" data-publica={pagina.publica || undefined} data-og-abre
          aria-expanded={aberto === "vis"} onClick={() => setAberto((a) => (a === "vis" ? null : "vis"))} data-testid="organizador-visibilidade">
          {rotuloVis}
        </button>
        <button type="button" className="og-quad og-p" aria-label="Mais ações" data-og-abre aria-expanded={aberto === "mais" || aberto === "mover"}
          onClick={() => setAberto((a) => (a ? null : "mais"))}>
          <MoreHorizontal size={16} aria-hidden="true" />
        <span className="og-dica" aria-hidden="true">Mais ações</span></button>
      </div>

      {conflito && (
        <div className="og-faixa" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>
            <div>Esta página mudou em outra aba</div>
            <div>O que você escreveu aqui não foi salvo. Copie antes de recarregar.</div>
          </div>
          <button type="button" className="botao botao--neutro botao--m" onClick={() => {
            void navigator.clipboard?.writeText(`${atual.current.titulo}\n\n${atual.current.corpo}`);
          }}>Copiar o que escrevi</button>
          <button type="button" className="botao botao--laranja botao--tonal botao--m" onClick={() => void recarregar()}>Recarregar</button>
        </div>
      )}

      {aberto === "vis" && (
        <div ref={ovlRef} className="og-ovl" role="dialog" aria-label="Quem vê esta página" style={{ right: 64, top: 52, width: 340, padding: 8 }}>
          <div className="og-tag">Quem vê esta página</div>
          <button type="button" className="og-mi" data-on={!pagina.publica || undefined} onClick={() => aplicarVis(false, [])}>
            <span className="og-ico"><Lock size={15} aria-hidden="true" /></span>
            <span className="og-mi-dois"><span>Privada</span><span>Só você.</span></span>
          </button>
          <button type="button" className="og-mi" data-on={pagina.publica || undefined} onClick={() => aplicarVis(true, escolhidos)}>
            <span className="og-ico" style={{ color: "var(--og-ok)" }}><Eye size={15} aria-hidden="true" /></span>
            <span className="og-mi-dois"><span>Pública</span><span>Os jogadores podem ler.</span></span>
          </button>
          {pagina.publica && (
            <div className="og-alcance">
              <div>
                <button type="button" className="og-alc" data-on={!escolhidos.length || undefined} onClick={() => aplicarVis(true, [])}>Toda a mesa</button>
                <button type="button" className="og-alc" data-on={escolhidos.length > 0 || undefined}
                  disabled={!jogadores?.length}
                  onClick={() => { if (!escolhidos.length && jogadores?.length) aplicarVis(true, [jogadores[0].userId]); }}>Só quem eu escolher</button>
              </div>
              {escolhidos.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  {(jogadores ?? []).map((j) => {
                    const on = escolhidos.includes(j.userId);
                    return (
                      <button key={j.userId} type="button" className="og-mi" role="checkbox" aria-checked={on} style={{ padding: "7px 8px" }}
                        onClick={() => {
                          const lista = on ? escolhidos.filter((u) => u !== j.userId) : [...escolhidos, j.userId];
                          // Desmarcar o último volta para a mesa toda: lista vazia não pode virar "ninguém".
                          void aplicarVis(true, lista);
                        }}>
                        <span className="og-cx" data-ok={on || undefined}>{on && <Check size={12} strokeWidth={3} color="#06121c" aria-hidden="true" />}</span>
                        <span style={{ flex: 1, fontSize: 13.5 }}>{j.nome}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <div className="og-quem">Quem vê: <b>{quemVe}</b></div>
        </div>
      )}

      {aberto === "mais" && (
        <div ref={ovlRef} className="og-ovl" role="menu" aria-label="Mais ações" style={{ right: 24, top: 52, width: 250, padding: 6 }}>
          <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onDuplicar(id); }}>
            <Copy size={16} aria-hidden="true" /><span className="og-mi-t">Duplicar</span>
          </button>
          <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onFixar(id, !fixada); }}>
            {fixada ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
            <span className="og-mi-t">{fixada ? "Desafixar" : "Fixar no topo"}</span>
          </button>
          {menu.arvore && (
            <button type="button" role="menuitem" className="og-mi" onClick={() => setAberto("mover")}>
              <CornerDownRight size={16} aria-hidden="true" /><span className="og-mi-t">Mover para dentro de…</span>
            </button>
          )}
          {pagina.tipo === "sessao" && (
            <button type="button" role="menuitem" className="og-mi" data-testid="organizador-nao-conta"
              onClick={() => { setAberto(null); void onNaoConta(id, !resumo?.nao_conta); }}>
              <Hash size={16} aria-hidden="true" /><span className="og-mi-t">{resumo?.nao_conta ? "Voltar a contar" : "Não conta (sessão zero, teste)"}</span>
            </button>
          )}
          {pagina.tipo === "npc" && resumo?.character_id && (
            <button type="button" role="menuitem" className="og-mi" data-testid="organizador-desassociar"
              onClick={() => { setAberto(null); void onDesassociar(id).then((ok) => { if (ok) void recarregar(); }); }}>
              <Unlink size={16} aria-hidden="true" /><span className="og-mi-t">Desassociar ficha</span>
            </button>
          )}
          <div className="og-mi-sep" />
          {onImportar && (
            <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onImportar(); }} data-testid="organizador-importar">
              <FileUp size={16} aria-hidden="true" /><span className="og-mi-t">Importar Markdown</span>
            </button>
          )}
          <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onExportar(id); }} data-testid="organizador-exportar">
            <FileDown size={16} aria-hidden="true" /><span className="og-mi-t">Exportar Markdown</span>
          </button>
          <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onExportarMenu(); }} data-testid="organizador-exportar-menu">
            <FolderDown size={16} aria-hidden="true" /><span className="og-mi-t">Exportar o menu (.zip)</span>
          </button>
          <div className="og-mi-sep" />
          <button type="button" role="menuitem" className="og-mi" data-perigo onClick={() => { setAberto(null); onExcluir(id); }} data-testid="organizador-excluir">
            <Trash2 size={16} aria-hidden="true" /><span className="og-mi-t">Mandar para a lixeira</span>
          </button>
        </div>
      )}

      {aberto === "mover" && (
        <div ref={ovlRef} className="og-ovl og-rol" role="menu" aria-label="Mover para dentro de" style={{ right: 24, top: 52, width: 280, maxHeight: 380, padding: 6 }}>
          <div className="og-tag">Mover para dentro de</div>
          {resumo?.parent_id && (
            <button type="button" role="menuitem" className="og-mi" onClick={() => { setAberto(null); onMoverPara(id, null); }}>
              <span className="og-mi-t">Nenhuma (tirar de dentro)</span>
            </button>
          )}
          {destinos.map((p) => (
            <button key={p.id} type="button" role="menuitem" className="og-mi" data-on={p.id === resumo?.parent_id || undefined}
              onClick={() => { setAberto(null); if (p.id !== resumo?.parent_id) onMoverPara(id, p.id); }}>
              <span className="og-mi-t">{tituloDe(p, numeros)}</span>
            </button>
          ))}
          {!destinos.length && <div className="og-quem" style={{ border: 0, marginTop: 0 }}>Nenhuma outra página em {menu.nome}.</div>}
        </div>
      )}

      <div className="og-doc og-rol">
        <div className="og-pg" data-offline={salvo === "offline" || undefined}>
          {pagina.tipo === "sessao" ? (
            <CabecalhoSessao campaignId={campaignId} sessionId={pagina.online_session_id} numero={numeros.get(id) ?? null}
              naoConta={!!resumo?.nao_conta} info={sessao} titulo={campoTitulo} preparo={preparo} onAbrirPreparo={onAbrir} onErro={onErro} />
          ) : pagina.tipo === "npc" ? (
            <CabecalhoPersonagem ficha={ficha} temFicha={!!resumo?.character_id} fichaExcluida={!!resumo?.ficha_excluida} titulo={campoTitulo}
              livres={Object.values(fichas).map((f) => ({ ...f, comPagina: paginas.some((p) => p.character_id === f.id && p.id !== id) }))}
              onAbrirFicha={onAbrirFicha}
              campaignId={campaignId} retrato={pagina.retrato_image_id ?? null} onErro={onErro}
              onRetrato={(a) => { setPagina((pg) => (pg ? { ...pg, retrato_image_id: a } : pg)); sujo.current = { ...sujo.current, retrato: a }; void gravar(); }}
              onAssociar={(cid) => void onAssociar(id, cid).then((ok) => { if (ok) void recarregar(); })} />
          ) : (
            <>
              <div className="og-tag" style={{ color: corTag }}>{tag}</div>
              {campoTitulo}
            </>
          )}
          {inicial && (
            <EditorBlocos ref={editorApi} campaignId={campaignId} conteudo={inicial} onMudou={mudarDoc} onErro={onErro}
              onSubir={() => { const el = tituloRef.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }} />
          )}

          {menu.arvore && (
            <>
              <div className="og-dentro-cab">
                <span>{menu.dentro}</span>
                <span className="og-tag">{filhos.length}</span>
                <i />
                <span className="og-tag">automático</span>
              </div>
              {filhos.length > 0 && (
                <div className="og-dentro">
                  {filhos.map((f) => (
                    <button key={f.id} type="button" className="og-card" onClick={() => onAbrir(f.id)}>
                      {menu.id === "lugar" ? <MapPin size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
                      <span>{tituloDe(f, numeros)}</span>
                      <span className="og-tag">{menu.id === "lugar" ? "editado" : "editada"} {quando(f.atualizado_em)}</span>
                      <ChevronRight size={16} color="var(--og-faint)" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              {pais.length < 2 && (
                <button type="button" className="og-novo-dentro" onClick={() => onCriarDentro(id)}>
                  <Plus size={16} aria-hidden="true" />{menu.novoDentro}
                </button>
              )}
            </>
          )}
          {pagina.tipo === "sessao" && pagina.online_session_id && (
            <HandoutsDaSessao campaignId={campaignId} sessionId={pagina.online_session_id} paginas={paginas} fichas={fichas} onAbrir={onAbrir} />
          )}
          <MencionadaEm key={id} campaignId={campaignId} id={id} numeros={numeros} onAbrir={onAbrir} />
        </div>
      </div>
    </article>
  );
}
