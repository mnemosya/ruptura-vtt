"use client";

/** Estudo do aviso "Manter a sessão aberta?". O aviso real não usa nada daqui. */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { oxanium } from "@/styles/oxanium";

const PRAZO = 600;

function Palco({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <section className="as-estudo">
      <h2>{nome}</h2>
      <div className="as-palco">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="as-mapa" src="/forja/regioes/mapa-sem-labels.webp" alt="" />
        {children}
      </div>
    </section>
  );
}

export function PreviewAvisoDeSessao() {
  const [resta, setResta] = useState(464);
  useEffect(() => {
    const t = window.setInterval(() => setResta((r) => (r > 0 ? r - 1 : PRAZO)), 1000);
    return () => window.clearInterval(t);
  }, []);
  const tempo = `${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, "0")}`;
  const parte = { "--parte": resta / PRAZO } as CSSProperties;

  return (
    <main className={`as ${oxanium.variable}`} style={parte}>
      <Palco nome="A · Janela com a capa da campanha">
        <div className="as-janela" role="group" aria-label="Opção A">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="as-capa" src="/forja/regioes/vastra.webp" alt="" />
          <div className="as-janela-corpo">
            <div className="as-janela-topo">
              <div>
                <h3>Manter a sessão aberta?</h3>
                <p>Nenhum jogador está conectado há 30 minutos.</p>
              </div>
              <div className="as-relogio"><small>Encerra em</small><b>{tempo}</b></div>
            </div>
            <div className="as-acoes">
              <button type="button" className="botao botao--neutro botao--outline">Encerrar sessão</button>
              <button type="button" className="botao botao--solid">Continuar por 30 min</button>
            </div>
          </div>
          <i className="as-fio" aria-hidden="true" />
        </div>
      </Palco>

      <Palco nome="B · Faixa atravessando a mesa">
        <div className="as-faixa" role="group" aria-label="Opção B">
          <i className="as-fio" aria-hidden="true" />
          <div className="as-faixa-dentro">
            <b className="as-numero">{tempo}</b>
            <div className="as-faixa-texto">
              <h3>A sessão vai encerrar</h3>
              <p>Nenhum jogador está conectado há 30 minutos.</p>
            </div>
            <div className="as-faixa-acoes">
              <button type="button" className="botao botao--solid">Continuar por 30 min</button>
              <button type="button" className="botao botao--neutro botao--ghost">Encerrar agora</button>
            </div>
          </div>
        </div>
      </Palco>
    </main>
  );
}
