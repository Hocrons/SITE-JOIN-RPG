# Ordem VTT

Mesa virtual 3D original para campanhas de horror e investigação compatíveis com Ordem Paranormal RPG.
O mestre controla a narrativa; os jogadores exploram um mundo 3D compartilhado com câmera livre estilo
"The Sims", interiores com cortes de parede, objetos interativos (gavetas, armários, portas) e névoa de guerra
**aplicada no servidor** — o que está oculto não é enviado ao jogador.

> Estado atual: **multijogador básico (M2)**. Servidor autoritativo com WebSocket e persistência em SQLite,
> mestre e jogadores em janelas separadas. O login ainda é de desenvolvimento (escolha de usuário, sem senha) e
> **não deve ser exposto à internet**. Veja `docs/PROJECT_STATUS.md`.

## Requisitos

- Node.js ≥ 22 (testado com 26.14) e pnpm (testado com 12.26)
- Navegador desktop com WebGL2 (Chrome, Edge ou Firefox recentes)

## Como rodar

```bash
pnpm install
pnpm dev          # servidor (porta 8787) + cliente em http://localhost:5173
pnpm test         # testes automatizados
pnpm typecheck    # checagem de tipos
pnpm build        # build de produção do cliente
pnpm e2e          # testes no navegador (Firefox + Chromium; sobe servidor e cliente próprios)
pnpm asset validate assets/reference/gaveteiro-antigo   # valida um pacote de asset 3D
```

O estado da cena fica em `apps/server/data/vtt.sqlite` (apague o arquivo para recomeçar do zero).

## O que testar

1. Abra duas janelas: `http://localhost:5173/?user=gm-1` (mestre) e `http://localhost:5173/?user=player-b`.
   Cada janela recebe do servidor só o que aquele usuário pode saber. Modo offline de uma janela: `?local=1`.
2. Gire a câmera (arrastar), mova (botão direito), zoom (roda); atalhos T/I/P, PgUp/PgDn, W, R, F.
3. Como Jogador A: abra a porta do armário no escritório, pegue a chave, abra a gaveta e veja a carta.
4. Como Mestre: revele/oculte regiões (painel esquerdo) e veja o efeito, ao vivo, na janela do jogador.

Roteiro completo: `docs/TESTING.md` (checklist VTT-012).

## Documentação

| Arquivo | Conteúdo |
|---|---|
| `docs/PROJECT_STATUS.md` | Estado atual e próxima ação |
| `docs/ROADMAP.md` / `docs/BACKLOG.md` | Marcos e tarefas |
| `docs/ARCHITECTURE.md`, `docs/decisions/` | Arquitetura e decisões (ADRs) |
| `docs/specs/` | Especificações (visibilidade, multiplayer, integração com a mesa React) |
| `ORDEM_VTT_MASTER_PROMPT.md` | Brief original do produto |

A documentação técnica está em inglês (consistente com o código); este README e os resumos ao dono do projeto ficam em pt-BR.

## Aviso de propriedade intelectual

Todo conteúdo atual é original/placeholder. Nenhum texto, arte ou marca oficial de Ordem Paranormal é usado.
Revisão de direitos antes de qualquer distribuição pública: tarefa VTT-092.
