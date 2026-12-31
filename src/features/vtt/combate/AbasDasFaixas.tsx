"use client";

/** As faixas que o narrador tirou da frente e ainda esperam alguém. Um clique reabre; o botão direito dispensa de vez. */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, CircleStop, Swords, Undo2, X } from "lucide-react";
import { MenuContextual } from "../shell/MenuContextual";
import type { Aba, AbaEncerrada } from "./guardadas";
import { IconeDaMagia } from "./icones";

/** Quanto o Desfazer fica à vista depois de encerrar. */
const DESFAZER_MS = 9000;

const Icone = ({ magia }: { magia: string | null }) => (magia ? <IconeDaMagia magia={magia} tam={15} traco={1.8} /> : <Swords size={15} strokeWidth={1.8} aria-hidden="true" />);

export function AbasDasFaixas({ abas, encerradas, ocupada, onAbrir, onCancelar, onEncerrar, onDesfazer, onSumir }: {
  abas: readonly Aba[]; encerradas: readonly AbaEncerrada[]; ocupada: boolean;
  onAbrir: (chave: string) => void; onCancelar: (chave: string) => void; onEncerrar: (chave: string) => void;
  /** Reabre a que acabou de ser encerrada. */ onDesfazer: (chave: string) => void;
  /** O tempo do Desfazer passou. */ onSumir: (chave: string) => void;
}) {
  const [menu, setMenu] = useState<{ chave: string; x: number; y: number } | null>(null);
  const doMenu = menu && abas.find((a) => a.chave === menu.chave), oQue = doMenu?.magia ? "magia" : "ataque";
  if (!abas.length && !encerradas.length) return null;
  return (
    <>
      <div className="abas" role="group" aria-label="Faixas fechadas" data-testid="combate-abas">
        {abas.map((a) => (
          <button key={a.chave} type="button" className={a.pede ? "u aba pd" : "u aba"} onClick={() => onAbrir(a.chave)} aria-haspopup="menu" data-menu-aberto={doMenu === a || undefined} data-testid="combate-aba"
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); setMenu({ chave: a.chave, x: b.left, y: b.top - 6 }); }}>
            <span><Icone magia={a.magia} /><b>{a.nome}</b><small>{a.estado}</small></span>
          </button>
        ))}
        {encerradas.map((a) => <Encerrada key={a.chave} a={a} ocupada={ocupada} onDesfazer={() => onDesfazer(a.chave)} onSumir={onSumir} />)}
      </div>
      {menu && doMenu && createPortal(
        <MenuContextual acima posicao={menu} alvo={doMenu.nome} onFechar={() => setMenu(null)} itens={[
          { id: "cancelar", rotulo: `Cancelar ${oQue}`, detalhe: "devolve o gasto", icone: <Ban size={14} />, desabilitado: ocupada || doMenu.danoSaiu, dica: doMenu.danoSaiu ? "O dano deste ataque já saiu" : undefined, onSelecionar: () => onCancelar(menu.chave) },
          { id: "encerrar", rotulo: doMenu.magia || doMenu.danoSaiu ? `Encerrar ${oQue}` : "Encerrar sem dano", detalhe: "mantém o gasto", icone: <CircleStop size={14} />, desabilitado: ocupada, onSelecionar: () => onEncerrar(menu.chave) },
        ]} />,
        document.querySelector(".rv-mesa") ?? document.body,
      )}
    </>
  );
}

/** Fica no lugar da aba enquanto dá para voltar atrás. Com o ponteiro em cima, não sai. */
function Encerrada({ a, ocupada, onDesfazer, onSumir }: { a: AbaEncerrada; ocupada: boolean; onDesfazer: () => void; onSumir: (chave: string) => void }) {
  const [emCima, setEmCima] = useState(false);
  useEffect(() => {
    if (emCima || ocupada) return;
    const r = setTimeout(() => onSumir(a.chave), DESFAZER_MS);
    return () => clearTimeout(r);
  }, [emCima, ocupada, a.chave, onSumir]);
  return (
    <div className="aba enc" role="status" data-testid="combate-aba-encerrada" onPointerEnter={() => setEmCima(true)} onPointerLeave={() => setEmCima(false)}>
      <span><Icone magia={a.magia} /><b>{a.nome}</b><small>{a.magia ? "Encerrada" : "Encerrado"}</small>
        <button type="button" className="u" disabled={ocupada} onClick={onDesfazer} data-testid="combate-aba-desfazer"><Undo2 size={14} strokeWidth={2} aria-hidden="true" />Desfazer</button></span>
    </div>
  );
}

export function FecharFaixa({ onFechar }: { onFechar: () => void }) {
  return <button type="button" className="u fx" aria-label="Fechar" onClick={onFechar} data-testid="faixa-fechar"><X size={16} strokeWidth={2} /></button>;
}
