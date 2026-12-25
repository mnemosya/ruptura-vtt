# Visão e Construir: próximos passos

Plano dado como finalizado pela autora em 23/12/2026. O que não está marcado ficou para depois, sem data. A Trama segue em sessão própria.

**Já pronto:** visão por cena, paredes, portas e janelas, área explorada, "ver como", ping de ruído, visibilidade no token, gaveta Construir e cartão de PD do objeto.

## Resumo

| Ordem | Etapa | Situação |
| --- | --- | --- |
| 1 | Consertos pequenos | Pronto |
| 2 | Conferir na mesa | A autora faz depois |
| 3 | Desafio de Acesso na porta | Pronto para usar |
| 4 | Câmeras e portas pela Malha | Em espera: depende da ferramenta de Trama |
| 5 | Fumaça e objeto que bloqueia a visão | Pronto no VTT, falta conferir com jogador |
| 6 | Mais controle para o narrador | Pronto, menos Cômodos |
| 7 | Preparar mapas mais rápido | Fica para depois |

## 1. Consertos pequenos

- [x] Abrir e fechar porta durante o jogo entra no desfazer.
- [x] Corrigir o teste do cartão do token (`test-vtt-cartao-token.ts`), que está falhando.
- [x] Atualizar o teste de seleção de vários tokens, que procura "Ocultar" e "Revelar", nomes antigos do menu.

## 2. Conferir na mesa

- [ ] Sessão com narrador e jogador ao mesmo tempo: o jogador não vê o que está atrás de parede ou porta fechada.
- [ ] Planta e paredes invisíveis por cima de um mapa de imagem real.
- [ ] Cartão de PD do objeto: digitar o valor, desfazer, fechar com Esc e fechar arrastando.
- [ ] Botões Ímã e Bloqueia passagem na gaveta Construir.

## 3. Desafio de Acesso na porta

O jogador abre uma porta trancada montando a combinação da fechadura.

- [x] [Pranchetas](https://claude.ai/artifact/T18n3McLuVfE64FjpoP1ef) aprovadas: janela ao lado da porta, visual Caminho, para jogador e narrador. A regra é o [capítulo 19 do livro 1.5](https://app.notion.com/p/4310a13635528146bb70ca9d2b7d3523).
- [x] Motor no 1.5 (`src/lib/rulesetV12/accessChallenge.ts`), com teste.
- [x] Janelas e anel de Tolerância no VTT (`src/features/vtt/shell/desafio/`), medidos contra as pranchetas em `/dev/acesso`.
- [x] Banco aplicado em 22/12/2026 (`supabase/migrations/20261222160000_vtt_desafio_de_acesso.sql`).
- [x] Jogado na campanha de teste: criar, tentar, encerrar, superar, Contramedida em 0, desfazer.
- [x] Dois personagens revezando na mesma porta.
- [x] O banco não entrega o Código nem a Contramedida escondida ao jogador.
- [x] Teste de ponta a ponta, com um navegador de narrador e outro de jogador (`tests/e2e/check-vtt-desafio-acesso.ts`).

## 4. Câmeras e portas pela Malha

**Em espera desde 22/12/2026.** Antes vem a ferramenta de Trama: Controlar Sistema é um Comando usado dentro de uma Sessão ([capítulo 20 do livro 1.5](https://app.notion.com/p/4310a136355281b69bc6dec835b0ddb9)).

### Primeiro, a ferramenta de Trama

- [ ] Estudo: onde a Trama aparece enquanto a cena física continua, nas mesmas rodadas.
- [ ] Narrador monta a Trama: níveis, espaços, Nós, Bloqueios, defesas e Pontos de Acesso.
- [ ] Tecelão entra, move o avatar, usa Protocolos e Comandos e acompanha RAM, Detecção e Rastro.
- [ ] Corrigir a Detecção na aba Ações: falha limitada +1, padrão +2, crítica +3.

### Depois, as câmeras e portas

- [x] [Primeiras pranchetas](https://claude.ai/artifact/KVVC8icVWjCBupm5w4Evsk). Servem de base, mas precisam ser refeitas.
- [ ] Narrador coloca câmeras no mapa. A câmera enxerga só para onde aponta, com direção e abertura ajustáveis, até 360°.
- [ ] Ligar câmeras e portas a um Nó da Trama, em vez de criar o Nó no Construir.
- [ ] Ver pela câmera e operar portas como resultado de Controlar Sistema.
- [ ] Durante a Sessão, o tecelão não percebe o mundo físico. As pranchetas atuais mostram o contrário.

**A decidir quando voltar:** a direção do jogador (A, no mapa, ou B, janela) e quanto dura a ordem de ver por uma câmera.

## 5. Fumaça e objeto que bloqueia a visão

- [x] [Pranchetas](https://claude.ai/artifact/MCYVJNz8trdHH3dRb332wk).
- [x] Pranchetas aprovadas.
- [x] **Fumaça:** botão na ferramenta Áreas, que vale para qualquer formato. Para na parede, na porta fechada e no vidro.
- [x] **Dentro da fumaça:** cada um enxerga 1,5 m em volta, e de cada token aparece só a parte que está dentro desse vão. O livro não dá essa distância: é decisão da mesa virtual.
- [x] **Duração:** o narrador vê as rodadas que faltam. A fumaça só sai quando ele tira.
- [x] **Token:** opção "Enxerga na fumaça e na névoa", ligada pelo narrador.
- [x] **Objeto:** "Bloqueia a visão" no menu e na janela, desligado por padrão. Acompanha o objeto quando ele muda de lugar.
- [x] **Névoa espessa e Nevoeiro iridescente:** na mesma faixa. A névoa também cobre a cena inteira.
- [x] **Clima no mapa:** chuva com poças, tempestade arcana e nevoeiro iridescente, cada um com a própria chave. As áreas cobertas ficam secas.
- [x] **Ferramenta Ambiente (B):** clima, fumaça, névoa espessa e áreas cobertas num lugar só, para o narrador. Fumaça e névoa usam os formatos e o gesto das Áreas.
- [x] Testado na mesa com dados inventados (`/dev/vtt`): narrador, jogador, combate, desfazer e gravação recusada.
- [ ] Conferir na campanha de teste, com narrador e jogador ao mesmo tempo, e no Safari.

O que é da cena fica em `vtt_scenes.camadas`, na chave `atmosfera`, sem coluna nova. A condição e o vento são da campanha. Com a visão desligada, fumaça e névoa são só desenho.

Regra do livro (Arsenal 1.5): a granada de fumaça preenche 5 m de raio e bloqueia a visão através da área e dentro dela por 1 minuto, ou 6 rodadas.

A decidir: a lanterna rúnica abre 10 m de visão dentro da fumaça para todo mundo.

## 6. Mais controle para o narrador

- [x] **Luz:** salas que acendem e apagam, focos, lanternas em cone e interruptor na porta. Falta conferir com duas contas.
- [x] **Última posição conhecida:** o inimigo que sai de vista deixa uma silhueta com rastro. Desligada por padrão, no menu Visão. [Pranchetas](https://claude.ai/artifact/4aRxjh5SgZE37S32SXLiQQ).
- [ ] **Cômodos:** revelar ou esconder uma sala inteira com um clique.
- [x] **O que cada um vê:** "Quem vê quem", no menu Visão, só para o narrador. Desligado por padrão. [Pranchetas](https://claude.ai/artifact/QhNF2fHMVRNbHUXvwUYazD).

## 7. Preparar mapas mais rápido

- [ ] Importar mapas com paredes prontas (Universal VTT, o formato do Dungeondraft).
- [ ] Sugerir paredes a partir da imagem, para o narrador aceitar ou recusar.

## Referências

- [Estudo de iluminação e visão](ESTUDO_ILUMINACAO_E_VISAO.md)
- [Interface da visão](ESTUDO_VISAO_INTERFACE.md)
- [Referências e diferenciais](ESTUDO_VISAO_REFERENCIAS.md)
