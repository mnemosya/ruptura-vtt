"use client";

/**
 * Aba IMAGENS do painel — direção A, "Acervo" (canvas "Imagens no
 * painel — 3 opções", aprovada em 04/12/2026).
 *
 * Grade de cartões no estilo da Vitrine da Forja, filtros no topo e um
 * rodapé com a selecionada e as ações dela. Narrador vê o que está NA
 * CENA e o acervo da CAMPANHA; participante vê só o que ele mesmo
 * enviou (a RPC `read_vtt_campaign_images` já devolve só isso).
 *
 * PURAMENTE APRESENTACIONAL, como o antigo `PainelImagens`: recebe as
 * listas prontas e devolve intenções. Quem escreve é o `VttClient`.
 *
 * A lixeira SEMPRE confirma, igual para os dois papéis: na vista "Na
 * cena" ela tira do mapa; nas outras, exclui o arquivo — e a caixa diz
 * o que some junto (`efeitoDeExcluir`).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Maximize2, MoreVertical, Plus, Trash2, Upload } from "lucide-react";
import {
  type ImagemBiblioteca, type ImagemCena, type OrigemImagem,
  SELO_ORIGEM, alturaEfetivaM, detalheDaImagem, efeitoDeExcluir, nomeDaImagem, origemDaImagem,
} from "@/lib/vtt/imagemCena";
import { MenuContextual, type ItemMenuContextual } from "../shell/MenuContextual";
import type { AjusteImagemCena } from "@/lib/vtt/imageActions";
import { VisualizadorImagem, type ItemVisualizador } from "./VisualizadorImagem";
import "./imagens.css";

export interface PropsImagensTab {
  visivel: boolean;
  ehNarrador: boolean;
  /** Acervo: tudo (narrador) ou só o que a pessoa enviou (participante). */
  biblioteca: ImagemBiblioteca[] | null;
  carregando: boolean;
  onCarregar: () => void;
  /** Colocações da cena atual (narrador). */
  imagensCena: ImagemCena[];
  /** URL assinada por `image_id`. */
  urls: Record<string, string>;
  /** A colocação selecionada no mapa — o cartão acompanha. */
  selecionadaCenaId: string | null;
  onSelecionarCena: (id: string | null) => void;
  ocupado: boolean;
  erro: string | null;
  onEnviarArquivo: (arquivo?: File) => void;
  /** Devolve a frase do resultado (ou `null`); o comando entra no histórico. */
  onAjustarMapa: (img: ImagemCena) => Promise<string | null>;
  /** Desfaz o último comando do histórico — o "Desfazer" do aviso. */
  onDesfazer: () => void;
  onAjustar: (img: ImagemCena, ajuste: AjusteImagemCena) => void;
  onRemoverDaCena: (img: ImagemCena) => void;
  onColocar: (img: ImagemBiblioteca, papel: "fundo" | "tile") => void;
  onExcluir: (img: ImagemBiblioteca) => Promise<boolean>;
  onEnviarNoChat: (img: ImagemBiblioteca, nome: string, url: string) => void;
  /** Põe como retrato do token selecionado; `null` quando não há token seu selecionado. */
  onUsarNoRetrato: ((img: ImagemBiblioteca) => void) | null;
}

type Filtro = "cena" | "campanha" | "todas" | "chat" | "retrato" | "ficha";

/** Um cartão: uma colocação da cena, ou um arquivo do acervo. */
interface Item {
  chave: string;
  nome: string;
  meta: string;
  det: string;
  origem: OrigemImagem;
  emCena: boolean;
  imageId: string;
  colocacao: ImagemCena | null;
  arquivo: ImagemBiblioteca | null;
  largura: number;
  altura: number;
}

const COR_ORIGEM: Record<OrigemImagem, string> = {
  fundo: "#33dcff", peca: "#33dcff", chat: "#f5a200", retrato: "#22d3aa", ficha: "#a58af0", solta: "#7f95b3",
};

const pct = (v: number, min: number, max: number) => `${Math.round(((v - min) / (max - min)) * 100)}%`;

export function ImagensTab(p: PropsImagensTab) {
  const { visivel, ehNarrador, biblioteca, onCarregar } = p;
  const [filtro, setFiltro] = useState<Filtro>(ehNarrador ? "cena" : "todas");
  const [selArquivo, setSelArquivo] = useState<string | null>(null);
  const [ajusteAberto, setAjusteAberto] = useState(false);
  const [confirma, setConfirma] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  /** O aviso atual veio de "Ajustar mapa à imagem" e pode ser desfeito. */
  const [avisoDesfaz, setAvisoDesfaz] = useState(false);
  const avisar = (txt: string | null, desfaz = false) => { setAviso(txt); setAvisoDesfaz(desfaz); };
  const [expandida, setExpandida] = useState<string | null>(null);
  const [soltando, setSoltando] = useState(false);
  const [menu, setMenu] = useState<{ chave: string; x: number; y: number } | null>(null);
  const gatilhoMenu = useRef<HTMLElement | null>(null);

  // Lê o acervo quando a aba fica visível — e de novo a cada vez, que
  // o chat e as fichas mudam o que está em uso.
  useEffect(() => { if (visivel) onCarregar(); }, [visivel, onCarregar]);
  useEffect(() => { setFiltro(ehNarrador ? "cena" : "todas"); }, [ehNarrador]);

  const porId = useMemo(() => new Map((biblioteca ?? []).map((b) => [b.id, b])), [biblioteca]);
  const naCena = useMemo(() => new Set(p.imagensCena.map((i) => i.imageId)), [p.imagensCena]);

  const itensCena: Item[] = useMemo(() => {
    if (!ehNarrador) return [];
    return [...p.imagensCena]
      .sort((a, b) => (a.papel !== b.papel ? (a.papel === "fundo" ? -1 : 1) : a.z - b.z))
      .map((c) => {
        const arq = porId.get(c.imageId) ?? null;
        const origem: OrigemImagem = c.papel === "fundo" ? "fundo" : "peca";
        const nome = c.papel === "fundo" ? "Fundo do mapa" : arq ? nomeDaImagem(arq) : "Peça";
        const med = `${c.larguraM.toFixed(1).replace(".", ",")} × ${alturaEfetivaM(c).toFixed(1).replace(".", ",")} m`;
        return {
          chave: c.id, nome, origem, emCena: true, imageId: c.imageId, colocacao: c, arquivo: arq,
          meta: `${c.widthPx} × ${c.heightPx} · ${med}`,
          det: `${SELO_ORIGEM[origem]} · ${med}${c.visivel ? "" : " · oculta"}`,
          largura: c.widthPx, altura: c.heightPx,
        };
      });
  }, [ehNarrador, p.imagensCena, porId]);

  const itensArquivo: Item[] = useMemo(() => (biblioteca ?? []).map((b) => {
    const emCena = ehNarrador && naCena.has(b.id);
    const colocacao = emCena ? p.imagensCena.find((i) => i.imageId === b.id) ?? null : null;
    const origem = colocacao ? (colocacao.papel === "fundo" ? "fundo" : "peca") : origemDaImagem(b);
    const det = detalheDaImagem(b, origemDaImagem(b));
    return {
      chave: b.id, nome: nomeDaImagem(b), origem, emCena, imageId: b.id, colocacao, arquivo: b,
      meta: det, det: `${SELO_ORIGEM[origem]} · ${det}`, largura: b.widthPx, altura: b.heightPx,
    };
  }), [biblioteca, ehNarrador, naCena, p.imagensCena]);

  const filtros: { id: Filtro; nome: string; itens: Item[] }[] = ehNarrador
    ? [
        { id: "cena", nome: "Na cena", itens: itensCena },
        { id: "campanha", nome: "Campanha", itens: itensArquivo },
      ]
    : [
        { id: "todas", nome: "Todas", itens: itensArquivo },
        { id: "chat", nome: "Chat", itens: itensArquivo.filter((i) => i.origem === "chat") },
        { id: "retrato", nome: "Retrato", itens: itensArquivo.filter((i) => i.origem === "retrato") },
        { id: "ficha", nome: "Ficha", itens: itensArquivo.filter((i) => i.origem === "ficha") },
      ];
  const lista = (filtros.find((f) => f.id === filtro) ?? filtros[0]).itens;

  // Na vista "Na cena" a seleção É a do mapa; nas outras, é local.
  const chaveSel = filtro === "cena" ? p.selecionadaCenaId : selArquivo;
  const sel = lista.find((i) => i.chave === chaveSel) ?? lista[0] ?? null;

  /* Sem seleção no mapa, o primeiro cartão fica selecionado — e o mapa
     acompanha, para o rodapé nunca falar de uma imagem que o mapa não
     está mostrando. */
  useEffect(() => {
    if (!visivel || filtro !== "cena" || !sel?.colocacao) return;
    if (p.selecionadaCenaId !== sel.colocacao.id) p.onSelecionarCena(sel.colocacao.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visivel, filtro, sel?.colocacao?.id]);

  const escolher = (it: Item) => {
    setConfirma(null);
    avisar(null);
    if (filtro === "cena") p.onSelecionarCena(it.colocacao?.id ?? null);
    else {
      setSelArquivo(it.chave);
      if (it.colocacao) p.onSelecionarCena(it.colocacao.id);
    }
  };

  const url = (it: Item) => p.urls[it.imageId] ?? null;
  const emCena = !!sel?.colocacao;
  const soTira = ehNarrador && filtro === "cena" && emCena;
  const confirmando = !!sel && confirma === sel.chave;
  const ajusteVisivel = emCena && ajusteAberto && !confirmando;
  const c = sel?.colocacao ?? null;
  const travada = c?.travado ?? false;

  const confirmar = async () => {
    if (!sel) return;
    setConfirma(null);
    if (soTira && sel.colocacao) {
      p.onRemoverDaCena(sel.colocacao);
      setAjusteAberto(false);
      avisar(`${sel.nome} saiu da cena`);
      return;
    }
    if (!sel.arquivo) return;
    const ok = await p.onExcluir(sel.arquivo);
    if (ok) { avisar(`${sel.nome} excluída`); setSelArquivo(null); }
  };

  /* ── Ações do rodapé ─────────────────────────────────────────── */
  let primaria: { rotulo: string; fazer: () => void } | null = null;
  let secundaria: { rotulo: string; fazer: (() => void) | null; ligada?: boolean; dica?: string } | null = null;
  if (sel) {
    if (!ehNarrador) {
      const arq = sel.arquivo;
      primaria = { rotulo: "Enviar no chat", fazer: () => { if (arq && url(sel)) p.onEnviarNoChat(arq, sel.nome, url(sel)!); } };
      secundaria = {
        rotulo: "Usar no retrato",
        fazer: p.onUsarNoRetrato && arq ? () => { p.onUsarNoRetrato!(arq); avisar(`${sel.nome} virou o retrato do token`); } : null,
        dica: p.onUsarNoRetrato ? "Vira o retrato do token selecionado" : "Selecione seu token no mapa",
      };
    } else if (c) {
      primaria = {
        rotulo: "Ajustar mapa à imagem",
        fazer: () => { void p.onAjustarMapa(c).then((txt) => { if (txt) avisar(txt, txt.startsWith("Mapa ajustado")); }); },
      };
      secundaria = { rotulo: "Ajuste fino", fazer: () => setAjusteAberto((v) => !v), ligada: ajusteVisivel };
    } else if (sel.arquivo) {
      const arq = sel.arquivo;
      primaria = { rotulo: "Pôr na cena", fazer: () => { p.onColocar(arq, "tile"); avisar(`${sel.nome} entrou na cena`); } };
      secundaria = { rotulo: "Como fundo", fazer: () => { p.onColocar(arq, "fundo"); avisar(`${sel.nome} virou o fundo`); } };
    }
  }
  const rotLixo = soTira ? "Remover da cena" : ehNarrador ? "Excluir da campanha" : "Excluir imagem";

  /* ── Visualização expandida ─────────────────────────────────── */
  const itensExp: ItemVisualizador[] = lista.map((it) => ({
    chave: it.chave, nome: it.nome, det: it.det, src: url(it),
    selo: `${it.emCena && ehNarrador ? "Em cena · " : ""}${SELO_ORIGEM[it.origem]}`, cor: COR_ORIGEM[it.origem],
  }));
  const abrirExpandida = (it: Item) => { escolher(it); setExpandida(it.chave); };

  const itemMenu = visivel && menu ? lista.find((it) => it.chave === menu.chave) : null;
  const itensMenu: ItemMenuContextual[] = [];
  if (itemMenu) {
    const { arquivo, colocacao } = itemMenu;
    itensMenu.push({ id: "expandir", rotulo: "Abrir expandida", icone: <Maximize2 size={14} />, onSelecionar: () => abrirExpandida(itemMenu) });
    if (ehNarrador && colocacao && filtro === "cena") {
      itensMenu.push({ id: "ajustar", rotulo: "Ajuste fino", icone: <Image size={14} />, onSelecionar: () => { escolher(itemMenu); setAjusteAberto(true); } });
      itensMenu.push({ id: "remover", rotulo: "Remover da cena…", icone: <Trash2 size={14} />, perigoso: true, desabilitado: p.ocupado, onSelecionar: () => {
        escolher(itemMenu);
        setConfirma(itemMenu.chave);
      } });
    } else if (ehNarrador && arquivo) {
      itensMenu.push(
        { id: "colocar", rotulo: "Pôr na cena", icone: <Plus size={14} />, desabilitado: p.ocupado, onSelecionar: () => p.onColocar(arquivo, "tile") },
        { id: "fundo", rotulo: "Usar como fundo", icone: <Image size={14} />, desabilitado: p.ocupado, onSelecionar: () => p.onColocar(arquivo, "fundo") },
      );
    }
  }

  const soltar = (e: React.DragEvent) => {
    e.preventDefault();
    setSoltando(false);
    const arq = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (arq) p.onEnviarArquivo(arq);
  };

  return (
    <div className="im-aba">
      <div className="im-filtros" role="group" aria-label="Filtro">
        {filtros.map((f) => (
          <button key={f.id} type="button" className={`im-ch${f.id === filtro ? " is-on" : ""}`} aria-pressed={f.id === filtro}
            onClick={() => { setFiltro(f.id); setConfirma(null); avisar(null); }}>
            {f.nome}<span className="im-ch-qtd">{f.itens.length}</span>
          </button>
        ))}
        {ehNarrador && (
          <button type="button" className="im-ico" aria-label="Enviar arquivo" title="Enviar arquivo" onClick={() => p.onEnviarArquivo()}>
            <Upload size={15} strokeWidth={2} aria-hidden />
          </button>
        )}
      </div>

      <div className="im-grade">
        {lista.map((it) => {
          const on = sel?.chave === it.chave;
          const src = url(it);
          return (
            <div key={it.chave} className={`im-cw${on ? " is-on" : ""}`}
              onContextMenu={(event) => {
                event.preventDefault();
                gatilhoMenu.current = event.currentTarget.querySelector(".im-xp");
                setMenu({ chave: it.chave, x: event.clientX, y: event.clientY });
              }}>
              <button type="button" className={`im-cd${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => escolher(it)}
                onDoubleClick={() => abrirExpandida(it)}>
                <span className="im-cc">
                  <span className="im-arte">
                    {src ? <img src={src} alt="" draggable={false} /> : null}
                    <span className="im-selo" style={{ color: COR_ORIGEM[it.origem] }}>
                      {it.emCena && ehNarrador && filtro !== "cena" ? "Em cena · " : ""}{SELO_ORIGEM[it.origem]}
                    </span>
                  </span>
                  <span className="im-txt">
                    <span className="im-nome">{it.nome}</span>
                    <span className="im-meta">{it.meta}</span>
                  </span>
                </span>
              </button>
              <button type="button" className="im-xp" aria-label={`Mais ações de ${it.nome}`} title="Mais ações"
                aria-haspopup="menu" aria-expanded={menu?.chave === it.chave} onClick={(event) => {
                  const gatilho = event.currentTarget;
                  const rect = gatilho.getBoundingClientRect();
                  gatilhoMenu.current = gatilho;
                  setMenu((atual) => atual?.chave === it.chave ? null : { chave: it.chave, x: rect.left, y: rect.bottom + 4 });
                }}>
                <MoreVertical size={13} strokeWidth={2} aria-hidden />
              </button>
            </div>
          );
        })}
        {ehNarrador && (
          <button type="button" className={`im-solta${soltando ? " is-on" : ""}`} onClick={() => p.onEnviarArquivo()}
            onDragOver={(e) => { e.preventDefault(); setSoltando(true); }} onDragLeave={() => setSoltando(false)} onDrop={soltar}>
            <Plus size={20} strokeWidth={1.6} aria-hidden />
            Solte ou cole aqui
            <span className="im-kbd">⌘ V</span>
          </button>
        )}
        {!ehNarrador && lista.length === 0 && !p.carregando && (
          <p className="im-vazio">As imagens que você mandar no chat ou usar como retrato aparecem aqui.</p>
        )}
      </div>

      <footer className="im-rodape">
        {sel && (
          <div className="im-sel">
            <button type="button" className="im-xt" aria-label={`Abrir ${sel.nome} expandida`} title="Abrir expandida" onClick={() => abrirExpandida(sel)}>
              {url(sel) ? <img src={url(sel)!} alt="" /> : null}
              <span><Maximize2 size={15} strokeWidth={2} aria-hidden /></span>
            </button>
            <span className="im-sel-txt">
              <span className="im-sel-nome">{sel.nome}</span>
              <span className="im-sel-det">{sel.det}</span>
            </span>
          </div>
        )}

        {/* AJUSTE FINO — rotação, opacidade e largura são número, não gesto. */}
        {ajusteVisivel && c && (
          <div className="im-ajuste">
            <label className="jf-faixa" style={{ ["--jf-p" as string]: pct(Math.round(c.rotacaoGraus), 0, 359) }}>
              <span className="jf-l">Rotação</span>
              <input type="range" min={0} max={359} step={1} value={Math.round(c.rotacaoGraus)} disabled={travada}
                onChange={(e) => p.onAjustar(c, { rotacaoGraus: Number(e.target.value) })} />
              <b>{Math.round(c.rotacaoGraus)}°</b>
            </label>
            <label className="jf-faixa" style={{ ["--jf-p" as string]: pct(Math.round(c.opacidade * 100), 10, 100) }}>
              <span className="jf-l">Opacidade</span>
              <input type="range" min={10} max={100} step={5} value={Math.round(c.opacidade * 100)} disabled={travada}
                onChange={(e) => p.onAjustar(c, { opacidade: Number(e.target.value) / 100 })} />
              <b>{Math.round(c.opacidade * 100)}%</b>
            </label>
            <label className="jf-faixa" style={{ ["--jf-p" as string]: pct(Math.min(200, Math.max(1, Math.round(c.larguraM))), 1, 200) }}>
              <span className="jf-l">Largura</span>
              <input type="range" min={1} max={200} step={1} value={Math.min(200, Math.max(1, Math.round(c.larguraM)))} disabled={travada}
                onChange={(e) => p.onAjustar(c, { larguraM: Number(e.target.value) })} />
              <b>{Math.round(c.larguraM)} m</b>
            </label>
            <div className="jf-tiles" role="group" aria-label="Posição na pilha">
              <button type="button" className="jf-tile" disabled={travada} aria-pressed={c.camada === "abaixo_grade"}
                onClick={() => p.onAjustar(c, { camada: "abaixo_grade" })}>Sob a grade</button>
              <button type="button" className="jf-tile" disabled={travada} aria-pressed={c.camada === "acima_grade"}
                onClick={() => p.onAjustar(c, { camada: "acima_grade" })}>Sobre a grade</button>
            </div>
          </div>
        )}

        {confirmando && sel && (
          <div className="im-conf" role="alertdialog" aria-label={soTira ? `Remover ${sel.nome} da cena?` : `Excluir ${sel.nome}?`}>
            <span className="im-conf-q">{soTira ? `Remover ${sel.nome} da cena?` : `Excluir ${sel.nome}?`}</span>
            <span className="im-conf-ef">
              {soTira ? "Sai do mapa. O arquivo continua em Campanha." : sel.arquivo ? efeitoDeExcluir(sel.arquivo) : ""}
            </span>
            <div className="im-conf-bt">
              <button type="button" className="botao botao--neutro botao--outline botao--m" onClick={() => setConfirma(null)}>Cancelar</button>
              <button type="button" className="botao botao--vermelho botao--outline botao--m" disabled={p.ocupado} onClick={() => { void confirmar(); }}>{soTira ? "Remover" : "Excluir"}</button>
            </div>
          </div>
        )}

        {sel && !confirmando && primaria && (
          <div className="im-acoes">
            <button type="button" className="botao botao--solid" disabled={p.ocupado} onClick={primaria.fazer}>{primaria.rotulo}</button>
            {secundaria && (
              <button type="button" className={"botao botao--neutro"} aria-pressed={secundaria.ligada ?? undefined}
                disabled={!secundaria.fazer || p.ocupado} title={secundaria.dica} onClick={secundaria.fazer ?? undefined}>
                {secundaria.rotulo}
              </button>
            )}
            <button type="button" className="botao botao--vermelho botao--outline botao--icone" aria-label={rotLixo} title={rotLixo}
              disabled={(soTira && travada) || (!soTira && !sel.arquivo)}
              onClick={() => { setConfirma(sel.chave); avisar(null); }}>
              <Trash2 size={15} strokeWidth={2} aria-hidden />
            </button>
          </div>
        )}

        {(aviso || p.erro) && (
          <div className={`im-aviso${p.erro ? " is-erro" : ""}`} role="status">
            <span className="im-aviso-marca" />
            <span className="im-aviso-txt">{p.erro ?? aviso}</span>
            {!p.erro && avisoDesfaz && (
              <button type="button" className="im-lnk" onClick={() => { p.onDesfazer(); avisar(null); }}>Desfazer</button>
            )}
          </div>
        )}
        {!sel && !aviso && !p.erro && lista.length === 0 && ehNarrador && filtro === "cena" && (
          <p className="im-rodape-vazio">Nenhuma imagem nesta cena</p>
        )}
      </footer>

      <MenuContextual posicao={itemMenu ? menu : null} itens={itensMenu} onFechar={() => setMenu(null)} gatilhoRef={gatilhoMenu} />

      {expandida && (
        <VisualizadorImagem
          itens={itensExp}
          chave={expandida}
          onTrocar={(k) => { setExpandida(k); const it = lista.find((i) => i.chave === k); if (it) escolher(it); }}
          onFechar={() => setExpandida(null)}
          acoes={sel && primaria ? {
            primaria: { rotulo: primaria.rotulo, fazer: () => { primaria!.fazer(); if (!ehNarrador || c) setExpandida(null); } },
            secundaria: secundaria && secundaria.fazer && secundaria.rotulo !== "Ajuste fino"
              ? { rotulo: secundaria.rotulo, fazer: () => { secundaria!.fazer!(); setExpandida(null); } }
              : null,
            lixo: { rotulo: rotLixo, fazer: () => { setExpandida(null); setConfirma(sel.chave); } },
          } : null}
        />
      )}
    </div>
  );
}

