import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compararPr, ehRelevante, formatarMensagem, resumirTexto } from '../src/eventos.js';

const opcoes = { autor: 'cgb102000', incluirBots: false };
const pessoa = (login) => ({ login, type: 'User' });
const bot = (login) => ({ login, type: 'Bot' });

function pr(extra = {}) {
  return {
    repo: 'dono/projeto',
    numero: 7,
    titulo: 'feat: algo novo',
    url: 'https://github.com/dono/projeto/pull/7',
    estado: 'open',
    comentarios: [],
    revisoes: [],
    comentariosCodigo: [],
    ...extra,
  };
}

const visto = { titulo: 'feat: algo novo', estado: 'open', ultimoComentario: 100, ultimaRevisao: 200 };

test('PR visto pela primeira vez não gera aviso, só guarda o ponto de partida', () => {
  const atual = pr({
    comentarios: [{ id: 150, user: pessoa('mantenedor'), body: 'antigo' }],
    revisoes: [{ id: 250, user: pessoa('mantenedor'), state: 'APPROVED', body: '' }],
  });
  const { eventos, estado } = compararPr(undefined, atual, opcoes);
  assert.equal(eventos.length, 0);
  assert.equal(estado.ultimoComentario, 150);
  assert.equal(estado.ultimaRevisao, 250);
});

test('comentário novo de outra pessoa gera aviso; antigo, próprio e de bot não', () => {
  const atual = pr({
    comentarios: [
      { id: 90, user: pessoa('mantenedor'), body: 'já visto' },
      { id: 101, user: pessoa('cgb102000'), body: 'meu' },
      { id: 102, user: bot('vercel[bot]'), body: 'deploy' },
      { id: 103, user: pessoa('DreadKnight'), body: 'Looks good!', html_url: 'u', created_at: '2026-11-27T10:00:00Z' },
    ],
  });
  const { eventos, estado } = compararPr(visto, atual, opcoes);
  assert.deepEqual(eventos.map((e) => [e.tipo, e.quem, e.texto]), [['comentario', 'DreadKnight', 'Looks good!']]);
  assert.equal(estado.ultimoComentario, 103);
});

test('bot gera aviso quando incluirBots está ligado', () => {
  const atual = pr({ comentarios: [{ id: 102, user: bot('vercel[bot]'), body: 'deploy' }] });
  const { eventos } = compararPr(visto, atual, { ...opcoes, incluirBots: true });
  assert.equal(eventos.length, 1);
});

test('revisão pedindo alterações traz a contagem de comentários no código', () => {
  const atual = pr({
    revisoes: [{ id: 201, user: pessoa('revisor'), state: 'CHANGES_REQUESTED', body: '', html_url: 'r', submitted_at: '2026-11-27T11:00:00Z' }],
    comentariosCodigo: [
      { id: 1, pull_request_review_id: 201, body: 'Renomeie esta variável' },
      { id: 2, pull_request_review_id: 201, body: 'Falta teste' },
      { id: 3, pull_request_review_id: 999, body: 'de outra revisão' },
    ],
  });
  const [e] = compararPr(visto, atual, opcoes).eventos;
  assert.equal(e.acao, 'pediu alterações');
  assert.equal(e.comentariosNoCodigo, 2);
  assert.equal(e.texto, 'Renomeie esta variável');
});

test('revisão pendente (rascunho do revisor) é ignorada', () => {
  const atual = pr({ revisoes: [{ id: 201, user: pessoa('revisor'), state: 'PENDING', body: '' }] });
  assert.equal(compararPr(visto, atual, opcoes).eventos.length, 0);
});

test('PR que estava aberto e foi integrado gera aviso de integrado', () => {
  const { eventos } = compararPr(visto, pr({ estado: 'merged' }), opcoes);
  assert.deepEqual(eventos.map((e) => e.tipo), ['integrado']);
});

test('PR fechado sem integrar gera aviso de fechado', () => {
  const { eventos } = compararPr(visto, pr({ estado: 'closed' }), opcoes);
  assert.deepEqual(eventos.map((e) => e.tipo), ['fechado']);
});

test('avisos saem em ordem de data', () => {
  const atual = pr({
    comentarios: [{ id: 105, user: pessoa('b'), body: 'depois', created_at: '2026-11-27T12:00:00Z' }],
    revisoes: [{ id: 205, user: pessoa('a'), state: 'APPROVED', body: '', submitted_at: '2026-11-27T09:00:00Z' }],
  });
  const { eventos } = compararPr(visto, atual, opcoes);
  assert.deepEqual(eventos.map((e) => e.quem), ['a', 'b']);
});

test('resumirTexto remove comentários HTML, código e imagens e corta textos longos', () => {
  assert.equal(resumirTexto('<!-- oculto -->Oi ```js\nx()\n``` ![print](a.png)'), 'Oi [código] [imagem]');
  const longo = resumirTexto('a'.repeat(500));
  assert.equal(longo.length, 280);
  assert.ok(longo.endsWith('…'));
});

test('ehRelevante ignora o autor sem diferenciar maiúsculas', () => {
  assert.equal(ehRelevante(pessoa('CGB102000'), opcoes), false);
  assert.equal(ehRelevante(undefined, opcoes), false);
});

test('formatarMensagem escapa HTML do título e do texto', () => {
  const texto = formatarMensagem({
    tipo: 'comentario', repo: 'dono/projeto', numero: 7, titulo: 'fix: <Input> & cia',
    quem: 'ana', texto: 'use <b>isso</b>', link: 'https://x/y?a=1&b=2',
  });
  assert.match(texto, /fix: &lt;Input&gt; &amp; cia/);
  assert.match(texto, /use &lt;b&gt;isso&lt;\/b&gt;/);
  assert.match(texto, /href="https:\/\/x\/y\?a=1&amp;b=2"/);
});
