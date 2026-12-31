# Versões

O Ruptura tem duas versões, cada uma com uma fonte só.

| Versão | Exemplo na tela | Fonte |
|---|---|---|
| VTT (o app) | `RUPTURA VTT ENGINE v0.4.0` | `version` do `package.json`, exposto como `NEXT_PUBLIC_APP_VERSION` em `next.config.mjs` |
| Livro (as regras) | `SYS.RUPTURA v1.5` | `VERSAO_ATUAL_COMPENDIO` em `src/lib/compendio/tipos.ts` |

Nunca escreva o número no texto de uma tela. O `npm run verify:structure` recusa `RUPTURA v1.x` ou `ENGINE v0.x` digitados à mão em `src/app`, `src/features` e `src/components`.

## Versão do VTT

O número é `0.MENOR.CORREÇÃO`, calculado pelos commits desde a última tag `vtt-v*`:

| Entrou desde a última versão | Sobe | Exemplo |
|---|---|---|
| algum `feat` | o do meio | 0.4.0 → 0.5.0 |
| só `fix`, `style` ou `perf` | o último | 0.4.0 → 0.4.1 |
| só `docs`, `test`, `chore`, `refactor` ou `revert` | nada | sem versão |

O primeiro número fica em 0 até o lançamento do VTT, que é decisão da autora e se faz com `--maior`.

Por isso as mensagens de commit seguem `tipo(escopo): descrição`. O texto depois dos dois-pontos vai direto para o changelog, então escreva para quem lê o histórico.

### Quando um branch entra na `main`

```bash
git switch main
npm run versao
```

O comando sem nada mostra só a prévia: o número novo e o que entra nele. Para gravar:

```bash
npm run versao -- --lancar
git push origin main --follow-tags
```

O `--lancar` faz o seguinte:

1. Reescreve o `CHANGELOG.md`.
2. Atualiza o `package.json` e o `package-lock.json`.
3. Faz o commit `chore(versao): vtt-vX.Y.Z`.
4. Cria a tag.

Ele só roda na `main`. Não edite o `CHANGELOG.md` à mão: ele é refeito a partir das tags. Se precisar refazê-lo sem lançar versão, use `npm run versao -- --changelog`.

A tela mostra a versão nova depois que o servidor reinicia, porque o `next.config.mjs` lê o `package.json` na partida.

### Histórico anterior

As versões 0.0.0 a 0.3.0 foram marcadas depois do fato, sobre as tags de marco:

| Versão | Tag de marco | Data |
|---|---|---|
| 0.0.0 | primeiro commit (`e6d1a06c`) | 30/06/2026 |
| 0.1.0 | `ruptura-v1.2-migration-start` | 30/09/2026 |
| 0.2.0 | `marcos/integracao-v1.2` | 02/10/2026 |
| 0.3.0 | `marcos/integracao-v1.5` | 13/12/2026 |
| 0.4.0 | ponta da `main` | 14/12/2026 |

## Versão do livro

Quando sair uma edição nova, por exemplo a 1.6:

1. Crie a configuração `COMPENDIO_V16` em `src/lib/compendio/configuracao.ts`.
2. Troque `VERSAO_ATUAL_COMPENDIO` em `src/lib/compendio/tipos.ts`.
3. Procure `COMPENDIO_V15` no código. Os pontos que leem o pack do livro em uso precisam passar a usar o novo.

Textos que citam uma edição antiga de propósito podem continuar como estão. São comentários de histórico e nomes de packs e de validadores legados, como `notion-ruptura-v1-2`.
