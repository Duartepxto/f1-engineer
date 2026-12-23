# Changelog

## 0.4.0

- Visual novo, inspirado nas transmissões de F1: torre de tempos, volta lançada com três setores, mostrador em arco, pneus com a cor do composto e carro com a cor de destaque.
- Mapas de 27 pistas guardados na app, com setores, minissetores e curvas. Já não é preciso completar uma volta para ver o mapa.
- Os minissetores acompanham os limites dos setores.
- Gráficos refeitos: eixos legíveis, curvas e setores marcados, valores ao passar o rato e delta ao longo da volta.
- Delta mais estável: a referência é interpolada no ponto exato da pista.
- Corridas online: quem esconde o nome aparece com o número do carro (`#44`) em vez de "PLA".
- Animações: semáforos de partida, volta mais rápida, bandeiras e trocas de posição. Podem ser desligadas.
- Ecrã de espera com os passos para ligar o jogo.
- Os quadros de pneus e de curvas adaptam-se a janelas pequenas.

## 0.3.1

- Marca nova: o símbolo é o Δ do delta sobre os três setores da volta. Livro de marca em `brand/index.html`.
- Ícone da app, favicon e imagens do instalador do Windows com a marca; barra de cima da app com o logótipo.
- Corrigido: a interface podia ficar em branco ao mudar de sessão ou antes de chegarem dados.

## 0.3.0

- Reconstrução completa a partir do novo design: 27 widgets, três perfis de painel (Treinos, Qualificação, Corrida) que mudam sozinhos com o tipo de sessão.
- Descodificador do formato UDP 2025 com os 16 pacotes, modo de simulação, gravação e replay (`.f1rec`).
- Páginas Setup (matriz de comportamento e propostas do engenheiro), Personalizar (editor da grelha) e Definições.
- Engenheiro local por regras, com modelo na nuvem opcional.
- Instalador para Windows (`F1-Engineer-Setup.exe`) e versão portátil.
- O serviço só ouve em `127.0.0.1`; o envio do setup ao engenheiro na nuvem vem desligado.

A versão anterior continua no histórico, na tag `v0.2.1-legacy`.
