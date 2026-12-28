"use client";

/** Liga a mesa ao combate: comandos, desfazer e a volta das mudanças feitas na ficha. */

import { useCallback, useEffect, useRef } from "react";
import { subscribeToCampaignCharactersRealtime } from "@/lib/realtime/tableRealtime";
import type { Character } from "@/lib/character";
import type { TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import {
  aplicarNoCombateAction, comecarCombateAction, elencoDoCombateAction, restaurarCombateAction, sincronizarCombateAction,
} from "../acoes/combateActions";
import { atenderPedidoAction } from "../acoes/corpoActions";
import type { Comando } from "../ferramentas/controlador";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { EstadoTrilha, Lado } from "./modelo";
import { IMPULSO } from "./arsenalNoMapa";
import { CONDICOES_DO_COMBATE, type Espelho, espelhoDaFicha, mesmoEspelho } from "./estado";
import { trilhaDeJson, trilhaParaJson } from "./serializacao";
import type { FilaDoCombate, Resposta } from "./fila";
import { type ComandoCombate, alvoDoComando, aplicarComando, ehDeEfeito, ehDoNarrador } from "./modelo";

export type RespostaDoServidor = { ok: true; dados: TrilhaPersistida | null } | { ok: false; erro: string };
const lida = (r: RespostaDoServidor): Resposta => r.ok
  ? { ok: true, guardada: { estado: r.dados ? trilhaDeJson(r.dados.estado) : null, revisao: r.dados?.revision ?? 0 } }
  : r;

const chaveDoUltimo = (sceneId: string) => `rv-combate-encerrado:v1:${sceneId}`;
/** O último combate encerrado nesta cena, por este navegador — a janela oferece voltar a ele. */
export function ultimoCombate(sceneId: string | null): EstadoTrilha | null {
  if (!sceneId || typeof window === "undefined") return null;
  try { return trilhaDeJson(JSON.parse(window.localStorage.getItem(chaveDoUltimo(sceneId)) ?? "null")); } catch { return null; }
}
export function guardarUltimoCombate(sceneId: string, estado: EstadoTrilha | null): void {
  try {
    if (estado) window.localStorage.setItem(chaveDoUltimo(sceneId), JSON.stringify(trilhaParaJson(estado)));
    else window.localStorage.removeItem(chaveDoUltimo(sceneId));
  } catch { /* sem armazenamento, só não oferece voltar */ }
}

const ROTULO: Partial<Record<ComandoCombate["t"], string>> = {
  pa: "PA", reacoes: "Reações", acao: "ação", mover: "deslocamento", encerrar: "encerrar turno",
  mudarEfeito: "magia", tirarEfeito: "encerrar a magia", chamar: "chamar as armas", acender: "Fio Flamejante", impulso: "Impulso de Abate",
  postura: "Postura", preparar: "preparar turno", gatilho: "agir agora", marca: "ajuste", tirarMarca: "ajuste", mudarEstado: "combate", conter: "conter o sangramento", pedir: "ajuda", abrirFim: "fim da rodada", fecharFim: "fim da rodada",
  lentos: "passar para os lentos", rodada: "passar a rodada", tregua: "trégua", retomar: "voltar da trégua",
};

export function useCombate(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha | null; fila: FilaDoCombate; narrador: boolean; usuarioId: string | null;
  tokenPorId: ReadonlyMap<string, TokenApresentacao>; carregada: boolean;
  podeComandar: (tokenId: string) => boolean; registrar: (c: Comando) => void; onErro: (e: string) => void;
}) {
  const ref = useRef(p);
  ref.current = p;
  const { campaignId, fila } = p;
  const emCombate = !!p.trilha;

  /** Aplica já e confirma depois, sem entrar no histórico. */
  const aplicar = useCallback((c: ComandoCombate): boolean => {
    const { sceneId } = ref.current;
    if (!sceneId) return false;
    return fila.pedir((e) => aplicarComando(e, c), async () => lida(await aplicarNoCombateAction({ campaignId, sceneId, comando: c })));
  }, [campaignId, fila]);

  /** O que mexe na ficha de alguém: o servidor responde com o combate já em dia. */
  /** Termina quando o servidor respondeu. */
  const pelaFicha = useCallback((enviar: (onde: { campaignId: string; sceneId: string }) => Promise<RespostaDoServidor>): Promise<void> => new Promise((pronto) => {
    const { sceneId } = ref.current;
    if (!sceneId) { pronto(); return; }
    const entrou = fila.pedir((e) => e, async () => {
      try {
        const r = await enviar({ campaignId, sceneId });
        return r.ok && !r.dados ? { ok: true, guardada: { estado: fila.atual(), revisao: fila.revisao() } } : lida(r);
      } finally { setTimeout(pronto, 0); }
    }, true);
    if (!entrou) pronto();
  }), [campaignId, fila]);

  /** Volta a mesa inteira a um estado guardado: só o relógio do narrador usa. */
  const voltarPara = useCallback((estado: EstadoTrilha) => {
    const { sceneId } = ref.current;
    if (sceneId) fila.pedir(() => estado, async () => lida(await restaurarCombateAction({ campaignId, sceneId, estado: trilhaParaJson(estado) })));
  }, [campaignId, fila]);

  /** Aplica e devolve o par para o histórico; `null` = nada mudou. */
  const fazer = useCallback((c: ComandoCombate): Pick<Comando, "executar" | "desfazer"> | null => {
    const antes = fila.atual();
    if (!antes || !aplicar(c)) return null;
    const participante = antes.participantes.find((x) => x.id === alvoDoComando(c));
    return {
      executar: async () => { aplicar(c); },
      desfazer: async () => {
        if (ehDoNarrador(c)) voltarPara(antes);
        // Um efeito volta como estava: a mesa pode ter andado desde então.
        else if (ehDeEfeito(c)) { const { efeitos } = antes, e = c.t === "porEfeito" ? null : efeitos.find((x) => x.id === c.efeitoId); if (e) aplicar({ t: "porEfeito", efeito: e }); }
        else if (participante) {
          aplicar({ t: "restaurar", rodada: antes.rodada, participante });
          // A lâmina apaga, e o Impulso volta a esperar.
          if (c.t === "acender") aplicar({ t: "tirarEfeito", efeitoId: `fio:${c.arma.id}` });
          const impulso = c.t === "impulso" ? antes.efeitos.find((x) => x.magia === IMPULSO && x.em === c.id) : null;
          if (impulso) aplicar({ t: "porEfeito", efeito: impulso });
        }
      },
    };
  }, [aplicar, fila, voltarPara]);

  const comandar = useCallback((c: ComandoCombate) => {
    const feito = fazer(c);
    if (feito) ref.current.registrar({ rotulo: ROTULO[c.t] ?? "combate", autorId: ref.current.usuarioId ?? "", ...feito });
  }, [fazer]);

  const mudarElenco = useCallback((m: { entram?: string[]; saem?: string[] }) => {
    const { sceneId } = ref.current;
    if (!sceneId) return;
    const saem = new Set(m.saem ?? []);
    fila.pedir(
      (e) => (saem.size === 0 ? e : { ...e, participantes: e.participantes.filter((x) => !saem.has(x.id)), agindoId: saem.has(e.agindoId ?? "") ? null : e.agindoId }),
      async () => lida(await elencoDoCombateAction({ campaignId, sceneId, ...m })), true,
    );
  }, [campaignId, fila]);

  const comecar = useCallback(async (tokenIds: string[], surpreende: Lado | null): Promise<string | null> => {
    const { sceneId } = ref.current;
    if (!sceneId) return "Cena indisponível.";
    const r = lida(await comecarCombateAction({ campaignId, sceneId, tokenIds, surpreende }));
    if (!r.ok) return r.erro;
    guardarUltimoCombate(sceneId, null);
    fila.receber(r.guardada);
    fila.avisar();
    return null;
  }, [campaignId, fila]);

  const retomarEncerrado = useCallback(async (): Promise<string | null> => {
    const { sceneId } = ref.current;
    const estado = ultimoCombate(sceneId);
    if (!sceneId || !estado) return "Não há combate para retomar.";
    const r = lida(await restaurarCombateAction({ campaignId, sceneId, estado: trilhaParaJson(estado) }));
    if (!r.ok) return r.erro;
    guardarUltimoCombate(sceneId, null);
    fila.receber(r.guardada);
    fila.avisar();
    return null;
  }, [campaignId, fila]);

  // Token apagado do mapa sai do combate. Só o narrador escreve, senão
  // cada janela aberta pediria a mesma coisa.
  useEffect(() => {
    if (!emCombate || !p.narrador || !p.carregada || fila.ocupada()) return;
    const saem = p.trilha!.participantes.filter((x) => !p.tokenPorId.has(x.id)).map((x) => x.id);
    if (saem.length > 0 && saem.length < p.trilha!.participantes.length) mudarElenco({ saem });
  }, [emCombate, p.narrador, p.carregada, p.trilha, p.tokenPorId, fila, mudarElenco]);

  // A ficha mudou por fora da barra (ataque, Console, chat). O narrador
  // responde primeiro; quem joga só se a mesa estiver sem narrador.
  useEffect(() => {
    if (!emCombate) return;
    const relogios = new Map<string, ReturnType<typeof setTimeout>>();
    const conferir = (tokenId: string, pa: number, reacoes: number, espelho: Espelho) => {
      relogios.delete(tokenId);
      const { sceneId } = ref.current;
      const q = fila.atual()?.participantes.find((x) => x.id === tokenId);
      if (!sceneId || !q || (q.paGasto === pa && q.reacoesGastas === reacoes && mesmoEspelho(q.estado, espelho))) return;
      if (fila.ocupada()) { relogios.set(tokenId, setTimeout(() => conferir(tokenId, pa, reacoes, espelho), 700)); return; }
      fila.pedir((e) => e, async () => lida(await sincronizarCombateAction({ campaignId, sceneId, tokenId })), true);
    };
    const sair = subscribeToCampaignCharactersRealtime({
      campaignId,
      onChange: (evento) => {
        const linha = evento.new as { id?: string; payload?: { estado_jogo?: { pa_gastos?: number; reacoes_usadas?: number } } } | undefined;
        const jogo = linha?.payload?.estado_jogo;
        if (!linha?.id || !jogo) return;
        for (const t of ref.current.tokenPorId.values()) {
          if (t.characterId !== linha.id || !ref.current.podeComandar(t.id)) continue;
          clearTimeout(relogios.get(t.id));
          relogios.set(t.id, setTimeout(() => conferir(t.id, jogo.pa_gastos ?? 0, jogo.reacoes_usadas ?? 0, espelhoDaFicha(linha.payload as unknown as Character)), ref.current.narrador ? 800 : 1800));
        }
      },
    });
    return () => { for (const r of relogios.values()) clearTimeout(r); sair(); };
  }, [emCombate, campaignId, fila]);

  // Condição ou PV mudados pelo mapa, e o que alguém fez por outra pessoa:
  // só a mesa do narrador escreve, uma tentativa por mudança.
  const vistos = useRef(new Set<string>()), tentativas = useRef(new Map<string, number>());
  useEffect(() => {
    if (!p.trilha || !p.narrador || !p.carregada) return;
    const uma = (chave: string, f: () => void) => { if (vistos.current.has(chave)) return; vistos.current.add(chave); f(); };
    for (const q of p.trilha.participantes) {
      const t = p.tokenPorId.get(q.id);
      for (const x of q.estado.pedidos) uma(x.id, () => pelaFicha(async (onde) => {
        const n = (tentativas.current.get(x.id) ?? 0) + 1, r = await atenderPedidoAction({ ...onde, tokenId: q.id, pedidoId: x.id }).catch(() => ({ ok: false as const, erro: "Falha de rede: a ficha não mudou." }));
        tentativas.current.set(x.id, n);
        if (!r.ok && n < 3) vistos.current.delete(x.id);
        return r;
      }));
      if (!t) continue;
      const doMapa = CONDICOES_DO_COMBATE.filter((s) => (t.condicoes as string[]).includes(s)).join(), daqui = CONDICOES_DO_COMBATE.filter((s) => q.estado.cond[s]).join();
      const caiu = t.pv !== null && t.pv <= 0 && !!t.pvMax, igual = doMapa === daqui && (t.characterId ? !caiu || !!q.estado.queda : t.pv === null || caiu === !!q.estado.queda);
      if (igual) { for (const c of [...vistos.current]) if (c.startsWith(`${q.id}|`)) vistos.current.delete(c); continue; }
      const chave = `${q.id}|${doMapa}|${caiu}`;
      if (vistos.current.has(chave)) continue;
      vistos.current.add(chave);
      setTimeout(() => pelaFicha((onde) => sincronizarCombateAction({ ...onde, tokenId: q.id })), 900);
    }
  }, [p.trilha, p.narrador, p.carregada, p.tokenPorId, pelaFicha]);

  return { pelaFicha, comandar, fazer, mudarElenco, comecar, retomarEncerrado, voltarPara };
}
