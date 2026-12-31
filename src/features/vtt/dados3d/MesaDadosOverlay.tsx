"use client";

/**
 * A MESA é a bandeja. Montado uma vez, como filho de `.rv-palco`
 * (o mapa em tela cheia) — enquanto ninguém pediu uma rolagem
 * (`usePedidoMesaDados().pedido` nulo) não desenha nada, nem monta o
 * `WebGLRenderer`.
 *
 * `pointer-events: none` (via CSS) de propósito: os dados são só
 * espetáculo, o mapa por baixo continua clicável/arrastável enquanto
 * eles caem.
 *
 * DICE-01 — o overlay sai do palco e vai para o `body`, por portal.
 *
 * Antes era filho de `.rv-palco`, que é `overflow: hidden`: o recorte
 * mantinha os dados longe da barra de ferramentas e do painel, mas
 * também os escondia atrás de qualquer janela aberta, e confinava a
 * queda a uma faixa à direita para que nenhum dado assentasse embaixo
 * da janela "Rolar Dados" — não havia como ver o resultado.
 *
 * Indo para o `body` acima de tudo, o problema que motivava o recorte
 * deixa de existir: o dado que cai sobre uma janela aparece SOBRE ela.
 * E continua sem bloquear nada, porque `pointer-events: none` vale para
 * a camada inteira — cobrir um controle por um instante é diferente de
 * impedir o clique nele.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { ArenaDaMao, cenaDaMao, prepararMao } from "./ArenaDaMao";
import { ArenaSobDemanda } from "./ArenaSobDemanda";
import type { PhysicsDieResult } from "./ArenaDados";
import { aoMexerNaMao, mesmosDados, type DadoNaMao, type OndeEsta } from "./maoDeDados";
import { usePedidoMesaDados } from "./ContextoMesaDados";
import { DadosDosOutros } from "./DadosDosOutros";
import { DEPOIS_DA_ESCOLHA_MS, ESPERA_DA_ESCOLHA_MS, aoDecidirDado } from "./escolhaDeDados";
import { criarGravador, juntarLotes, type CanalDeDados, type LoteDeDados } from "./transmissao";
import "./mesa-dados.css";

/** Quanto tempo os dados ficam parados na mesa, legíveis, antes de sumir. */
const TEMPO_LEITURA_MS = 3000;
/** Janela final desse tempo em que eles se apagam, em vez de sumir seco. */
const TEMPO_SAIDA_MS = 320;
/** Soltou e a rolagem não veio (a ação foi recusada): os dados voltam para a mão. */
const SEM_LANCE_MS = 1500;

interface NaMao { chave: string; tokenId: string; dados: DadoNaMao[]; ha: number; guardou?: true; /** Rolagem que saiu desta mão. */ token?: number }
let proximaMao = 1;

export function MesaDadosOverlay({ zoomMapa, canal, assistir = true, oculto = false, onde }: {
  zoomMapa?: number;
  canal?: CanalDeDados;
  /** `false`: transmite o que rola aqui, mas não mostra o que os outros rolam. */
  assistir?: boolean;
  /** Rola e transmite sem desenhar aqui: os dados aparecem só na mesa. */
  oculto?: boolean;
  /** Acha o token na tela: com isto, os dados de quem segura o botão giram em volta dele. */
  onde?: OndeEsta;
} = {}) {
  const ctx = usePedidoMesaDados();
  const [saindo, setSaindo] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const token = ctx?.pedido?.token;

  // Reivindica o palco enquanto esta arena estiver montada — assim o
  // provedor sabe que NÃO precisa desenhar a dele por cima da página.
  const reivindicar = ctx?.reivindicarPalco;
  useEffect(() => reivindicar?.(), [reivindicar]);

  useEffect(() => {
    setSaindo(false);
    return () => { timersRef.current.forEach(clearTimeout); timersRef.current = []; };
  }, [token]);

  // Portal só existe depois da hidratação; no servidor não há `body`.
  const [montado, setMontado] = useState(false);
  useEffect(() => { setMontado(true); }, []);

  const pedidoAtual = ctx?.pedido ?? null;
  const ondeRef = useRef(onde);
  ondeRef.current = onde;
  const gravar = useCallback<NonNullable<ComponentProps<typeof ArenaSobDemanda>["gravar"]>>((meiaX, meiaZ, estilo) => {
    const guardar = pedidoAtual?.opcoes?.guardar;
    if (!canal || !pedidoAtual || (pedidoAtual.visibilidade !== "public" && !guardar)) return null;
    const dados = pedidoAtual.dice.map(({ sides, accent, corpo }) => ({ sides, ...(accent ? { accent } : {}), ...(corpo ? { corpo } : {}) }));
    const guardados: LoteDeDados[] = [];
    guardar?.(() => { for (const l of juntarLotes(guardados)) canal.publicar(l); });
    const mao = pedidoAtual.opcoes?.mao, lugar = mao ? ondeRef.current?.(mao) : null;
    return criarGravador(canal.campaignId, crypto.randomUUID(), { ...(mao && lugar && !lugar.oculto ? { mao } : {}), dados, accent: pedidoAtual.accent, estilo, meiaX, meiaZ, ...(pedidoAtual.opcoes?.escolha ? { escolha: true as const } : {}) },
      (l) => (guardar ? guardados.push(l) : canal.publicar(l)));
  }, [canal, pedidoAtual]);

  const assentou = useRef(0);
  const finalizar = ctx?.finalizarPedido;
  /** Sai depois de `ms`, apagando no fim. */
  const sairEm = useCallback((qual: number, ms: number) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [
      setTimeout(() => setSaindo(true), Math.max(ms - TEMPO_SAIDA_MS, 0)),
      setTimeout(() => finalizar?.(qual), ms),
    ];
  }, [finalizar]);
  const escolha = !!pedidoAtual?.opcoes?.escolha;
  useEffect(() => {
    if (!token || !escolha) return;
    return aoDecidirDado((i) => { if (assentou.current === token) sairEm(token, i === null ? TEMPO_SAIDA_MS : DEPOIS_DA_ESCOLHA_MS); });
  }, [token, escolha, sairEm]);
  const darLugar = useCallback(() => { if (token && assentou.current === token) finalizar?.(token); }, [token, finalizar]);


  // ── Dados na mão ──────────────────────────────────────────────────
  const [mao, setMao] = useState<NaMao | null>(null);
  const temMao = !!onde && !oculto;
  useEffect(() => { if (temMao) void prepararMao(); }, [temMao]);
  const vivos = useRef({ token, darLugar, canal });
  vivos.current = { token, darLugar, canal };
  useEffect(() => {
    if (!temMao) return;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const guardar = (tokenId: string) => {
      setMao((m) => (m && m.tokenId === tokenId && !m.token ? { ...m, guardou: true } : m));
      const { canal: c } = vivos.current;
      c?.publicar({ v: 1, campaignId: c.campaignId, mao: { t: "desiste", tokenId } });
      clearTimeout(relogio);
      relogio = setTimeout(() => setMao((m) => (m?.guardou ? null : m)), 180);
    };
    const parar = aoMexerNaMao((g) => {
      if (g.t === "segura") {
        const { token: caindo, darLugar: abrir, canal: c } = vivos.current, cena = cenaDaMao(), lugar = ondeRef.current?.(g.mao.tokenId);
        // Dados ainda rolando não saem do caminho: esta rolagem vai para a fila.
        if (!cena || !lugar || (caindo && assentou.current !== caindo)) return;
        clearTimeout(relogio);
        abrir();
        setMao({ chave: `mao-${proximaMao++}`, tokenId: g.mao.tokenId, dados: g.mao.dados, ha: g.ha });
        if (c && !lugar.oculto) c.publicar({ v: 1, campaignId: c.campaignId, mao: { t: "segura", ...g.mao, estilo: cena.estilo(), ...cena.meiaArena(window.innerWidth, window.innerHeight), ha: Math.round(g.ha) } });
      } else if (g.t === "desiste") guardar(g.tokenId);
      else { clearTimeout(relogio); relogio = setTimeout(() => guardar(g.tokenId), SEM_LANCE_MS); }
    });
    return () => { parar(); clearTimeout(relogio); };
  }, [temMao]);
  /** Com um clique curto não houve mão: os dados saem do token assim mesmo. */
  const pedidoDaMao = useMemo<NaMao | null>(() => {
    const id = pedidoAtual?.opcoes?.mao;
    if (!pedidoAtual || !id || oculto || !cenaDaMao() || !ondeRef.current?.(id)) return null;
    return { chave: `pedido-${pedidoAtual.token}`, tokenId: id, ha: 0, token: pedidoAtual.token, dados: pedidoAtual.dice.map((d) => ({ lados: d.sides, cor: d.accent ?? pedidoAtual.accent, ...(d.corpo ? { brasa: true as const } : {}) })) };
  }, [pedidoAtual, oculto]);
  const desta = mao && !mao.guardou && pedidoAtual && pedidoDaMao && mao.tokenId === pedidoDaMao.tokenId && (!mao.token || mao.token === token) && mesmosDados(mao.dados, pedidoAtual.dice);
  const sessao = pedidoAtual ? (desta ? mao : pedidoDaMao) : mao?.token ? null : mao;
  useEffect(() => { setMao((m) => (!m ? m : m.token ? (m.token === token ? m : null) : token && desta ? { ...m, token } : m)); }, [token, desta]);

  if (!ctx || !montado) return null;
  const pedido = pedidoAtual;

  const aoAssentar = (results: PhysicsDieResult[]) => {
    if (!pedido) return;
    // Resolve JÁ — quem pediu (o pool no painel) atualiza o número na
    // hora. A mesa só continua mostrando os dados parados mais um
    // instante, pro efeito não sumir no mesmo frame em que assenta.
    ctx.resolverPedido(pedido.token, results);
    assentou.current = pedido.token;
    sairEm(pedido.token, escolha ? ESPERA_DA_ESCOLHA_MS : TEMPO_LEITURA_MS);
  };

  return <>
    {canal && assistir && <DadosDosOutros canal={canal} mesaOcupada={!!pedido || !!sessao} onde={onde} leituraMs={TEMPO_LEITURA_MS} saidaMs={TEMPO_SAIDA_MS} onChegou={darLugar} />}
    {sessao && createPortal(
      <div className="rv-mesa-dados-overlay" data-saindo={(pedido && saindo) || undefined} aria-hidden="true">
        <ArenaDaMao key={sessao.chave} tokenId={sessao.tokenId} dados={sessao.dados} ha={sessao.ha} onde={onde!} desistiu={sessao.guardou} escolha={escolha}
          lance={pedido ? { dados: pedido.dice, forca: pedido.forca, gravar } : undefined}
          onParou={(faces) => { if (pedido) aoAssentar(pedido.dice.map((d, i) => ({ ...d, value: faces[i] }))); }} />
      </div>,
      document.body,
    )}
    {pedido && !sessao && createPortal(
    <div className="rv-mesa-dados-overlay" data-saindo={saindo || undefined} data-oculto={oculto || undefined} aria-hidden="true">
      <ArenaSobDemanda
        dice={pedido.dice}
        rollToken={pedido.token}
        accent={pedido.accent}
        perfil="mesa"
        forca={pedido.forca}
        zoomMapa={zoomMapa}
        onSettled={aoAssentar}
        gravar={gravar}
        escolha={escolha}
      />
    </div>,
    document.body,
  )}
  </>;
}
