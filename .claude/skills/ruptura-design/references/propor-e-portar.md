# Propor e portar

## Propor

**Onde:** no canvas de design, quando ela falar em board, prancheta ou canvas; em `/dev/<assunto>`, quando pedir página dev ou "no código". Nunca no componente em uso, nem num desenho dentro do chat.

1. Escreva em uma frase o problema de quem usa a tela.
2. Leia no Notion a regra ou a lore envolvida e, no projeto, a tela atual, com as vizinhas.
3. Para cada opção, escreva em uma frase **o que muda no próprio objeto**: forma, comportamento, organização. Se as frases só mudam a posição ou a cor, são a mesma opção; refaça.
4. Use as peças reais do VTT e conteúdo real, inclusive nome comprido, lista cheia e vazio.
5. Olhe a imagem de cada opção antes de mostrar.
6. Mostre lado a lado, recomende uma e diga o motivo.

**No canvas:** direção nova entra ao lado, e as anteriores ficam. Retoque pequeno edita a própria prancheta. Só apague quando ela pedir.

**Página de estudo:** copie a estrutura de `src/app/dev/botoes/page.tsx`. Ela chama `assertDevRouteAllowed()`, que protege a rota. Importe o componente de produção em vez de duplicar, e as mesmas folhas de estilo que a tela real usa; sem elas, o estudo mente.

Opção que ela viu e não recusou está aceita. Silêncio sobre um detalhe não pede nova pergunta.

### Armadilhas das pranchetas `.dc.html`

- Estilo inline vence o `:hover` da classe. Deixe estado base e hover na classe.
- O valor dinâmico usa chave dupla `{{valor}}` e vira um `<span class="sc-interp">`: regra como `.x span` pega nele. Ponha `.sc-interp{all:unset!important}`.
- Comece com `*{box-sizing:border-box}` e repita em `.u`, porque `all:unset` desfaz.
- Para mostrar e esconder um ícone, ponha o `display` num `<span>` em volta, não no `<svg>`.
- Menu dentro de caixa com `overflow:hidden` ou `clip-path` sai cortado: abra para o lado de dentro.
- Imagem entra pelo envio do canvas e é usada pelo endereço dela, nunca como `data:`.

## Portar

O desenho aprovado é a decisão. O trabalho é copiar, não reinterpretar.

- Leve estrutura, textos e medidas como estão. Sem "versão compacta" e sem extras.
- Se o VTT não consegue fazer algo do desenho, diga o que ele precisa ganhar e construa. Não simplifique o desenho por conta própria.
- Troque controles genéricos do estudo pelas peças reais (`ruptura-componentes`).
- Prenda o CSS ao módulo. Vazamento de folha compartilhada é a causa mais comum de "ficou diferente".

**Medir em vez de achar:**

```bash
node scripts/dev/compare-board.mjs <prancheta.dc.html> <url>
```

Para folhas de componentes, use `scripts/dev/compare-folhas.mjs`. Leia o começo de cada script para as opções.

Diferenças que já enganaram:
- A fonte pelo nome não resolve no app; use as variáveis.
- `box-sizing` do app e da prancheta podem divergir, e as medidas saem por poucos pixels.
- `button` herda a fonte do reset, o que muda a altura da linha.
- `all: unset` devolve `content-box`.

## Conferência proporcional

Retoque de estilo: mude, olhe a tela, responda. Mudança de comportamento: rode os testes da parte tocada, uma vez, no fim. Se um teste falhar, leia a causa antes de repetir.
