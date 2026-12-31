"use client";

/** O cartão e a linha dos cartões da mesa (combate, investigação, token), com o custo e os botões da Trama. */

import type { ReactNode } from "react";
import { ACOES_TRAMA, type AcaoTramaId } from "@/lib/rulesetV12/trama";
import type { CustoTrama } from "../../dominio/tramaSessao";
import { Linha } from "../../combate/Cartao";
import { CartaoNoPalco } from "../CartaoNoPalco";
import type { LucideIcon } from "lucide-react";
import { Custo } from "./pecas";

export function CartaoDaTrama({ className = "", sobreATela, ...cartao }: Omit<Parameters<typeof CartaoNoPalco>[0], "tipo" | "onKeyDown"> & {
  className?: string; /** Aberto sobre a malha: os atalhos do mapa, que está coberto, não valem. */ sobreATela?: boolean;
}) {
  return <CartaoNoPalco {...cartao} tipo={`tmc ${className}`} onKeyDown={(e) => { if (sobreATela && !e.metaKey && !e.ctrlKey && e.key !== "Tab") e.stopPropagation(); }} />;
}

export function LinhaDaTrama({ icone: Icone, nome, sub, custo, falta, acao, desligada, role, onClick }: {
  icone: LucideIcon; nome: string; sub?: string; custo?: CustoTrama | null; falta?: boolean; acao?: string; desligada?: boolean; role?: string; onClick: () => void;
}): ReactNode {
  return <Linha icone={<Icone size={18} strokeWidth={1.7} aria-hidden="true" />} nome={nome} sub={sub?.replace(/([+\u2212-]\d+) /g, "$1\u00a0")} quebra role={role} desligada={desligada} data-acao={acao}
    data-rola={acao && acao in ACOES_TRAMA && ACOES_TRAMA[acao as AcaoTramaId].pericia ? "" : undefined}
    fim={custo ? <Custo custo={custo} falta={falta} /> : null} onClick={onClick} />;
}
