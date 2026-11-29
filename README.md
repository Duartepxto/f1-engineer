# F1 Engineer

Companheiro de corrida para o F1 25 no Windows. A app reúne telemetria, classificação e rádio num painel para o segundo monitor.

## Arrancar no PC de secretária

1. No PC em que corres o jogo, descarrega e extrai o pacote **Windows x64** das [releases do repositório](https://github.com/Duartepxto/f1-engineer/releases).
2. Abre `Install-F1-Engineer.cmd`. Instala na conta atual, cria o atalho **F1 Engineer** e prepara o rádio. O pacote inclui Node.js e OpenCode. A primeira preparação da voz necessita de internet.
3. Fecha o jogo e abre `Ligar-F1-25.cmd` para configurar o UDP. O utilitário usa o Node.js incluído e guarda uma cópia do XML original. Se o F1 25 ainda não tiver criado o ficheiro, abre o jogo uma vez e fecha-o, ou configura o UDP no menu do jogo.
4. Abre o F1 Engineer pelo atalho e inicia uma sessão no jogo. Escolhe **UDP ao vivo**. A janela dedicada do Edge abre quando disponível.

Para correr a partir do código, instala Node.js 22.9 ou posterior, abre `Start-F1-Engineer.cmd` ou corre `npm ci` e `npm start` e abre `http://127.0.0.1:4785`.

Se instalaste a versão 0.2.0 e o configurador UDP pedir uma assinatura, extrai o ZIP **UDP Hotfix** e abre o novo `Ligar-F1-25.cmd` nessa pasta. Ele usa a instalação que já tens.

Arrasta a janela para o segundo monitor e ativa o ecrã inteiro na barra superior. Em **Editar**, arrasta qualquer módulo pelo cabeçalho e redimensiona-o pelo canto inferior direito. Os botões de mover e redimensionar também aceitam as setas. Em **Painel**, podes introduzir posição e tamanho, escolher módulos, canais e dados do cabeçalho, mudar o acento ou repor a configuração. A arrumação fica guardada neste browser. A simulação permite experimentar os modos de sessão e um Safety Car nas definições.

A grelha de secretária usa 24 colunas e 16 linhas. Em janelas estreitas, os módulos empilham para continuarem legíveis. As coordenadas guardadas voltam a aplicar-se quando alargas a janela.

Em **Painel → Acento → Equipa**, a app identifica o teu carro através do UDP e aplica um acento da equipa. Em My Team e noutras pinturas, usa uma das cores fornecidas pelo jogo, quando disponível. Na simulação podes ver o exemplo McLaren.

O gráfico alinha velocidade, acelerador, travão, mudança e delta pela distância. Move o cursor para ler as duas voltas e ver o ponto no mapa. Clica no gráfico para fixar a posição, usa as setas para percorrer a volta ou seleciona **Seguir** para voltar ao carro. Os controlos acima do gráfico ajustam o zoom.

Em UDP ao vivo, o gráfico e a trajetória associam os pacotes pelo identificador de frame do jogo. O delta é uma estimativa à décima e fica em branco numa volta inválida ou perante lacunas no registo. O painel também esconde cada grupo de leituras quando os seus pacotes deixam de chegar e indica **UDP parcial**. Os tempos oficiais de volta mantêm a precisão do jogo. O valor de combustível em voltas é a leitura do MFD.

## Ligar ao jogo

Ativa o UDP no F1 25, usa IP `127.0.0.1`, porta `20777`, formato `2025`, broadcast desligado e frequência inicial de 20 Hz. Seleciona **Ao vivo**. A app desenha o traçado à medida que percorres a pista. A referência do gráfico é a melhor volta válida com amostras suficientes registadas pela app. O melhor tempo no topo vem do histórico do jogo.

Se a porta estiver em uso, define `UDP_PORT` num ficheiro `.env` e atualiza o jogo. O painel sinaliza a receção do formato UDP 2026 e indica como mudar para 2025. A perda do sinal suspende a voz e limpa os valores no painel.

[Especificação oficial da EA](https://forums.ea.com/blog/f1-games-game-info-hub-en/ea-sports%E2%84%A2-f1%C2%AE25-2026-season-pack-udp-specification/12187347)

## Garagem e upgrades

Em **Garagem**, a app mostra a equipa e o número detetados, o setup recebido por UDP, a velocidade máxima amostrada na sessão, os tempos de volta e o estado dos componentes. Distingue as pressões alvo do setup das leituras com o carro em pista. Se o pacote de setup deixar de chegar, o último setup recebido nessa sessão fica identificado como tal.

Cria um perfil para nome do carro, motor, upgrades instalados por área e notas de condução. Podes associá-lo à equipa e ao número recebidos por UDP para só o usar com esse carro. As notas e os upgrades são entradas manuais, guardadas no browser. O jogo fornece leituras de desempenho, desgaste e setup. O UDP 2025 não inclui a lista dos upgrades de carreira.

Pergunta por exemplo «What’s my rear wing setting?», «What’s the front wing damage?», «What’s our average pace?» ou «Which aero upgrades do I have?». O engenheiro local consulta o perfil e o setup registado. Para incluir o perfil nas perguntas que seguem para o Big Pickle, ativa a opção de partilha na Garagem.

## Rádio offline

Abre `Setup-Radio.cmd` na pasta do projeto no Windows x64. O instalador verifica os ficheiros e descarrega cerca de 285 MB, incluindo **Whisper Small quantizado** para transcrição em inglês e **Piper Alan** para voz britânica. Se já tinhas os restantes componentes, só descarrega a nova voz (cerca de 63 MB). A app também consegue usar uma voz inglesa local do browser quando o Piper está ausente.

Abre as definições para testar a voz e liga o som. Clica no microfone para começar a gravar e clica de novo para terminar. Também podes escrever no campo do rádio. O áudio gravado segue apenas para o serviço local e o ficheiro temporário é eliminado depois da transcrição. O botão do microfone funciona na janela da app. A voz do Piper é filtrada e comprimida e recebe um clique sintético de início e fim de transmissão.

Experimenta «How are the tyres?», «What’s the gap ahead?», «Should we box now?» ou, em treino, «I have understeer in fast corners». Os conselhos de paragem usam a janela indicada pelo jogo. Os ajustes de setup são propostas para testar manualmente.

[Whisper.cpp](https://github.com/ggml-org/whisper.cpp) · [Piper Alan](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_GB/alan/medium)

## OpenCode (opcional)

O pacote Windows já inclui a CLI v2 do OpenCode. Em desenvolvimento, a app também procura a instalação no PATH e na pasta global do npm. Se necessário, indica o executável nativo em `OPENCODE_EXE` usando `.env` na cópia de desenvolvimento ou `%LOCALAPPDATA%\F1Engineer\settings.env` na app instalada. Reinicia o serviço e ativa **Conversar com o Big Pickle** nas definições. O modelo inicial é `opencode/big-pickle`.

Com o Big Pickle ativo, as perguntas seguem em texto com as últimas quatro falas do diálogo e um resumo numérico da sessão. O áudio continua local. A disponibilidade da opção gratuita pode variar e a OpenCode indica que pode usar os dados para melhorar o Big Pickle. Perante demora, limite ou falha do fornecedor, entra a resposta local. O painel e os alertas de pista funcionam sem OpenCode.

[Modelos e preços do OpenCode](https://opencode.ai/docs/console/models/)

## Testes

`npm test` valida descodificação UDP, mudança de sessão, flashback, prioridade do rádio e respostas do engenheiro. Para validar com o jogo real, percorre uma volta em treino, confirma os pneus e tempos, muda de sessão e verifica o aviso de perda de sinal quando desativas o UDP.
