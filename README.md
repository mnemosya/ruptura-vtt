# Ruptura VTT

Mesa virtual de Ruptura com criação de personagens, fichas, campanhas e compêndio. A aplicação usa Next.js, TypeScript e Supabase.

## Desenvolvimento local

Use Node.js 22 ou 24 e npm. Na raiz do projeto, execute `npm ci`. Se ainda não tiver um arquivo de ambiente local, execute `cp -n .env.example .env.local`.

Preencha as variáveis de Supabase em `.env.local` com as credenciais de um projeto de desenvolvimento. Confira também `.env.development.local` se existir, pois ele tem precedência no modo de desenvolvimento. Use o mesmo projeto para os clientes público e servidor. Mantenha as chaves administrativas e a conexão do banco fora de variáveis `NEXT_PUBLIC_*`.

Inicie com `npm run dev` e abra [o login local](http://localhost:3000/login).

## Validação

Para verificar os tipos em uma instalação nova, execute `npx next typegen` e depois `npx tsc --noEmit`. O Next.js gera `next-env.d.ts` localmente.

- `npm run verify:structure` verifica os caminhos dos comandos e as dependências entre camadas.
- `npm run check:scripts-de-teste` analisa os imports dos scripts sem executar os testes.
- `npm run build` gera o build de produção. Use `npm start` para conferir esse build localmente.
- Alguns testes de integração criam usuários, campanhas e fichas. Confira o banco e o armazenamento de destino antes de rodá-los. Os scripts podem carregar variáveis de ambiente por conta própria.
- Os testes visuais gravam capturas locais em `scripts/dev/.artefatos-visuais/`. Para comparar resultados, guarde as capturas antes de repetir o teste.

## Organização

- [Índice de documentação e histórico](docs/README.md)
- [Mapa do repositório](docs/architecture/README.md)
- [Rotas](src/app), [funcionalidades](src/features) e [bibliotecas compartilhadas](src/lib)
- [Componentes](src/components), [estilos](src/styles) e [testes](tests)
- [Migrations do Supabase](supabase/migrations)
- [Importação de conteúdo](docs/development/README_importacao_conteudo.md)
- [Guia de renderização do compêndio](docs/design/GUIA-RENDERIZACAO-COMPENDIO.md)

## Contribuição e publicação

Crie uma branch curta a partir da `main` atualizada. Use um prefixo de origem ou finalidade e uma descrição em minúsculas com hífens, como `codex/ajuste-inventario` ou `fix/login`.

Abra um PR para a `main`. Antes do merge, confira os testes, o preview e eventuais mudanças de ambiente ou banco. O merge na `main` inicia a publicação de produção na Vercel. Verifique o commit publicado e o login após a conclusão.

O GitHub remove a branch após o merge. As tags `marcos/*` identificam integrações históricas e `archive/*` preservam trabalhos encerrados. Para retomar um arquivo, use `git fetch origin --tags` e crie uma branch, por exemplo `git switch -c codex/retomar-light archive/codex/light`.
