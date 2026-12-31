"use client";

/**
 * O Desafio de Acesso na mesa: junta os desafios da cena com a porta
 * clicada, quem opera e as janelas. `VttClient` só passa o que é dele e
 * monta `camada`.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { lerOperadorDaPortaAction, type OperadorDaPorta } from "../../acoes/desafioActions";
import { tentativasPorAcao } from "../../dominio/desafioAcesso";
import type { EstadoPorta } from "../../dominio/paredes";
import { portaAoAlcance, type PortaNoMapa } from "../../dominio/visao";
import type { useMarcadoresDaCampanha } from "../useMarcadoresDaCampanha";
import type { useParedesDaCena } from "../useParedesDaCena";
import { CartaoPortaTrancada, JanelaAcessar } from "./JanelaAcessar";
import { CartaoContramedida, JanelaNarrador, ListaDeModelos, type GravarDesafio } from "./JanelaNarrador";
import { useDesafiosDaCena } from "./useDesafiosDaCena";
import { NOME_DA_PORTA, type PontoDaProva } from "../../combate/prova";

/** Total do marcador criado pela Contramedida: o "breve" do capítulo de Marcadores, igual ao formulário. */
const SEGMENTOS_DO_ALARME = 4;
export interface TokenOperador { id: string; sigla: string; q: number; r: number }
type Tela = { id: string; tela: "cartao" | "janela" | "lista"; ajustando?: boolean; tokenId?: string };

export function useAcessoNaMesa({ campaignId, sceneId, narrador, portas: soPortas, pontos, paredes, operadores, preferido, naTela, assentar, marcadores, usarPorta, onErro, onArrombar }: {
  campaignId: string; sceneId: string | null;
  /** Tela do narrador; falso também quando ele "vê como" um personagem. */
  narrador: boolean;
  portas: readonly PortaNoMapa[];
  /** Pontos de Interesse: podem ter desafio como uma porta. */
  pontos: readonly { id: string; nome: string; q: number; r: number }[];
  paredes: Pick<ReturnType<typeof useParedesDaCena>, "aplicarPorta" | "versaoDesafios" | "versaoVolta" | "reler">;
  /** Tokens que esta pessoa controla. */
  operadores: readonly TokenOperador[];
  /** Token selecionado: opera ele, quando alcança a porta. */
  preferido: string | null;
  naTela: (centro: { q: number; r: number }) => { x: number; y: number } | null;
  /** Termina o movimento em curso: o servidor mede pela posição gravada. */
  assentar: () => Promise<unknown>;
  marcadores: Pick<ReturnType<typeof useMarcadoresDaCampanha>, "marcadores" | "criar" | "remover">;
  usarPorta: (id: string, estado: EstadoPorta) => Promise<{ ok: boolean; erro?: string }>;
  onErro: (erro: string | null) => void;
  /** Abre o teste de Arrombar de quem está na porta ou no ponto. */
  onArrombar: (tokenId: string, alvo: PontoDaProva & { ancora: { x: number; y: number } }) => void;
}) {
  const banco = useDesafiosDaCena({ campaignId, sceneId, versao: paredes.versaoDesafios, versaoVolta: paredes.versaoVolta, onPorta: paredes.aplicarPorta, onRecusa: paredes.reler });
  const { desafios } = banco;
  /** O ponto entra como uma porta sem parede: trancada enquanto o desafio dele não foi superado. */
  const nomeDoPonto = useMemo(() => new Map(pontos.map((p) => [p.id, p.nome])), [pontos]);
  const portas = useMemo<readonly PortaNoMapa[]>(() => [...soPortas, ...pontos.map((p) => {
    const d = desafios.get(p.id);
    return { abertura: { id: p.id, estado: d && !d.superado ? "trancada" : "fechada" }, centro: { q: p.q, r: p.r } } as unknown as PortaNoMapa;
  })], [soPortas, pontos, desafios]);
  const [aberto, setAberto] = useState<Tela | null>(null);
  const [operador, setOperador] = useState<{ chave: string; dados: OperadorDaPorta } | null>(null);
  const [auxilios, setAuxilios] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [riscos, setRiscos] = useState<ReadonlyMap<string, ReadonlySet<string>>>(() => new Map());
  const [disparadas, setDisparadas] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => { setAberto(null); }, [sceneId, narrador]);
  // A Contramedida que dispara enquanto o narrador "vê como" alguém espera ele voltar.
  useEffect(() => { setDisparadas(new Set()); setRiscos(new Map()); setAuxilios(new Map()); }, [sceneId]);

  // O que mudou desde a última leitura: Contramedida que acabou de disparar, tentativas que recomeçaram.
  const antesRef = useRef(new Map<string, { tolerancia: number; leituras: number }>());
  useEffect(() => {
    const antes = antesRef.current;
    antesRef.current = new Map([...desafios].map(([id, d]) => [id, { tolerancia: d.tolerancia, leituras: d.leituras.length }]));
    for (const [id, d] of desafios) {
      const a = antes.get(id);
      if (!a) continue;
      if (a.tolerancia > 0 && d.tolerancia === 0) setDisparadas((s) => new Set(s).add(id));
      else if (d.tolerancia > 0) setDisparadas((s) => { if (!s.has(id)) return s; const n = new Set(s); n.delete(id); return n; });
      if (d.leituras.length < a.leituras) setRiscos((r) => { if (!r.has(id)) return r; const n = new Map(r); n.delete(id); return n; });
    }
  }, [desafios]);

  const porta = aberto ? portas.find((p) => p.abertura.id === aberto.id) ?? null : null;
  const desafio = aberto ? desafios.get(aberto.id) ?? null : null;
  const fechar = useCallback(() => setAberto(null), []);

  // A porta sumiu (ou, para o jogador, o desafio dela).
  const perdida = !!aberto && (!porta || (!narrador && !desafio));
  useEffect(() => { if (perdida) setAberto(null); }, [perdida]);

  useEffect(() => {
    if (!aberto) return;
    const ouvir = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      fechar();
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [aberto, fechar]);

  // Perícia e kit de quem opera, da ficha gravada.
  const mecanica = desafio?.mecanica;
  const chave = aberto?.tokenId && mecanica !== undefined ? `${aberto.tokenId}:${mecanica}` : null;
  useEffect(() => {
    if (!chave || !aberto?.tokenId || mecanica === undefined) return;
    let vale = true;
    void lerOperadorDaPortaAction({ campaignId, tokenId: aberto.tokenId, mecanica }).then((r) => {
      if (!vale) return;
      if (r.ok) setOperador({ chave, dados: r.dados });
      else onErro(r.erro);
    }).catch(() => { if (vale) onErro("Falha de rede ao ler a ficha."); });
    return () => { vale = false; };
  }, [campaignId, chave, aberto?.tokenId, mecanica, onErro]);

  /** Clique do jogador na porta trancada. Devolve o aviso quando não abre nada. */
  const acessar = useCallback((id: string): string | null => {
    const p = portas.find((x) => x.abertura.id === id), d = desafios.get(id);
    if (!p || !d) return "Trancada";
    if (aberto?.id === id) { setAberto(null); return null; }
    const perto = operadores.filter((t) => portaAoAlcance(p, [t]));
    const quem = perto.find((t) => d.acoes[t.id]) ?? perto.find((t) => t.id === preferido) ?? perto[0];
    if (!quem) return "Fora de alcance";
    setAberto({ id, tela: d.acoes[quem.id] ? "janela" : "cartao", tokenId: quem.id });
    return null;
  }, [portas, desafios, aberto?.id, operadores, preferido]);

  const abrirNarrador = useCallback((id: string) => {
    setDisparadas((s) => { if (!s.has(id)) return s; const n = new Set(s); n.delete(id); return n; });
    setAberto({ id, tela: desafios.has(id) ? "janela" : "lista" });
  }, [desafios]);
  const dispensar = useCallback((id: string) => setDisparadas((s) => { const n = new Set(s); n.delete(id); return n; }), []);

  const abrirPorta = async (id: string) => {
    fechar();
    if (nomeDoPonto.has(id)) return;
    const r = await usarPorta(id, "aberta");
    if (!r.ok) onErro(r.erro ?? "A porta não mudou.");
  };

  let camada: ReactNode = null;
  const marcadorVivo = (id: string | null | undefined) => !!id && marcadores.marcadores.some((m) => m.id === id);
  const dizerErro = (r: { ok: boolean; erro?: string } | null) => { if (r && !r.ok) onErro(r.erro ?? "O desafio não mudou."); };
  const gravarDe = (p: PortaNoMapa): GravarDesafio => (patch, op) => {
    void banco.gravar(p.abertura.id, patch, {
      estado: op?.estado, desfazivel: op?.desfazivel ? p.abertura.estado ?? "fechada" : undefined,
    }).then(dizerErro);
  };
  const marcadorDe = (p: PortaNoMapa) => async () => {
    const r = await marcadores.criar({ tipo: "pressao", nome: "", total: SEGMENTOS_DO_ALARME });
    if (r.ok) gravarDe(p)({ marcadorId: r.dados.id }, { desfazivel: true });
    else onErro(r.erro);
  };
  const desfazer = (id: string) => {
    const marcador = desafios.get(id)?.narrador?.marcadorId ?? null;
    const volta = banco.voltar(id);
    void volta?.then((r) => {
      dizerErro(r);
      // Desfazer a criação do marcador tira o marcador junto.
      if (r.ok && marcador && r.dados.desafio?.narrador?.marcadorId !== marcador && marcadorVivo(marcador)) marcadores.remover(marcador);
    });
    if (volta && aberto?.tela === "lista") setAberto({ id, tela: "janela" });
  };

  if (aberto && porta && narrador) {
    const ponto = naTela(porta.centro), id = aberto.id, gravar = gravarDe(porta), estado = porta.abertura.estado ?? "fechada";
    camada = desafio && aberto.tela === "janela" ? (
      <JanelaNarrador key={`${id}:${aberto.ajustando ? "a" : "j"}`} desafio={desafio} estado={estado} porta={ponto}
        temMarcador={marcadorVivo(desafio.narrador?.marcadorId)} temDesfazer={banco.temDesfazer(id)} comecaAjustando={aberto.ajustando}
        onGravar={gravar} onMarcador={() => void marcadorDe(porta)()} onDesfazer={() => desfazer(id)} onPronto={() => banco.esquecerDesfazer(id)}
        onTrocarModelo={() => setAberto({ id, tela: "lista" })} onTirar={() => gravar(null, { desfazivel: true })} onAbrir={() => void abrirPorta(id)} onFechar={fechar} noPonto={nomeDoPonto.get(id)} />
    ) : (
      <ListaDeModelos desafio={desafio} porta={ponto} temDesfazer={banco.temDesfazer(id)}
        onEscolher={(g, doZero) => {
          // O desafio só vale com a porta trancada; a secreta continua escondida.
          gravar(g, { estado: estado === "secreta" ? undefined : "trancada", desfazivel: !!desafio });
          setAberto({ id, tela: "janela", ajustando: doZero });
        }}
        onVoltar={() => setAberto({ id, tela: "janela" })}
        onTirar={() => gravar(null, { desfazivel: true })}
        onDesfazer={() => desfazer(id)} onFechar={fechar} noPonto={nomeDoPonto.get(id)} />
    );
  } else if (aberto && porta && desafio && aberto.tokenId) {
    const id = aberto.id, tokenId = aberto.tokenId, ponto = naTela(porta.centro);
    const dados = operador?.chave === chave ? operador.dados : null, aux = auxilios.get(id) ?? 0;
    camada = aberto.tela === "cartao" && ponto ? (
      <CartaoPortaTrancada desafio={desafio} porta={ponto} operador={dados} auxilios={aux}
        onAuxilios={(n) => setAuxilios((m) => new Map(m).set(id, n))}
        onAcessar={() => setAberto({ id, tela: "janela", tokenId })} onFechar={fechar} noPonto={nomeDoPonto.get(id)}
        onArrombar={nomeDoPonto.has(id) ? undefined : () => { fechar(); onArrombar(tokenId, { id, nome: NOME_DA_PORTA, faz: "arrombar", ancora: ponto }); }} />
    ) : (
      <JanelaAcessar key={`${id}:${tokenId}`} desafio={desafio} trancada={porta.abertura.estado === "trancada"} porta={ponto}
        token={{ id: tokenId, sigla: operadores.find((t) => t.id === tokenId)?.sigla ?? "" }}
        tentativas={tentativasPorAcao(dados?.nivel ?? 0, aux)}
        riscos={riscos.get(id) ?? new Set()} onRiscos={(r) => setRiscos((m) => new Map(m).set(id, r))}
        onTentar={async (combinacao) => {
          await assentar();
          const r = await banco.tentar(id, tokenId, combinacao, aux);
          onErro(r.ok ? r.dados.aviso ?? null : r.erro);
          return r.ok;
        }}
        onEncerrar={async () => dizerErro(await banco.encerrar(id, tokenId))}
        onAbrir={() => void abrirPorta(id)} onFechar={fechar} noPonto={nomeDoPonto.get(id)} />
    );
  }

  const avisos = !narrador ? null : [...disparadas].map((id) => {
    const p = portas.find((x) => x.abertura.id === id), d = desafios.get(id), ponto = p && naTela(p.centro);
    if (!p || !d || !ponto || aberto?.id === id || d.tolerancia > 0 || p.abertura.estado !== "trancada") return null;
    return (
      <CartaoContramedida key={id} desafio={d} porta={ponto} temMarcador={marcadorVivo(d.narrador?.marcadorId)}
        onGravar={gravarDe(p)} onMarcador={() => void marcadorDe(p)()} onVer={() => abrirNarrador(id)} onFechar={() => dispensar(id)} />
    );
  });

  return { desafios, acessar, abrirNarrador, dispensar, camada: <>{avisos}{camada}</> };
}
