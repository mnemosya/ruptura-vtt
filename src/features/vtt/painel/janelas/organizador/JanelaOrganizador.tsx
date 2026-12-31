"use client";

/**
 * ORGANIZADOR DA CAMPANHA — só o narrador. Porte da prancheta E2-A
 * (três colunas: trilha dos cinco menus, lista, página), com a busca em
 * tudo (E7-2), a lixeira (E4-4) e as listas vazias (E7-1).
 *
 * Não é a janela "Conteúdo da campanha" (editor técnico de regras).
 * Quem vê o quê é decidido por página, no selo do topo (E3-4); a
 * leitura dos jogadores é filtrada no banco (`narrativa_pode_ver`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar, CheckCircle2, FileText, MapPin, NotebookPen, Search, Trash2, Users, X, AlertTriangle,
  Copy, CornerDownRight, FileDown, FileUp, FileUser, FolderDown, Hash, MonitorPlay, PanelRightOpen, Pin, PinOff, Plus, Send, Unlink,
} from "lucide-react";
import { BootPanel } from "@/components/layout/boundaries/BootPanel";
import { MenuContexto, type ItemContexto, type MenuContextoEstado } from "./MenuContexto";
import { useCamada } from "@/hooks/camadas";
import {
  buscarPaginas, criarPagina, definirOrdem, duplicarPagina, excluirPagina, fixarPagina, lerPagina, listarLixeira, listarPaginas, moverPagina,
  previaPagina, lerFichas, associarFicha, desassociarFicha, definirNaoConta, registrarSessao, type InfoSessao,
  prepararProximaSessao,
  type MenuOrganizador, type OrdemLista, type PaginaResumo, type DocHandout,
} from "@/lib/campaign/narrativeActions";
import { MENUS, menuDe, numerarSessoes, tituloDe } from "./menus";
import { ListaOrganizador } from "./ListaOrganizador";
import { PaginaOrganizador } from "./PaginaOrganizador";
import { LixeiraOrganizador } from "./LixeiraOrganizador";
import { RelatorioImportacao, type Relatorio } from "./RelatorioImportacao";
import { RegistrarSessao } from "./RegistrarSessao";
import { PaginaHandout } from "./handout/PaginaHandout";
import { NovoHandout } from "./handout/NovoHandout";
import { docInicial } from "./handout/partes";
import type { Ficha } from "@/lib/campaign/fichasDoOrganizador";
import { exportarMarkdown, importarMarkdown, nomeDeArquivo, type AlvoWiki } from "./markdown";
import { ContextoMencoes, NOME_TIPO, normalizar, type AlvoMencao, type ContextoMencoesValor } from "./editor/mencoes";
import { listarCenasAction, listarPastasAction } from "@/features/vtt/acoes/sceneActions";
import { enderecosImagensAction } from "@/lib/vtt/imageActions";
import { EVENTO_ABRIR_ORGANIZADOR, porNoMapa, tirarPedidoOrganizador } from "@/features/vtt/handouts/mime";
import "./organizador.css";

const ICONES: Record<MenuOrganizador, typeof Calendar> = {
  sessao: Calendar, npc: Users, handout: FileText, lugar: MapPin, anotacao: NotebookPen,
};
const SAIDA_MS = 160;

interface Dados { paginas: PaginaResumo[]; ordem: Partial<Record<MenuOrganizador, OrdemLista>>; campanha: string; sessoes: Record<string, InfoSessao>; handouts: Record<string, { pele: string; quem: string[] }> }

export function JanelaOrganizador({ campaignId, onFechar: fecharDeVez, onAbrirCena, onAbrirFicha }: {
  campaignId: string;
  onFechar: () => void;
  /** "Abrir ficha" no cabeçalho de PN/PJ (PRD 5.3). */
  onAbrirFicha?: (characterId: string) => void;
  /** Clicar numa menção de cena abre a cena no mapa só para o narrador (PRD 4.9). */
  onAbrirCena?: (sceneId: string) => void;
}) {
  const [montado, setMontado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const janela = useRef<HTMLDivElement>(null);

  const [dados, setDados] = useState<Dados | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuOrganizador>("sessao");
  const [sel, setSel] = useState<Partial<Record<MenuOrganizador, string>>>({});
  const [lixeira, setLixeira] = useState(false);
  const [toast, setToast] = useState<{ m: string; erro?: boolean; n: number } | null>(null);

  const [termo, setTermo] = useState("");
  const [achados, setAchados] = useState<PaginaResumo[] | null>(null);
  const [dropAberto, setDropAberto] = useState(false);
  const buscaRef = useRef<HTMLInputElement>(null);
  const buscaCaixa = useRef<HTMLDivElement>(null);

  const arquivoRef = useRef<HTMLInputElement>(null);
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [verRelatorio, setVerRelatorio] = useState(false);
  const [importadas, setImportadas] = useState<{ menu: MenuOrganizador; avisos: Map<string, number> } | null>(null);

  // Menções: cenas do mapa, nomes de quem está na lixeira, páginas recentes e o Voltar.
  const [cenas, setCenas] = useState<AlvoMencao[]>([]);
  const [apagados, setApagados] = useState<Map<string, string>>(new Map());
  const [recentes, setRecentes] = useState<string[]>([]);
  const [voltar, setVoltar] = useState<string | null>(null);
  const previas = useRef(new Map<string, string>());
  const [fichas, setFichas] = useState<Record<string, Ficha>>({});
  const [registrando, setRegistrando] = useState(false);
  const [novoHandout, setNovoHandout] = useState(false);

  const onFechar = useCallback(() => {
    if (saida.current) return;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSaindo(true);
    saida.current = setTimeout(fecharDeVez, reduz ? 1 : SAIDA_MS);
  }, [fecharDeVez]);
  useEffect(() => () => { if (saida.current) clearTimeout(saida.current); }, []);
  useEffect(() => { setMontado(true); }, []);
  // "Abrir no Organizador" do pino no mapa e da aba Arquivo: vai direto à página.
  useEffect(() => {
    const ir = () => { const a = tirarPedidoOrganizador(); if (a) { setMenu(a.menu); setSel((s) => ({ ...s, [a.menu]: a.id })); if (a.acao) setPedido({ id: a.id, acao: a.acao }); } };
    ir();
    window.addEventListener(EVENTO_ABRIR_ORGANIZADOR, ir);
    return () => window.removeEventListener(EVENTO_ABRIR_ORGANIZADOR, ir);
  }, []);
  useCamada({ aberta: montado, fechar: onFechar, raiz: janela, modal: true });

  const avisar = useCallback((m: string, erro?: boolean) => setToast({ m, erro, n: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  const carregar = useCallback(async () => {
    const r = await listarPaginas(campaignId);
    if (!r.ok) { setErroCarga(r.error); return null; }
    setErroCarga(null); setDados(r.data);
    return r.data;
  }, [campaignId]);
  useEffect(() => { void carregar(); }, [carregar]);

  // Cabeçalho de PN/PJ ao vivo (PRD 5.3): relê ao voltar para a janela e a cada 20 s.
  const carregarFichas = useCallback(async () => {
    const r = await lerFichas(campaignId);
    if (r.ok) setFichas(r.data);
  }, [campaignId]);
  useEffect(() => {
    void carregarFichas();
    const t = setInterval(() => { if (document.visibilityState === "visible") void carregarFichas(); }, 20000);
    const foco = () => void carregarFichas();
    window.addEventListener("focus", foco);
    return () => { clearInterval(t); window.removeEventListener("focus", foco); };
  }, [carregarFichas]);

  const carregarApagados = useCallback(async () => {
    const r = await listarLixeira(campaignId);
    if (r.ok) setApagados(new Map(r.data.map((p) => [p.id, p.titulo?.trim() || "Sem título"])));
  }, [campaignId]);
  useEffect(() => { void carregarApagados(); }, [carregarApagados]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [c, f] = await Promise.all([listarCenasAction(campaignId, true), listarPastasAction(campaignId)]);
      if (!vivo || !c.ok || !c.dados) return;
      const pastas = new Map((f.ok && f.dados ? f.dados.pastas : []).map((x) => [x.id, x.nome]));
      const lista: AlvoMencao[] = c.dados.cenas.map((x) => ({
        alvo: "cena", id: x.id, nome: x.nome, tipo: "cena",
        meta: x.pastaId && pastas.get(x.pastaId) ? `Cena · pasta ${pastas.get(x.pastaId)}` : "Cena",
        dentro: x.pastaId ? pastas.get(x.pastaId) ?? null : null,
        arquivada: !!x.arquivadaEm, apresentada: x.apresentada, miniatura: null,
      }));
      setCenas(lista);
      const ids = c.dados.cenas.map((x) => x.miniaturaImageId).filter((x): x is string => !!x);
      if (!ids.length) return;
      const u = await enderecosImagensAction(campaignId, ids);
      if (!vivo || !u.ok || !u.dados) return;
      const urls = u.dados;
      const porCena = new Map(c.dados.cenas.map((x) => [x.id, x.miniaturaImageId ? urls[x.miniaturaImageId] ?? null : null]));
      setCenas((l) => l.map((x) => ({ ...x, miniatura: porCena.get(x.id) ?? null })));
    })();
    return () => { vivo = false; };
  }, [campaignId]);

  const paginas = useMemo(() => dados?.paginas ?? [], [dados]);
  const numeros = useMemo(() => numerarSessoes(paginas), [paginas]);
  const doMenu = useMemo(() => paginas.filter((p) => p.tipo === menu), [paginas, menu]);
  const ordem: OrdemLista = dados?.ordem[menu] ?? "recentes";

  // Seleção do menu: a escolhida, se ainda existe; senão a primeira da lista.
  const selId = useMemo(() => {
    const s = sel[menu];
    if (s && doMenu.some((p) => p.id === s)) return s;
    if (!doMenu.length) return null;
    if (menu === "sessao") {
      return [...doMenu].sort((a, b) => (b.acontecida_em ?? b.criado_em).localeCompare(a.acontecida_em ?? a.criado_em))[0].id;
    }
    const fixadas = doMenu.filter((p) => p.fixada_em).sort((a, b) => a.fixada_em!.localeCompare(b.fixada_em!));
    if (fixadas.length) return fixadas[0].id;
    return [...doMenu].sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em))[0].id;
  }, [sel, menu, doMenu]);

  useEffect(() => {
    if (selId) setRecentes((r) => [selId, ...r.filter((x) => x !== selId)].slice(0, 8));
  }, [selId]);

  const alvos = useMemo<AlvoMencao[]>(() => {
    const porId = new Map(paginas.map((p) => [p.id, p]));
    const meta = (p: PaginaResumo) => {
      if (p.tipo === "sessao") return `Sessões · ${new Date(p.acontecida_em ?? p.criado_em).toLocaleDateString("pt-BR")}`;
      if (p.tipo === "npc") return `PN/PJs · ${p.character_id ? "PJ" : "PN"}`;
      const mae = p.parent_id ? porId.get(p.parent_id) : null;
      return mae ? `${NOME_TIPO[p.tipo]} · em ${tituloDe(mae, numeros)}` : NOME_TIPO[p.tipo];
    };
    const ps: AlvoMencao[] = [...paginas].sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em)).map((p) => ({
      alvo: "pagina", id: p.id, nome: tituloDe(p, numeros), tipo: p.tipo, meta: meta(p), publica: p.publica,
      dentro: p.parent_id && porId.get(p.parent_id) ? tituloDe(porId.get(p.parent_id)!, numeros) : null,
    }));
    return [...ps, ...cenas];
  }, [paginas, numeros, cenas]);

  const abrir = useCallback((id: string, tipo?: MenuOrganizador) => {
    const t = tipo ?? paginas.find((p) => p.id === id)?.tipo;
    if (!t) return;
    setMenu(t); setSel((s) => ({ ...s, [t]: id })); setLixeira(false);
  }, [paginas]);

  const mexer = (fn: (ps: PaginaResumo[]) => PaginaResumo[]) => setDados((d) => (d ? { ...d, paginas: fn(d.paginas) } : d));

  const selRef = useRef(selId); selRef.current = selId;
  const contexto = useMemo<ContextoMencoesValor>(() => ({
    alvos, recentes, apagados,
    abrir: ({ alvo, id }) => {
      if (alvo === "cena") { if (onAbrirCena) { onAbrirCena(id); onFechar(); } return; }
      const de = selRef.current;
      abrir(id);
      if (de && de !== id) setVoltar(de);
    },
    criar: async (nome, tipo) => {
      const r = await criarPagina(campaignId, tipo as MenuOrganizador, { titulo: nome });
      if (!r.ok) { avisar(r.error, true); return null; }
      setDados((d) => (d ? { ...d, paginas: [...d.paginas, r.data] } : d));
      avisar(`${nome} criada em ${NOME_TIPO[tipo]}.`);
      return { alvo: "pagina", id: r.data.id, nome, tipo, meta: NOME_TIPO[tipo], publica: false };
    },
    previa: async (id) => {
      const c = previas.current.get(id);
      if (c !== undefined) return c;
      const r = await previaPagina(campaignId, id);
      // Falha não entra no cache: a prévia ficava vazia até fechar a janela.
      if (!r.ok) return "";
      previas.current.set(id, r.data);
      return r.data;
    },
  }), [alvos, recentes, apagados, abrir, onAbrirCena, onFechar, campaignId, avisar]);

  /** `[[Nome]]` vira menção quando há exatamente uma página ou cena com esse nome (PRD 4.7). */
  const acharWiki = useCallback((nome: string): AlvoWiki | null => {
    const n = normalizar(nome);
    const achados = alvos.filter((a) => normalizar(a.nome) === n);
    return achados.length === 1 ? { alvo: achados[0].alvo, id: achados[0].id, nome: achados[0].nome, tipo: achados[0].tipo } : null;
  }, [alvos]);
  const nomeAtual = useCallback((id: string, nome: string) => alvos.find((a) => a.id === id)?.nome ?? apagados.get(id) ?? nome, [alvos, apagados]);

  async function criar(tipo: MenuOrganizador, opcoes: { titulo?: string; parentId?: string } = {}) {
    // Sessão nova é só o registro de uma que já aconteceu (PRD 2.3).
    if (tipo === "sessao" && !opcoes.titulo) { setMenu("sessao"); setLixeira(false); setVerRelatorio(false); setRegistrando(true); return; }
    // Handout escolhe a pele ao nascer (PRD 6.2).
    if (tipo === "handout" && !opcoes.titulo) { setMenu("handout"); setLixeira(false); setVerRelatorio(false); setNovoHandout((v) => !v); return; }
    const r = await criarPagina(campaignId, tipo, opcoes);
    if (!r.ok) { avisar(r.error, true); return; }
    mexer((ps) => [...ps, r.data]);
    abrir(r.data.id, tipo);
  }

  async function criarHandout(titulo: string, handout: DocHandout, abrirDepois: boolean) {
    const r = await criarPagina(campaignId, "handout", { titulo: titulo || null, handout });
    if (!r.ok) { avisar(r.error, true); return; }
    setDados((d) => (d ? { ...d, paginas: [...d.paginas, r.data], handouts: { ...d.handouts, [r.data.id]: { pele: handout.pele, quem: [] } } } : d));
    if (abrirDepois) abrir(r.data.id, "handout");
  }
  /** "Sessão 13" de uma sessão online, para as Entregas. */
  const sessaoDe = (sessionId: string | null) => {
    const p = sessionId ? paginas.find((x) => x.tipo === "sessao" && x.online_session_id === sessionId) : null;
    return p ? tituloDe(p, numeros) : null;
  };

  async function importar(arquivos: File[]) {
    const destino = menu;
    const rel: Relatorio = {
      em: new Date().toISOString(), arquivos: arquivos.length, menuNome: menuDe(destino).nome,
      entraram: [], mencoes: [], imagens: [], recusados: [],
    };
    const porNome = new Map<string, number>();
    for (const a of alvos) porNome.set(normalizar(a.nome), (porNome.get(normalizar(a.nome)) ?? 0) + 1);
    const avisos = new Map<string, number>();
    const novas: PaginaResumo[] = [];
    for (const f of arquivos) {
      if (!/\.(md|markdown)$/i.test(f.name)) { rel.recusados.push({ arquivo: f.name, motivo: "Não é .md" }); continue; }
      const titulo = f.name.replace(/\.(md|markdown)$/i, "").trim() || "Sem título";
      const md = importarMarkdown(await f.text(), acharWiki);
      const r = await criarPagina(campaignId, destino, { titulo, blocos: md.doc as never, corpo: md.texto });
      if (!r.ok) { rel.recusados.push({ arquivo: f.name, motivo: r.error }); continue; }
      novas.push(r.data);
      rel.entraram.push({ id: r.data.id, titulo, arquivo: f.name, blocos: md.blocos });
      let n = 0;
      for (const nome of md.wiki) {
        const c = porNome.get(normalizar(nome)) ?? 0;
        n++;
        rel.mencoes.push({ nome, motivo: c ? `${c} páginas com esse nome` : "Nenhuma página com esse nome", paginaId: r.data.id, pagina: titulo });
      }
      for (const im of md.imagens) { n++; rel.imagens.push({ arquivo: im, paginaId: r.data.id, pagina: titulo }); }
      avisos.set(r.data.id, n);
    }
    if (novas.length) mexer((ps) => [...ps, ...novas]);
    setImportadas({ menu: destino, avisos });
    setRelatorio(rel); setVerRelatorio(true); setLixeira(false);
  }

  function baixar(nome: string, dados: BlobPart, tipo: string) {
    const url = URL.createObjectURL(new Blob([dados], { type: tipo }));
    const a = document.createElement("a");
    a.href = url; a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportar(id: string) {
    const r = await lerPagina(campaignId, id);
    if (!r.ok) { avisar(r.error, true); return; }
    baixar(nomeDeArquivo(tituloDe(r.data, numeros), new Set()), exportarMarkdown(r.data.blocos as never, nomeAtual), "text/markdown;charset=utf-8");
  }

  async function exportarMenu(tipo: MenuOrganizador = menu) {
    const { zipSync, strToU8 } = await import("fflate");
    const lidas = await Promise.all(paginas.filter((p) => p.tipo === tipo).map((p) => lerPagina(campaignId, p.id)));
    const usados = new Set<string>();
    const arquivos: Record<string, Uint8Array> = {};
    for (const r of lidas) {
      if (!r.ok) { avisar(r.error, true); return; }
      arquivos[nomeDeArquivo(tituloDe(r.data, numeros), usados)] = strToU8(exportarMarkdown(r.data.blocos as never, nomeAtual));
    }
    const zip = zipSync(arquivos);
    baixar(`${menuDe(tipo).nome}.zip`, zip.slice().buffer as ArrayBuffer, "application/zip");
  }

  async function preparar() {
    const r = await prepararProximaSessao(campaignId);
    if (!r.ok) { avisar(r.error, true); return; }
    mexer((ps) => (ps.some((p) => p.id === r.data.id) ? ps : [...ps, r.data]));
    abrir(r.data.id, "anotacao");
  }

  async function mover(id: string, parentId: string | null) {
    const antes = paginas;
    mexer((ps) => ps.map((p) => (p.id === id ? { ...p, parent_id: parentId } : p)));
    const r = await moverPagina(campaignId, id, parentId);
    if (!r.ok) { setDados((d) => (d ? { ...d, paginas: antes } : d)); avisar(r.error, true); }
  }

  async function mudarOrdem(o: OrdemLista) {
    setDados((d) => (d ? { ...d, ordem: { ...d.ordem, [menu]: o } } : d));
    const r = await definirOrdem(campaignId, menu, o);
    if (!r.ok) avisar(r.error, true);
  }

  async function fixar(id: string, f: boolean) {
    const antes = paginas.find((p) => p.id === id)?.fixada_em ?? null;
    mexer((ps) => ps.map((p) => (p.id === id ? { ...p, fixada_em: f ? new Date().toISOString() : null } : p)));
    const r = await fixarPagina(campaignId, id, f);
    if (!r.ok) { mexer((ps) => ps.map((p) => (p.id === id ? { ...p, fixada_em: antes } : p))); avisar(r.error, true); }
  }

  async function duplicar(id: string) {
    const r = await duplicarPagina(campaignId, id);
    if (!r.ok) { avisar(r.error, true); return; }
    mexer((ps) => [...ps, r.data]);
    if (r.data.tipo === "handout") void carregar();
    abrir(r.data.id, r.data.tipo);
  }

  // ── Botão direito ───────────────────────────────────────────────
  const [ctx, setCtx] = useState<MenuContextoEstado | null>(null);
  const fecharCtx = useCallback(() => setCtx(null), []);
  /** Ação pedida pelo botão direito que a página aberta atende ao montar. */
  const [pedido, setPedido] = useState<{ id: string; acao: "mover" | "pessoas" | "confirma" } | null>(null);
  const pedir = (id: string, acao: "mover" | "pessoas" | "confirma") => { abrir(id); setPedido({ id, acao }); };
  const ic = (I: typeof Calendar) => <I size={16} aria-hidden="true" />;

  function itensDaPagina(p: PaginaResumo): ItemContexto[] {
    const def = menuDe(p.tipo);
    const it: ItemContexto[] = [{ rotulo: "Abrir", icone: ic(PanelRightOpen), acao: () => abrir(p.id), testid: "organizador-ctx-abrir" }];
    if (p.tipo === "handout") {
      const pjs = Object.values(fichas).filter((f) => f.pj).map((f) => f.id);
      const quem = dados?.handouts[p.id]?.quem ?? [];
      const todosTem = pjs.length > 0 && pjs.every((x) => quem.includes(x));
      it.push({ tipo: "sep" }, { tipo: "titulo", rotulo: "Entregar" },
        { rotulo: "Mostrar ao grupo…", icone: ic(MonitorPlay), acao: () => pedir(p.id, "confirma"), testid: "organizador-ctx-mostrar" },
        { rotulo: "Entregar a personagens…", icone: ic(Send), acao: () => pedir(p.id, "pessoas"), testid: "organizador-ctx-pessoas", desligado: todosTem },
        { rotulo: "Colocar no mapa", icone: ic(MapPin), acao: () => { porNoMapa(p.id, tituloDe(p, numeros)); onFechar(); }, testid: "organizador-ctx-mapa" });
    }
    if (p.tipo === "npc" && p.character_id && onAbrirFicha && fichas[p.character_id]) {
      const cid = p.character_id;
      it.push({ rotulo: "Abrir ficha", icone: ic(FileUser), acao: () => { onAbrirFicha(cid); onFechar(); } });
    }
    it.push({ tipo: "sep" },
      { rotulo: "Duplicar", icone: ic(Copy), acao: () => void duplicar(p.id), testid: "organizador-ctx-duplicar" },
      { rotulo: p.fixada_em ? "Desafixar" : "Fixar no topo", icone: ic(p.fixada_em ? PinOff : Pin), acao: () => void fixar(p.id, !p.fixada_em), testid: "organizador-ctx-fixar" });
    if (def.arvore) {
      it.push({ rotulo: "Nova página dentro", icone: ic(Plus), acao: () => void criar(p.tipo, { parentId: p.id }) },
        { rotulo: "Mover para dentro de…", icone: ic(CornerDownRight), acao: () => pedir(p.id, "mover") });
    }
    if (p.tipo === "sessao") {
      it.push({ rotulo: p.nao_conta ? "Voltar a contar" : "Não conta (sessão zero, teste)", icone: ic(Hash), acao: () => void (async () => {
        const r = await definirNaoConta(campaignId, p.id, !p.nao_conta);
        if (!r.ok) { avisar(r.error, true); return; }
        mexer((ps) => ps.map((x) => (x.id === p.id ? { ...x, nao_conta: !p.nao_conta } : x)));
      })() });
    }
    if (p.tipo === "npc" && p.character_id) {
      it.push({ rotulo: "Desassociar ficha", icone: ic(Unlink), acao: () => void (async () => {
        const r = await desassociarFicha(campaignId, p.id);
        if (!r.ok) { avisar(r.error, true); return; }
        mexer((ps) => ps.map((x) => (x.id === p.id ? { ...x, character_id: null } : x)));
      })() });
    }
    if (p.tipo !== "handout") it.push({ tipo: "sep" }, { rotulo: "Exportar Markdown", icone: ic(FileDown), acao: () => void exportar(p.id) });
    it.push({ tipo: "sep" }, { rotulo: "Mandar para a lixeira", icone: ic(Trash2), perigo: true, acao: () => void excluir(p.id), testid: "organizador-ctx-excluir" });
    return it;
  }

  function itensDoMenu(id: MenuOrganizador): ItemContexto[] {
    const def = menuDe(id);
    const ir = () => { setMenu(id); setLixeira(false); setVerRelatorio(false); setVoltar(null); };
    const it: ItemContexto[] = [{ rotulo: def.novo, icone: ic(Plus), acao: () => void criar(id), testid: "organizador-ctx-novo" }];
    if (id === "anotacao") it.push({ rotulo: "Preparar próxima sessão", icone: ic(Calendar), acao: () => void preparar() });
    if (id !== "sessao") it.push({ rotulo: "Importar Markdown", icone: ic(FileUp), acao: () => { ir(); arquivoRef.current?.click(); } });
    if (paginas.some((p) => p.tipo === id) && id !== "handout") it.push({ rotulo: "Exportar o menu (.zip)", icone: ic(FolderDown), acao: () => void exportarMenu(id) });
    return it;
  }

  async function excluir(id: string) {
    const p = paginas.find((x) => x.id === id);
    const r = await excluirPagina(campaignId, id);
    if (!r.ok) { avisar(r.error, true); return; }
    // A página e as de dentro saem da lista.
    const fora = new Set([id]);
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const x of paginas) if (x.parent_id && fora.has(x.parent_id) && !fora.has(x.id)) { fora.add(x.id); mudou = true; }
    }
    mexer((ps) => ps.filter((x) => !fora.has(x.id)));
    if (p) avisar(`${tituloDe(p, numeros)} foi para a lixeira.`);
    void carregarApagados();
  }

  // Busca em tudo.
  useEffect(() => {
    const t = termo.trim();
    if (!t) { setAchados(null); return; }
    const h = setTimeout(async () => {
      const r = await buscarPaginas(campaignId, t);
      setAchados(r.ok ? r.data : []);
    }, 220);
    return () => clearTimeout(h);
  }, [termo, campaignId]);

  // ⌘K / Ctrl+K foca a busca em tudo.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); buscaRef.current?.focus(); setDropAberto(true); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  // Clique fora fecha o dropdown da busca.
  useEffect(() => {
    if (!dropAberto) return;
    const fora = (e: PointerEvent) => { if (!buscaCaixa.current?.contains(e.target as Node)) setDropAberto(false); };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [dropAberto]);

  const buscarEmTudo = (t: string) => { setTermo(t); setDropAberto(true); buscaRef.current?.focus(); };
  const termoLimpo = termo.trim();
  const tituloNovo = termoLimpo ? termoLimpo.charAt(0).toUpperCase() + termoLimpo.slice(1) : "";

  if (!montado) return null;

  const contagem = (id: MenuOrganizador) => paginas.filter((p) => p.tipo === id).length;
  const proxima = (numeros.size || 0) + 1;

  return createPortal(
    <div className="og-fundo rc-cursor-scope" data-saindo={saindo || undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={janela} className="og og-ch" role="dialog" aria-modal="true" aria-label="Organizador da campanha"
        tabIndex={-1} data-testid="painel-janela-organizador">
        <div className="og-casco og-ch">
          <div className="og-janela-cab">
            <div className="og-marca">
              <div className="og-tag">// {dados?.campanha ?? ""}</div>
              <h2>Organizador<span>.</span></h2>
            </div>
            <div className="og-busca-geral" ref={buscaCaixa}>
              <label>
                <Search size={16} strokeWidth={2} aria-hidden="true" />
                <input ref={buscaRef} value={termo} placeholder="Buscar em tudo" aria-label="Buscar em tudo"
                  onChange={(e) => { setTermo(e.target.value); setDropAberto(true); }}
                  onFocus={() => setDropAberto(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && (termo || dropAberto)) { e.stopPropagation(); e.preventDefault(); if (termo) setTermo(""); else setDropAberto(false); }
                    if (e.key === "Enter" && achados?.length) { abrir(achados[0].id, achados[0].tipo); setDropAberto(false); }
                  }}
                  data-testid="organizador-busca" />
                <span className="og-tag">⌘K</span>
              </label>
              {dropAberto && termoLimpo && achados && (
                <div className="og-drop og-rol" role="dialog" aria-label="Busca em tudo">
                  <div className="og-drop-cab">
                    <div className="og-tag">Cinco menus</div>
                    <div>{achados.length ? `${achados.length} ${achados.length === 1 ? "página" : "páginas"}` : `Nada com “${termoLimpo}”`}</div>
                  </div>
                  {achados.length > 0 ? (
                    <div className="og-drop-res">
                      {achados.map((p) => (
                        <button key={p.id} type="button" className="og-res" onClick={() => { abrir(p.id, p.tipo); setDropAberto(false); }}>
                          <span>{tituloDe(p, numeros)}</span>
                          <span>{menuDe(p.tipo).nome}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="og-drop-novo">
                      <div>Criar a página “{tituloNovo}” em</div>
                      <div>
                        {(["npc", "lugar", "anotacao", "handout"] as const).map((t) => {
                          const I = ICONES[t];
                          return (
                            <button key={t} type="button" className="og-chip" onClick={() => { setDropAberto(false); setTermo(""); void criar(t, { titulo: tituloNovo }); }}>
                              <I size={14} aria-hidden="true" />{menuDe(t).nome}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div style={{ flex: 1 }} />
            <button type="button" className="og-quad" aria-label="Fechar" onClick={onFechar}>
              <X size={18} strokeWidth={2} aria-hidden="true" />
              <span className="og-dica" aria-hidden="true">Fechar · Esc</span>
            </button>
          </div>

          <ContextoMencoes.Provider value={contexto}>
          <div className="og-corpo">
            <nav className="og-trilha" aria-label="Menus">
              {MENUS.map((m) => {
                const I = ICONES[m.id];
                return (
                  <button key={m.id} type="button" className="og-cat" aria-current={!lixeira && m.id === menu}
                    onClick={() => { setMenu(m.id); setLixeira(false); setVerRelatorio(false); setVoltar(null); }} data-testid={`organizador-menu-${m.id}`}
                    onContextMenu={(e) => { e.preventDefault(); setCtx({ x: e.clientX, y: e.clientY, titulo: m.nome, itens: itensDoMenu(m.id) }); }}>
                    <I size={18} strokeWidth={1.8} aria-hidden="true" />
                    <span>{m.nome}</span><span>{dados ? contagem(m.id) : ""}</span>
                  </button>
                );
              })}
              <div className="og-trilha-divisor" role="separator" />
              <button type="button" className="og-cat" aria-current={lixeira}
                onClick={() => { setLixeira(true); setVerRelatorio(false); setVoltar(null); }} data-testid="organizador-abrir-lixeira">
                <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>Lixeira</span>
              </button>
            </nav>

            {!dados ? (
              <div className="og-carregando" style={{ gridColumn: "2 / 4" }}>
                {erroCarga ?? <BootPanel label="Carregando" />}
              </div>
            ) : (
              <>
                <ListaOrganizador
                  campaignId={campaignId} menu={menuDe(menu)} paginas={doMenu} ordem={ordem} selId={selId} numeros={numeros}
                  onSelecionar={(id) => { setVerRelatorio(false); setVoltar(null); setRegistrando(false); setSel((s) => ({ ...s, [menu]: id })); }}
                  onCriar={() => void criar(menu)}
                  onPreparar={() => void preparar()}
                  rotuloPreparo={`Abre o preparo da Sessão ${proxima}`}
                  onMover={(id, pid) => void mover(id, pid)}
                  onOrdem={(o) => void mudarOrdem(o)}
                  onContexto={(e, p) => setCtx({ x: e.clientX, y: e.clientY, titulo: tituloDe(p, numeros), itens: itensDaPagina(p) })}
                  onBuscarEmTudo={buscarEmTudo}
                  onImportar={menu === "sessao" || menu === "handout" ? undefined : () => arquivoRef.current?.click()}
                  importadas={importadas?.menu === menu ? importadas.avisos : undefined}
                  sessoes={dados.sessoes}
                  fichas={fichas}
                  handouts={dados.handouts}
                />
                {novoHandout && menu === "handout" && !lixeira && (
                  <div style={{ position: "absolute", left: 232, top: 0, width: 0, height: 0, zIndex: 30 }}>
                    <NovoHandout onFechar={() => setNovoHandout(false)}
                      onCriar={(nome, pele) => { setNovoHandout(false); void criarHandout(nome, { pele, aj: {}, f: {}, doc: docInicial(pele) }, true); }} />
                  </div>
                )}
                {registrando && menu === "sessao" && !lixeira ? (
                  <RegistrarSessao campaignId={campaignId} onCancelar={() => setRegistrando(false)}
                    onRegistrar={async (d) => {
                      const r = await registrarSessao(campaignId, d);
                      if (!r.ok) { avisar(r.error, true); return false; }
                      setRegistrando(false);
                      await carregar();
                      abrir(r.data.id, "sessao");
                      return true;
                    }} />
                ) : relatorio && verRelatorio ? (
                  <RelatorioImportacao r={relatorio} onFechar={() => { setVerRelatorio(false); setRelatorio(null); }}
                    onAbrir={(id) => { setVerRelatorio(false); abrir(id); }} />
                ) : selId && paginas.find((x) => x.id === selId)?.tipo === "handout" ? (
                  <PaginaHandout
                    key={selId}
                    campaignId={campaignId} id={selId} quem={dados.handouts[selId]?.quem ?? []} sessaoDe={sessaoDe}
                    onMudou={(id, c) => {
                      if (c.titulo !== undefined) mexer((ps) => ps.map((p) => (p.id === id ? { ...p, titulo: c.titulo ?? null } : p)));
                      if (c.pele) setDados((d) => (d ? { ...d, handouts: { ...d.handouts, [id]: { quem: d.handouts[id]?.quem ?? [], pele: c.pele! } } } : d));
                    }}
                    onEntregou={(novos) => {
                      setDados((d) => (d ? { ...d, handouts: { ...d.handouts, [selId]: { pele: d.handouts[selId]?.pele ?? "papel", quem: [...new Set([...(d.handouts[selId]?.quem ?? []), ...novos])] } } } : d));
                      void carregar();
                    }}
                    onDuplicar={(id) => void duplicar(id)}
                    onExcluir={(id) => void excluir(id)}
                    onFecharJanela={onFechar}
                    pedido={pedido?.id === selId && pedido.acao !== "mover" ? pedido.acao : null} onPedidoLido={() => setPedido(null)}
                    onErro={(m) => avisar(m, true)}
                  />
                ) : selId ? (
                  <PaginaOrganizador
                    key={selId}
                    campaignId={campaignId} id={selId} paginas={paginas} numeros={numeros}
                    onAbrir={(id) => abrir(id)}
                    onMudou={(id, campos) => mexer((ps) => ps.map((p) => (p.id === id ? { ...p, ...campos } : p)))}
                    onCriarDentro={(pid) => void criar(menu, { parentId: pid })}
                    onDuplicar={(id) => void duplicar(id)}
                    onFixar={(id, f) => void fixar(id, f)}
                    onMoverPara={(id, pid) => void mover(id, pid)}
                    onExcluir={(id) => void excluir(id)}
                    onErro={(m) => avisar(m, true)}
                    onImportar={menu === "sessao" ? undefined : () => arquivoRef.current?.click()}
                    onExportar={(id) => void exportar(id)}
                    onExportarMenu={() => void exportarMenu()}
                    onVoltar={voltar && voltar !== selId ? () => { const v = voltar; setVoltar(null); abrir(v); } : undefined}
                    sessao={dados.sessoes[selId] ?? null}
                    fichas={fichas}
                    preparo={(() => {
                      const n = numeros.get(selId);
                      const p = n ? paginas.find((x) => x.tipo === "anotacao" && x.titulo?.trim() === `Preparo — Sessão ${n}`) : null;
                      return p ? { id: p.id, nome: p.titulo! } : null;
                    })()}
                    onAbrirFicha={(cid) => { if (onAbrirFicha) { onAbrirFicha(cid); onFechar(); } }}
                    onAssociar={async (pid, cid) => {
                      const r = await associarFicha(campaignId, pid, cid);
                      if (!r.ok) { avisar(r.error, true); return false; }
                      await carregar(); void carregarApagados(); return true;
                    }}
                    onDesassociar={async (pid) => {
                      const r = await desassociarFicha(campaignId, pid);
                      if (!r.ok) { avisar(r.error, true); return false; }
                      mexer((ps) => ps.map((p) => (p.id === pid ? { ...p, character_id: null } : p))); return true;
                    }}
                    pedido={pedido?.id === selId && pedido.acao === "mover" ? "mover" : null} onPedidoLido={() => setPedido(null)}
                    onNaoConta={async (pid, v) => {
                      const r = await definirNaoConta(campaignId, pid, v);
                      if (!r.ok) { avisar(r.error, true); return false; }
                      mexer((ps) => ps.map((p) => (p.id === pid ? { ...p, nao_conta: v } : p))); return true;
                    }}
                  />
                ) : (
                  <article className="og-pagina"><div className="og-sem-pagina">Nenhuma página aberta</div></article>
                )}
              </>
            )}

            {ctx && <MenuContexto estado={ctx} onFechar={fecharCtx} />}
            {lixeira && (
              <LixeiraOrganizador campaignId={campaignId} onSair={() => setLixeira(false)} onToast={avisar}
                onRestaurada={async (id, tipo) => { await carregar(); void carregarApagados(); setMenu(tipo); setSel((s) => ({ ...s, [tipo]: id })); }} />
            )}
          </div>

          </ContextoMencoes.Provider>

          <input ref={arquivoRef} type="file" accept=".md,.markdown,text/markdown" multiple hidden data-testid="organizador-arquivo"
            onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) void importar(fs); }} />

          {toast && (
            <div key={toast.n} className="og-toast" data-erro={toast.erro || undefined} role="status">
              {toast.erro ? <AlertTriangle size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
              {toast.m}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
