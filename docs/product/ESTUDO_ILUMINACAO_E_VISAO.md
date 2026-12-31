# Estudo: iluminação e visão no mapa

16/12/2026, revisado no mesmo dia depois das correções da autora. Fontes: capítulos publicados no banco (`content_documents`, pacote 1.5), código atual do VTT e referências externas citadas no fim. Este estudo não parte de backlog, PRD ou planos anteriores.

## 1. Para que serve

O sistema existe para a experiência de mesa: **quem joga não sabe o que tem à frente** até o personagem enxergar. É suspense e descoberta. Regra e configuração de token vêm como complemento.

- **É um modo do narrador.** Ele liga a visão numa cena quando ela pede e desliga depois. Desligado, o mapa fica como hoje: todo mundo vê tudo.
- **As paredes escondem.** Com a visão ligada, o personagem enxerga tudo até uma parede ou porta fechada. Desde 23/12/2026 a cena também pode ter luz e escuro (seção "Luz da cena"), mas o narrador nunca precisa colocar lâmpada.
- **Nada bloqueia só por existir.** Um muro-objeto não esconde o que está atrás. Só bloqueia o que o narrador desenhou ou marcou para bloquear.
- **As paredes de visão se desenham com traço**, como a caneta do Roll20, sem precisar de objetos.

Comparativo com outros VTTs e diferenciais propostos: [ESTUDO_VISAO_REFERENCIAS.md](ESTUDO_VISAO_REFERENCIAS.md).

## 2. Decisões da autora

| # | Tema | Decisão |
| --- | --- | --- |
| 1 | Quem vê o quê | Cada jogador vê pelos tokens que controla. Inimigos fora da visão somem para ele. |
| 2 | Área explorada | O que qualquer personagem viu fica lembrado para o grupo: esmaecido, sem tokens, por cena e entre sessões. O narrador pode zerar. |
| 3 | Quando funciona | Só quando o narrador liga o modo na cena. |
| 4 | O que esconde | Paredes e portas fechadas. Desde 23/12/2026, também o escuro, quando o narrador apaga alguma luz. Sem mexer na luz, a cena está toda acesa. |
| 5 | O que bloqueia | Só o que foi desenhado ou marcado. Muro-objeto não bloqueia sozinho. |
| 6 | Como construir | Ferramenta de traço, como a caneta do Roll20, sem objetos. Atalhos que melhorem a experiência são bem-vindos, mas o traço sozinho tem que bastar. |
| 7 | Traço e movimento | Cada traço tem a opção "impede passagem"; o narrador liga ou desliga. |
| 8 | Complementos no token | O –1 sugerido na rolagem e outras configurações de regra podem existir, à mão, no token. Nada trava e nada muda o que o jogador vê. |
| 9 | Luz da cena | Ferramenta Luz, só do narrador: cada sala fechada acende e apaga com um clique. Focos soltos são opcionais e ficam em qualquer lugar. |
| 10 | Lanternas | Apontam para onde o token está virado: a rúnica é um cone de 10 m, a tática um feixe de 15 m. |

**Consequência no código.** O cabeçalho de [CamadaImagens.tsx](../../src/features/vtt/mapa/CamadaImagens.tsx) diz que "parede é objeto". Isso continua valendo para movimento e cobertura dos objetos, mas não para a visão: a parede de visão é um traço próprio.

### Luz da cena

Ferramenta Luz (tecla U), no VTT desde 23/12/2026. Regras em [luz.ts](../../src/features/vtt/dominio/luz.ts), desenho em `src/features/vtt/mapa/luz/`, barras em `src/features/vtt/shell/luz/`.

- **Salas:** três níveis (Apagada, Baixa, Acesa), cor, Falhando e Sensor. A luz passa por porta aberta e janela.
- **Energia:** cortada, todas as salas apagam e voltam como estavam. Luz de emergência é opcional.
- **Focos:** Redondo, Cone ou Linha, com raio de 1 a 20 m. Podem ser presos a um token e andam com ele.
- **Elétrico:** o foco apaga quando a energia cai. Desligado, continua aceso (fogueira, vela, magia).
- **Quem enxerga:** com a visão ligada, no escuro só aparece quem está iluminado, quem carrega luz e quem está a até 1,5 m. "Vê no escuro" é uma marca no menu do token. Com a visão desligada, a luz é só aparência.
- **Não está no livro:** luz de emergência conta como iluminação baixa; o 1,5 m; a abertura das lanternas (90° e 55°).
- **Lanternas no menu do token:** aparecem em qualquer cena, para o narrador e para quem controla o token, e só se a ficha tiver o item ([lanternas.ts](../../src/lib/character/lanternas.ts)). A tática é reconhecida pelo nome, porque ainda não é item do Mercado.
- **Lanterna do jogador:** o banco confere o token e o item (`20261223150000_vtt_lanterna_do_jogador.sql`, aplicada em 23/12/2026).
- **Interruptor na porta:** com o token dentro da sala e a até 2,5 m da porta, a lâmpada sai de trás do botão da porta. Acende e apaga no nível de antes. Sem energia, balança e avisa. Vale para toda sala; corredor só se o narrador ligar a chave "Interruptor". O narrador vê a lâmpada nas portas da sala escolhida na ferramenta Luz.
- **No banco:** `20261223170000_vtt_interruptor_na_porta.sql` (aplicada em 23/12/2026) grava o clique do jogador e leva para 2,5 m a distância de abrir a porta e do Desafio de Acesso. O banco não calcula salas: confere o token, a porta, a distância e a energia, mas aceita o ponto da sala que a tela manda.

## 3. Como fica na mesa

**Narrador**
1. Liga a visão na cena.
2. Desenha as paredes com o traço, seguindo a imagem de fundo, e marca portas e janelas.
3. Vê o mapa inteiro. O que nenhum jogador enxerga aparece esmaecido, e o narrador pode "ver como" um personagem.
4. Abre e fecha portas, tranca, e zera a área explorada quando quiser.

**Jogador**
1. Vê tudo o que os tokens dele enxergam até as paredes. O resto fica escuro.
2. O que o grupo já viu aparece esmaecido, sem tokens.
3. Tokens fora da visão não aparecem para ele: nem desenho, nem cartão, nem nome.
4. Nunca vê os traços, só o efeito deles.

## 4. Ferramenta de traço

A caneta do Roll20 é a base. Estas melhorias reaproveitam o que o VTT já tem:

- **Traço das anotações.** A ferramenta de anotação já desenha à mão livre em coordenadas do mapa ([MapaHex.tsx](../../src/features/vtt/mapa/MapaHex.tsx), `tracoPreview`). O traço de parede pode partir dela.
- **Gestos da régua.** A régua de medição ([medicaoRegua.ts](../../src/features/vtt/dominio/medicaoRegua.ts)) já tem clique para dobrar e remoção da última dobra. O traço usa o mesmo vocabulário:
  - clique adiciona ponto;
  - duplo clique ou Enter termina;
  - Backspace desfaz o último ponto;
  - Esc cancela.
- **Encaixe.**
  - A ponta nova gruda numa ponta existente, para fechar salas sem fresta.
  - O encaixe nos vértices dos hexágonos é opcional, porque a parede segue a imagem, não a grade.
  - Shift trava o ângulo.
- **Tipos de traço.**
  - **Parede:** bloqueia a visão.
  - **Porta:** bloqueia quando fechada. Pode ser aberta, fechada, trancada ou secreta (a secreta aparece ao jogador como parede).
  - **Janela:** deixa ver.
  - Mais tarde: parede de mão única.
- **Impede passagem.** Liga e desliga por traço; o narrador decide.
- **Edição.** Arrastar um ponto, inserir ponto no meio, apagar um trecho, trocar o tipo. Clicar num trecho de parede vira porta.
- **Camada própria.** "Visão" entra no painel de camadas, só para o narrador.
- **Atalhos para depois.**
  - sala retangular num gesto;
  - marcar um objeto como bloqueio de visão;
  - importar Universal VTT (`.dd2vtt`, `.uvtt`), que já traz paredes e portas (as luzes do arquivo seriam ignoradas);
  - sugerir paredes a partir da imagem, ideia que o Owlbear Rodeo já explora.

## 5. O que o jogador vê

- **Linha de visão.** De cada token do jogador sai um polígono de tudo o que ele enxerga, sem limite de distância, recortado pelos traços. A visão do jogador é a união dos polígonos dos tokens dele.
- **Área explorada.** Guardada por cena, para o grupo. Mostra o mapa esmaecido e nenhum token.
- **Fora disso.** O jogador vê escuro, sem mapa nem tokens.
- **Narrador.** Vê tudo, com uma sombra translúcida no que os jogadores não veem, e pode trocar para a vista de um personagem.

## 6. Complementos de regra (opcionais, no token)

O capítulo *16. Perigos e ambientes* (1.5, seção Terreno e visibilidade) traz as condições que o token pode carregar como configuração:

| Condição | Efeito |
| --- | --- |
| **Iluminação baixa** | Testes que dependam da visão sofrem –1 de desvantagem (Percepção, disparos, magias direcionais). |
| **Escuridão** | Testes que dependam só da visão falham. Ataque contra posição desconhecida vira teste simples contra CD do narrador. |
| **Névoa e neblina** | Alcance visual de 3 m. Ataques à distância sofrem –2. |

**Como funcionaria:**
- A condição é marcada à mão no token.
- Na rolagem contra ele, o efeito aparece e o –1 vem marcado; quem rola pode desmarcar.
- Sentidos como "enxerga no escuro" (Olhos de Vigília) ou "térmico até 20 m" (Visão Térmica) podem ficar no token de quem rola e retirar a sugestão quando cobrem o caso.
- Nada disso muda o que aparece no mapa.

Quem configura: o narrador em todos os tokens, o jogador nos que controla.

## 7. Técnica

- **Geometria.** Num módulo puro em `src/lib/vtt`, sem React, testável e compatível com os validadores.
  - Para cada token do jogador, uma varredura angular devolve o polígono visível contra os traços. O custo é O(n log n): para algumas centenas de segmentos, deve ficar abaixo de 1 ms por token, estimativa que o protótipo precisa confirmar. Referências: Red Blob Games, *2D Visibility*; Nicky Case, *Sight & Light*.
  - Objetos só entram na conta quando marcados.
- **Desenho.** Máscara dentro do grupo da câmera do SVG, depois dos tokens e antes de marcações, pings e régua.
  - Acompanha pan e zoom sem código extra e deixa as ferramentas por cima da sombra.
  - O protótipo compara essa máscara com um canvas sobreposto em cenas de 26 × 18 a 200 × 200.
  - Em máquinas fracas: atualizar a visão só ao soltar o token.
- **Movimento.** Hoje o bloqueio é por célula (`vtt_celula_bloqueada` no servidor, `pegadaBloqueada` no cliente). Um traço que impede passagem precisa recusar o passo entre dois hexágonos vizinhos quando a reta entre os centros cruza o traço. Isso vale no caminho calculado no cliente e na validação do servidor.
- **Dados** (nomes a definir):

  | Onde | O quê |
  | --- | --- |
  | `vtt_scenes` | visão ligada |
  | nova tabela de traços | cena, pontos, tipo (parede, porta, janela), impede passagem, aberta, trancada, secreta |
  | nova tabela de explorado | cena e máscara do grupo, unida no servidor quando cada cliente envia o que viu |
  | `vtt_objects` | bloqueia visão (atalho opcional) |
  | `vtt_tokens` | condição de visibilidade e sentidos (complementos) |

- **Segredo.** Cada navegador calcula a própria visão, como no Foundry, no Roll20 e no Owlbear. Quem inspecionar o tráfego consegue ver traços e tokens escondidos. Segredo de verdade continua sendo o "oculto" do narrador, que o servidor já não envia.
- **Sincronização.** Traços e portas viajam pelo Realtime, como os objetos. Abrir uma porta muda a visão de todos ao mesmo tempo.

## 8. Fases sugeridas

0. **Protótipo e pranchetas.** Pranchetas do narrador desenhando paredes e da vista do jogador e do narrador (escuro, explorado, "ver como"). Medição da máscara contra o canvas.
1. **Visão.** Modo da cena, ferramenta de traço com paredes, visão por personagem, narrador vendo tudo e "ver como".
2. **Portas, janelas e passagem.** Tipos de traço, abrir e fechar, impedir passagem, área explorada do grupo.
3. **Complementos de regra.** Condição de visibilidade e sentidos no token, –1 sugerido na rolagem.
4. **Atalhos.** Sala retangular, objeto como parede, importação de Universal VTT, sugestão de paredes pela imagem, área que bloqueia visão (fumaça) marcada pelo narrador.

## 9. Em aberto

| # | Pergunta | Proposta |
| --- | --- | --- |
| 1 | Jogador abre e fecha porta? | Sim, se destrancada e se o token dele a alcança |
| 2 | Encaixe padrão do traço | Livre, com ímã nas pontas existentes; vértices dos hexágonos como opção |
| 3 | Nome do modo na interface | "Visão". Evitar "neblina de guerra", porque *Névoa e neblina* é condição de regra |
| 4 | O personagem enxerga para trás? | Sim, 360°, porque as regras não falam em campo de visão |

## Referências

- [Roll20: Creating Light, Windows, and Barriers](https://help.roll20.net/hc/articles/360051768974) e [Page Settings for Dynamic Lighting](https://help.roll20.net/hc/articles/360052521913)
- [Foundry VTT: Lighting](https://foundryvtt.com/article/lighting/) e [Tokens](https://foundryvtt.com/article/tokens/)
- [Owlbear Rodeo: Realtime Dynamic Fog](https://blog.owlbear.rodeo/owlbear-rodeo-2-3-release-week-day-3/) e [notas da 2.4](https://blog.owlbear.rodeo/owlbear-rodeo-2-4-release-notes/)
- [Dungeondraft: exportação Universal VTT](https://dungeondraft-encyclopaedia.gitbook.io/guide/final-steps/exporting-your-map/universal-vtt)
- [Red Blob Games: 2D Visibility](https://www.redblobgames.com/articles/visibility/)
- [Nicky Case: Sight & Light](https://ncase.me/sight-and-light/)
