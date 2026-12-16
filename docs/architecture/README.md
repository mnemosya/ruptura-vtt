# Organização do Ruptura VTT

## Onde começar

Para localizar uma tela, abra o `page.tsx` da URL em [src/app](../../src/app). O primeiro import da funcionalidade indica o módulo responsável. Por exemplo, a rota [da mesa](../../src/app/mesas/%5BcampaignId%5D/page.tsx) verifica o acesso e monta o [VttClient](../../src/features/vtt/VttClient.tsx).

| Mudança | Local |
| --- | --- |
| URL, layout, carregamento, erro, rota interceptada e API | [src/app](../../src/app) |
| Exemplo com dados de demonstração | [src/app/dev](../../src/app/dev) |
| Login, perfil, conta e convites | [auth](../../src/features/auth), [perfil](../../src/features/perfil), [conta](../../src/features/conta) e [campanhas](../../src/features/campanhas) |
| Personagens, ficha, inventário e criação | [personagens](../../src/features/personagens), [ficha](../../src/features/ficha), [inventario](../../src/features/inventario) e [forja](../../src/features/forja) |
| Mesa, mapa, ferramentas, turnos e chat | [vtt](../../src/features/vtt) |
| Livro e biblioteca de conteúdo | [compendio](../../src/features/compendio) e [admin](../../src/features/admin) |
| Regras, autenticação, persistência, serviços e conversores | [src/lib](../../src/lib) |
| Componentes de uso comum | [ui](../../src/components/ui), [icons](../../src/components/icons) e [layout](../../src/components/layout) |
| Hooks reutilizados e estilos globais | [src/hooks](../../src/hooks) e [src/styles](../../src/styles) |

Mantenha o CSS específico perto da tela. Algumas folhas compartilham seletores e dependem da ordem de importação. Preserve a ordem ao mover arquivos. A galeria em `/dev/estilos` permite verificar a combinação das folhas com componentes reais.

## Dependências

- Use `./` entre vizinhos, `@/` para cruzar módulos de `src` e `@content/` para importar catálogos ou imagens de [content](../../content) na interface.
- Em `src/lib`, prefira imports relativos. Os validadores também compilam essa pasta com TypeScript para CommonJS, fora do Next.js. Mantenha a lógica independente de páginas, componentes e ferramentas de teste.
- A tela de desenvolvimento importa o componente de produção. Se ambos precisam do mesmo código, coloque-o na funcionalidade correspondente. A [ficha de diagnóstico](../../src/app/dev/character-sheet/page.tsx) e a [ficha normal](../../src/app/ficha/page.tsx) usam a mesma implementação.
- Os URLs públicos partem de [public](../../public). Os SVGs originais com créditos ficam em [assets/icons](../../assets/icons). Compare o resultado do [gerador](../../scripts/generators/generate-filled-icons.py) com o catálogo versionado antes de aceitar a atualização.
- Os dados lidos no servidor por caminho de disco ficam em `content/`. Confira também `outputFileTracingIncludes` no [Next.js](../../next.config.mjs) ao mudar essas leituras.

## Ferramentas e testes

Execute os comandos pela raiz do projeto. Os nomes em [package.json](../../package.json) são os pontos de entrada para uso cotidiano.

| Pasta | Uso |
| --- | --- |
| [scripts/database](../../scripts/database) | Migrações e reconstrução local do banco |
| [scripts/content](../../scripts/content) e [scripts/notion](../../scripts/notion) | Importação, validação e sincronização de conteúdo |
| [scripts/generators](../../scripts/generators) | Catálogos, ícones e inventário de CSS |
| [scripts/maintenance](../../scripts/maintenance) | Diagnóstico, manutenção e verificação de estrutura |
| [scripts/dev](../../scripts/dev) | Ferramentas de desenvolvimento, utilitários de sessão e execução de validadores |
| [tests/unit](../../tests/unit) | Regras, funções e contratos de código |
| [tests/integration](../../tests/integration) | Integração entre módulos, serviços e banco |
| [tests/e2e](../../tests/e2e) e [tests/visual](../../tests/visual) | Jornadas, interação, apresentação e capturas |
| [tests/validators](../../tests/validators) | Validadores que carregam o código compilado |
| [tests/fixtures](../../tests/fixtures) e [tests/support](../../tests/support) | Dados e substitutos de dependências para os testes |

## Conferência depois de uma alteração

1. Rode `npm run verify:structure` para verificar caminhos nos comandos npm e dependências entre camadas. A análise dos imports internos resolvidos complementa a verificação de tipos.
2. Rode `npm run check:scripts-de-teste` para inspecionar as dependências dos comandos de teste. Essa auditoria estática não executa os cenários.
3. Execute `npx next typegen` e `npx tsc --noEmit`. Para mudanças no motor de regras, rode também `npm run validate:tudo`. Por padrão ele pula os validadores que gravam no banco.
4. Escolha testes do módulo alterado. Confira as credenciais de servidor, cliente e armazenamento antes de rodar testes que usam serviços reais. Alguns scripts carregam `.env.local` diretamente.
5. Para alterações de rotas ou interface, confira o build, os caminhos públicos e as telas relevantes no navegador. Se mover um arquivo citado no [inventário visual](../inventario-ui/LEIA.md), atualize também a referência de origem.
