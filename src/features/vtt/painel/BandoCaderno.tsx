"use client";

/**
 * Caderno do bando: entradas no lugar de uma folha só, cada uma uma
 * página como as Anotações do Organizador — o MESMO editor de blocos
 * (`/`, `@`, imagens), "Páginas aqui dentro" e "Mencionada em". O
 * caderno é da mesa: todos os integrantes e o narrador leem e editam;
 * o `@` só alcança o que a mesa inteira pode ler.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import { ArrowLeft, BookOpen, Check, CornerDownRight, MoreHorizontal, NotebookPen, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import type { ConsoleApi } from "@/features/ficha/console/types";
import { arquivoDoJogador, lerPaginaArquivo, type LeituraPagina, type PaginaArquivo } from "@/lib/campaign/arquivoActions";
import { EditorBlocos, docDeTexto, type EditorBlocosApi } from "./janelas/organizador/editor/EditorBlocos";
import { ContextoMencoes, NOME_TIPO, type AlvoMencao, type ContextoMencoesValor } from "./janelas/organizador/editor/mencoes";
import { MenuContextoHud, type AncoraMenuHud } from "@/features/ficha/console/panels/hud/MenuContextoHud";
import { LeituraArquivo } from "./ArquivoTab";
import { useDicaPortal } from "./ui/DicaPortal";
import {
  criarEntradaAction, excluirEntradaAction, fixarEntradaAction, lerEntradaAction, listarEntradasAction, privarEntradaAction, salvarEntradaAction,
  type EntradaCompleta, type IntegranteBando, type ItemDoBando,
} from "./acoes/bandoPainel";
import { hudDoItem, mencoesDe, primeiroNome, trechoDaMencao } from "./bandoModelo";
import "./janelas/organizador/organizador.css";

const tituloDe = (e: { titulo: string }) => e.titulo.trim() || "Sem título";
const diaDe = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
function quando(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return diaDe(iso);
}
/** Prévia sem os rótulos ainda vazios ("Contato:" sem nada depois). */
const previaDe = (corpo: string) => corpo.split("\n").filter((l) => l.trim() && !/^[^:\n]{1,24}:\s*$/.test(l)).join(" ").trim();
const metaDe = (e: EntradaCompleta) => [e.autorNome, quando(e.atualizadoEm)].filter(Boolean).join(" · ");

function BotaoIcone({ rotulo, lado = "direita", onClick, children }: { rotulo: string; lado?: "acima" | "abaixo" | "direita"; onClick: () => void; children: React.ReactNode }) {
  const { alvo, dica } = useDicaPortal(rotulo, { lado });
  return <><button type="button" className="bd-ib" aria-label={rotulo} onClick={onClick} {...alvo}>{children}</button>{dica}</>;
}

export function BandoCaderno({ campaignId, sinal, itens, integrantes, api, onVoltar, onErro }: {
  campaignId: string;
  /** Muda quando alguém mexe no caderno (Realtime). */
  sinal: number;
  itens: ItemDoBando[];
  integrantes: IntegranteBando[];
  meuId: string;
  api: ConsoleApi | null;
  onVoltar: () => void;
  onErro: (m: string) => void;
}) {
  const [entradas, setEntradas] = useState<EntradaCompleta[] | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [ctx, setCtx] = useState<{ id: string; ancora: AncoraMenuHud } | null>(null);
  const [desfazer, setDesfazer] = useState<{ id: string; titulo: string } | null>(null);
  const [paginas, setPaginas] = useState<PaginaArquivo[]>([]);
  const [leitura, setLeitura] = useState<LeituraPagina | null>(null);

  const recarregar = useCallback(async () => {
    const r = await listarEntradasAction(campaignId);
    if (r.ok && r.dados) setEntradas(r.dados);
    else onErro(r.erro ?? "Falha ao carregar o caderno.");
  }, [campaignId, onErro]);

  useEffect(() => { void recarregar(); }, [recarregar, sinal]);
  useEffect(() => { void arquivoDoJogador(campaignId).then((r) => { if (r.ok) setPaginas(r.data); }); }, [campaignId]);
  useEffect(() => {
    if (!desfazer) return;
    const t = setTimeout(() => setDesfazer(null), 6000);
    return () => clearTimeout(t);
  }, [desfazer]);

  const porIdPagina = useMemo(() => new Map(paginas.map((p) => [p.id, p])), [paginas]);

  // O que o `@` alcança: entradas, integrantes, itens do bando e as páginas que a mesa lê.
  const alvos = useMemo<AlvoMencao[]>(() => {
    const lista: AlvoMencao[] = [];
    for (const e of entradas ?? []) {
      const pai = e.parentId ? entradas?.find((x) => x.id === e.parentId) : null;
      lista.push({ alvo: "entrada", id: e.id, nome: tituloDe(e), tipo: "entrada", meta: pai ? `Caderno · dentro de ${tituloDe(pai)}` : "Caderno", dentro: pai ? tituloDe(pai) : null });
    }
    for (const i of integrantes) lista.push({ alvo: "integrante", id: i.id, nome: i.nome, tipo: "integrante", meta: "Integrante do bando" });
    for (const it of itens) {
      const nome = api ? hudDoItem(api, it.instancia).nome : it.instancia.itemNome;
      lista.push({ alvo: "item", id: it.id, nome, tipo: "item", meta: it.comNome ? `Inventário do bando · com ${primeiroNome(it.comNome)}` : "Inventário do bando" });
    }
    for (const p of paginas) {
      lista.push({ alvo: "pagina", id: p.id, nome: p.titulo, tipo: p.tipo, meta: p.tipo === "npc" ? (p.pj ? "PN/PJs · PJ" : "PN/PJs · PN") : NOME_TIPO[p.tipo] });
    }
    return lista;
  }, [entradas, integrantes, itens, paginas, api]);

  async function criar(campos: { titulo?: string; blocos?: unknown; corpo?: string; parentId?: string | null }, abrir = true) {
    const r = await criarEntradaAction(campaignId, campos);
    if (!r.ok || !r.dados) { onErro(r.erro ?? "Não foi possível criar a entrada."); return null; }
    await recarregar();
    if (abrir) setAberta(r.dados.id);
    return r.dados.id;
  }

  const contexto: ContextoMencoesValor = {
    alvos,
    recentes: [],
    apagados: new Map(),
    menusCriar: ["entrada"],
    rotuloBusca: "Caderno, bando e arquivo",
    abrir: ({ alvo, id }) => {
      if (alvo === "entrada") setAberta(id);
      else if (alvo === "pagina") void lerPaginaArquivo(campaignId, id).then((r) => { if (r.ok) setLeitura(r.data); else onErro(r.error); });
      else if (alvo === "item") onErro("Abra o item na lista do inventário do bando.");
    },
    criar: async (nome) => {
      const id = await criar({ titulo: nome }, false);
      return id ? { alvo: "entrada", id, nome, tipo: "entrada", meta: "Caderno" } : null;
    },
    previa: async (id) => {
      const e = entradas?.find((x) => x.id === id);
      const p = porIdPagina.get(id);
      const t = e?.corpo ?? p?.corpo ?? "";
      return t.length > 180 ? `${t.slice(0, 177)}…` : t;
    },
  };

  async function excluir(id: string) {
    const e = entradas?.find((x) => x.id === id);
    const r = await excluirEntradaAction(campaignId, id, true);
    if (!r.ok) { onErro(r.erro ?? "Não foi possível excluir."); return; }
    if (aberta === id) setAberta(e?.parentId ?? null);
    setDesfazer({ id, titulo: e ? tituloDe(e) : "Entrada" });
    void recarregar();
  }
  async function fixar(id: string, f: boolean) {
    const r = await fixarEntradaAction(campaignId, id, f);
    if (!r.ok) onErro(r.erro ?? "Não foi possível fixar.");
    void recarregar();
  }

  const faixaDesfazer = desfazer && (
    <div className="bd-conflito" role="status" style={{ margin: "0 15px 12px" }}>
      “{desfazer.titulo}” foi para a lixeira.
      <button type="button" className="botao botao--neutro botao--p" onClick={() => { const d = desfazer; setDesfazer(null); void excluirEntradaAction(campaignId, d.id, false).then(() => recarregar()); }}>Desfazer</button>
    </div>
  );

  const leituraEl = leitura && (
    <LeituraArquivo pagina={leitura} paginas={paginas} porId={porIdPagina} campaignId={campaignId}
      onAbrir={(id) => void lerPaginaArquivo(campaignId, id).then((r) => { if (r.ok) setLeitura(r.data); })} onFechar={() => setLeitura(null)} />
  );

  const menuEntrada = ctx && (() => {
    const e = entradas?.find((x) => x.id === ctx.id);
    if (!e) return null;
    return (
      <MenuContextoHud ancora={ctx.ancora} titulo={tituloDe(e)} icone={<NotebookPen size={22} strokeWidth={1.6} aria-hidden="true" />}
        detalhes={metaDe(e)}
        itens={[
          { rotulo: "Abrir", icone: <BookOpen aria-hidden="true" />, agir: () => setAberta(e.id) },
          { rotulo: e.fixada ? "Desafixar" : "Fixar no topo", icone: e.fixada ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />, agir: () => void fixar(e.id, !e.fixada) },
          { rotulo: "Nova entrada aqui dentro", icone: <CornerDownRight aria-hidden="true" />, agir: () => void criar({ parentId: e.id }) },
          { rotulo: "Mandar para a lixeira", icone: <Trash2 aria-hidden="true" />, perigo: true, agir: () => void excluir(e.id) },
        ]}
        onFechar={() => setCtx(null)} />
    );
  })();

  if (aberta) {
    return (
      <ContextoMencoes.Provider value={contexto}>
        <PaginaEntrada key={aberta} campaignId={campaignId} id={aberta} entradas={entradas ?? []}
          onVoltar={(vazia) => {
            const e = entradas?.find((x) => x.id === aberta);
            if (vazia) void excluirEntradaAction(campaignId, aberta, true).then(() => recarregar());
            setAberta(e?.parentId ?? null);
          }}
          onAbrir={setAberta} onCriarDentro={(pid) => void criar({ parentId: pid })}
          onFixar={fixar} onExcluir={excluir} onSalvou={recarregar} onErro={onErro} />
        {faixaDesfazer}
        {leituraEl}
      </ContextoMencoes.Provider>
    );
  }

  const raiz = (entradas ?? []).filter((e) => !e.parentId);
  const fixas = raiz.filter((e) => e.fixada);
  const grupos: { rotulo: string; lista: EntradaCompleta[] }[] = [];
  for (const e of raiz.filter((x) => !x.fixada)) {
    const rotulo = `Sessão de ${diaDe(e.criadoEm)}`;
    const g = grupos.find((x) => x.rotulo === rotulo);
    if (g) g.lista.push(e); else grupos.push({ rotulo, lista: [e] });
  }
  const cartao = (e: EntradaCompleta) => {
    const filhas = (entradas ?? []).filter((x) => x.parentId === e.id).length;
    return (
      <div key={e.id} className="bd-ent" data-fixa={e.fixada || undefined}
        onContextMenu={(ev) => { ev.preventDefault(); setCtx({ id: e.id, ancora: { x: ev.clientX, y: ev.clientY, alvo: ev.currentTarget } }); }}>
        <button type="button" className="bd-ent-abrir" onClick={() => setAberta(e.id)} data-testid="painel-bando-entrada">
          <span className="bd-ent-tit">{e.fixada && <Pin size={11} aria-hidden="true" />}{tituloDe(e)}</span>
          {previaDe(e.corpo) && <span className="bd-ent-prev">{previaDe(e.corpo)}</span>}
          <span className="bd-ent-meta">{[e.fixada ? "Fixada" : null, e.privada ? "Só minha" : null, metaDe(e), filhas ? `${filhas} dentro` : null].filter(Boolean).join(" · ")}</span>
        </button>
      </div>
    );
  };

  return (
    <ContextoMencoes.Provider value={contexto}>
      <div className="bd-cab">
        <BotaoIcone rotulo="Voltar" onClick={onVoltar}><ArrowLeft size={14} aria-hidden="true" /></BotaoIcone>
        <span className="bd-sec"><span>Caderno do bando</span></span>
        <span className="mono" style={{ fontSize: 10, color: "#7f95b3" }}>{entradas ? `${entradas.length} ${entradas.length === 1 ? "entrada" : "entradas"}` : ""}</span>
      </div>
      <div className="bd-corpo">
        <button type="button" className="botao botao--tonal botao--m botao--largo" onClick={() => void criar({})} data-testid="painel-bando-novo">
          <Plus size={14} aria-hidden="true" />Nova anotação
        </button>
        {fixas.map(cartao)}
        {grupos.map((g) => (
          <div key={g.rotulo} style={{ display: "contents" }}>
            <div className="bd-ses"><span>{g.rotulo}</span><i /></div>
            {g.lista.map(cartao)}
          </div>
        ))}
      </div>
      {faixaDesfazer}
      {menuEntrada}
      {leituraEl}
    </ContextoMencoes.Provider>
  );
}

type Salvo = "salvo" | "pendente" | "salvando" | "erro";

function PaginaEntrada({ campaignId, id, entradas, onVoltar, onAbrir, onCriarDentro, onFixar, onExcluir, onSalvou, onErro }: {
  campaignId: string; id: string; entradas: EntradaCompleta[];
  onVoltar: (vazia: boolean) => void; onAbrir: (id: string) => void; onCriarDentro: (pid: string) => void;
  onFixar: (id: string, f: boolean) => void; onExcluir: (id: string) => void; onSalvou: () => void; onErro: (m: string) => void;
}) {
  const [entrada, setEntrada] = useState<EntradaCompleta | null>(null);
  const [titulo, setTitulo] = useState("");
  const [inicial, setInicial] = useState<JSONContent | null>(null);
  const [salvo, setSalvo] = useState<Salvo>("salvo");
  const [conflito, setConflito] = useState(false);
  const [mais, setMais] = useState<AncoraMenuHud | null>(null);
  const versao = useRef(1);
  const sujo = useRef<{ titulo?: string; blocos?: unknown; corpo?: string }>({});
  const atual = useRef({ titulo: "", corpo: "" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gravando = useRef(false);
  const editor = useRef<EditorBlocosApi>(null);
  const tituloRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let vivo = true;
    void lerEntradaAction(campaignId, id).then((r) => {
      if (!vivo) return;
      if (!r.ok || !r.dados) { onErro(r.erro ?? "Falha ao abrir a entrada."); onVoltar(false); return; }
      versao.current = r.dados.versao;
      atual.current = { titulo: r.dados.titulo, corpo: r.dados.corpo };
      setEntrada(r.dados); setTitulo(r.dados.titulo);
      setInicial((r.dados.blocos as JSONContent | null) ?? docDeTexto(r.dados.corpo));
      if (!r.dados.titulo && !r.dados.corpo) focarTitulo.current = true;
    });
    return () => { vivo = false; void gravar(); };
  }, [campaignId, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Anotação nova: o cursor já vai para o título.
  const focarTitulo = useRef(false);
  useEffect(() => {
    if (entrada && focarTitulo.current) { focarTitulo.current = false; tituloRef.current?.focus(); }
  }, [entrada]);

  useLayoutEffect(() => {
    const el = tituloRef.current;
    if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }
  }, [titulo, entrada]);

  async function gravar() {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const campos = sujo.current;
    if (!Object.keys(campos).length) return;
    if (gravando.current) { timer.current = setTimeout(() => { void gravar(); }, 400); return; }
    sujo.current = {};
    gravando.current = true;
    setSalvo("salvando");
    const r = await salvarEntradaAction(campaignId, id, versao.current, campos).catch(() => null);
    gravando.current = false;
    if (r?.ok && r.dados) {
      versao.current = r.dados.versao;
      const resta = Object.keys(sujo.current).length > 0;
      if (!resta) editor.current?.marcarSalvo();
      setSalvo(resta ? "pendente" : "salvo");
      if (resta) timer.current = setTimeout(() => { void gravar(); }, 700);
      onSalvou();
    } else {
      sujo.current = { ...campos, ...sujo.current };
      setSalvo("erro");
      if (r?.conflito) setConflito(true);
      else onErro(r?.erro ?? "Não foi possível salvar a entrada.");
    }
  }
  function agendar(campos: { titulo?: string; blocos?: unknown; corpo?: string }) {
    sujo.current = { ...sujo.current, ...campos };
    if (conflito) return;
    setSalvo("pendente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void gravar(); }, 700);
  }
  async function recarregar() {
    sujo.current = {};
    const r = await lerEntradaAction(campaignId, id);
    if (!r.ok || !r.dados) return;
    versao.current = r.dados.versao;
    atual.current = { titulo: r.dados.titulo, corpo: r.dados.corpo };
    setEntrada(r.dados); setTitulo(r.dados.titulo);
    editor.current?.trocar((r.dados.blocos as JSONContent | null) ?? docDeTexto(r.dados.corpo));
    setConflito(false); setSalvo("salvo");
  }

  const filhas = entradas.filter((e) => e.parentId === id);
  const pai = entrada?.parentId ? entradas.find((e) => e.id === entrada.parentId) : null;
  const mencionadaEm = entradas
    .filter((e) => e.id !== id && mencoesDe(e.blocos).includes(id))
    .map((e) => ({ e, trecho: trechoDaMencao(e.blocos, id) }));
  const textoSalvo = salvo === "salvo" ? "Salvo" : salvo === "erro" ? "Não salvo" : "Salvando…";
  const voltar = () => onVoltar(!atual.current.titulo.trim() && !atual.current.corpo.trim() && filhas.length === 0);

  return (
    <>
      <div className="bd-cab">
        <BotaoIcone rotulo={pai ? `Voltar para ${tituloDe(pai)}` : "Voltar ao caderno"} onClick={voltar}><ArrowLeft size={14} aria-hidden="true" /></BotaoIcone>
        <span className="bd-sec"><span>{pai ? `${tituloDe(pai)} / ` : "Caderno / "}{titulo.trim() || "Sem título"}</span></span>
        <span className="bd-salvo" data-tom={salvo === "erro" ? "am" : salvo === "salvo" ? undefined : "cinza"} data-testid="painel-bando-salvo">
          {salvo === "salvo" && <Check size={11} aria-hidden="true" />}{textoSalvo}
        </span>
        <button type="button" className="bd-ib" aria-label="Mais ações" aria-expanded={!!mais}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMais({ x: r.right - 240, y: r.bottom + 4, alvo: e.currentTarget }); }}>
          <MoreHorizontal size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="bd-pag">
        {conflito && (
          <div className="bd-conflito" role="alert">Outra pessoa salvou esta entrada enquanto você escrevia.<button type="button" className="botao botao--neutro botao--p" onClick={() => void recarregar()}>Recarregar</button></div>
        )}
        {entrada && (
          <>
            <div className="bd-pag-meta">{entrada.fixada ? "Fixada · " : ""}{metaDe(entrada) || "Caderno"}</div>
            {entrada.minha && (
              <div className="bd-quem-le" role="group" aria-label="Quem lê">
                {([[false, "Do grupo"], [true, "Só minha"]] as const).map(([privada, nome]) => (
                  <button key={nome} type="button" aria-pressed={entrada.privada === privada} data-testid={privada ? "caderno-so-minha" : "caderno-do-grupo"}
                    onClick={() => {
                      if (entrada.privada === privada) return;
                      setEntrada({ ...entrada, privada });
                      void privarEntradaAction(campaignId, id, privada).then((r) => { if (!r.ok) { setEntrada((e) => (e ? { ...e, privada: !privada } : e)); onErro(r.erro ?? "Não foi possível mudar quem lê."); } else onSalvou(); });
                    }}>{nome}</button>
                ))}
              </div>
            )}
            <textarea ref={tituloRef} className="bd-pag-tit" rows={1} placeholder="Sem título" aria-label="Título da entrada" value={titulo} maxLength={200}
              onChange={(e) => { const v = e.target.value.replace(/\n/g, ""); setTitulo(v); atual.current.titulo = v; agendar({ titulo: v }); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); editor.current?.focar(); } }} />
          </>
        )}
        <div className="og">
          {inicial && (
            <EditorBlocos ref={editor} campaignId={campaignId} conteudo={inicial} onErro={onErro}
              onMudou={(doc, texto) => { atual.current.corpo = texto; agendar({ blocos: doc, corpo: texto }); }}
              onSubir={() => { const el = tituloRef.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }} />
          )}
        </div>

        {filhas.length > 0 && (
          <>
            <div className="bd-dentro-cab"><span>Páginas aqui dentro</span><span>{filhas.length}</span><i /><span>automático</span></div>
            <div className="bd-dentro">
              {filhas.map((f) => (
                <div key={f.id} className="bd-ent">
                  <button type="button" className="bd-ent-abrir" onClick={() => onAbrir(f.id)}>
                    <span className="bd-ent-tit">{tituloDe(f)}</span>
                    <span className="bd-ent-meta">{metaDe(f)}</span>
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="botao botao--neutro botao--ghost botao--p bd-dentro-novo" onClick={() => onCriarDentro(id)}><Plus size={12} aria-hidden="true" />Nova entrada aqui dentro</button>
          </>
        )}

        {mencionadaEm.length > 0 && (
          <>
            <div className="bd-dentro-cab"><span>Mencionada em</span><span>{mencionadaEm.length}</span><i /><span>automático</span></div>
            <div className="bd-dentro">
              {mencionadaEm.map(({ e, trecho }) => (
                <div key={e.id} className="bd-ent">
                  <button type="button" className="bd-ent-abrir" onClick={() => onAbrir(e.id)}>
                    <span className="bd-ent-tit">{tituloDe(e)}</span>
                    {trecho && <span className="bd-trecho">{trecho}</span>}
                    <span className="bd-ent-meta">{metaDe(e)}</span>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {mais && entrada && (
        <MenuContextoHud ancora={mais} titulo={titulo.trim() || "Sem título"} icone={<NotebookPen size={22} strokeWidth={1.6} aria-hidden="true" />}
          detalhes={metaDe(entrada) || "Caderno"}
          itens={[
            { rotulo: entrada.fixada ? "Desafixar" : "Fixar no topo", icone: entrada.fixada ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />, agir: () => { onFixar(id, !entrada.fixada); setEntrada({ ...entrada, fixada: !entrada.fixada }); } },
            { rotulo: "Nova entrada aqui dentro", icone: <CornerDownRight aria-hidden="true" />, agir: () => onCriarDentro(id) },
            { rotulo: "Mandar para a lixeira", icone: <Trash2 aria-hidden="true" />, perigo: true, agir: () => onExcluir(id) },
          ]}
          onFechar={() => setMais(null)} />
      )}
    </>
  );
}
