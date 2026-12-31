---
name: ruptura-mesa-ao-vivo
description: Como ler, gravar e sincronizar dados na mesa do Ruptura VTT com várias pessoas ao mesmo tempo - tempo real, reconexão, fila de escrita, revisão, cache, imagens e tratamento de erro. Use sempre que criar ou alterar algo que outra pessoa na mesa precisa ver (token, cena, chat, combate, handout, ajuste da campanha), que busque dados ao abrir a mesa, que guarde algo em memória, ou quando a autora disser que "não atualiza", "só aparece depois de recarregar", "sumiu", "voltou para trás", "a imagem não carrega", "tá lento" ou "outra pessoa já mexeu". Leia antes de escrever um .catch, um canal, um cache ou uma Server Action nova do VTT.
---

# Mesa ao vivo

Uma mudança na mesa só está pronta quando funciona para **quem fez, para os outros e para quem voltou de uma queda**. Quase todo defeito daqui apareceu num dos três últimos casos, com a tela de quem fez parecendo perfeita.

## Ler

| Situação | Caminho |
|---|---|
| Leitura ao entrar na mesa ou abrir janela | `lerDaMesa(campaignId, "nome")`, registrada em `src/features/vtt/leituras/registro.ts` |
| Releitura logo depois de gravar | a Server Action, para entrar na fila atrás da gravação |
| Dado que muda pouco e fica guardado | ouvir o pulso (`src/features/vtt/leituras/pulso.ts`), que confere a cada 30 s |
| Catálogos da ficha | `src/features/vtt/leituras/catalogosDaMesa.ts` |

O motivo da rota: o Next despacha as Server Actions do navegador **uma de cada vez**. Vinte leituras em action viram fila, e o primeiro clique espera por ela. Leituras independentes vão em paralelo; várias do mesmo tipo vão numa ida só, com lista de ids.

## Avisar os outros

- O evento diz **que mudou**; a tela relê pela leitura de sempre. Não monte o estado novo a partir do evento: isso duplica regra e vaza campo que a pessoa não podia ver.
- Só movimento passageiro (arrasto, dado rolando, ping) viaja inteiro no canal, e nunca é a verdade: ao terminar, vale o banco.
- Junte avisos seguidos numa releitura só.
- Ignore evento com revisão menor que a da tela. O eco da própria gravação chega depois e desfaria a mudança seguinte.
- Canal é privado e precisa do token antes de assinar. Sem isso ele diz "conectado" e não entrega nada. Os nomes de canal ficam em `src/lib/realtime/tableRealtime.ts` e `src/features/vtt/realtime/vttRealtime.ts`.
- Presença na mesa é informação visual, nunca autorização: o navegador escolhe a própria chave.
- Rolagem privada, PN escondido e nome oculto não vão no canal, nem "só para o narrador filtrar".

## Voltar de uma queda

O que aconteceu durante a queda não é reenviado. **Toda** reconexão relê o que a tela mostra, não só a primeira. Peça nova que escuta o canal entra nessa releitura; procure como cena, chat e handouts fazem em `src/features/vtt/VttClient.tsx`. Aba escondida também perde avisos, e o pulso confere quando ela volta.

## Gravar

- **Mesmo objeto, uma gravação por vez.** Duas mudanças rápidas no mesmo token levavam a mesma revisão, e a pessoa era recusada por causa dela mesma. Use `src/features/vtt/dominio/filaDoToken.ts`; objetos diferentes não esperam.
- **Combate:** passe por `gravar` ou, se vale também fora dele, por `trilhaOuLivre` e `gravarNaCena` (`src/features/vtt/acoes/combateServidor.ts`). Elas releem e repetem quando outra pessoa gravou no meio.
- **Conflito** se reconhece pela mensagem do banco. Repita com o dado novo um número fixo de vezes. Se a revisão não mudou, não foi corrida, foi recusa: pare e mostre o motivo.
- Resposta imediata na tela é bem-vinda, com volta atrás se a gravação falhar. O recado sai por `avisar()`.
- Gravação em várias partes (gastar PA, munição, dano): se uma falhar, devolva as outras.
- O servidor confere tudo o que decide a jogada. O navegador só pede.
- Uma jogada não pode depender da tela do narrador estar aberta, a menos que ele tenha algo a decidir.

## Guardar em memória

Antes de criar um `Map` ou `useRef` com dado buscado, responda: **quando isso deixa de valer, e quem avisa?**

- Falha não se guarda. Pedido que falhou precisa poder ser refeito; já houve retrato que sumia até recarregar.
- Bom padrão: mostrar o guardado na hora e conferir por trás.
- Endereço assinado de imagem vence em minutos. Tela que guarda usa `/api/imagens/<id>`, que não vence.

## Erros

- Nada de `.catch(() => undefined)`. Passo que não pode derrubar a ação usa `.catch(seguirSem("arquivo.funcao", valor))` (`src/lib/logger.ts`): segue, mas deixa registro.
- Falha que a pessoa precisa saber: `avisar()`. Leitura que não veio: `EstadoErro` no lugar do conteúdo. Lista vazia por erro nunca pode parecer lista vazia de verdade.
- Não registre conteúdo de ficha, e-mail ou token no log.

## Procurar um defeito

1. Descubra **em qual tela** falha: quem fez, outro jogador, narrador ou depois de recarregar.
   - Recarregar resolve: faltou aviso, releitura ou validade do guardado.
   - Recarregar não resolve: a gravação não aconteceu ou a permissão barrou.
2. Leia o log do servidor e as respostas de rede antes de mexer no código.
3. Tudo lento ou caindo ao mesmo tempo: meça uma consulta simples no banco. Já foi o Supabase sobrecarregado, e não o código.
4. Corrija a causa e procure o mesmo padrão nas vizinhas. `docs/development/REVISAO-DE-CODIGO.md` lista os já encontrados e o que falta; atualize.

## Conferir

Com duas contas lado a lado: `localhost` e `127.0.0.1` guardam sessões separadas no mesmo navegador.

- [ ] o outro lado vê sem recarregar, e só o que pode ver
- [ ] dois cliques rápidos, e duas pessoas no mesmo objeto
- [ ] rede desligada e religada, com mudança feita nesse meio
- [ ] funciona com e sem combate aberto, quando se aplica
- [ ] a gravação que falha aparece e a tela volta

Os testes de duas telas são os `check:*-ao-vivo` do `package.json`. Rode só o da parte alterada, um de cada vez: eles usam o banco de verdade e falham quando disputam a máquina.
