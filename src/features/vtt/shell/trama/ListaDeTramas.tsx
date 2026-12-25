"use client";

/** As Tramas da cena e os quatro jeitos de começar uma. Prancheta N1. */

import { ChevronRight, Network, Trash2, X } from "lucide-react";
import { CLASSES_TRAMA } from "@/lib/rulesetV12/trama";
import type { TramaDoNarrador } from "../../acoes/tramaActions";
import { MODELOS_TRAMA, type ModeloTrama } from "../../dominio/trama";
import { Botao, IconeHex, ICONE_DA_CLASSE, JanelaTrama, Mini } from "./pecas";

export function ListaDeTramas({ tramas, onAbrir, onNova, onRemover, onFechar }: {
  tramas: readonly TramaDoNarrador[]; onAbrir: (id: string) => void; onNova: (m: ModeloTrama) => void; onRemover: (id: string) => void; onFechar: () => void;
}) {
  return (
    <JanelaTrama rotulo="Trama" largura={412} testId="trama-lista" cabeca={(cab) => (
      <div {...cab}><span className="jtit" style={{ flex: 1 }}>Trama</span><Mini rotulo="Fechar" icone={X} onClick={onFechar} /></div>
    )}>
      {tramas.length > 0 && (
        <div className="rolavel" style={{ boxShadow: "inset 0 1px 0 #10293a", maxHeight: 272 }}>
          {tramas.map((t) => {
            const c = CLASSES_TRAMA[t.classe], dentro = Object.values(t.estado.sessoes).filter((s) => s.ativa).map((s) => s.nome);
            return (
              <div key={t.id} className="mdl">
                <Botao className="md" onClick={() => onAbrir(t.id)} data-testid="trama-abrir">
                  <IconeHex icone={Network} tamanho={19} traco={1.7} />
                  <span><b>{t.nome}</b><small>{[c.nome, `CD ${c.cd}`, ...dentro].join(" · ")}</small></span>
                  <ChevronRight size={16} strokeWidth={2} aria-hidden />
                </Botao>
                <Mini rotulo={`Remover ${t.nome}`} icone={Trash2} onClick={() => onRemover(t.id)} />
              </div>
            );
          })}
        </div>
      )}
      <div className="rotg" style={{ boxShadow: "inset 0 1px 0 #10293a, inset 0 -1px 0 #10293a" }}>Nova Trama</div>
      {MODELOS_TRAMA.map((m) => {
        const c = CLASSES_TRAMA[m.classe];
        return (
          <Botao key={m.id} className="md" onClick={() => onNova(m.id)} data-testid={`trama-nova-${m.id}`}>
            <IconeHex icone={ICONE_DA_CLASSE[m.id]} tamanho={19} traco={1.7} />
            <span><b>{m.nome}</b><small>{m.id === "controle" ? "Drone, robô ou veículo" : `CD ${c.cd}`}</small></span>
            <span className="q">Detecção {c.limite}<span>{Array.from({ length: c.limite }, (_, i) => <i key={i} />)}</span></span>
          </Botao>
        );
      })}
    </JanelaTrama>
  );
}
