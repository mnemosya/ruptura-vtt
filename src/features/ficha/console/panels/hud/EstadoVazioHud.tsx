import type { CSSProperties, ReactNode } from "react";
import "./hud-base.css";

export function EstadoVazioHud({ icone, cor, titulo, descricao, children }: {
  icone: ReactNode;
  cor: string;
  titulo: string;
  descricao: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="hx-vazio hx-rise" style={{ "--hx-vazio-cor": cor } as CSSProperties}>
      <span className="hx-vazio-icone hx-ch-hex" aria-hidden="true">{icone}</span>
      <h3 className="hx-vazio-titulo">{titulo}</h3>
      <p className="hx-vazio-descricao">{descricao}</p>
      {children && <div className="hx-vazio-extra">{children}</div>}
    </div>
  );
}
