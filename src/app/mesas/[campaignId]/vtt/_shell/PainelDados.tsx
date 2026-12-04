"use client";

/**
 * PAINEL FLUTUANTE “ROLAR DADOS”.
 *
 * A moldura é a de `JanelaFerramenta` (linha F), compartilhada com
 * todas as outras ferramentas. Dentro, a composição da proposta E
 * (`/dev/rolagem-e`): quem rola no cabeçalho, ao lado do fechar; no
 * corpo, a linha do teste e o Rolar com "quem vê". O estado mora aqui
 * (`useRoladorF`) porque cabeçalho e corpo leem o mesmo.
 *
 * A rolagem acontece na MESA do próprio painel — é ali que o design
 * coloca a arena 3D, e é dela que sai o valor lido da face superior.
 */

import { Dices } from "lucide-react";
import { CabecalhoRoladorF, CorpoRoladorF, useRoladorF, type PersonagemSugerido } from "../_dados3d/RoladorDados";
import { JanelaFerramenta } from "./JanelaFerramenta";

export function PainelDados({ onFechar, campaignId, personagemSugerido }: {
  onFechar: () => void;
  /** `null` só no harness `/dev/dados`: sem mesa, a rolagem é ensaio e não vira registro. */
  campaignId: string | null;
  /** Personagem do token selecionado — sugestão de identidade; o servidor revalida. */
  personagemSugerido: PersonagemSugerido | null;
}) {
  const r = useRoladorF(campaignId, personagemSugerido);
  return (
    <JanelaFerramenta
      id="dados"
      icone={<Dices size={16} />}
      titulo="Rolar Dados"
      rotulo="Ferramenta Rolar Dados"
      rotuloFechar="Fechar ferramenta Rolar Dados"
      aoFechar={onFechar}
      className="rv-dados-painel rv-re-janela"
      testId="painel-dados"
      atributos={{ "data-design": "ferramenta-flutuante" }}
      acoesCabecalho={<CabecalhoRoladorF r={r} />}
    >
      <CorpoRoladorF r={r} />
    </JanelaFerramenta>
  );
}
