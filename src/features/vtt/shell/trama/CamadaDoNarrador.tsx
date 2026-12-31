"use client";

/** Tudo o que o narrador vê da Trama: a lista, a janela de montar, os pinos no mapa e o aviso de ação esperando. */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Cctv, SquareTerminal } from "lucide-react";
import { listarPaginas } from "@/lib/campaign/narrativeActions";
import type { PedidoNaMesa } from "../../acoes/tramaActions";
import { editar, type ElementoTrama, type LigacaoMapa, type ModeloTrama, type PontoDoMapa } from "../../dominio/trama";
import { CamadaModal } from "@/components/ui/CamadaModal";
import { JanelaMontar, TAMANHO_MONTAR } from "./JanelaMontar";
import { ListaDeTramas } from "./ListaDeTramas";
import { EscolherPonto, FaixaDaTarefa, PinosDeLigacao, PontosDeAcesso, type CoisaDoMapa } from "./NoMapa";
import { ApontarNoMapa, CameraDoNarrador } from "./Camera";
import { Botao, ICONE_DA_ACAO, ICONE_DO_TIPO } from "./pecas";
import type { MesaDaTrama } from "./useTramaNaMesa";
import type { DadosDasTramas } from "./useTramasDaCena";

type Tarefa = { t: "ponto" | "ligar" | "camera"; trama: string; el: string; nova?: boolean } | { t: "apontar"; trama: string; el: string; camera: string };

export function CamadaDoNarrador({ mesa, dados, aberta, recolhida, setRecolhida, onAbrir, onFechar, espera, ocupado, coisas, chaveDaLigacao, onLiberar, onRecusar, onDesfazer }: {
  mesa: MesaDaTrama; dados: DadosDasTramas; aberta: boolean; recolhida: boolean; setRecolhida: (v: boolean) => void; onAbrir: () => void; onFechar: () => void;
  /** Ações que esperam uma decisão do narrador. */
  espera: readonly PedidoNaMesa[]; ocupado: boolean;
  coisas: readonly CoisaDoMapa[]; chaveDaLigacao: (l: LigacaoMapa) => string;
  onLiberar: (p: PedidoNaMesa, defesa?: number) => void; onRecusar: (p: PedidoNaMesa) => void; onDesfazer: (trama: string) => void;
}) {
  const { tramas } = dados;
  /** `undefined` = a que fizer mais sentido; `null` = a lista. */
  const [onde, setOnde] = useState<string | null | undefined>(undefined);
  const [sel, setSel] = useState<string | null>(null), [tarefa, setTarefa] = useState<Tarefa | null>(null), [removendo, setRemovendo] = useState<string | null>(null);

  /** Fica aqui para valer também depois de fechar a janela ou de ir ao mapa. */
  const [tamanho, setTamanho] = useState(TAMANHO_MONTAR);

  const padrao = espera[0]?.trama ?? (tramas.length === 1 ? tramas[0].id : null);
  const trama = tramas.find((t) => t.id === (onde === undefined ? padrao : onde)) ?? null, el = trama && sel ? trama.malha.els[sel] : undefined;
  const pedido = trama ? espera.find((p) => p.trama === trama.id) ?? null : null;
  const abrir = useCallback((id: string, el: string | null = null) => { setOnde(id); setSel(el); onAbrir(); }, [onAbrir]);

  // A peça ou a Trama da tarefa sumiu.
  const daTarefa = tarefa ? tramas.find((t) => t.id === tarefa.trama)?.malha.els[tarefa.el] : undefined;
  useEffect(() => { if (tarefa && !daTarefa) setTarefa(null); }, [tarefa, daTarefa]);
  useEffect(() => { if (!aberta) setTarefa(null); }, [aberta]);

  const mudaEl = (id: string, qual: string, fn: (e: ElementoTrama) => void) =>
    dados.mexer(id, (t) => (t.malha.els[qual] ? { malha: editar(t.malha, (m) => fn(m.els[qual])) } : null));
  const nova = (m: ModeloTrama) => { const { id, ponto } = dados.criar(m); setOnde(id); setSel(ponto); setRecolhida(false); setTarefa({ t: "ponto", trama: id, el: ponto, nova: true }); };
  const porPonto = (p: PontoDoMapa) => { if (tarefa) mudaEl(tarefa.trama, tarefa.el, (e) => { e.ponto = p; }); setTarefa(null); };
  const documentos = useCallback(async () => {
    const r = await listarPaginas(mesa.campaignId).catch(() => null);
    return r?.ok ? r.data.paginas.filter((p) => p.tipo === "handout").map((p) => ({ id: p.id, n: p.titulo ?? "Sem título" })) : [];
  }, [mesa.campaignId]);

  const voltarALigar = () => { if (tarefa) setTarefa({ t: "ligar", trama: tarefa.trama, el: tarefa.el }); };
  const mudaCamera = (id: string, m: { p?: PontoDoMapa; dir?: number } | null) => {
    if (tarefa) mudaEl(tarefa.trama, tarefa.el, (e) => { e.liga = (e.liga ?? []).flatMap((l) => (l.k !== "camera" || l.id !== id ? [l] : m ? [{ ...l, ...m }] : [])); });
  };
  const porCamera = (p: PontoDoMapa) => {
    if (!tarefa) return;
    const id = crypto.randomUUID();
    mudaEl(tarefa.trama, tarefa.el, (e) => { e.liga = [...(e.liga ?? []), { k: "camera", id, n: "", p, dir: 90 }]; });
    setTarefa({ t: "apontar", trama: tarefa.trama, el: tarefa.el, camera: id });
  };

  useEffect(() => {
    if (tarefa?.t !== "ligar") return;
    const esc = (e: KeyboardEvent) => { if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return; e.preventDefault(); e.stopPropagation(); setTarefa(null); };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [tarefa?.t]);

  // ── no mapa ───────────────────────────────────────────────────────
  const pontos = useMemo(() => tramas.flatMap((t) => Object.entries(t.malha.els).filter(([, e]) => e.t === "ent" && e.ponto).map(([id, e]) => ({ id, trama: t.id, nome: e.n, ponto: e.ponto! }))), [tramas]);
  const ligando = !!tarefa && tarefa.t !== "ponto";
  const alvo = ligando ? daTarefa : aberta && !recolhida ? el : undefined, liga = alvo?.liga ?? [];
  const chaves = new Set(liga.map(chaveDaLigacao));
  const doAlvo = alvo?.t === "uni" ? coisas.filter((c) => c.liga.k === "token") : alvo?.t === "sis" ? coisas.filter((c) => c.liga.k !== "token") : [];
  const n = liga.length, cameras = liga.filter((l) => l.k === "camera"), apontando = tarefa?.t === "apontar" ? cameras.find((c) => c.id === tarefa.camera) : undefined;

  const remover = tramas.find((t) => t.id === removendo);
  const outra = espera.find((p) => !aberta || tarefa || p.trama !== trama?.id);
  return (
    <>
      {aberta && !ligando && (
        <PontosDeAcesso pontos={tarefa ? pontos.filter((p) => p.id !== tarefa.el || p.trama !== tarefa.trama) : pontos} naTela={mesa.naTela} paraHex={mesa.paraHex} selecionado={recolhida ? null : sel}
          onClicar={(p) => { if (tarefa) return; setRecolhida(false); abrir(p.trama, p.id); }}
          onMover={tarefa ? undefined : (p, para) => mudaEl(p.trama, p.id, (e) => { e.ponto = para; })} />
      )}
      {doAlvo.length > 0 && tarefa?.t !== "camera" && tarefa?.t !== "apontar" && (
        <PinosDeLigacao coisas={doAlvo} ligando={ligando} ligada={(c) => chaves.has(c.chave)} naTela={mesa.naTela}
          onAlternar={(c) => { if (tarefa) mudaEl(tarefa.trama, tarefa.el, (e) => { const l = e.liga ?? [], sem = l.filter((x) => chaveDaLigacao(x) !== c.chave); e.liga = sem.length < l.length ? sem : [...l, c.liga]; }); }} />
      )}

      {tarefa?.t === "ponto" && daTarefa && <>
        <EscolherPonto hexa icone={SquareTerminal} naTela={mesa.naTela} paraHex={mesa.paraHex} onEscolher={porPonto} onCancelar={() => setTarefa(null)} />
        <FaixaDaTarefa icone={SquareTerminal} nome={daTarefa.n} dica="Clique no mapa" rotulo={tarefa.nova ? "Depois" : "Cancelar"} onFim={() => setTarefa(null)} />
      </>}
      {tarefa?.t === "ligar" && daTarefa && (
        <FaixaDaTarefa icone={ICONE_DO_TIPO[daTarefa.t]} nome={daTarefa.n} dica={n ? `${n} ${n === 1 ? "ligado" : "ligados"}` : "Clique no que ele controla"} rotulo="Pronto" onFim={() => setTarefa(null)}
          extra={daTarefa.t === "sis" && <Botao className="botao botao--neutro botao--m" onClick={() => setTarefa({ t: "camera", trama: tarefa.trama, el: tarefa.el })}><Cctv size={15} strokeWidth={1.9} aria-hidden />Câmera</Botao>} />
      )}
      {cameras.filter((c) => c !== apontando).map((c) => (
        <CameraDoNarrador key={c.id} p={c.p} dir={c.dir} segmentos={mesa.segmentos} naTela={mesa.naTela} paraHex={mesa.paraHex} mexe={tarefa?.t === "ligar"} onMudar={(m) => mudaCamera(c.id, m)} onTirar={() => mudaCamera(c.id, null)} />
      ))}
      {tarefa?.t === "camera" && <>
        <EscolherPonto icone={Cctv} naTela={mesa.naTela} paraHex={mesa.paraHex} onEscolher={porCamera} onCancelar={voltarALigar} />
        <FaixaDaTarefa icone={Cctv} nome="Câmera" dica="Clique no mapa" rotulo="Cancelar" onFim={voltarALigar} />
      </>}
      {tarefa?.t === "apontar" && apontando && <>
        <ApontarNoMapa p={apontando.p} dir={apontando.dir} segmentos={mesa.segmentos} naTela={mesa.naTela} paraHex={mesa.paraHex} onApontar={(dir) => { mudaCamera(apontando.id, { dir }); voltarALigar(); }} onCancelar={() => { mudaCamera(apontando.id, null); voltarALigar(); }} />
        <FaixaDaTarefa icone={Cctv} nome="Câmera" dica="Clique para apontar" rotulo="Pronto" onFim={voltarALigar} />
      </>}
      {!tarefa && outra && <FaixaDaTarefa icone={ICONE_DA_ACAO[outra.acao]} nome={outra.titulo} dica={outra.nome} rotulo="Ver" onFim={() => abrir(outra.trama)} />}

      {aberta && !tarefa && dados.carregado && (trama ? (
        <JanelaMontar trama={trama} pedido={pedido} rodada={mesa.rodada} ocupado={ocupado} selecionado={el ? sel : null} recolhida={recolhida} tamanho={tamanho} onTamanho={setTamanho} rosto={mesa.rosto} documentos={documentos}
          onSelecionar={setSel} onMudar={(fn, semPasso) => dados.mexer(trama.id, fn, semPasso)} onDesfazer={() => onDesfazer(trama.id)}
          onRecolher={() => setRecolhida(!recolhida)} onVoltar={() => { setOnde(null); setSel(null); }} onFechar={onFechar}
          onLiberar={(d) => { if (pedido) onLiberar(pedido, d); }} onRecusar={() => { if (pedido) onRecusar(pedido); }}
          onPorNoMapa={(id) => setTarefa({ t: "ponto", trama: trama.id, el: id })} onLigarAoMapa={(id) => setTarefa({ t: "ligar", trama: trama.id, el: id })} />
      ) : (
        <ListaDeTramas tramas={tramas} onAbrir={(id) => { setRecolhida(false); abrir(id); }} onNova={nova} onRemover={setRemovendo} onFechar={onFechar} />
      ))}

      {remover && (
        <div className="rv-modal-fundo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setRemovendo(null); }}>
          <CamadaModal fechar={() => setRemovendo(null)} className="rv-modal rv-modal--confirmar" role="alertdialog" aria-modal="true" aria-label={`Remover ${remover.nome}`}>
            <header className="rv-modal-cab"><h2>Remover Trama</h2><button type="button" className="rv-modal-fechar" aria-label="Fechar" onClick={() => setRemovendo(null)}>×</button></header>
            <div className="rv-modal-corpo"><p>Remover <strong>{remover.nome}</strong> da cena? Esta ação não pode ser desfeita.</p></div>
            <footer className="rv-modal-rodape">
              <button type="button" className="botao botao--neutro botao--ghost botao--m" onClick={() => setRemovendo(null)}>Cancelar</button>
              <button type="button" className="botao botao--vermelho botao--outline botao--m" onClick={() => { setRemovendo(null); dados.remover(remover.id); }}>Remover</button>
            </footer>
          </CamadaModal>
        </div>
      )}
    </>
  );
}
