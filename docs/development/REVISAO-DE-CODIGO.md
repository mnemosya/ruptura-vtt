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

### 3. "Busca uma vez e guarda para sempre" (30/12/2026)

Li os caches do cliente (`useRef(new Map)` e mapas de módulo). Corrigido:

- **Prévia do personagem no painel** (`PersonagensTab.tsx`): PV, PE, mana e condições ficavam no valor do primeiro hover pela sessão toda. Agora o guardado aparece na hora e o servidor é conferido por trás.
- **Retratos e imagens do chat** (`feed/retratos.tsx`): pedido que falhava marcava o id como "já pedido" e o retrato não aparecia mais até recarregar. Falha agora libera nova tentativa.
- **Catálogos do console** (`ConsoleNoVtt.tsx`): uma falha ficava guardada, e a mesa de combate e o Bando seguiam sem catálogos.
- **Prévia de página no Organizador** (`JanelaOrganizador.tsx`): falha ficava guardada como texto vazio.

Estão certos e servem de modelo: `livroEmMemoria.ts` (validade de 5 min, confere por trás), `RoladorDados.tsx` (mostra o guardado e confere), `avatarEmMemoria.ts` (guarda por id do arquivo).

Corrigido depois (31/12/2026), com o **pulso da mesa** (`leituras/pulso.ts` + `painel/acoes/pulsoMesa.ts`): uma conferência leve a cada 30 s, e ao voltar para a aba, que traz o carimbo do conteúdo da campanha e o id do avatar de quem aparece no chat.

- **Retrato trocado durante a sessão** agora muda no chat em até 30 s.
- **Catálogos do console** (`leituras/catalogosDaMesa.ts`): conteúdo publicado na campanha é relido por trás e entra na mesa de combate, no Bando e na ficha sem recarregar. Quem publica vê na hora. O conteúdo oficial é conferido a cada 5 min. Limite conhecido: a ficha já aberta recebe os catálogos como valor inicial (`itemsIniciais`, `spellsIniciais`), então item novo aparece nela ao fechar e reabrir a ficha, não com ela aberta.

### 4. Leituras em fila e consultas repetidas (30/12/2026)

- **Leituras da cena no cliente: já estavam certas.** Paredes, anotações, tramas, desafios, marcadores, alvos e imagens fazem a primeira leitura pela rota (`lerDaMesa`) e as seguintes por action de propósito, para virem atrás de uma escrita. Só os pontos de interesse não seguiam o padrão; corrigido (`usePontosNaMesa.tsx`).
- **Telas Campanhas e Personagens: não era fila, era volume.** Cada campanha trazia a ficha inteira (`payload`) de todo personagem só para mostrar classe e Ranking. Corrigido (31/12/2026) com a leitura resumida de `character/storage.ts` (`{ resumo: true }`): só as colunas da linha e três campos da ficha. A permissão de imagem também passou a ser em lote: `vtt_assets_assinaveis_para` (migração `20261231010000`, aplicada) recebe a lista e aplica a mesma regra de `vtt_asset_assinavel_para` a todos os ids numa ida só; `autorizarAssets` em `imageService.ts` usa ela.
- **Janelas do painel** (Participantes, Mercado, Evolução, Conteúdo, Organizador) ainda leem por action ao abrir. Uma por vez, pouco impacto; só vale mexer se alguma janela parecer lenta.

## A investigar, em ordem

5. **`VttClient.tsx` com mais de 9 mil linhas**: medido em 31/12/2026, suspeita NÃO confirmada. Arrasto de um token por 60 quadros, em desenvolvimento, na campanha de teste (7 tokens, combate aberto): 71 redesenhos, o mediano de 0,4 ms. Quem redesenha a cada quadro é só `ArrastoLivre` e as etiquetas do movimento. `VttClient` redesenhou 4 vezes no arrasto inteiro (ao pegar, ao soltar), cerca de 48 ms cada; `MapaHex`, 5 vezes, cerca de 23 ms cada. Quadro mediano de 16,7 ms; o pior, 163 ms, ao pegar o token. Em produção os tempos são menores. Não há o que corrigir no arrasto; dividir o arquivo seria por legibilidade, não por desempenho.
6. **Volta do sono e reconexão** (31/12/2026, lido no código e testado na mesa derrubando o canal: 1,5 s depois de ele voltar, a cena foi relida).
   - Já estava certo: a sessão e o token do tempo real são conferidos ao voltar para a aba; alvos, pontos, anotações, marcadores, paredes e atribuições releem ao reassinar.
   - **Defeito corrigido: a cena só era relida na PRIMEIRA conexão.** Se o canal caía e voltava, token movido, área, terreno, objeto e combate mudados no meio ficavam velhos até o próximo evento. Agora toda reconexão relê a cena (`relerCenaNaVoltaRef` em `VttClient.tsx`), pela mesma conferência da entrada.
   - Mesmo defeito, corrigido: chat e dados da campanha (`useCampaignSessionRealtime`), handouts do jogador, tempo e calendário.
   - **Fila de releituras na volta, corrigida.** Antes, 16 Server Actions rodavam uma atrás da outra por cerca de 3,3 s, e uma ação de quem joga esperava a fila. Agora 14 releituras vão pela rota, em paralelo: campanha, log do chat, palco, marcadores, paredes, explorado, cena, pinos, anotações, pontos, tempo, alvos, desafios e tramas. Na fila sobra uma, a trilha do combate (`lerTrilhaAction`, 0,7 s), de propósito: ela é a releitura da fila de gravações do combate e precisa vir atrás delas. Medido em desenvolvimento, as 14 juntas terminaram em cerca de 2 s, porque o servidor local atende mal pedidos simultâneos; o ganho medido é a fila livre, não o tempo total. Só a volta usa a rota: releitura depois de evento ou de gravação segue como action.
   - Não mexi: o canal de personagens do combate (`useCombate.ts`); a releitura da cena já confere a trilha.

## Pendências do que já foi feito

- Conferir numa mesa real o cabeçalho de cache que o Storage manda nas imagens do mapa (a correção conta com 1 hora).
- Imagem de handout sem permissão agora pode mostrar o ícone de imagem quebrada em vez de espaço vazio.
