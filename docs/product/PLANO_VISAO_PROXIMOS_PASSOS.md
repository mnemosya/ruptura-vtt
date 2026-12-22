# Visão e Construir: próximos passos

O que ainda vamos fazer, em ordem sugerida. Atualizado em 22/12/2026.

**Já pronto:** visão por cena, paredes, portas e janelas, área explorada, "ver como", ping de ruído, visibilidade no token, gaveta Construir e cartão de PD do objeto.

## Resumo

| Ordem | Etapa | Situação |
| --- | --- | --- |
| 1 | Consertos pequenos | Pronto |
| 2 | Conferir na mesa | A autora faz depois |
| 3 | Desafio de Acesso na porta | Pronto para usar |
| 4 | Câmeras e portas pela Malha | Falta desenhar |
| 5 | Fumaça e objeto que bloqueia a visão | Falta desenhar |
| 6 | Mais controle para o narrador | Ideias do estudo |
| 7 | Preparar mapas mais rápido | Ideias do estudo |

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

O grupo controla um Nó e passa a ver pela câmera ou a operar a porta.

- [ ] Pranchetas da câmera no mapa e do controle pelo grupo.
- [ ] Narrador coloca câmeras no mapa.
- [ ] Narrador diz quais câmeras e portas cada Nó comanda.
- [ ] Com o Nó controlado, a visão da câmera aparece para o grupo.
- [ ] Abrir uma porta pela Malha muda a visão de todos.

No livro, isso é Controlar Sistema (*Tecendo a Malha*): dura 1 minuto e cobre câmeras, portas, detectores e alarmes. Quem controla o Nó da fechadura não faz o Desafio de Acesso local.

**A decidir:** a câmera enxerga em volta toda ou só para onde aponta?

## 5. Fumaça e objeto que bloqueia a visão

- [ ] Narrador marca uma área que bloqueia a visão, como fumaça.
- [ ] Narrador marca um objeto para bloquear a visão. Nenhum objeto bloqueia só por existir.

## 6. Mais controle para o narrador

- [ ] **Última posição conhecida:** o inimigo que sai de vista deixa um fantasma onde foi visto.
- [ ] **Cômodos:** revelar ou esconder uma sala inteira com um clique.
- [ ] **O que cada um vê:** contorno da visão de cada jogador, só para o narrador.

## 7. Preparar mapas mais rápido

- [ ] Importar mapas com paredes prontas (Universal VTT, o formato do Dungeondraft).
- [ ] Sugerir paredes a partir da imagem, para o narrador aceitar ou recusar.

## Referências

- [Estudo de iluminação e visão](ESTUDO_ILUMINACAO_E_VISAO.md)
- [Interface da visão](ESTUDO_VISAO_INTERFACE.md)
- [Referências e diferenciais](ESTUDO_VISAO_REFERENCIAS.md)
