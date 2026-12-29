"use client";

/** As magias que duram e o que cada um carrega, sem combate. Cada mudança chega pelo registro da mesa. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { aplicarNoCombateAction, conferirForaAction, linhasForaAction } from "../acoes/combateActions";
import type { Comando } from "../ferramentas/controlador";
import type { Efeito } from "./efeitos";
import { type Corpos, MAGIA_FORA, sobrou, somarMudancas } from "./fora";
import type { Postura } from "./estado";
import { type ComandoCombate, ehDeEfeito } from "./modelo";

interface Linha { id: string; created_at: string; payload: Record<string, unknown> }
const NADA: { efeitos: Efeito[]; corpos: Corpos } = { efeitos: [], corpos: {} };

export function useEfeitosFora(p: { campaignId: string; sceneId: string | null; emCombate: boolean; usuarioId: string | null; /** Só na mesa do narrador, que lê as condições de todos. */ condicoesDe: ((id: string) => readonly string[] | null) | null; registrar: (c: Comando) => void; onErro: (e: string) => void }) {
  const { campaignId, sceneId, emCombate } = p, { logs } = useCampaignSession(), ref = useRef(p);
  ref.current = p;
  const [lidas, setLidas] = useState<{ cena: string; linhas: Linha[] } | null>(null);
  const reler = useCallback(async () => {
    if (!sceneId || ref.current.emCombate) return;
    const linhas = await linhasForaAction({ campaignId, sceneId }).catch(() => null);
    if (linhas && ref.current.sceneId === sceneId) setLidas({ cena: sceneId, linhas });
  }, [campaignId, sceneId]);
  useEffect(() => { void reler(); }, [reler, emCombate]);

  const novas = useMemo(() => logs.filter((l) => (l.type as string) === MAGIA_FORA && (l.payload as Record<string, unknown>).sceneId === sceneId) as unknown as Linha[], [logs, sceneId]);
  const chave = novas.map((l) => l.id).join();
  /** A Postura aparece na hora; o registro alcança depois. */
  const [previa, setPrevia] = useState<Readonly<Record<string, Postura | null>>>({});
  const { efeitos, corpos: gravados } = useMemo(() => {
    if (emCombate || !sceneId) return NADA;
    const todas = new Map([...(lidas?.cena === sceneId ? lidas.linhas : []), ...novas].map((l) => [l.id, l]));
    return somarMudancas([...todas.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map((l) => l.payload));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, lidas, sceneId, emCombate]);

  const corpos: Corpos = useMemo(() => ({ ...gravados, ...Object.fromEntries(Object.entries(previa).map(([id, postura]) => [id, { ...gravados[id], postura }])) }), [gravados, previa]);

  // A condição saiu pela ficha ou pelo cartão do token: some também daqui. O servidor confere antes de tirar.
  const sobra = p.condicoesDe ? JSON.stringify(sobrou(gravados, p.condicoesDe)) : "{}";
  useEffect(() => {
    if (sobra === "{}" || !sceneId || emCombate) return;
    const r = setTimeout(() => void conferirForaAction({ campaignId, sceneId }).then(reler, () => undefined), 1200);
    return () => clearTimeout(r);
  }, [sobra, campaignId, sceneId, emCombate, reler]);

  /** Encerrar, gastar Durabilidade, marcar, mudar a Postura ou tirar um bônus: com Desfazer. */
  const comandar = useCallback((c: Extract<ComandoCombate, { t: "porEfeito" | "mudarEfeito" | "tirarEfeito" | "postura" | "marca" | "tirarMarca" | "mudarEstado" }>) => {
    const antes = ehDeEfeito(c) && c.t !== "porEfeito" ? efeitos.find((e) => e.id === c.efeitoId) ?? null : null;
    if (!sceneId || (ehDeEfeito(c) && c.t !== "porEfeito" && !antes)) return;
    const mandar = async (comando: ComandoCombate) => {
      const minha = comando.t === "postura" ? { [comando.id]: comando.qual } : null;
      if (minha) setPrevia((x) => ({ ...x, ...minha }));
      const r = await aplicarNoCombateAction({ campaignId, sceneId, comando }).catch(() => ({ ok: false as const, erro: "Falha de rede: nada mudou." }));
      if (r.ok) await reler(); else ref.current.onErro(r.erro);
      // Só sai se nenhuma outra Postura foi escolhida no meio.
      if (comando.t === "postura") setPrevia(({ [comando.id]: agora, ...resto }) => (agora === comando.qual || agora === undefined ? resto : { ...resto, [comando.id]: agora }));
    };
    void mandar(c);
    if (c.t === "postura") {
      const volta: ComandoCombate = { t: "postura", id: c.id, qual: corpos[c.id]?.postura ?? null };
      ref.current.registrar({ rotulo: "Postura", autorId: ref.current.usuarioId ?? "", executar: () => mandar(c), desfazer: () => mandar(volta) });
      return;
    }
    if (!ehDeEfeito(c)) {
      const meu = corpos[c.id], marca = c.t === "tirarMarca" ? meu?.marcas?.find((m) => m.id === c.marcaId) : null;
      const volta: ComandoCombate | null = marca ? { t: "marca", id: c.id, marca } : c.t === "mudarEstado" && c.mudar.caidas ? { t: "mudarEstado", id: c.id, mudar: { caidas: meu?.caidas ?? [] } } : null;
      // Soltar alguém tira a condição dele: para segurar de novo, só agarrando.
      if (volta) ref.current.registrar({ rotulo: marca ? marca.nome : "pegar do chão", autorId: ref.current.usuarioId ?? "", executar: () => mandar(c), desfazer: () => mandar(volta) });
      return;
    }
    ref.current.registrar({ rotulo: c.t === "tirarEfeito" ? "encerrar a magia" : "magia", autorId: ref.current.usuarioId ?? "", executar: () => mandar(c), desfazer: async () => { if (antes) await mandar({ t: "porEfeito", efeito: antes }); } });
  }, [campaignId, sceneId, efeitos, corpos, reler]);

  return { efeitos, corpos, comandar };
}
