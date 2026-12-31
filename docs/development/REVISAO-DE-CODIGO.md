# Revisão de código do VTT

Áreas a investigar atrás de defeitos de código apressado. Lista aberta em 30/12/2026, depois do bug dos retratos que não carregavam (commit `8a7be35f`). Marque cada item quando for investigado e diga o que saiu.

## Feito

- **Links de imagem que vencem** (`8a7be35f`). Retratos, chat, Organizador, handouts e miniaturas usavam URL assinada de 5 min guardada na tela. Passaram para `/api/imagens/<id>`. O mapa baixava tudo de novo a cada 4 min; agora mantém o endereço por 45 min.

## Em andamento

### 1. Lint (30/12/2026)

O projeto não tinha ESLint. Agora tem: `npm run lint` (configuração em `eslint.config.mjs`, só `src`). Hoje dá **0 erros e 416 avisos**.

Corrigido nesta rodada:

- `forja/progressao/Passos.tsx`: um `useState` vinha depois de um `return`. Se a classe ficasse sem subclasses entre dois desenhos, a tela caía.
- `character-sheet/CharacterSheetClient.tsx`: os derivados (PV, PE, mana) só recalculavam quando os atributos mudavam, mas as fórmulas vêm de `progressao` e das Marcas de Ruptura.
- `mapa/luz/pintorDaIluminacao.ts`: variável morta.

Regras desligadas de propósito (escolhas do projeto, explicadas no próprio `eslint.config.mjs`): `no-img-element`, `//` como texto de HUD, e as regras do React Compiler (`refs`, `set-state-in-effect`, `purity`, `preserve-manual-memoization`).

O que saiu dos avisos:

- **`react-hooks/exhaustive-deps` (69) — candidatos lidos, nenhum bug.** No `VttClient.tsx` (2557, 3989, 4038, 5683, 5710, 5771) a `filaDoToken` vem de `useState` e é estável, e os efeitos dependem dos campos certos de `estadoCena`. `PainelRolagem.tsx` 304 recebe `api` nas dependências; `InventarioHud.tsx` 652/662, `ContaClient.tsx` 146, `RoladorDados.tsx` 403 e `MagiasHud.tsx` 468 são omissões deliberadas ou inofensivas. Os demais são objeto de hook com métodos estáveis (`paredesCena`, `anotacoesCena`, `imgs`, `ar`) e limpeza de efeito lendo ref.
- **`react-hooks/immutability` (46) — lidos, nenhum bug.** "Usada antes de declarada" é sempre setter ou função chamada depois, dentro de callback. "Reatribuída depois do desenho" são contadores usados dentro do próprio desenho (`Forja.tsx`, `InventarioHud.tsx`, `ArrastoLivre.tsx`).
- **`no-unused-vars` (243).** Código morto. Limpar por pasta, sem pressa.
- **`no-html-link-for-pages` (15).** `<a>` em vez de `<Link>` nas telas de admin: recarrega a página inteira.
- **Não rodar `eslint --fix` no projeto todo:** ele troca comentário `eslint-disable` por `{ }` solto no JSX.

### 2. Erros engolidos em silêncio (30/12/2026)

Eram 251 `.catch(() => …)` vazios e 51 blocos `catch {}`.

Feito: no código de servidor (`features/vtt/acoes`, `features/vtt/painel/acoes`, `src/lib`, `src/app`), 151 deles viraram `.catch(seguirSem("arquivo.funcao", valor))` (`src/lib/logger.ts`). O comportamento é o mesmo — a ação segue —, mas a falha sai no log do servidor com o nome de quem falhou. Os mais graves eram `espelharNasFichas` (21 vezes: dano aplicado no token e não na ficha) e `devolver` / `devolverDados` / `devolverSurtos` (custo que não voltava para o jogador).

Ficaram de fora de propósito, porque falhar ali é normal: `request.json`, `getCurrentUser`, `signOut`, `refreshAccessToken`, metadados do `sharp`.

Falta:

- **Cliente (~100).** Leituras da mesa em `features/vtt/painel`, `combate`, `shell` e `ficha/console`. Aqui o certo é decidir caso a caso entre avisar na tela e só registrar.
- **Blocos `catch {}` (51).** Não lidos.
- **Olhar os logs da Vercel** depois de uma sessão de jogo: o que aparecer com `seguirSem` é bug que antes não deixava rastro.

## A investigar, em ordem

3. **"Busca uma vez e guarda para sempre".** O chat marca cada personagem como "já pedido" e nunca mais pergunta (`painel/feed/retratos.tsx`); retrato ou nome trocado na sessão provavelmente só aparece ao recarregar. Varrer o que mais fica velho assim.
4. **Leituras em fila e consultas repetidas.** Leitura por server action roda uma de cada vez; `lerDaMesa` existe para fugir disso, mas há telas fora dele. A permissão de imagem é uma consulta por arquivo (`autorizarAssets`), e a tela Personagens parece consultar campanha por campanha.
5. **`VttClient.tsx` com mais de 9 mil linhas** (suspeita). Medir o que redesenha ao mover um token antes de mexer.
6. **Volta do sono e reconexão** (suspeita). Testar com a aba dormindo 20 min: sessão renovada, canais reassinados, estado relido.

## Pendências do que já foi feito

- Conferir numa mesa real o cabeçalho de cache que o Storage manda nas imagens do mapa (a correção conta com 1 hora).
- Imagem de handout sem permissão agora pode mostrar o ícone de imagem quebrada em vez de espaço vazio.
