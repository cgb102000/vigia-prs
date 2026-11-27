import { readFile, writeFile } from 'node:fs/promises';
import { criarCliente } from './github.js';
import { chaveDoPr, compararPr, formatarMensagem } from './eventos.js';
import { enviarTelegram } from './telegram.js';

const ARQUIVO_ESTADO = process.env.ARQUIVO_ESTADO || 'estado.json';
const autor = process.env.AUTOR;
const incluirBots = process.env.INCLUIR_BOTS === 'true';
const telegram = { token: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID };
const ensaio = !telegram.token || !telegram.chatId;

if (!autor) {
  console.error('Defina AUTOR (o seu usuário do GitHub).');
  process.exit(1);
}

// No Actions, sem os secrets do Telegram não há para onde avisar:
// sai sem gravar o estado, para não "gastar" a primeira execução
if (ensaio && process.env.GITHUB_ACTIONS === 'true') {
  console.log('Secrets TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID ainda não configurados. Nada a fazer.');
  process.exit(0);
}

async function lerEstado() {
  try {
    return JSON.parse(await readFile(ARQUIVO_ESTADO, 'utf8'));
  } catch {
    return { prs: {} };
  }
}

async function avisar(texto) {
  if (ensaio) {
    console.log(`\n--- [ensaio, não enviado] ---\n${texto}`);
    return;
  }
  await enviarTelegram(telegram, texto);
  await new Promise((r) => setTimeout(r, 300));
}

const github = criarCliente(process.env.GITHUB_TOKEN);
const estado = await lerEstado();
const primeiraVez = !estado.iniciado;
const opcoes = { autor, incluirBots };

const abertos = await github.prsAbertos(autor);
// Os abertos de agora + os que estavam abertos antes (para notar quando foram integrados/fechados)
const acompanhar = new Map(abertos.map((p) => [chaveDoPr(p.repo, p.numero), p]));
for (const chave of Object.keys(estado.prs)) {
  if (!acompanhar.has(chave)) {
    const [repo, numero] = chave.split('#');
    acompanhar.set(chave, { repo, numero: Number(numero) });
  }
}

const eventos = [];
const novoEstado = { iniciado: true, prs: {} };
for (const [chave, pr] of acompanhar) {
  const detalhes = await github.detalhesPr(pr.repo, pr.numero);
  const resultado = compararPr(estado.prs[chave], detalhes, opcoes);
  eventos.push(...resultado.eventos);
  // PRs integrados ou fechados saem da lista depois do aviso
  if (detalhes.estado === 'open') novoEstado.prs[chave] = resultado.estado;
}

if (primeiraVez) {
  await avisar(`👀 <b>Vigia de PRs ligado</b>\nAcompanhando ${abertos.length} PRs abertos de ${autor}. Aviso aqui quando alguém comentar, revisar, integrar ou fechar.`);
}
for (const e of eventos) await avisar(formatarMensagem(e));

// Só grava depois de enviar tudo: se o Telegram falhar, a próxima execução tenta de novo
await writeFile(ARQUIVO_ESTADO, `${JSON.stringify(novoEstado, null, 2)}\n`);
console.log(`${abertos.length} PRs abertos, ${eventos.length} avisos${ensaio ? ' (ensaio)' : ' enviados'}.`);
