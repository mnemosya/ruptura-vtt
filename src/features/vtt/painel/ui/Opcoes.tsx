/**
 * Escolher UMA entre poucas opções, todas à vista: as opções coladas do
 * cartão de combate (`.cbt .seg`). Sem espaço na largura, quebram de linha.
 */
export function Opcoes<Id extends string>({ rotulo, opcoes, escolhida, onEscolher, iguais, testId }: {
  /** Nome do grupo para leitor de tela. */
  rotulo: string;
  opcoes: readonly (readonly [Id, string])[];
  escolhida: Id | null | undefined;
  onEscolher: (id: Id) => void;
  /** Todas da mesma largura, ocupando a linha. */
  iguais?: boolean;
  testId?: string;
}) {
  return (
    <div className="cbt">
      <div className={`seg opcoes${iguais ? " opcoes--iguais" : ""}`} role="group" aria-label={rotulo} data-testid={testId}>
        {opcoes.map(([id, nome]) => (
          <button key={id} type="button" className="u" aria-pressed={escolhida === id} onClick={() => onEscolher(id)}>{nome}</button>
        ))}
      </div>
    </div>
  );
}
