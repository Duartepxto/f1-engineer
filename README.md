# F1 Engineer

Telemetria e engenheiro de corrida para o **F1 25**, feitos para o segundo monitor.
O jogo envia os dados por UDP; a app descodifica-os, calcula delta, mini-setores, desgaste,
estratégia e análise por curva, e mostra tudo em painéis que mudam sozinhos com o tipo de sessão.

## Como funciona

```
F1 25 ──UDP 20777──▶ serviço local (Node) ──WebSocket──▶ interface (React)
                         │                                  ▲
                         ├─ grava as sessões (.f1rec)        │ Electron abre a janela
                         └─ engenheiro: regras locais + IA opcional
```

- **Formato UDP 2025**, todos os 16 pacotes, testados byte a byte contra os tamanhos oficiais.
- **Só ouve o teu PC**: o serviço aceita ligações apenas de `127.0.0.1`.
- **Sem jogo?** O modo de simulação gera uma sessão em Spa com 20 carros, com os mesmos bytes que o jogo envia.
- **Gravação e replay**: cada sessão ao vivo pode ser gravada e reproduzida mais tarde, com pausa, saltos e velocidade.

## Instalar e usar

Precisas do Node 22 ou mais recente.

```powershell
npm install
```

```powershell
npm run app
```

No jogo: **Definições → Telemetria → Telemetria UDP: Ligada, Formato 2025, IP 127.0.0.1, Porta 20777**.
Também podes carregar em **Definições → Configurar o F1 25 automaticamente** com o jogo fechado.

Para gerar o instalador do Windows (pasta `release/`):

```powershell
npm run dist
```

## Desenvolvimento

```powershell
npm run dev
```

Abre `http://localhost:5173`. Em **Definições → Usar modo de simulação** tens dados sem o jogo.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Serviço com recarga automática + interface Vite |
| `npm run server` | Só o serviço (abre `http://127.0.0.1:4785` depois de `npm run build`) |
| `npm test` | Testes do descodificador e do circuito completo |
| `npm run build` | Verifica tipos, compila a interface e o processo do Electron |

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `src/server/udp` | Descodificador do formato 2025, guiado por esquemas |
| `src/server/state` | Estado da sessão: voltas, delta por distância, mapa, curvas, estratégia |
| `src/server/engineer` | Engenheiro local (regras) e engenheiro na nuvem (opcional) |
| `src/server/sources` | Simulador, gravação e replay |
| `src/ui` | Interface: 27 widgets, Personalizar, Setup e Definições |
| `src/main` | Processo principal do Electron |
| `design/` | Ficheiros do design original |

## Engenheiro IA (opcional)

Por omissão o engenheiro é **local**: regras sobre a telemetria, sem internet.
Em **Definições → Engenheiro IA → Local e modelo na nuvem** podes juntar um modelo da Anthropic
para responder a perguntas abertas. A chave fica guardada só neste PC e nunca é enviada para a interface.
Os números vêm sempre da telemetria; a IA interpreta e sugere.

## Dados

As definições, as gravações e as melhores voltas por pista ficam em `%APPDATA%\F1 Engineer`.
