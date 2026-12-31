# Estudo: a Trama na mesa

23/12/2026. Só estudo: nada mudou no VTT nem no banco.

Regra usada: [capítulo 20, Tecendo a Malha](https://app.notion.com/p/4310a136355281b69bc6dec835b0ddb9), livro 1.5.

## 1. A pergunta e a resposta curta

**Onde a Trama aparece enquanto a cena física continua, nas mesmas rodadas, sem o grupo ficar parado?**

A Trama deve pertencer à cena física e usar a mesma trilha de turnos. Cada pessoa vê o lugar onde a consciência do personagem está:

- **Quem está em Sessão** vê a Trama no lugar do mapa.
- **O resto do grupo** continua no mapa e vê ali o que a invasão causa: a porta abre, a câmera desliga, a segurança chega.
- **O narrador** vê o mapa e abre a Trama em uma janela ao lado.

Esta é a direção B da seção 7.

## 2. A regra em resumo

**Entrar.** Um Ponto de Acesso é um aparelho físico e leva a uma posição certa da Trama. Entra-se com um Deck Sináptico (Conectar, 1 PA) ou com a magia Mergulho. O teste é Mente + Tecnomagia contra a CD da Trama. Falhar já gera Detecção. Uma credencial válida dispensa o teste.

| Interface | Alcance | RAM | Comandos |
|---|---|---|---|
| Deck Civil | 5 m | 5 | 3 |
| Deck Corporativo | 10 m | 10 | 6 |
| Deck Imperial | 20 m | 15 | todos |
| Mergulho | 15 m | 5 + Mana × 2 | 6, +1 por nível de Sináptica |

**Durante a Sessão.** O corpo fica imóvel e o personagem não percebe o mundo físico. Os turnos, os PA e as rodadas são os mesmos do combate; não há PA separado.

**O lugar.** A Trama tem espaços ligados entre si, em um ou mais níveis, com Nós, Bloqueios, Conexões, Sentinelas e Admins. Avançar custa 1 PA e anda até 10 espaços. A maioria dos Comandos exige estar ao lado do Nó.

**Os três números.**

- **RAM** é da Sessão e paga Protocolos e Comandos.
- **Detecção** é da Trama, dividida entre todos os operadores, e continua depois de reconectar. Falha limitada soma 1, padrão soma 2 e crítica soma 3. No limite, a Trama entra em alerta.
- **Rastro** é de cada operador. Cada Comando soma 1, mesmo quando falha. Protocolos não somam.

| Trama | CD | Limite de Detecção |
|---|---|---|
| Civil | 8 | 8 |
| Corporativa | 11 | 6 |
| Imperial | 14 | 6 |

**Sair.** Desligar custa 2 PA, pede teste e mantém ativos os Comandos em andamento. Desplugar é Livre, mas dispara o alerta, encerra os Comandos e causa 1d8 de dano psíquico.

**Dois pontos que mudam o desenho da ferramenta:**

- **A Trama não é de uma pessoa só.** Em [Sináptica](https://app.notion.com/p/0a60a1363552823096eb81e991f65908), Convocar traz um aliado com turno e PA próprios, e Duplicata cria um segundo avatar. As Unidades do [Tecelão](https://app.notion.com/p/50d0a1363552829793a6010e2d8d34af) também ocupam lugar na Trama.
- **O livro já tem um modelo mínimo.** As Tramas de Controle, de drones e robôs, têm um nível, Entrada, um Bloqueio e Núcleo. É um bom ponto de partida para o narrador.

## 3. O que o livro não define

1. O que o avatar enxerga no nível atual antes de usar Sondar ou Examinar.
2. Vida, PA, movimento e dano de Sentinelas e Admins. O livro manda definir quando entrarem em cena.
3. Como o avatar se defende dos ataques deles.
4. Se Sentinelas e Admins agem na trilha como PN.
5. Se o operador pode falar com o grupo durante a Sessão.
6. O que corta a conexão: afastar o corpo, destruir o Ponto de Acesso ou sofrer dano. Só veículos têm regra.
7. Se quem usa Deck fica Inconsciente. Isso só está escrito para Mergulho.
8. Quando o alerta termina e quando a Detecção volta a zero.
9. Se reconectar com o Deck devolve toda a RAM.
10. Quantos avatares cabem em um espaço e se trocar de nível gasta um espaço.
11. Quanto custa apagar a luz de um prédio. O Nó de Sistema Integrado aceita outros dispositivos conectados, mas a tabela de ordens só cita iluminação em veículos.

**Contradição no livro:** o exemplo do capítulo 20 usa Apagar Rastros com um Deck Corporativo. A lista desse Deck no [capítulo 26](https://app.notion.com/p/4310a1363552816faac2f2eb9a6b364a) não inclui esse Comando.

## 4. O que já existe no VTT

**Nada inicia uma Sessão hoje.** Há três pedaços, e nenhum conversa com o outro:

| Onde | O que faz | O que falta |
|---|---|---|
| [Aba Ações](../../src/features/ficha/console/panels/AcoesPanel.tsx) | Lista as 23 ações de Trama e desconta PA | Não desconta RAM nem soma Detecção e Rastro. As barras só aparecem com uma Sessão, então nunca aparecem |
| [Tela do Tecelão](../../src/features/ficha/console/panels/classe/TecnicoTecelao.tsx) | Botão Conexão, Unidades na Trama, Comandos mantidos | A conexão é outro estado, sem Trama, teste, RAM ou posição |
| Mapa | Nada | Tudo |

A Sessão da aba Ações (`trama_ativa`) só é gravada pela página de teste e por um teste automático.

**O que dá para aproveitar:**

- A [trilha de turnos](../../src/features/vtt/turnos/modelo.ts), com PJ e PN alternando.
- A janela do narrador e a do jogador no [Desafio de Acesso](../../src/features/vtt/shell/desafio/), em que o servidor já esconde do jogador o que ele não descobriu.
- Os Marcadores, para respostas como "Chegada da Segurança".
- As portas e as luzes do mapa, que um Nó de Sistema Integrado controla.

**Dois cuidados:**

- A trilha é [uma por cena](../../supabase/migrations/0088_vtt_trilha_turnos.sql). Pôr a Trama em outra cena criaria duas contagens de rodada.
- Um token Inconsciente entra na trilha [sem poder agir](../../src/features/vtt/turnos/serializacao.ts). Mergulho deixa o corpo Inconsciente, mas o operador continua agindo na Trama. A Sessão precisa ser uma exceção.

## 5. Quanto dura uma invasão

Simulei a rota do exemplo do livro: Conectar, Avançar, Quebrar Bloqueio, Avançar, Extrair Dados e Desligar. **É uma estimativa minha, não uma regra.** Ela não conta Sentinelas nem Dado de Sobrecarga e repete cada teste até passar.

| Trama | Bônus +6, 3 PA | Bônus +8, 4 PA |
|---|---|---|
| Civil | 4 rodadas | 3 rodadas |
| Corporativa | 6 rodadas, 27% de alerta | 3 rodadas, quase nenhum alerta |
| Imperial | 11 a 12 rodadas, 90% de alerta | 4 a 5 rodadas, 51% de alerta |

Uma invasão comum dura cerca de um combate, e o operador tem um turno por rodada como todo mundo. **A regra não faz o grupo esperar; quem pode fazer isso é a interface.** O turno na Trama precisa ser tão rápido quanto um turno no mapa.

## 6. Como outros jogos fazem

Li guias, análises e páginas oficiais; não joguei nenhum deles para este estudo.

### Videogames

| Jogo | Como a invasão aparece | O que ensina |
|---|---|---|
| [Cyber Knights: Flashpoint](https://cyberknightswiki.tresebrothers.com/IC) | Rede de nós em tela própria. O invasor usa o turno normal dele na ordem da missão: a tela troca para a rede e volta no fim do turno | É o mais parecido com a direção B. O nó ainda não examinado aparece como um vulto sem nome, e cada ação mostra antes [quanto alarme vai gerar](https://cyberknightswiki.tresebrothers.com/Ahab%27s_Guide_to_Hacking) |
| [Hacktag](https://store.steampowered.com/app/622770/Hacktag/) | Dois jogadores na mesma fase, com visões diferentes: um no prédio, outro na rede | [Cada um tira o obstáculo do outro](https://hookedgamers.com/pc/hacktag/review/article-1914.html). Quem está no prédio também abre caminho para quem invade |
| [Clandestine](https://store.steampowered.com/app/290530/Clandestine/) | O espião joga em campo. O invasor tem rede, câmeras, mapa e console | O invasor marca inimigos para o parceiro. Uma análise reclama de [ter de esperar](https://mmohuts.com/news/clandestine-game-review) quando a defesa da rede fica agressiva demais |
| [Shadowrun Returns](https://gamepressure.com/shadowrunreturns/executive-actions-matrix/z95596) | Mapa separado, com a equipe lutando do lado de fora | A equipe segura a posição até a invasão encerrar as ondas de inimigos |
| [Invisible, Inc.](https://www.pocketgamer.com/invisible-inc/review/) | Invasão de câmeras e sistemas durante a missão | O alarme sobe a cada turno e traz mais guardas. A demora aparece na cena física |
| [Midnight Protocol](https://thirdcoastreview.com/2021/10/12/review-midnight-protocol) | Só a rede, de nó em nó | Andar já inicia o rastreio, e as armadilhas ficam escondidas até serem procuradas |
| [Deus Ex: Human Revolution](https://en.wikipedia.org/wiki/Deus_Ex:_Human_Revolution) | Tela de nós separada, com tempo contado depois do alerta | Funciona para uma pessoa só; não ajuda um grupo |
| [Gunpoint](https://en.wikipedia.org/wiki/Gunpoint_(video_game)) e [Watch Dogs: Legion](https://en.wikipedia.org/wiki/Watch_Dogs:_Legion) | Direto no lugar físico: circuitos em destaque ou objetos vistos pelas câmeras | Bom para operar aparelhos já controlados, e não para representar a Trama |

### RPG de mesa e VTTs

| Referência | O que ensina |
|---|---|
| [Cyberpunk RED](https://rtalsoriangames.com/2019/07/05/kitbashing-netrunning/) | A própria editora diz que a invasão antiga era a hora de o resto pedir pizza. A nova acontece no turno do personagem, perto do alvo e em turnos curtos |
| [Teste de invasão em Shadowrun 5](https://bira.github.io/octopus-carnival/2023/11/12/hackaton-sr5-2.html) | Uma invasão sozinha levou 31 minutos, e o autor achou rápido |
| [The Hackclock](https://murkdice.substack.com/p/the-hackclock) | O jogador só vê os nós ligados aos que já invadiu. O grupo todo participa |
| [Netrunner HUD, no Foundry](https://foundryvtt.com/packages/cyberpunk-netrunner-hud) | Mapa de nós em janela, com o escondido fora da tela do jogador. Tem um sistema de turnos próprio |
| [Net Architectures, no Fantasy Grounds](https://fantasygroundsunity.atlassian.net/wiki/spaces/FGCP/pages/2140733472/Cyberpunk+RED+Net+Architectures) | Andares invisíveis até serem revelados. As defesas entram na lista de combate |
| [CitiNET Terminal, no Foundry](https://foundryvtt.com/packages/citinet-terminal) | Terminal fora do combate. O narrador aplica à mão o que acontece no mapa |

### O que levar para o Ruptura

1. **Uma ordem de turnos e duas telas.** Cyber Knights já faz isso, o que reforça a direção B.
2. **Ajuda nos dois sentidos.** A senha ou credencial que o grupo acha no prédio abre o Bloqueio na Trama, como a regra já permite. A Trama abre a porta para o grupo.
3. **Vulto antes do nome.** O operador vê que há algo adiante. Sondar e Examinar dizem o que é.
4. **Custo antes do clique.** Cada ação mostra PA, RAM e o Rastro que vai somar.
5. **Defesa que pressiona sem parar o jogo.** Uma Sentinela deve criar uma escolha, e não um turno de espera.

**O que dá para superar.** Nenhuma das páginas de VTT que li descreve uma invasão que mexa sozinha no mapa. Os videogames fazem isso, mas com fases prontas. No Ruptura, o Nó pode abrir a porta que o narrador desenhou, o alerta pode avançar um Marcador e tudo fica em uma trilha só.

## 7. Três direções

### A. A Trama é outra cena

O tecelão é levado para uma cena separada, com o recurso de dividir o grupo.

- **A favor:** quase tudo já existe.
- **Contra:** são duas trilhas, o narrador troca de cena o tempo todo e nada passa de um lugar para o outro. É a espera que queremos evitar.

### B. A Trama pertence à cena física (recomendada)

Uma trilha só. O operador vê a Trama no lugar do mapa, o grupo segue no mapa e o narrador vê os dois.

- **A favor:** segue a regra do corpo que não percebe nada, mantém as mesmas rodadas e faz o efeito da invasão aparecer para todos.
- **Contra:** é a mais trabalhosa. A Trama precisa de desenho, estado e segredos próprios.

### C. A Trama por cima do mapa físico

Uma camada sobre o mapa, como em Gunpoint e Watch Dogs: Legion.

- **A favor:** fica claro qual Nó controla qual aparelho.
- **Contra:** contraria a regra, porque a Trama tem espaços e níveis próprios e o operador não vê o lugar físico. Também entregaria a planta ao jogador.

**Recomendação: B.** De C vale guardar duas partes: o narrador liga um Nó a uma porta clicando no próprio mapa, e o operador que já saiu com Desligar dá as ordens direto na porta ou câmera que controla.

## 8. Como ficaria na direção B

Pranchetas: [Trama na mesa](https://claude.ai/artifact/HYFQLzD2TMUfndHPffdNYr), aprovadas pela autora em 23/12/2026.

**Narrador: montar.**

1. Escolhe Civil, Corporativa ou Imperial. A CD e o limite de Detecção já vêm preenchidos.
2. A Trama nasce com Entrada, um Bloqueio e um Nó de Dados, e já pode ser jogada. A Trama de Controle, de drone, robô ou veículo, nasce com Entrada, Bloqueio e Núcleo, como no livro.
3. Um clique em qualquer lugar da malha põe um Nó, Bloqueio ou outro elemento. O segundo clique escolhe onde a trilha dele se liga, e ela passa exatamente por onde a mão passou, com as regras do arrasto de token. O "+" de um elemento começa outra trilha. A trilha também pode ficar vazia, sem nenhum elemento, solta ou no fim de um caminho. O botão "+ Nível" mostra a divisa na trilha antes do clique; clicar em um Bloqueio faz dele a divisa. Mover a malha e aproximar funcionam como na mesa: botão direito e roda. Nome, CD própria, defesas e resposta física são opcionais.
4. O Ponto de Acesso é posto no mapa físico, no lugar escolhido pelo narrador.

**Narrador: conduzir.**

- Por padrão, cada ação do operador espera o narrador. Os dados rolam na hora, mas o efeito só acontece com Liberar. Recusar não gasta PA nem RAM.
- Com "Automático" ligado, as ações acontecem direto.
- Desplugar nunca espera.
- A janela da Trama recolhe ao cabeçalho, com a Detecção. Uma ação esperando aparece logo abaixo, com Liberar e Recusar.
- O narrador desfaz qualquer passo pelo botão Desfazer.

**Tecelão: jogar.**

- Clicar no caminho move o avatar. Clicar em um Nó ou Bloqueio mostra só o que dá para fazer ali, com o custo.
- RAM, Detecção e Rastro são contados sozinhos, e cada passo pode ser desfeito: pelo narrador, ou pelo próprio operador com o automático ligado.
- O que está adiante aparece como um vulto sem nome, até ser revelado.
- Uma câmera controlada mostra a imagem dela dentro da Trama. É a janela do operador para o mundo físico.
- Limites por rodada são mostrados e nunca travam.
- Nos turnos dos outros, o botão Mapa mostra o que o grupo vê, sem encerrar a Sessão nem gastar PA. A Trama fica recolhida no canto, com o botão Voltar à Trama.

**Mesa: mesmas rodadas.**

- O operador age na própria vez da trilha, com os PA que já tem.
- No mapa, o token dele aparece em Sessão, e o grupo pode proteger o corpo.
- Quem quiser pode assistir: uma janela só de leitura segue o avatar e mostra só o que o operador já revelou. Ela recolhe ao cabeçalho e expande de novo.
- Uma senha ou credencial achada pelo grupo vale na Trama e abre o Bloqueio sem teste.
- Depois de Desligar, ele volta ao mapa com o controle ainda ativo. Controlar Sistema dura 1 minuto, ou 6 rodadas, e cada ordem custa 1 PA.

**Uma Sessão só.** Ela vive na mesa e alimenta a aba Ações e a tela do Tecelão, no lugar dos dois estados separados de hoje.

**Ordem sugerida:**

1. Trama, Sessão e avatar.
2. Sentinelas, Admins e alerta.
3. Portas, luzes e câmeras pela Malha. Das pranchetas de 22/12 aproveitam-se a câmera na parede, a imagem dela e as ordens de 1 PA.

## 9. Decisões da autora

Respondidas em 23/12/2026.

| # | Decisão | Resposta |
|---|---|---|
| 1 | Qual direção seguir | B |
| 2 | O grupo vê a Trama ao vivo? | Quem quiser pode assistir. Sem isso, vê o token em Sessão e os efeitos no mapa |
| 3 | O operador fala com o grupo durante a Sessão? | A mesa decide; o VTT não bloqueia o chat |
| 4 | O que se vê no nível atual sem Sondar? | O espaço atual e, como vultos sem nome, os ligados a ele |
| 5 | O mínimo de uma Sentinela ou Admin e a defesa do avatar | Pendente: precisa de regra no livro |
| 6 | Sentinelas e Admins agem na trilha como PN? | Sim |
| 7 | O que corta a conexão? | Nada automático. O jogador pode Desplugar, e o narrador encerra a Sessão quando quiser |
| 8 | Reconectar com o Deck devolve a RAM? | Por enquanto, sim |
| 9 | Deck Corporativo tem Apagar Rastros? | Não. Ela corrige o exemplo do capítulo 20 depois |
| 10 | Controlar Sistema apaga a luz de um prédio? | Sim, por 1 PA, como as portas |
| 11 | O operador vê pela câmera controlada ainda em Sessão? | Sim |
| 12 | O operador pode ver o mapa durante a Sessão? | Sim, para não ficar entediado nos turnos dos outros |
| 13 | As ações na Trama acontecem sozinhas? | Por padrão, não: passam pelo narrador, para ele narrar antes. Ele pode ativar o automático |
| 14 | Quem assiste pode minimizar? | Sim, e expandir depois |

## 10. No VTT

Levada para o código em 24/12/2026. A migração [20261223210000_vtt_trama.sql](../../supabase/migrations/20261223210000_vtt_trama.sql) foi aplicada no banco no mesmo dia.

| Parte | Onde |
|---|---|
| Regra: ações, custos, CDs, testes | [rulesetV12/trama.ts](../../src/lib/rulesetV12/trama.ts) |
| Malha, Sessão e o que cada um pode saber | [dominio/trama.ts](../../src/features/vtt/dominio/trama.ts), [tramaSessao.ts](../../src/features/vtt/dominio/tramaSessao.ts), [tramaDoOperador.ts](../../src/features/vtt/dominio/tramaDoOperador.ts) |
| Câmera e distância no mapa | [tramaNoMapa.ts](../../src/features/vtt/dominio/tramaNoMapa.ts) |
| Banco | [tramaActions.ts](../../src/features/vtt/acoes/tramaActions.ts) |
| Telas | [shell/trama](../../src/features/vtt/shell/trama), montadas por `useTramaNaMesa` |
| Teste | `npm run test:vtt-trama` |

O jogador só pede. Quem resolve é a mesa do narrador, no Liberar ou sozinha no automático; com ela fechada, o pedido espera. O jogador recebe do banco apenas o que a Sessão dele já revelou.

Ainda não existe: números de Sentinela e Admin, defesa do avatar (decisão 5) e o Olho de Botão na primeira conexão.

## 11. Erros encontrados, para corrigir depois

- A [aba Ações](../../src/features/ficha/console/panels/AcoesPanel.tsx) mostra Detecção de +1 na falha padrão. O certo é limitada +1, padrão +2 e crítica +3.
- [db_acoes_v1_2.json](../../content/v12/db_acoes_v1_2.json) traz o mesmo número antigo nas observações. Os custos em PA e RAM estão certos.
- Um comentário em [types.ts](../../src/lib/character/types.ts) ainda diz que o limite da Trama Imperial é 4. O certo é 6.
- O aviso de Comando desconhecido na aba Ações nunca aparece, porque a lista de Comandos conhecidos não chega até ela.
