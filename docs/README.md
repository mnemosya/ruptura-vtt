# Documentação do Ruptura

O [mapa do repositório](architecture/README.md) indica onde ficam as telas, regras, ferramentas e testes.

## Conteúdo e regras

- [Compêndio](development/COMPENDIO-NOVO-LIVRO.md) reúne as orientações para trabalhar com o livro. Consulte também o [guia de renderização](design/GUIA-RENDERIZACAO-COMPENDIO.md) e os [catálogos v1.5](development/COMPENDIO-V15-CATALOGOS.md).
- [Importação](development/README_importacao_conteudo.md) e [schema de conteúdo](architecture/SCHEMA_CANONICO_CONTEUDO_V1.md) descrevem a Biblioteca. Confira o comportamento atual em [contentSchema](../src/lib/contentSchema) e as mudanças de banco em [migrations](../supabase/migrations).
- [Fontes](fontes/README.md) reúne textos de referência das regras.

## Desenvolvimento

- [Versões](development/VERSOES.md) explica de onde vêm os números do VTT e do livro, e como lançar uma versão com `npm run versao`.

## Produto e interface

- [Requisitos e planos](product/) registram propostas de produto. Os [relatórios](relatorios/) retratam o estado encontrado na data de cada revisão.
- [Inventário de interface](inventario-ui/LEIA.md) acompanha a tela local `/dev/inventario`. Essa tela lê o JSON e as capturas da pasta.
- A galeria local `/dev/estilos` usa o HUD de inventário do Console. A rota `/dev/dados` carrega o rolador da mesa. O [gerador de ícones](../scripts/generators/generate-filled-icons.py) usa os [originais com créditos](../assets/icons/).
- O [medidor de saltos de layout](../scripts/dev/medir-saltos.ts) usa o [script de Emil Kowalski e sua licença](../scripts/dev/vendor/fix-layout-shift/).

## Histórico

[Checkpoints, revisões e tabelas originais](historico/) documentam versões anteriores. Para confirmar regras atuais, consulte os catálogos e o código da versão em uso.

A tag [marcos/integracao-v1.5](https://github.com/mnemosya/ruptura-vtt/tree/deb27f403fa13c83e55ad29b96062b8c64c08a6c) preserva os protótipos HTML, o pacote de skills, os conversores do Figma, os prompts, os estudos de login, convite, inventário e rolagem e as respectivas capturas. Também guarda as silhuetas SVG originais, o PNG antigo do Colosso e as quatro propostas de ícone de ave de rapina. Para consultar um arquivo sem trocar de branch, use por exemplo `git show 'marcos/integracao-v1.5:game UI.html' > /tmp/ruptura-game-ui.html`.
