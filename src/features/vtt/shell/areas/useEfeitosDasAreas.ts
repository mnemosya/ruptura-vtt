"use client";

/** Fumaça e névoa das áreas: o que está escolhido, o ajuste da cena inteira e a gravação. */

import { useCallback, useEffect, useRef, useState } from "react";
import { EFEITO_NOVO, prazoAgora, rodadasQueFaltam, type Atmosfera, type EfeitoDeArea, type TipoEfeito } from "../../dominio/atmosfera";
import { origemMecanica, pegadaEfetiva } from "../../dominio/pegada";
import { origemDeAura } from "../../dominio/areaEfeito";
import { parametrosDaAreaPersistida, type AreaPersistidaBruta } from "../../dominio/areaPersistida";
import { corpoDoToken } from "../../dominio/semGrade";
import type { AreaNaMesa } from "../../mapa/nevoa/useNevoaDaCena";

/** O id da névoa espessa que cobre a cena inteira, entre as etiquetas. */
export const CENA_INTEIRA = "cena";

export interface AjusteDaCena { efeito: EfeitoDeArea; visivel: boolean; novo: boolean }

/** O prazo como está agora: o que já passou sai da conta. */
const agora = <T extends { rodadas: number | null; desde: number | null }>(e: T, rodada: number | null): T => ({ ...e, ...prazoAgora(rodadasQueFaltam(e, rodada), rodada) });

/** Fim do combate: quanto faltava fica guardado, e para de contar. */
export function pararPrazos(a: Atmosfera, rodada: number): Atmosfera {
  const parar = <T extends { rodadas: number | null; desde: number | null }>(e: T): T => ({ ...e, rodadas: rodadasQueFaltam(e, rodada), desde: null });
  return { ...a, efeitos: Object.fromEntries(Object.entries(a.efeitos).map(([id, e]) => [id, parar(e)])), nevoaDaCena: a.nevoaDaCena && parar(a.nevoaDaCena) };
}

export function useEfeitosDasAreas({ atmosfera, mudar, rodada, idsDasAreas, aoFalhar }: {
  atmosfera: Atmosfera;
  /** Parte sempre do que está valendo; `false` quando o servidor recusou. */
  mudar: (f: (a: Atmosfera) => Atmosfera) => Promise<boolean>;
  rodada: number | null;
  /** As que existem agora: efeito de área apagada não fica guardado. */
  idsDasAreas: () => ReadonlySet<string>;
  aoFalhar: () => void;
}) {
  const [escolhido, setEscolhido] = useState<EfeitoDeArea | null>(null);
  const [cena, setCena] = useState<AjusteDaCena | null>(null);
  /** Aberto pela etiqueta: ao terminar, nada fica escolhido para desenhar. */
  const [soAjuste, setSoAjuste] = useState(false);

  const escolher = useCallback((tipo: TipoEfeito | null) => { setCena(null); setSoAjuste(false); setEscolhido(tipo && EFEITO_NOVO[tipo]); }, []);
  /** Numa área nova, trocar de efeito troca a duração junto. */
  const ajustar = useCallback((e: EfeitoDeArea, editando: boolean) => setEscolhido((antes) =>
    antes && e.tipo !== antes.tipo && !editando ? { ...e, rodadas: EFEITO_NOVO[e.tipo].rodadas } : e), []);
  const abrirArea = useCallback((id: string) => {
    setCena(null);
    setSoAjuste(true);
    setEscolhido(atmosfera.efeitos[id] ? agora(atmosfera.efeitos[id], rodada) : null);
  }, [atmosfera.efeitos, rodada]);
  /** Depois de salvar ou cancelar, a próxima começa do padrão. Diz se havia algo escolhido. */
  const agoraRef = useRef({ escolhido, soAjuste });
  useEffect(() => { agoraRef.current = { escolhido, soAjuste }; }, [escolhido, soAjuste]);
  const recomecar = useCallback(() => {
    const havia = agoraRef.current;
    setEscolhido((e) => e && !havia.soAjuste ? EFEITO_NOVO[e.tipo] : null);
    setSoAjuste(false);
    return havia.escolhido !== null;
  }, []);
  const largar = useCallback(() => { setCena(null); setSoAjuste(false); setEscolhido(null); }, []);

  const gravar = useCallback(async (f: (a: Atmosfera) => Atmosfera) => { if (!await mudar(f)) aoFalhar(); }, [mudar, aoFalhar]);
  const guardarArea = useCallback((id: string) => {
    if (!escolhido && !atmosfera.efeitos[id]) return;
    const vivas = idsDasAreas();
    void gravar((a) => {
      const efeitos = Object.fromEntries(Object.entries(a.efeitos).filter(([x]) => x !== id && vivas.has(x)));
      return { ...a, efeitos: escolhido ? { ...efeitos, [id]: { ...escolhido, ...prazoAgora(escolhido.rodadas, rodada) } } : efeitos };
    });
  }, [escolhido, atmosfera.efeitos, idsDasAreas, gravar, rodada]);
  const esquecerArea = useCallback((id: string) => {
    if (atmosfera.efeitos[id]) void gravar((a) => ({ ...a, efeitos: Object.fromEntries(Object.entries(a.efeitos).filter(([x]) => x !== id)) }));
  }, [atmosfera.efeitos, gravar]);

  const abrirCena = useCallback(() => {
    const n = atmosfera.nevoaDaCena, prazo = n ? agora(n, rodada) : { rodadas: null, desde: null };
    setCena({ efeito: { ...EFEITO_NOVO.nevoa, rodadas: prazo.rodadas, desde: prazo.desde }, visivel: n?.visivel ?? true, novo: !n });
  }, [atmosfera.nevoaDaCena, rodada]);
  const fecharCena = useCallback(() => setCena(null), []);
  const guardarCena = useCallback(() => {
    if (cena) void gravar((a) => ({ ...a, nevoaDaCena: { visivel: cena.visivel, ...prazoAgora(cena.efeito.rodadas, rodada) } }));
    setCena(null);
  }, [cena, gravar, rodada]);
  const tirarDaCena = useCallback(() => { setCena(null); void gravar((a) => ({ ...a, nevoaDaCena: null })); }, [gravar]);

  // Esc larga o ajuste da cena inteira sem mudar nada.
  const cenaAberta = cena !== null;
  useEffect(() => {
    if (!cenaAberta) return;
    const ouvir = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setCena(null);
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [cenaAberta]);

  /** O que se desenha no mapa agora. */
  const pincel = soAjuste ? null : escolhido?.tipo ?? null;

  return { escolhido, pincel, cena, setCena, escolher, ajustar, abrirArea, recomecar, largar, guardarArea, esquecerArea, abrirCena, fecharCena, guardarCena, tirarDaCena };
}

type TokenBruto = { id: string; q: number; r: number; offsetQ: number; offsetR: number; tamanho: string; orientacao: number; pegadaPersonalizada: { q: number; r: number }[] | null };
type Pegavel = Parameters<typeof pegadaEfetiva>[0];
export const pegadaDoBruto = (t: Pick<TokenBruto, "tamanho" | "orientacao" | "pegadaPersonalizada">) =>
  pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada } as Pegavel);

/** As áreas com fumaça ou névoa. A lista só troca de identidade quando alguma muda de verdade. */
export function useAreasNoAr(areas: readonly (AreaPersistidaBruta & { id: string; tokenId: string | null; visivel: boolean })[] | undefined, tokens: readonly TokenBruto[] | undefined, efeitos: Atmosfera["efeitos"], usaGrade: boolean): readonly AreaNaMesa[] {
  const novas = (areas ?? []).flatMap((a): AreaNaMesa[] => {
    const efeito = efeitos[a.id];
    if (!efeito) return [];
    // A aura segue o token mesmo quando ele não está à vista.
    const dono = a.tipo === "aura" ? tokens?.find((t) => t.id === a.tokenId) : undefined;
    const origem = !dono ? null : usaGrade ? origemDeAura(dono, origemMecanica(pegadaDoBruto(dono)))
      : corpoDoToken({ q: dono.q + dono.offsetQ, r: dono.r + dono.offsetR }, pegadaDoBruto(dono)).centro;
    const params = parametrosDaAreaPersistida(a, origem);
    return params ? [{ id: a.id, params, efeito, visivel: a.visivel }] : [];
  });
  const chave = JSON.stringify(novas), [guardada, setGuardada] = useState({ chave, areas: novas });
  if (guardada.chave !== chave) { setGuardada({ chave, areas: novas }); return novas; }
  return guardada.areas;
}
