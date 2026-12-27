"use client";

/**
 * Quem segura a cortina de entrada na mesa, do clique até o mapa pronto.
 *
 * Eram três cortinas em sequência (Minhas Campanhas, a carga da cena e o
 * enquadramento da câmera), cada uma montada do zero: a arte voltava do
 * preto a cada troca, e entre a primeira e a segunda a tela ficava vazia.
 *
 * Agora cada entrada tem UMA, em um de dois lugares que nunca aparecem juntos:
 *   - vindo de Minhas Campanhas, ela vive aqui no provedor, em
 *     `mesas/layout.tsx`: acima das duas telas, atravessa a navegação
 *     sem desmontar;
 *   - abrindo o endereço direto, recarregando ou trocando de cena, é a
 *     `CortinaDaCampanha`, que já vem no HTML do layout da campanha.
 *
 * As duas saem pelo mesmo aviso: a mesa diz que está pronta
 * (`useAvisarCortina`). Tela que ocupa o lugar da mesa (erro, não
 * encontrada, sem acesso) põe um `<SemCortina />`, senão ficaria coberta.
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Campaign } from "@/lib/table/types";
import { CortinaDaMesa } from "./CortinaDaMesa";
import { capaDaCampanha } from "./parts";

export interface Entrada {
  campanha: Pick<Campaign, "id" | "name" | "regiao" | "cover_path">;
  papel: "narrator" | "player";
}

/** Casada com a transição de `.v1-entrada--saindo` em areaV1.css. */
const SAIDA_MS = 280;

const Estado = createContext<{ entrada: Entrada | null; pronta: boolean }>({ entrada: null, pronta: false });
/** Separado do estado: a mesa só avisa, e não deve renderizar de novo quando a cortina muda. */
const Comandos = createContext<{ entrar: (e: Entrada) => void; avisar: (pronta: boolean) => void } | null>(null);

export function ProvedorEntradaNaMesa({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<(Entrada & { de: string }) | null>(null);
  const [pronta, setPronta] = useState(false);
  const caminho = usePathname();
  const caminhoRef = useRef(caminho);
  useLayoutEffect(() => { caminhoRef.current = caminho; }, [caminho]);

  // Voltar ou ir para outra tela no meio da entrada desiste dela.
  const chegouRef = useRef(false);
  useLayoutEffect(() => {
    if (!pedido) { chegouRef.current = false; return; }
    if (caminho === `/mesas/${pedido.campanha.id}`) chegouRef.current = true;
    else if (chegouRef.current || caminho !== pedido.de) setPedido(null);
  }, [caminho, pedido]);

  const comandos = useMemo(() => ({
    entrar: (e: Entrada) => setPedido({ ...e, de: caminhoRef.current }),
    avisar: setPronta,
  }), []);
  const estado = useMemo(() => ({ entrada: pedido, pronta }), [pedido, pronta]);
  const encerrar = useCallback(() => setPedido(null), []);

  return (
    <Comandos.Provider value={comandos}>
      <Estado.Provider value={estado}>
        {children}
        {pedido && <Cortina entrada={pedido} aberta={!pronta} aoSair={encerrar} />}
      </Estado.Provider>
    </Comandos.Provider>
  );
}

/** A cortina de quem não veio de Minhas Campanhas. */
export function CortinaDaCampanha(entrada: Entrada) {
  const { entrada: deFora, pronta } = useContext(Estado);
  return <Cortina entrada={entrada} aberta={!deFora && !pronta} continuacao />;
}

function Cortina({ entrada, aberta, continuacao, aoSair }: {
  entrada: Entrada; aberta: boolean; continuacao?: boolean; aoSair?: () => void;
}) {
  const [montada, setMontada] = useState(aberta);
  if (aberta && !montada) setMontada(true);
  useEffect(() => {
    if (aberta || !montada) return;
    const t = window.setTimeout(() => { setMontada(false); aoSair?.(); }, SAIDA_MS);
    return () => window.clearTimeout(t);
  }, [aberta, montada, aoSair]);
  if (!montada) return null;
  return (
    <CortinaDaMesa nome={entrada.campanha.name} papel={entrada.papel} capa={capaDaCampanha(entrada.campanha)}
      continuacao={continuacao} saindo={!aberta} />
  );
}

/** Minhas Campanhas: abre a cortina antes de navegar. */
export function useEntrarNaMesa() {
  const { entrada } = useContext(Estado);
  const comandos = useContext(Comandos);
  return { entrando: entrada !== null, abrirCortina: comandos?.entrar };
}

/**
 * A mesa diz se já pode ser vista. Devolve se existe cortina por cima: as
 * páginas de `/dev` montam a mesa sem ela e mostram a própria espera.
 */
export function useAvisarCortina(pronta: boolean): boolean {
  const comandos = useContext(Comandos);
  const avisar = comandos?.avisar;
  useLayoutEffect(() => {
    avisar?.(pronta);
    return () => avisar?.(false);
  }, [avisar, pronta]);
  return comandos !== null;
}

export function SemCortina() {
  useAvisarCortina(true);
  return null;
}
