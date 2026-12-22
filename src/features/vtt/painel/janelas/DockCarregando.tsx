import { UserRound } from "lucide-react";

/** O que o console minimizado mostra enquanto não há ficha. */
export function DockCarregando() {
  return (
    <>
      <span className="rc-dock-av" aria-hidden="true"><UserRound size={18} /></span>
      <div className="rc-dock-info">
        <span className="rc-dock-nome">Carregando ficha…</span>
        <div className="rc-dock-res" aria-hidden="true">
          {["PV", "PE", "MANA"].map((tag) => (
            <div className="rc-dock-row" key={tag}>
              <span className="rc-dock-tag">{tag}</span>
              <span className="rc-dock-bar" />
              <span className="rc-dock-val" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
