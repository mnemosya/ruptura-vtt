"use client";

/**
 * Diálogos do painel — o substituto de `window.prompt` e
 * `window.confirm`.
 *
 * Os nativos estão fora por dois motivos concretos, não por gosto:
 * eles são um popup do SISTEMA OPERACIONAL (tipografia, cores e
 * geometria que nada têm a ver com a estação diegética do Ruptura), e
 * bloqueiam a thread — congelando mapa, Realtime e animações enquanto
 * estão abertos.
 *
 * Estes usam o cartão da mesa (`Caixa` e `Cabecalho`): portal, foco
 * contido, Esc para cancelar, Enter para confirmar, e o foco devolvido
 * ao abridor com `preventScroll`.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useCamada } from "@/hooks/camadas";
import { SwitchVtt } from "@/features/campanhas/global/SwitchVtt";
import { Cabecalho, Caixa } from "@/features/vtt/combate/Cartao";
import { ehEnter } from "@/components/ui/teclado";

function useMoldura(aoFechar: () => void, aberto: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const abridorRef = useRef<HTMLElement | null>(null);
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);
  useEffect(() => {
    if (aberto) abridorRef.current = document.activeElement as HTMLElement | null;
  }, [aberto]);

  const fechar = useCallback(() => {
    aoFechar();
    abridorRef.current?.focus?.({ preventScroll: true });
  }, [aoFechar]);

  // Esc e Tab pela pilha de camadas: um diálogo aberto dentro de uma
  // janela fecha sozinho, sem levar a janela junto.
  useCamada({ aberta: aberto, fechar, raiz: ref, modal: true });

  return { ref, fechar, montado };
}

/** O cartão dos dois diálogos: título com o ✕, o conteúdo e dois botões iguais. */
function CartaoDialogo({ raiz, papel, titulo, rotuloConfirmar, perigo, desabilitado, onConfirmar, onFechar, testId, children }: {
  raiz: RefObject<HTMLDivElement | null>; papel: "dialog" | "alertdialog"; titulo: string; rotuloConfirmar: string;
  perigo?: boolean; desabilitado?: boolean; onConfirmar: () => void; onFechar: () => void; testId?: string; children: ReactNode;
}) {
  return createPortal(
    <>
      <div className="pn-jan-fundo" role="presentation" onClick={onFechar} />
      <div ref={raiz} className="cbt dialogo" role={papel} aria-modal="true" aria-label={titulo} data-testid={testId}>
        <Caixa>
          <Cabecalho titulo={titulo} onFechar={onFechar} />
          {children}
          <div className="dialogo-acoes">
            <button type="button" className="botao botao--neutro botao--outline botao--m" onClick={onFechar} data-testid="painel-dialogo-cancelar">Cancelar</button>
            <button type="button" className={`botao botao--m${perigo ? " botao--vermelho" : ""}`} onClick={onConfirmar} disabled={desabilitado} data-testid="painel-dialogo-confirmar">{rotuloConfirmar}</button>
          </div>
        </Caixa>
      </div>
    </>,
    document.body,
  );
}

/** Pedido de TEXTO — o que era `window.prompt`. */
export function DialogoTexto({
  aberto,
  titulo,
  rotulo,
  valorInicial = "",
  placeholder,
  rotuloConfirmar = "Confirmar",
  /** Caixa de marcação opcional (ex.: "É um PN"), para não precisar de um segundo diálogo. */
  marcacao,
  onConfirmar,
  onCancelar,
  testId,
}: {
  aberto: boolean;
  titulo: string;
  rotulo: string;
  valorInicial?: string;
  placeholder?: string;
  rotuloConfirmar?: string;
  marcacao?: { rotulo: string; inicial?: boolean };
  onConfirmar: (valor: string, marcado: boolean) => void;
  onCancelar: () => void;
  testId?: string;
}) {
  const { ref, fechar, montado } = useMoldura(onCancelar, aberto);
  const [valor, setValor] = useState(valorInicial);
  const [marcado, setMarcado] = useState(marcacao?.inicial ?? false);
  const enviando = useRef(false);
  const campoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!aberto) { enviando.current = false; return; }
    enviando.current = false;
    setValor(valorInicial);
    setMarcado(marcacao?.inicial ?? false);
    const t = requestAnimationFrame(() => {
      campoRef.current?.focus({ preventScroll: true });
      campoRef.current?.select();
    });
    return () => cancelAnimationFrame(t);
  }, [aberto, valorInicial, marcacao?.inicial]);

  if (!aberto || !montado) return null;

  const confirmar = () => {
    const v = valor.trim();
    if (!v) return;
    // Guarda contra confirmação repetida. Quem fecha o diálogo é o
    // chamador, num setState — e o React só aplica isso ao DOM depois
    // da tarefa atual, então dois cliques rápidos (ou Enter seguido de
    // clique) acertam o MESMO botão ainda presente e disparam a ação
    // duas vezes. Com o guarda, a segunda não sai.
    if (enviando.current) return;
    enviando.current = true;
    onConfirmar(v, marcado);
  };

  return (
    <CartaoDialogo raiz={ref} papel="dialog" titulo={titulo} rotuloConfirmar={rotuloConfirmar} desabilitado={!valor.trim()}
      onConfirmar={confirmar} onFechar={fechar} testId={testId}>
      <input
        ref={campoRef}
        className="campo"
        aria-label={rotulo}
        value={valor}
        placeholder={placeholder ?? rotulo}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => {
          if (ehEnter(e)) {
            e.preventDefault();
            confirmar();
          }
        }}
        data-testid="painel-dialogo-campo"
      />
      {marcacao && <SwitchVtt rotulo={marcacao.rotulo} checked={marcado} onChange={setMarcado} testId="painel-dialogo-marcacao" />}
    </CartaoDialogo>
  );
}

/** Confirmação destrutiva — o que era `window.confirm`. */
export function DialogoConfirmar({
  aberto,
  titulo,
  mensagem,
  rotuloConfirmar = "Confirmar",
  onConfirmar,
  onCancelar,
  testId,
}: {
  aberto: boolean;
  titulo: string;
  mensagem: ReactNode;
  rotuloConfirmar?: string;
  onConfirmar: () => void;
  onCancelar: () => void;
  testId?: string;
}) {
  const { ref, fechar, montado } = useMoldura(onCancelar, aberto);

  useEffect(() => {
    if (!aberto) return;
    const t = requestAnimationFrame(() => {
      ref.current?.querySelector<HTMLButtonElement>('[data-testid="painel-dialogo-confirmar"]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(t);
  }, [aberto, ref]);

  if (!aberto || !montado) return null;

  return (
    <CartaoDialogo raiz={ref} papel="alertdialog" titulo={titulo} rotuloConfirmar={rotuloConfirmar} perigo
      onConfirmar={() => { onConfirmar(); fechar(); }} onFechar={fechar} testId={testId}>
      <p className="dialogo-frase">{mensagem}</p>
    </CartaoDialogo>
  );
}
