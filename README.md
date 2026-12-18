<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset="brand/logo/f1e-lockup-ink@2x.png">
  <img src="brand/logo/f1e-lockup@2x.png" alt="F1 Engineer" width="420">
</picture>

**F1 Engineer · Acompanha a sessão e analisa cada volta.**

Telemetria e engenheiro para o **F1 25**. O jogo envia os dados por UDP; a app calcula delta, mini-setores,
desgaste, estratégia e análise por curva. O perfil do painel pode mudar automaticamente com o tipo de sessão.

Em **Início**, seleciona a volta atual ou anterior para comparar a telemetria. **Painel** abre os instrumentos personalizáveis. No **Histórico**, escolhe uma gravação e consulta a classificação por volta ou o resultado final. Se o jogo não enviou o resultado, a app identifica o último registo disponível.

[![Release](https://img.shields.io/github/v/release/Duartepxto/f1-engineer?label=release&color=e10600&labelColor=15151e)](../../releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/Duartepxto/f1-engineer/ci.yml?branch=main&label=CI&labelColor=15151e)](../../actions/workflows/ci.yml)
![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-3aa0ff?labelColor=15151e)

<img src="docs/media/corrida.png" alt="Classificação, delta, mapa de minissetores, voltas e desgaste dos pneus" width="860">

<sub>Capturas da aplicação com dados de demonstração em Spa. As alterações da branch principal podem ser mais recentes do que o instalador publicado.</sub>

**[Descarregar para Windows](../../releases/latest/download/F1-Engineer-Setup.exe)** · [Versão portátil](../../releases/latest/download/F1-Engineer-Portable.exe) · [Novidades](CHANGELOG.md) · [Correr a partir do código](#correr-a-partir-do-código)

</div>

---

## O que é

### Um painel por tipo de sessão

A app alterna entre **Treinos**, **Qualificação** e **Corrida**. A torre mostra os pilotos recebidos por UDP, os intervalos, as paragens e os pneus. O carro do jogador tem fundo branco. No mapa, escolhe **Atual** ou **Anterior** para consultar os setores e as duas filas de minissetores.

Se já tens perfis guardados, escolhe **Personalizar → Exportar** para obter uma cópia. Para experimentar o novo desenho, seleciona um perfil, clica em **Usar painel de engenharia** e depois em **Guardar perfil**. Podes desfazer antes de guardar.

A torre usa o símbolo do F1 Engineer e indica a fase da sessão. Mudanças de posição animam as linhas com a opção de animações ativa. O aviso dos comissários usa eventos PENA do jogador, incluindo o tempo e o motivo quando reconhecido. Para experimentar em simulação, usa **SC** e **+5 s** na barra de bandeiras.

### Delta e pneus

O delta indica o número e o tempo da volta de referência. No modo automático, em corrida, a referência é a melhor volta válida do stint atual. Uma troca de jogo, uma mudança de composto ou uma diminuição da idade dos pneus reinicia a referência. A app espera por uma volta válida fora das boxes. Nos restantes modos usa a melhor volta da sessão. Podes fixar a referência em **Definições → Unidades e formato**.

### Histórico e comparação

A gravação de sessões locais está ativa por defeito em **Definições → Perfis e dados**. Em **Histórico**, escolhe uma sessão e uma volta na lista à esquerda. **Telemetria** compara velocidade, acelerador, travão, mudança e delta com a melhor volta válida completa da gravação. **Minissetores** permite abrir a volta mais rápida em cada trecho e ver o tempo ganho ou perdido. A volta ideal soma os 24 melhores tempos pessoais medidos em voltas válidas completas, mesmo que venham de stints diferentes. **Classificação** mostra os dados disponíveis à passagem do jogador pela meta. Para uma volta em curso aparece o último registo. O histórico lê ficheiros locais e permite continuar a receber UDP.

### Como interpretar os 24 minissetores

A app divide a pista em 24 partes de igual distância e estima os tempos de passagem por interpolação dos pacotes Lap Data de cada carro. São estimativas locais. O jogo fornece os tempos dos três setores em separado.

| Cor | Significado |
| --- | --- |
| Roxo | Mais rápido do que o melhor pessoal anterior e os adversários observados em voltas concluídas válidas |
| Verde | Iguala ou melhora a referência pessoal |
| Amarelo | Mais lento do que a referência pessoal |
| Azul | Primeira referência disponível |
| Vermelho | Volta inválida ou passagem pelas boxes |
| Cinzento | Em curso ou dados insuficientes |

A cobertura depende dos pacotes recebidos. Perdas de sinal, flashbacks e gravações iniciadas a meio limitam a comparação. Os resultados de voltas já fechadas refletem as referências conhecidas nesse momento.

<p align="center"><img src="docs/media/quali.png" alt="Perfil de qualificação" width="760"></p>
<p align="center"><img src="docs/media/treinos.png" alt="Perfil de treinos" width="760"></p>

### Setup com ajuda

Diz como o carro se comporta (subviragem, sobreviragem, patina à saída…) numa matriz por tipo de curva.
O engenheiro cruza isso com a telemetria e propõe alterações. Podes aceitar ou ignorar cada uma, e guardar versões
do setup por pista para comparar o ritmo médio de 5 voltas.

<p align="center"><img src="docs/media/setup.png" alt="Página de setup" width="760"></p>

> O F1 25 não aceita alterações de setup por UDP: aplicas os valores no menu do jogo.

### O ecrã é teu

Em **Personalizar**, seleciona um instrumento para o substituir ou trocar de lugar com outro. Podes arrastar, redimensionar pelo canto ou usar as setas para mover e Shift + setas para redimensionar. **Pré-visualizar** mostra a grelha com os dados disponíveis. Fecha com Esc e escolhe **Guardar**. A importação e a exportação usam JSON.

<p align="center"><img src="docs/media/personalizar.png" alt="Editor de layout" width="760"></p>

### Uma marca feita dos dados

O símbolo é o **Δ** do delta, a diferença para a melhor volta, pousado sobre os três setores nas cores da
cronometragem. Tudo está no [livro de marca](brand/index.html) e em [BRAND.md](brand/BRAND.md).

<p align="center"><img src="docs/media/marca-aplicacoes.png" alt="A marca aplicada: barra da app, autocolante, passe de pit wall, rádio do engenheiro e cartão social" width="760"></p>

### E mais

- **Formato UDP 2025**, os 16 pacotes, verificados contra os tamanhos oficiais.
- **Sem jogo?** O modo de simulação gera uma sessão em Spa com 20 carros, com os mesmos bytes que o jogo envia.
- **Gravação e replay** (`.f1rec`) com pausa, saltos e velocidade.
- **Engenheiro local** por regras, sem internet. Opcionalmente, um modelo da Anthropic para perguntas abertas.
- **Privado por omissão:** o serviço só ouve em `127.0.0.1`, a chave de API nunca chega à interface e o setup só vai para a nuvem se o ativares.
- **Bandeiras, rádio por voz, unidades, cor de destaque, densidade e escolha do monitor** nas Definições.

## Instalar

| | |
|---|---|
| **Instalador** | [`F1-Engineer-Setup.exe`](../../releases/latest/download/F1-Engineer-Setup.exe): instala e cria o atalho |
| **Portátil** | [`F1-Engineer-Portable.exe`](../../releases/latest/download/F1-Engineer-Portable.exe): corre sem instalar |

> O instalador ainda não está assinado: no Windows, carrega em *Mais informações → Executar mesmo assim*.

Depois liga a telemetria no jogo: **Definições → Telemetria → Telemetria UDP: Ligada, Formato 2025, IP `127.0.0.1`, Porta `20777`**.
Em alternativa, com o jogo fechado, usa **Definições → Configurar o F1 25 automaticamente** na app.

Sem o jogo à mão: **Definições → Usar modo de simulação**.

## Correr a partir do código

Requisitos: Node 22 ou mais recente.

```powershell
git clone https://github.com/Duartepxto/f1-engineer
cd f1-engineer
npm install
npm run app
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Serviço com recarga automática + interface Vite (`http://localhost:5173`) |
| `npm run server` | Só o serviço (`http://127.0.0.1:4785` depois de `npm run build`) |
| `npm run app` | Compila e abre a janela do Electron |
| `npm test` | Testes do descodificador e do circuito completo |
| `npm run build` | Verifica tipos, compila a interface e o processo do Electron |
| `npm run dist` | Gera o instalador e a versão portátil em `release/` |
| `npm run brand` | Gera outra vez o logótipo, os ícones, o favicon e as imagens do instalador |
| `npm run capture` | Volta a tirar as capturas de `docs/media` (serviço a correr em simulação) |

### Publicar uma versão

Muda a versão em `package.json`, atualiza o [CHANGELOG](CHANGELOG.md) e cria a tag. O GitHub Actions compila
o instalador e anexa-o à release, e é daí que vêm os links de descarga acima.

```powershell
git tag v0.3.1
git push origin v0.3.1
```

## Como funciona

```
F1 25 ──UDP 20777──▶ serviço local (Node) ──WebSocket──▶ interface (React)
                         │                                  ▲
                         ├─ grava as sessões (.f1rec)        │ Electron abre a janela
                         └─ engenheiro: regras locais + IA opcional
```

| Pasta | Conteúdo |
| --- | --- |
| [`src/server/udp`](src/server/udp) | Descodificador do formato 2025, guiado por esquemas |
| [`src/server/state`](src/server/state) | Estado da sessão: voltas, delta por distância, mapa, curvas, estratégia |
| [`src/server/engineer`](src/server/engineer) | Engenheiro local (regras) e engenheiro na nuvem (opcional) |
| [`src/server/sources`](src/server/sources) | Simulador, gravação e replay |
| [`src/ui`](src/ui) | Interface: 27 widgets, Personalizar, Setup e Definições |
| [`src/main`](src/main) | Processo principal do Electron |
| [`scripts/`](scripts) | Build do Electron e capturas da documentação |
| [`brand/`](brand) | Marca: símbolo, logótipo, ícones, cores, tipos e o livro de marca ([BRAND.md](brand/BRAND.md)) |
| [`design/`](design) | Ficheiros do design original |

**Por baixo:** o serviço serve a interface em HTTP e envia o estado por WebSocket (`/ws`, porta 4785) a 30 Hz;
os dados pesados (voltas, traços por distância, mapa) seguem quando mudam ou a cada 500 ms.
As voltas são indexadas por distância (5 m) para o delta e a comparação com a melhor volta.

## Engenheiro IA (opcional)

Por omissão o engenheiro é **local**: regras sobre a telemetria, sem internet. Em
**Definições → Engenheiro IA → Local e modelo na nuvem** podes juntar um modelo da Anthropic para responder a
perguntas abertas. A chave fica guardada só neste PC. Os números vêm sempre da telemetria; a IA interpreta e sugere.

## Dados

As definições, as gravações e as melhores voltas por pista ficam em `%APPDATA%\F1 Engineer`.
Sem conta e sem telemetria de utilização.

## Versões

| Versão | O que traz |
|---|---|
| **v0.3.1 · marca** | Identidade nova (Δ e três setores), ícone, instalador com imagens próprias, correção do ecrã em branco |
| v0.3 · redesenho | Reconstrução completa com o novo design, instalador para Windows, replay, Setup e editor de layout |
| v0.2.1 | A versão anterior, na tag [`v0.2.1-legacy`](../../tree/v0.2.1-legacy) |
| próximo | Voz para fazer perguntas ao engenheiro, nomes reais das curvas, comparação de ritmo com rivais |

Os detalhes de cada versão estão no [CHANGELOG](CHANGELOG.md).
