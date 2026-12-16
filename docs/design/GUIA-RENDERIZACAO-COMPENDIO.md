# Guia de renderização do Compêndio (Notion → VTT)

Contexto para quem revisa o livro **no Notion**. O texto que você edita lá é sincronizado e desenhado dentro do VTT. Este guia diz o que cada coisa do Notion vira na tela, o que se perde na conversão e o que fazer para o texto sobreviver.

Tudo aqui foi lido do código (`src/lib/compendio/converter.ts`, `src/app/mesas/[campaignId]/vtt/_compendio/`, `src/app/dev/livro/`). O que não foi confirmado está marcado **(não confirmado)**.

---

## 1. Como o livro é montado

```
Notion (RUPTURA 1.2)  →  sincronizador (leitura via API)  →  converte blocos  →  banco (content_documents, tipo "capitulo")  →  Compêndio no VTT
```

- **Não existe markdown no meio do caminho.** O sincronizador lê os *blocos* do Notion e converte para um formato próprio, com poucos tipos de bloco (seção 2). O que o Notion tem e esse formato não tem é perdido ou vira aviso.
- Há **duas telas** que mostram o mesmo conteúdo:
  1. **Janela do Compêndio** (a oficial, na mesa): leitura corrida com rolagem, índice à esquerda, busca. Visual do "Códex" da Forja.
  2. **Livro digital** (`/dev/livro`, ainda um estudo): o mesmo texto composto em **páginas fixas de duas colunas**, vistas em página dupla, com numeração de página, capitulares e índice remissivo. Regras de composição abaixo marcadas como **[livro]**.
- Cada capítulo é uma página do Notion com título `N. NOME` (ex.: `22. CONDIÇÕES`). O número antes do ponto vira o número do capítulo; sem número, a página entra sem selo numérico.
- Páginas dentro de páginas (linhas das galerias de Classes e Vertentes, páginas filhas postas no texto) viram **subpáginas**, ligadas ao capítulo-pai.

## 2. Tabela de conversão: bloco do Notion → tela

| No Notion | Vira | Observações |
|---|---|---|
| Parágrafo | Parágrafo | Parágrafo vazio some. Filhos (recuo) seguem logo abaixo, sem recuo. |
| Título 1, 2, 3, 4 | Título de nível 1–4 | Cada título ganha âncora (link interno). **[livro]** Só o nível 1 é "título principal" (grande, atravessa as duas colunas); os demais são intertítulos. |
| **Título ou toggle recolhível** | **Verbete** | Veja seção 4. É o bloco mais importante do livro. |
| Lista com marcadores / numerada | Lista | Itens vizinhos do mesmo tipo viram uma lista só. Sub-itens e blocos dentro de item são mantidos. |
| Citação | Citação | Em página de abertura, a primeira citação vira **epígrafe** (seção 5). |
| **Callout** | **Caixa de destaque** | Veja seção 4. O **emoji do callout é guardado, mas não é desenhado**. |
| Tabela | Tabela | Cabeçalho de linha e de coluna respeitados. Veja limites na seção 6. |
| Imagem | Figura com legenda | A legenda do Notion vira legenda. A primeira imagem do capítulo pode virar **capa** (seção 5). |
| Divisor | Fio | **[livro]** Fio ao lado de título ou nas pontas some. |
| Link para página / página filha | **Botão de página** | Cartão clicável com o nome do capítulo; **[livro]** mostra "p. N". |
| Banco de dados em galeria (Classes, Vertentes) | Galeria de cards | Título, descrição, rótulo (ex.: Casa-Vertente) e etiquetas de seleção (ex.: Dificuldade). |
| Colunas (`column_list`) | **Colunas somem** | O conteúdo vira texto corrido, uma coluna depois da outra. Não use colunas para diagramar. |
| Bloco sincronizado | Conteúdo corrido | Vira o texto normal, sem marca de "sincronizado". |
| Sumário (`table_of_contents`) e breadcrumb | **Ignorados** | O livro gera o próprio índice. |
| Callout que começa com `Anterior:` ou `Próximo:` | **Ignorado** | É a navegação do fim do capítulo; o livro tem a sua. |
| Qualquer outro bloco (to-do, **bloco de código**, bookmark, embed, vídeo, áudio, arquivo, PDF…) | **Aviso visível** | A tela mostra "Conteúdo do Notion ainda não suportado (tipo)". Nunca some em silêncio, mas aparece feio para o jogador. |

### Marcas dentro do texto

Só quatro sobrevivem:

| No Notion | Na tela |
|---|---|
| **Negrito** | Destaque em âmbar (janela) / negrito (livro). |
| *Itálico* | Itálico. |
| `Código inline` | **Etiqueta de termo** (seção 3). |
| Link ou menção de página do livro | Link interno (abre o capítulo). Link externo abre em nova aba. |

**Perdem-se:** cor de texto, cor de fundo, sublinhado, tachado, tamanho, alinhamento, emojis de ícone de bloco, comentários, cabeçalho recolhido em coluna, e qualquer formatação que não esteja na tabela acima. Se a revisão depende de cor, ela não chega ao jogador.

Observação: itálico dentro de um código inline é ignorado (o termo ganha só a etiqueta).

## 3. Termos de regra: o `código inline` é uma etiqueta (e às vezes um link)

Palavra de regra entre crases no Notion (`Lento`, `Sangrando`, `Vigor`, `1 PA`) vira **etiqueta** no livro. Se o termo bate com o título de um verbete, a etiqueta vira **link para o verbete**.

Como o termo é resolvido:
1. Compara o texto sem acentos, sem maiúsculas e sem espaços sobrando com os títulos de todos os verbetes do livro.
2. Se não achar, tenta sem o número no fim (`Envenenado 1` → `Envenenado`).
3. Ações aparecem no livro com custo no título (`ESCAPAR 2 PA`, `RESISTIR 1 REAÇÃO`); o termo `Escapar` também acha esse verbete (o custo é descartado na busca).
4. Nome de subpágina (uma Vertente, uma Classe) também é termo.
5. **Termo repetido em mais de um capítulo aponta para o primeiro do livro** (pela ordem dos capítulos).
6. Custos soltos (`1 PA`, `2 Mana`) e termos sem verbete ficam só como etiqueta, sem link. Isso não é erro.

Consequências para a revisão:
- **Use crases só para termo de regra.** Para ênfase use negrito ou itálico; crase vira etiqueta técnica.
- **Grafia do termo importa.** `Sangrando` e `Sangrado` são termos diferentes: só o que bate com o título do verbete vira link.
- Dentro do **título de um verbete**, termos não viram link (evita link dentro do título).
- Se um termo deveria linkar e não linka, o problema quase sempre é: grafia diferente do título do verbete, ou o verbete não existe como toggle/título recolhível (seção 4).

## 4. Verbetes e caixas: as duas estruturas que mais mudam de cara

### Verbete (toggle ou título recolhível)
- **Janela do Compêndio:** vira uma seção que **abre e fecha** (começa fechada). Tem botão "Enviar ao chat" quando aberta, na mesa.
- **[livro]:** vira um **intertítulo** e o conteúdo segue como texto corrido, sem caixa.
- **Todo verbete alimenta o índice remissivo, a busca e os links dos termos.** É por isso que cada condição, ação ou regra nomeada deve ser um toggle (ou título recolhível) com o **nome exato** no título.
- Ajuste existente: para certas páginas (ex.: `17. SOBRECARGA E RUPTURA`) os verbetes `SOBRECARGA` e `RUPTURA` são "desdobrados" e viram títulos comuns, com o texto à mostra. Isso é configurado no código (`content/v12/compendio_ajustes.json`), não no Notion.

### Callout (caixa de destaque)
- Janela: um **rótulo técnico** (losango âmbar + nome espaçado + fio) seguido do corpo. **Não é mais uma caixa colorida.** [livro]: caixa lateral com rótulo.
- **O rótulo é extraído automaticamente**, de duas formas:
  1. O callout é só um texto em **negrito de até 80 caracteres** → vira o rótulo, e o conteúdo vem dos blocos filhos.
  2. O texto **começa com um trecho em negrito de até 60 caracteres** (ex.: `**Gás arcano:** para funcionar…`) → o negrito vira o rótulo e o resto vira o corpo, com a primeira letra em maiúscula.
  3. Sem negrito no começo → sem rótulo, só o texto.
- Escreva o título do callout em negrito, curto, para ele virar rótulo. O emoji do ícone não aparece.
- Callout que só contém botões de página vira os botões, sem moldura.
- Dentro do callout, um divisor logo no início é descartado.

## 5. Abertura do capítulo e capa

- **Capa (herói):** se o capítulo abre com uma imagem, ela vira a capa e sai do corpo. Algumas páginas têm capa escolhida à mão ou a N-ésima imagem promovida (`compendio_ajustes.json`).
- **Abertura automática:** com capa, o começo da página sobe para o topo (herói):
  - destaque de apresentação (as Vertentes abrem com um callout tipo "A Biótica é a vertente que…") vira texto corrido;
  - **epígrafe**: a primeira citação, até ~2000 caracteres (janela) / 520 caracteres **[livro]**;
  - até **3 parágrafos** seguintes (janela). **[livro]**: só o **primeiro parágrafo** sobe, como **lide** maior, e só se tiver entre 40 e ~360–560 caracteres (varia com o tipo de abertura).
  - A subida para ao encontrar o primeiro título, verbete, lista ou tabela.
- Se o capítulo abre com **uma tabela ou imagem**, ela fica no corpo logo depois do herói (as Classes abrem com a tabela de Ranking).
- **[livro]** O primeiro parágrafo do corpo ganha **capitular** (letra grande).
- Sem capa, o capítulo abre com uma cunha de cor com o número do capítulo vazado.

Para revisar: o **primeiro parágrafo de cada capítulo é o lide**. Ele precisa funcionar sozinho e não deve ser longo demais, ou deixa de subir para a abertura.

## 6. Limites práticos de composição

**[livro]** (páginas fixas de duas colunas, 528×720 px de mancha de texto):
- **Tabelas com 4 colunas ou mais** atravessam as duas colunas; com **7 ou mais** a fonte diminui. Tabelas largas demais ficam miúdas. Prefira ≤ 6 colunas e texto curto nas células.
- Tabelas, listas e parágrafos longos **quebram entre páginas** no ponto exato (o cabeçalho da tabela se repete, a numeração da lista continua).
- Um intertítulo **nunca fica sozinho no pé da página**: ele vai junto com o texto seguinte.
- **Imagem em pé** (mais alta que larga) ocupa uma coluna e deixa o texto em coluna única; **imagem larga** sobe para o alto de uma página, sangrando até a borda.
- **Linha de ficha:** parágrafo que começa com um rótulo curto em negrito seguido de dois-pontos (≤ 28 caracteres) e tem valor curto (≤ 110 caracteres no total), tipo `**Dano:** 1d12 + Corpo`, é composto apertado, em bloco, com marca lateral. Mantenha essas linhas curtas e na mesma estrutura para o bloco ficar limpo.
- Galeria: três fichas por linha.

**Janela do Compêndio:**
- Tabela larga ganha rolagem horizontal, sem perder legibilidade.
- Verbetes aninhados dentro de verbetes funcionam, mas dentro de lista ou caixa ficam na coluna.

**Em geral:**
- O livro mostra **a página inteira como veio**. Não há como esconder texto de "só narrador": tudo que está no capítulo aparece para todos.
- Quebra de linha manual (`Shift+Enter`) dentro de parágrafo: **não confirmado** como ela é desenhada. Prefira parágrafos separados.

## 7. Onde o texto de regra aparece fora do livro

Descrições de itens, magias e talentos que vêm do Notion também aparecem na **ficha** (e em tooltips) pelo componente `TextoComRegras`. Ali o texto é lido como **markdown** com este subconjunto:

- parágrafos separados por **linha em branco**;
- listas `- ` / `* ` e `1. ` (com recuo para aninhar);
- tabelas `| a | b |`;
- citação `> `;
- no texto: `**negrito**`, `*itálico*`, `` `termo` `` e `[rótulo](url)` (só o rótulo aparece; o link, que aponta para uma página interna do Notion, abre o capítulo do livro por cima da ficha).

Nesse caminho, a palavra de regra grifada só vira tooltip se o termo estiver **publicado** como condição ou ação no conteúdo do jogo. Termo sem regra publicada fica sem grifo de propósito.

## 8. Convenções editoriais já fixadas

- **Magias** vêm dos capítulos das **Vertentes**. Nunca do "BANCO DE MAGIAS".
- **Especialistas, áreas e QG** vêm do capítulo **10. BANDO REFRATÁRIO** (não de bancos normalizados).
- "Rúnico" significa **tecnologia mágica** (um papel rúnico é uma tela de tablet descartável), nunca runas de mitologia.
- Não invente termos de regra: condições e efeitos usados no texto precisam existir como verbete.
- Nomes de verbete em **MAIÚSCULAS** no Notion (ex.: `SANGRANDO`) são o padrão do livro; a busca e os links ignoram caixa e acento, mas o que o jogador vê é o texto como está.

## 9. Checklist de revisão por capítulo

1. **Estrutura:** cada condição, ação ou regra nomeada é um toggle (ou título recolhível) com o nome exato? Títulos de seção usam Título 1–4 de verdade, não negrito falso?
2. **Primeiro parágrafo:** funciona como lide (curto, completo em si)? Se há epígrafe, ela é uma citação do Notion?
3. **Termos:** palavras de regra estão entre crases, com grafia idêntica ao título do verbete? Nada de crase usada como ênfase?
4. **Callouts:** o título está em negrito e curto (rótulo)? Não depende do emoji, nem de cor?
5. **Tabelas:** até ~6 colunas, células curtas, cabeçalho marcado no Notion?
6. **Blocos não suportados:** nenhum bloco de código, to-do, embed, vídeo, bookmark ou arquivo? (Aparece como aviso na tela.)
7. **Colunas e blocos sincronizados:** nada depende de colunas lado a lado para fazer sentido?
8. **Links:** referências a outros capítulos usam menção ou link de página do Notion (não texto solto "ver capítulo 22")? Links externos funcionam?
9. **Imagens:** têm legenda quando precisam; a primeira imagem do capítulo é mesmo a capa desejada?
10. **Fontes de conteúdo:** magias só dos capítulos das Vertentes; nenhum termo de regra inventado.
11. **Linhas de ficha:** rótulo curto em negrito + `:` + valor curto, em estrutura repetida.
12. **Fim do capítulo:** o callout `Anterior: / Próximo:` pode ficar (é ignorado); não há texto importante dentro dele.
