"use client";

import { useMemo, useState } from "react";
import type { Character, DerivedStats } from "../../../../../lib/character";
import { applyLongRest, applyShortRest } from "../../../../../lib/character/rest";
import { JanelaFicha } from "./JanelaFicha";

type TipoDescanso = "curto" | "longo";

const LINHAS: { chave: "pv" | "pe" | "mana" | "sobrecarga_usada_dia"; nome: string; cor: string; comMax: boolean }[] = [
  { chave: "pv", nome: "PV", cor: "var(--pf-pv)", comMax: true },
  { chave: "pe", nome: "PE", cor: "var(--pf-pe)", comMax: true },
  { chave: "mana", nome: "Mana", cor: "var(--hx-cy)", comMax: true },
  { chave: "sobrecarga_usada_dia", nome: "Sobrecarga", cor: "var(--hx-amb)", comMax: false },
];

/** Descanso curto (só Mana) ou longo (PV, PE, Mana e Sobrecarga), com a prévia de cada recurso. */
export function DescansoJanela({ character, derivados, onDescansar, onFechar }: {
  character: Character;
  derivados: DerivedStats;
  onDescansar: (tipo: TipoDescanso) => void;
  onFechar: () => void;
}) {
  const [tipo, setTipo] = useState<TipoDescanso>("curto");
  const previa = useMemo(() => {
    const agora = new Date().toISOString();
    return tipo === "curto" ? applyShortRest(character, derivados, agora) : applyLongRest(character, derivados, agora);
  }, [tipo, character, derivados]);
  const max = { pv: derivados.pv_max ?? 0, pe: derivados.pe_max ?? 0, mana: derivados.mana_max ?? 0, sobrecarga_usada_dia: 0 };
  const linhas = LINHAS.filter((l) => tipo === "longo" || l.chave === "mana");
  return (
    <JanelaFicha
      titulo={`Descanso ${tipo}`}
      largura={440}
      classe="pf-descanso"
      onFechar={onFechar}
      rodape={<button type="button" className="pf-rolar" onClick={() => { onFechar(); onDescansar(tipo); }} data-testid="console-descanso-aplicar">Descansar</button>}
    >
      <div className="pf-escolha" role="group" aria-label="Tipo de descanso">
        <button type="button" className="pf-opcao" aria-pressed={tipo === "curto"} onClick={() => setTipo("curto")} data-testid="console-descanso-curto"><span>Curto</span><b>30 min</b></button>
        <button type="button" className="pf-opcao" aria-pressed={tipo === "longo"} onClick={() => setTipo("longo")} data-testid="console-descanso-longo"><span>Longo</span><b>8 h</b></button>
      </div>
      <div className="pf-linhas">
        {linhas.map((l) => {
          const de = previa.before[l.chave], para = previa.after[l.chave], d = para - de;
          return (
            <div key={l.chave}>
              <span className="pf-tag hx-dim">{l.nome}</span>
              <span className="pf-de-para">
                <span>{de}</span><i aria-hidden="true">→</i>
                <b style={{ color: l.cor }}>{para}{l.comMax ? `/${max[l.chave]}` : ""}</b>
                <small>{d > 0 ? `+${d}` : d < 0 ? String(d) : ""}</small>
              </span>
            </div>
          );
        })}
      </div>
    </JanelaFicha>
  );
}
