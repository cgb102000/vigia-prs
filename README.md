# 👀 Vigia de PRs

Avisa no **Telegram** quando alguém comenta, revisa, aprova, pede alterações, integra ou fecha um pull request seu em projetos open source.

Roda sozinho no **GitHub Actions** a cada 15 minutos, sem servidor e sem dependências: Node 20 com `fetch` nativo, a **API REST do GitHub** e o **Bot API do Telegram**.

## O que ele avisa

| Evento | Exemplo |
|---|---|
| 💬 Comentário novo | **DreadKnight** comentou em `FreezingMoon/AncientBeast#3259` |
| ✅ Aprovação | **revisor** aprovou |
| 🛠️ Pedido de alterações | **revisor** pediu alterações (2 comentários no código) |
| 🔎 Revisão com comentários | **revisor** revisou |
| 🎉 PR integrado | PR integrado! |
| 🚫 PR fechado | PR fechado sem integrar |

Cada aviso traz o repositório, o título do PR, um trecho do comentário e o link direto.

Ficam de fora os seus próprios comentários e os de bots (CI, Vercel, CodeRabbit...). Para incluir os bots, crie a variável `INCLUIR_BOTS` com valor `true` em *Settings → Secrets and variables → Actions → Variables*.

## Como funciona

1. Busca os seus PRs abertos em repositórios de outras pessoas (`is:pr is:open author:<você> -user:<você>`).
2. Para cada PR, lê comentários, revisões e comentários no código.
3. Compara com o `estado.json`, que guarda o último comentário e a última revisão já avisados de cada PR.
4. Manda no Telegram só o que é novo e atualiza o `estado.json` com um commit.

Na primeira execução ele só registra o ponto de partida e manda uma mensagem de boas-vindas, sem avisar o histórico antigo. O estado só é gravado depois que todas as mensagens saem: se o Telegram falhar, a próxima execução tenta de novo.

## Como usar no seu GitHub

1. Faça um fork deste repositório.
2. No Telegram, fale com o [@BotFather](https://t.me/BotFather), mande `/newbot` e guarde o token.
3. No fork, crie o secret `TELEGRAM_BOT_TOKEN` em *Settings → Secrets and variables → Actions*.
4. Mande um "oi" para o seu bot e rode o workflow **Descobrir chat id do Telegram** na aba *Actions*.
5. Crie o secret `TELEGRAM_CHAT_ID` com o número que apareceu.
6. Rode o workflow **Vigia de PRs** uma vez para ligar. Depois ele roda sozinho.

## Rodar localmente

```bash
npm test                                         # testes da lógica de avisos
GITHUB_TOKEN=... AUTOR=seu-usuario npm start     # sem os secrets do Telegram, só mostra os avisos no terminal
```

## Estrutura

- `src/eventos.js`: decide o que avisar e monta a mensagem (lógica pura, coberta por testes)
- `src/github.js`: chamadas à API do GitHub com paginação
- `src/telegram.js`: envio pelo Bot API
- `src/index.js`: junta tudo e grava o estado
- `test/`: testes com `node:test`

## Licença

MIT
