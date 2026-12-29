# Trocar Precisão e Balística por Pontaria e Finesse

Aplique no VTT, na ficha, na Forja e no banco a mudança de Perícias do livro 1.5: **Pontaria** e **Finesse** entram no lugar de **Balística** e **Precisão**. O número de Perícias continua 22.

Responda sempre em português, com palavras simples.

## Fontes

- **A regra é a do Notion.** RUPTURA (1.5), capítulo [12. ATRIBUTOS E PERÍCIAS](https://app.notion.com/p/4310a136355281f4a848d5e7e4b309d2). Copie de lá os textos das duas Perícias.
- **Contexto do design:** `/Users/gabi/Downloads/ruptura-v1.5-pontaria-finesse.md`. Ele diz que o Notion ainda não mudou, mas isso está vencido: em 28/12/2026 os capítulos 03, 12, 18, 19, 21, 23, 24, 25, 26, 27, as Classes e as Vertentes já usavam os nomes novos. Não edite o Notion.
- `content/` e o banco estão atrasados. Não use nenhum dos dois como fonte da regra.

## Regra

| Uso | Perícia |
| --- | --- |
| Atacar à distância: arma de fogo, de energia, arco, besta, arremesso | Pontaria |
| Arremessar granada ou objeto, cone de arma, chamar a Revenant | Pontaria |
| Ataque de magia que hoje usa Precisão (Esferas de Impacto, Rajada Elemental, Lança do Arsenal e outros) | Pontaria, depois de conferir a magia no Notion |
| Analisar munição, calibre e trajetória | Pontaria com Mente |
| Fechadura mecânica e Kit de Lockpicking | Finesse |
| Furtar, ocultar, plantar ou trocar objetos, truque de mãos | Finesse |
| Desarmar armadilha mexendo no mecanismo | Finesse |

Pontaria usa Corpo ou Mente. Finesse usa Corpo.

## O que não muda

"Precisão" tem outros sentidos no projeto. **Não faça troca automática pelo texto.** Ficam como estão:

- a propriedade de arma **Precisão** e o seu crítico (`criticos.ts`, `tracoDosCriticos.ts`, `roteiro.ts`, `trocaActions.ts` no cálculo de `preciso`, `test-vtt-combate-criticos.ts`);
- os Rifles de Precisão, a munição `mun_precisao` e a cena `precisao` em `cenas.ts` e `armas.ts`;
- `precisao` como número de casas ou de encaixe no mapa (`areasEstado.ts`, `areasSnap.ts`, `VttClient.tsx` e parecidos);
- nomes próprios, como Serpentina Balística, fibra balística e a Precisão Cirúrgica do Dissecador (`action('precisao', …)` em `classManagement.ts`), e o "precisão" comum de uma frase;
- o histórico do chat: ataque antigo continua mostrando o nome da época.

## Onde mexer

Os identificadores novos são `pontaria` e `finesse`. Comece por uma busca com `\b(precisao|balistica)\b` e pelos nomes com acento, e separe Perícia de propriedade antes de editar.

- **Regras e ataque:** `src/lib/character/attackWeapon.ts`, `marketTechnicalFields.ts`, `inventory.ts`, `spells.ts`, `escolhasMagia.ts`, `classManagement.ts`, `src/lib/vtt/visibilidade.ts`, `src/lib/contentSchema/effectLegacySerialization.ts`.
- **Combate:** `arsenal.ts`, `CartaoDeAcao.tsx`, `MesaDeCombate.tsx`, `trocaActions.ts`, `conjuracaoActions.ts`, `painel/acoes/ataqueComum.ts`. Em `magias.ts` e `arsenalNoMapa.ts` já existe uma marca `pontaria`, que quer dizer "teste contra a defesa de cada um": não é a Perícia.
- **Desafio de Acesso:** `src/features/vtt/dominio/desafioAcesso.ts` (a fechadura mecânica passa a pedir Finesse). A migração `20261222160000_vtt_desafio_de_acesso.sql` só cita Precisão num comentário; não edite migração já aplicada.
- **Ficha e Forja:** lista de Perícias, `skillIcons.tsx`, `figmaSkillIcons.tsx`, `AcoesPanel.tsx`, `CondicaoJanelas.tsx`, `InfiltradorBrechas.tsx`, `JanelaBancada.tsx`, `termosDeRegra.ts`. O ícone de Finesse vem do Lucide.
- **Páginas de estudo e testes** em `src/app/dev`, `tests` e `scripts/dev`.
- **Conteúdo:** no banco, o documento `character_rule:regras_personagem`, as tabelas mestre, as classes, 66 armas, a ação de ataque à distância e os itens que citam as Perícias no texto. Magias citam Precisão em 53 fichas: confira uma a uma no capítulo da Vertente, porque umas viram Pontaria, outras viram Finesse e em outras é só a palavra comum. O Arsenal sai de `content/v15/db_arsenal_v1_5.json` por `scripts/content/publicar-arsenal.ts`.

Nas classes, troque só as Perícias. O banco ainda tem Infiltrador e Técnico onde o livro 1.5 já reorganizou as classes, e essa migração não é desta tarefa. O Compêndio também fica de fora: a autora vai atualizar depois.

## Fichas que já existem

Em 29/12/2026 eram 148 personagens, quase todos de teste: 10 com pontos em Precisão, 16 em Balística e 6 nas duas. Há também um rascunho da Forja com pontos em Precisão.

Proposta: **Pontaria recebe o maior dos dois valores, e Finesse recebe o menor.** O total de pontos não muda, e ninguém perde o ataque. Quem usava Precisão para abrir fechadura ajusta à mão.

Ajuste também o que a ficha guarda por Perícia: escolhas de classe, bônus, condições e a perícia escolhida em ataques salvos. A leitura precisa aceitar ficha antiga e convertê-la do mesmo jeito, com teste, para uma cópia ou um rascunho antigo não abrir quebrado.

## Como trabalhar

1. Mostre à autora, em poucas linhas, a lista do que muda, o que fica e a regra das fichas. Comece o código sem esperar.
2. Trabalhe no checkout principal, onde roda o localhost. Pode haver mudanças de outras conversas sem commit: não as apague, não as inclua e não troque de branch.
3. **Peça o ok antes de gravar no banco**, tanto conteúdo quanto fichas. Antes de gravar, salve uma cópia do que será alterado. Código e conteúdo precisam entrar juntos, senão os ataques à distância ficam sem Perícia.
4. Não rode migração de banco sem ok. Não faça commit nem push sem pedido.

## Pronto quando

- Nenhuma tela mostra Balística ou Precisão como Perícia. A propriedade Precisão continua funcionando no crítico.
- Na mesa, passam com Pontaria: arma de fogo, arco, faca arremessada, granada, cone, chamada da Revenant e uma magia de ataque. A fechadura mecânica passa com Finesse.
- Uma ficha antiga com as duas Perícias abre com os valores certos.
- A Forja cria um personagem com Pontaria e Finesse.
- Passam `npm run verify:structure`, `npx next typegen`, `npx tsc --noEmit -p .`, `npm run test:combate` e os testes de mesa das partes alteradas, um por vez.
- O `PLANO_ANIMACOES_DE_COMBATE.md` deixa de listar a troca como pendente.
