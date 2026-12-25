"use client";

import { useEffect, useRef, useState } from "react";

/** Nome editável no lugar: grava ao sair do campo ou no Enter; Esc devolve o que estava. */
export function CampoNome({ valor, rotulo, className = "", style, onGravar }: { valor: string; rotulo: string; className?: string; style?: React.CSSProperties; onGravar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor);
  const editando = useRef(false), desistiu = useRef(false);
  useEffect(() => { if (!editando.current) setTexto(valor); }, [valor]);
  return (
    <input className={`nom ${className}`} style={style} value={texto} aria-label={rotulo} spellCheck={false} maxLength={60}
      onFocus={() => { editando.current = true; desistiu.current = false; }}
      onChange={(e) => setTexto(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") { desistiu.current = true; setTexto(valor); e.currentTarget.blur(); }
      }}
      onBlur={() => {
        editando.current = false;
        const v = texto.trim();
        if (desistiu.current || !v) setTexto(valor); else if (v !== valor) onGravar(v);
      }} />
  );
}
