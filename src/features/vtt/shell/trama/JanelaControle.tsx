"use client";

/** O controle de um Nó: o que ele opera no mapa, a imagem da câmera e as ordens. Portada de T3 e T6. */

import type { ReactNode } from "react";
import { Bot, X } from "lucide-react";
import { ORDENS_DE_UNIDADE, PA_DA_ORDEM_DE_SISTEMA, RODADAS_DE_UM_MINUTO } from "@/lib/rulesetV12/trama";
import type { ControleVisto, OrdemTrama } from "../../dominio/tramaSessao";
import { emRodadas, restam } from "../../dominio/tramaSessao";
import type { OrdemPossivel } from "./ordens";
import { Botao, Custo, iconeDaLigacao, IconeHex, JanelaTrama, Mini, Segmentos } from "./pecas";

export function JanelaControle({ controle: c, ordens, rodada, parado, monitor, mirando, onOrdem, onFechar }: {
  controle: ControleVisto; ordens: readonly OrdemPossivel[]; rodada: number | null;
  /** Já há uma ação em curso. */
  parado: boolean; monitor?: ReactNode;
  /** Câmera que está sendo virada: o botão dela vira Cancelar. */
  mirando?: string | null;
  onOrdem: (titulo: string, ordem: OrdemTrama) => void; onFechar: () => void;
}) {
  const n = restam(c.prazo, rodada), unidade = c.tipo === "uni", titulo = unidade ? "Controlar Unidade" : "Controlar Sistema";
  return (
    <JanelaTrama rotulo={titulo} largura={440} testId="trama-controle" cabeca={(cab) => (
      <div {...cab}><span className="jtit" style={{ flex: 1 }}>{titulo}</span><Mini rotulo="Fechar" icone={X} onClick={onFechar} /></div>
    )}>
      <div className="meta" style={{ padding: "0 20px 16px" }}>
        <b>{c.nome}</b>
        <span className="tolr ci" style={{ marginLeft: "auto" }}><span style={{ marginRight: 6 }}>{emRodadas(n)}</span><Segmentos className="ci" total={RODADAS_DE_UM_MINUTO} cheios={n} /></span>
      </div>
      {monitor}
      <div className="rolavel" style={{ paddingBottom: 6, maxHeight: "46vh" }}>
        {unidade ? ORDENS_DE_UNIDADE.map((o) => (
          <div key={o.id} className="di">
            <IconeHex icone={Bot} /><span><b>{o.nome}</b></span>
            <Botao className="botao botao--neutro botao--p" disabled={parado} onClick={() => onOrdem(o.nome, { k: "unidade", no: c.no, ordem: o.id })}>Ordenar<Custo custo={{ pa: o.pa, ram: 0 }} /></Botao>
          </div>
        )) : ordens.map((o) => (
          <div key={o.chave} className="di" data-ordem={o.chave}>
            <IconeHex icone={iconeDaLigacao(o.liga, o)} className={o.liga.k === "camera" && o.cor === "vv" ? "vv" : o.cor === "tr" ? "tr" : ""} />
            <span><b>{o.nome}</b><small className={o.cor}>{o.estado}</small></span>
            {mirando && o.ordem.k === "girar" && o.ordem.camera === mirando
              ? <Botao className="botao botao--neutro botao--outline botao--p" onClick={() => onOrdem(o.titulo, o.ordem)}>Cancelar</Botao>
              : <Botao className="botao botao--neutro botao--p" disabled={parado} onClick={() => onOrdem(o.titulo, o.ordem)}>{o.rotulo}<Custo custo={{ pa: PA_DA_ORDEM_DE_SISTEMA, ram: 0 }} /></Botao>}
          </div>
        ))}
        {!unidade && !ordens.length && <div className="rotg" style={{ boxShadow: "none", padding: "18px 20px" }}>Nada ligado no mapa</div>}
      </div>
    </JanelaTrama>
  );
}
