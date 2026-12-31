---
name: ruptura-livro
description: Regras e lore do RPG Ruptura - onde está a verdade, como conferir antes de responder ou programar, como revisar capítulos com a autora e como levar uma mudança do livro para o VTT. Use sempre que a tarefa envolver regra de jogo, número, custo, dano, condição, perícia, magia, classe, arma, item, preço, facção, lugar, história ou nome do universo, seja para responder uma pergunta, revisar texto, criar conteúdo, montar mockup com exemplo de jogo ou mudar uma trava no código. Leia antes de afirmar como uma regra funciona, mesmo que o código pareça deixar claro.
---

# O livro do Ruptura

## Onde está a verdade

**O Notion, na página RUPTURA (1.5).** Regra, número, nome e lore valem como estão lá, no capítulo. Este projeto só tem cópias:

| Lugar | O que é |
|---|---|
| Notion, capítulos da RUPTURA (1.5) | a fonte |
| Compêndio do VTT e Supabase | cópia sincronizada, pode estar atrasada |
| `content/v15`, `content/v12` e os JSON de `content/` | dados preparados para o app, com partes antigas |
| `docs/fontes`, `docs/product`, `docs/revisao-livro` | registro de época e material de trabalho |
| código | o que o app faz, não o que a regra diz |

O código concordar com `content/` não prova nada: os dois podem estar velhos juntos.

## Antes de afirmar uma regra

1. Abra o **capítulo inteiro** no Notion. A busca devolve pedaços, versões 1.1 e 1.2 e páginas pessoais com regra diferente; confira que a página pertence à 1.5.
2. Leia também aquilo de que a conta depende: PV, MIT, CD, custo, ação usada.
3. Magias vêm do capítulo de cada Vertente, não do "Banco de Magias". Especialistas, áreas e QG vêm do capítulo do Bando, não do resumo em JSON.
4. Diga de onde saiu: capítulo e trecho.
5. Notion fora do ar: diga que não conferiu. Não apresente a cópia como certeza, nem pergunte à autora algo que o livro já responde.

"Não conheço esse item" não é resposta enquanto não procurou no livro. E um nome que não apareceu numa leitura pode existir em outro capítulo: busque antes de chamar de erro.

## Quando o projeto e o livro discordam

Vale o Notion. Diga a diferença em uma linha: o que o livro diz, o que o app faz e onde. Corrija só se fizer parte do pedido; se não, ofereça. Se o **livro** parecer errado, leve como pergunta com uma recomendação, sem mudar nada.

## Criar e escrever

- Não invente condição, perícia, facção, lugar ou efeito, nem como exemplo de mockup. Use o que existe no livro.
- Nome de regra é decisão da autora. Se precisar de um novo, ofereça uma lista variada e veja antes se o livro já usa a palavra.
- "Rúnico" é tecnologia mágica, sem runas nórdicas. Papel rúnico é uma tela descartável.
- Número que parece absurdo em tecnomagia costuma ser ambientação de propósito. Só questione se quebrar uma regra.
- Nem todo item precisa de mecânica. Comida e moradia podem ser só narrativa.

## Revisar um capítulo

Leia inteiro `docs/revisao-livro/GUIA-DA-REVISAO.md`: método, convenções, formato, decisões e erros já cometidos. O essencial:

- **As mudanças vão escritas na conversa**, item por item: antes, depois e o que muda na mesa. O md é para aplicar depois e não substitui isso.
- Diga se a alteração é editorial, mecânica ou estrutural. Mudança de regra nunca entra disfarçada de redação.
- Compare cada frase nova com a original: "pode" que sumiu, exemplo que virou regra, condição colada no verbo errado.
- Corte regra repetida e aviso óbvio; descrição, ambientação e exemplo que ensina ficam. Uma crítica corrige aquele ponto, não inverte o método.
- A ficha de um item precisa se sustentar sozinha, porque no VTT o jogador vê só ela.
- O que ela leu e não contestou está aceito. Ela responde com `->` depois do trecho.
- **Escrever no Notion exige autorização dela para aquela passada.** Releia a página na hora, porque ela edita durante a revisão, e preserve formatação e imagens.
- `docs/revisao-livro/PLANO-NOTION.md` e a data em cada md mostram o que já foi aplicado. Md antigo com bloco ATUAL não é pendência.

## Levar uma mudança para o VTT

1. Leia o capítulo e liste o que muda: texto, número, regra executada, nome.
2. Ache **todos** os consumidores: catálogo em `content/`, regra em `src/lib` e `src/features/vtt/combate`, Forja, ficha, chat e testes. Um nome trocado deixa rastro nos seis.
3. Personagens existentes continuam funcionando. Identificador gravado em ficha (`slug`, id de magia ou item) não muda; muda o nome exibido. Item retirado sai da oferta, não de quem já tem.
4. Escreva ou ajuste o teste com o exemplo do livro.
5. Publicar conteúdo grava no banco que todos usam e precisa do sim da autora. Mostre a prévia antes:
   - Texto do Compêndio: `npm run notion:sincronizar -- --seco`.
   - Armas, munições e propriedades: `scripts/content/publicar-arsenal.ts`, que sem `--publicar` só mostra, e com `--copia` guarda como voltar.
   - Não rode `seed:content` para atualizar itens: ele parte de dados antigos e sobrescreve os novos.
6. Regra que a mesa resolve conversando não vira automação. Mostre o dado e deixe ajustar.

A versão do livro muda num lugar só: `docs/development/VERSOES.md`.
