<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Organização do Ruptura

Consulte o [mapa do repositório](docs/architecture/README.md) antes de criar módulos.

- Mantenha rotas e composição em `src/app`, a interface de cada funcionalidade em `src/features` e regras e serviços em `src/lib`.
- Reutilize `src/components`, `src/hooks` e `src/styles` para recursos compartilhados. Mantenha componentes e CSS de uso específico no módulo responsável.
- Para cruzar módulos na interface, use `@/` e `@content/`. Em `src/lib`, mantenha imports relativos compatíveis com os validadores CommonJS.
- Ao mover arquivos, revise imports dinâmicos, leituras por caminho, testes e comandos npm. Rode `npm run verify:structure`, gere os tipos de rota e confira o TypeScript.
- Em função do banco, conflito de revisão usa `errcode = 'check_violation'`, nunca `'40001'` nem `'serialization_failure'`: o servidor repete sem parar a gravação que falha com esse código. O app reconhece o conflito pela mensagem. `npm run verify:structure` barra migração nova que use o código.
- Versões do VTT e do livro seguem [docs/development/VERSOES.md](docs/development/VERSOES.md): nunca escreva o número na tela; ao levar um branch para a `main`, rode `npm run versao` e mostre a prévia antes de `--lancar`.
- Commit local é automático: ao terminar e conferir uma mudança, commite sem perguntar, só com os arquivos da conversa. Mudança visual espera a autora ver. Push, versão, migração e apagar coisas pedem o sim dela. Os casos estão na skill `ruptura-publicar`.

## Skills do projeto

Ficam em `.claude/skills/<nome>/SKILL.md`. Leia a que cobre a tarefa antes de começar; se a tarefa cruza assuntos, leia todas as que valem. Se a sua ferramenta não carrega skills sozinha, abra o arquivo.

| Quando | Skill |
|---|---|
| Desenhar, avaliar ou ajustar o visual e o texto de uma tela | `ruptura-design` |
| Escolher, criar ou trocar uma peça de interface | `ruptura-componentes` |
| Responder, programar ou revisar regra de jogo e lore (a fonte da verdade é o Notion) | `ruptura-livro` |
| Criar migração, tabela, função, permissão ou corrigir dados | `ruptura-banco` |
| Ler, gravar ou sincronizar algo que várias pessoas veem na mesa | `ruptura-mesa-ao-vivo` |
| Commit, branch, versão, publicação e volta atrás | `ruptura-publicar` |

Tela nova costuma pedir `ruptura-design` e `ruptura-componentes`. Quando uma decisão da autora mudar o que a skill diz, atualize a skill no mesmo trabalho.
