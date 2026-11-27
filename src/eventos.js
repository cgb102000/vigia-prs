// Lógica pura: compara o que foi visto antes com o que a API devolveu agora
// e decide quais avisos mandar. Não faz chamadas de rede, por isso é fácil de testar.

const LIMITE_TRECHO = 280;

export function chaveDoPr(repo, numero) {
  return `${repo}#${numero}`;
}

// Bots (CI, Vercel, CodeRabbit...) e o próprio autor não geram aviso
export function ehRelevante(usuario, { autor, incluirBots }) {
  if (!usuario) return false;
  if (usuario.login.toLowerCase() === autor.toLowerCase()) return false;
  if (!incluirBots && usuario.type === 'Bot') return false;
  return true;
}

export function resumirTexto(texto) {
  const limpo = (texto || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '[código]')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[imagem]')
    .replace(/<img[^>]*>/gi, '[imagem]')
    .replace(/\s+/g, ' ')
    .trim();
  if (limpo.length <= LIMITE_TRECHO) return limpo;
  return `${limpo.slice(0, LIMITE_TRECHO - 1).trimEnd()}…`;
}

const ACAO_REVISAO = {
  APPROVED: 'aprovou',
  CHANGES_REQUESTED: 'pediu alterações',
  COMMENTED: 'revisou',
  DISMISSED: 'descartou a revisão',
};

/**
 * @param {object|undefined} anterior  estado salvo do PR (undefined = PR novo)
 * @param {object} atual  { repo, numero, titulo, url, estado: 'open'|'merged'|'closed',
 *                          comentarios: [], revisoes: [], comentariosCodigo: [] }
 * @param {object} opcoes { autor, incluirBots }
 * @returns {{ eventos: object[], estado: object }}
 */
export function compararPr(anterior, atual, opcoes) {
  const maiorId = (lista) => lista.reduce((m, x) => Math.max(m, x.id), 0);

  const estado = {
    titulo: atual.titulo,
    url: atual.url,
    estado: atual.estado,
    ultimoComentario: Math.max(anterior?.ultimoComentario ?? 0, maiorId(atual.comentarios)),
    ultimaRevisao: Math.max(anterior?.ultimaRevisao ?? 0, maiorId(atual.revisoes)),
  };

  // PR visto pela primeira vez: só guarda o ponto de partida, sem avisar o passado
  if (!anterior) return { eventos: [], estado };

  const base = { repo: atual.repo, numero: atual.numero, titulo: atual.titulo, url: atual.url };
  const eventos = [];

  for (const c of atual.comentarios) {
    if (c.id <= anterior.ultimoComentario || !ehRelevante(c.user, opcoes)) continue;
    eventos.push({ ...base, tipo: 'comentario', quem: c.user.login, texto: resumirTexto(c.body), link: c.html_url, quando: c.created_at });
  }

  for (const r of atual.revisoes) {
    if (r.id <= anterior.ultimaRevisao || !ehRelevante(r.user, opcoes) || r.state === 'PENDING') continue;
    const noCodigo = atual.comentariosCodigo.filter((c) => c.pull_request_review_id === r.id);
    const texto = resumirTexto(r.body) || resumirTexto(noCodigo[0]?.body);
    eventos.push({
      ...base,
      tipo: 'revisao',
      acao: ACAO_REVISAO[r.state] ?? 'revisou',
      estadoRevisao: r.state,
      quem: r.user.login,
      texto,
      comentariosNoCodigo: noCodigo.length,
      link: r.html_url,
      quando: r.submitted_at,
    });
  }

  if (anterior.estado === 'open' && atual.estado !== 'open') {
    eventos.push({ ...base, tipo: atual.estado === 'merged' ? 'integrado' : 'fechado', link: atual.url });
  }

  eventos.sort((a, b) => String(a.quando ?? '9999').localeCompare(String(b.quando ?? '9999')));
  return { eventos, estado };
}

function escaparHtml(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const ICONE = {
  comentario: '💬',
  integrado: '🎉',
  fechado: '🚫',
  APPROVED: '✅',
  CHANGES_REQUESTED: '🛠️',
  COMMENTED: '🔎',
  DISMISSED: '↩️',
};

// Mensagem em HTML no formato aceito pelo Telegram (parse_mode: 'HTML')
export function formatarMensagem(e) {
  const titulo = `<b>${escaparHtml(e.repo)}#${e.numero}</b> · ${escaparHtml(e.titulo)}`;
  let linha;
  if (e.tipo === 'comentario') {
    linha = `${ICONE.comentario} <b>${escaparHtml(e.quem)}</b> comentou`;
  } else if (e.tipo === 'revisao') {
    const extra = e.comentariosNoCodigo ? ` (${e.comentariosNoCodigo} ${e.comentariosNoCodigo === 1 ? 'comentário' : 'comentários'} no código)` : '';
    linha = `${ICONE[e.estadoRevisao] ?? '🔎'} <b>${escaparHtml(e.quem)}</b> ${e.acao}${extra}`;
  } else if (e.tipo === 'integrado') {
    linha = `${ICONE.integrado} <b>PR integrado!</b>`;
  } else {
    linha = `${ICONE.fechado} PR fechado sem integrar`;
  }
  const partes = [linha, titulo];
  if (e.texto) partes.push(`<i>${escaparHtml(e.texto)}</i>`);
  partes.push(`<a href="${escaparHtml(e.link)}">Abrir no GitHub</a>`);
  return partes.join('\n');
}
