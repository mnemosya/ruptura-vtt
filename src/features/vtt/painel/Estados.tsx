"use client";

/**
 * Estados REUTILIZÁVEIS de aba — carregando, vazio, erro com retry,
 * conectando e indisponível.
 *
 * Cinco abas com cinco jeitos diferentes de dizer "deu erro" é como se
 * chega num painel onde metade das falhas parece lista vazia. Aqui
 * eles são um componente cada, e a distinção entre "vazio de verdade"
 * e "não deu pra ler" fica impossível de apagar por descuido: um usa
 * `EstadoVazio`, o outro `EstadoErro` (com `role="alert"` e botão de
 * tentar de novo).
 *
 * `EstadoErro` aceita `children` — quando a releitura falha mas ainda
 * há dado antigo na tela, a aba mostra o aviso ACIMA do conteúdo
 * preservado, nunca no lugar dele.
 */

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Aviso } from "@/components/ui/Aviso";
import { EstadoVazioHud } from "@/features/ficha/console/panels/hud/EstadoVazioHud";

export function EstadoCarregando({ rotulo = "Carregando…", testId }: { rotulo?: string; testId?: string }) {
  return (
    <p className="rv-pn-estado" role="status" aria-live="polite" data-testid={testId}>
      <Loader2 size={14} className="rv-spin" aria-hidden="true" />
      {rotulo}
    </p>
  );
}

/**
 * Carregando uma LISTA do painel: peças vazias no formato do que vai
 * chegar, com um brilho passando — no lugar do bloco "Carregando…".
 * `cartao`: rosto + uma linha (personagens, bando). `linha`: só texto
 * (capítulos do compêndio).
 */
export function EsqueletoLista({ forma = "cartao", rotulo = "Carregando", testId }: { forma?: "cartao" | "linha"; rotulo?: string; testId?: string }) {
  const larguras = forma === "cartao" ? [46, 58, 38] : [62, 44, 70, 52, 36];
  return (
    <div className="rv-pn-esqueleto" data-forma={forma} role="status" aria-label={rotulo} data-testid={testId}>
      {larguras.map((largura, i) => (
        <div key={i} className="rv-pn-esqueleto-cartao" aria-hidden="true">
          {forma === "cartao" && <span className="rv-pn-esqueleto-face" />}
          <span className="rv-pn-esqueleto-linha" style={{ width: `${largura}%` }} />
        </div>
      ))}
    </div>
  );
}

/** A lista foi lida e não tem nada. O desenho é o mesmo da ficha. */
export function EstadoVazio({ icone, titulo, descricao, testId }: { icone: ReactNode; titulo: string; descricao: ReactNode; testId?: string }) {
  return (
    <div className="rv-pn-vazio" data-testid={testId}>
      <EstadoVazioHud icone={icone} cor="#00d4ff" titulo={titulo} descricao={descricao} />
    </div>
  );
}

/** A leitura falhou: o aviso da mesa e, quando dá, o botão de tentar de novo. */
export function EstadoErro({ mensagem, rotulo = "Não carregou", onTentarDeNovo, testId }: {
  mensagem: string;
  rotulo?: string;
  onTentarDeNovo?: () => void;
  testId?: string;
}) {
  return (
    <div className="rv-pn-falha" data-testid={testId}>
      <Aviso tom="erro" rotulo={rotulo} encaixado>{mensagem}</Aviso>
      {onTentarDeNovo && (
        <button type="button" className="botao botao--neutro botao--outline botao--m rv-pn-retry" onClick={onTentarDeNovo}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}
