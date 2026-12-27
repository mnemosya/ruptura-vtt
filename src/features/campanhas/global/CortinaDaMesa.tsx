"use client";

/**
 * Cortina de entrada na mesa (V1 "Seco"): a arte da campanha, o papel, o
 * nome com glitch e uma barra de carga indeterminada.
 *
 * Aqui é só o desenho. Quem abre, segura e tira é `EntradaNaMesa.tsx`:
 * montar outra cortina no meio da entrada faz a tela piscar.
 *
 * Traz a própria raiz `.v1` (fontes e folha da área autenticada) porque
 * na mesa ela vive fora da casca global.
 *
 * O loading antigo (o "Terminal da Mesa") está guardado em
 * `components/layout/boundaries/TerminalDaMesa.tsx`.
 */

import { useLayoutEffect, useState, type CSSProperties } from "react";
import { oxanium } from "@/styles/oxanium";
import { teko } from "@/styles/teko";
import "@/styles/areaV1.css";

export function CortinaDaMesa({ nome, papel, capa, continuacao = false, saindo = false }: {
  nome: string;
  papel: "narrator" | "player";
  /** Estilo de fundo da capa (`capaDaCampanha`). */
  capa: CSSProperties;
  /** Já aberta por quem navegou: aparece pronta, sem a animação de entrada. */
  continuacao?: boolean;
  /** Some aos poucos sobre a mesa já pronta. */
  saindo?: boolean;
}) {
  const entra = (cls: string) => (continuacao ? "" : cls);
  // A arte entra com fade quando termina de carregar, em vez de pipocar
  // no meio da cortina (a capa enviada pode demorar a chegar). A que já
  // está na memória do navegador resolve antes da pintura e nasce acesa.
  const url = typeof capa.backgroundImage === "string" ? /url\(['"]?(.*?)['"]?\)/.exec(capa.backgroundImage)?.[1] ?? null : null;
  const [carregada, setCarregada] = useState(!url);
  useLayoutEffect(() => {
    if (!url) { setCarregada(true); return; }
    const img = new Image();
    img.onload = img.onerror = () => setCarregada(true);
    img.src = url;
    if (img.complete) setCarregada(true);
  }, [url]);
  return (
    // `v1-entrada-raiz` (display: contents): a raiz só leva variáveis e
    // fontes; como caixa, abria um vão no flex de quem a monta.
    <div className={`v1 v1-entrada-raiz ${teko.variable} ${oxanium.variable}`}>
      <div className={`v1-entrada ${entra("v1-cortina")}${continuacao ? " v1-entrada--continua" : ""}${saindo ? " v1-entrada--saindo" : ""}`} role="status" aria-live="polite" aria-label={`Entrando em ${nome}`} data-testid="cortina-da-mesa">
        <div className={`v1-entrada-arte ${entra("v1-kenburns")}${carregada ? "" : " v1-entrada-arte--carregando"}`} style={capa} aria-hidden="true" />
        <div className="v1-entrada-veu" aria-hidden="true" />
        <div className="v1-entrada-linhas" aria-hidden="true" />
        <div className="v1-scanline v1-entrada-varredura" aria-hidden="true" />
        <div className="v1-entrada-corpo">
          <span className={`v1-entrada-sobrancelha ${entra("v1-desliza-a")}`} data-papel={papel}>◆ {papel === "narrator" ? "Narrador" : "Jogador"}</span>
          <span className={`v1-entrada-nome ${entra("v1-glitch-a")}`}>{nome}</span>
          <div className={`v1-entrada-carga ${entra("v1-desliza-a")}`}>
            <span className="v1-carregando v1-entrada-etapa">Entrando na mesa</span>
            <div className="v1-entrada-barra"><span /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
