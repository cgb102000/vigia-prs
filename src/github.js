// Chamadas à API REST do GitHub (fetch nativo do Node 20, sem dependências)

const API = 'https://api.github.com';
const MAX_PAGINAS = 5;

export function criarCliente(token) {
  const cabecalhos = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'vigia-prs',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  async function pedir(url) {
    const resposta = await fetch(url.startsWith('http') ? url : API + url, { headers: cabecalhos });
    if (!resposta.ok) {
      const corpo = await resposta.text();
      throw new Error(`GitHub ${resposta.status} em ${url}: ${corpo.slice(0, 200)}`);
    }
    return { dados: await resposta.json(), link: resposta.headers.get('link') };
  }

  // Segue o cabeçalho Link (rel="next") até MAX_PAGINAS
  async function listar(caminho) {
    const itens = [];
    let url = `${caminho}${caminho.includes('?') ? '&' : '?'}per_page=100`;
    for (let i = 0; url && i < MAX_PAGINAS; i++) {
      const { dados, link } = await pedir(url);
      itens.push(...(Array.isArray(dados) ? dados : dados.items));
      url = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    }
    return itens;
  }

  return {
    // PRs abertos do autor em repositórios de outras pessoas
    async prsAbertos(autor) {
      const q = encodeURIComponent(`is:pr is:open author:${autor} -user:${autor}`);
      const itens = await listar(`/search/issues?q=${q}&sort=updated`);
      return itens.map((i) => ({
        repo: i.repository_url.replace(`${API}/repos/`, ''),
        numero: i.number,
        titulo: i.title,
        url: i.html_url,
      }));
    },

    async detalhesPr(repo, numero) {
      const [{ dados: pr }, comentarios, revisoes, comentariosCodigo] = await Promise.all([
        pedir(`/repos/${repo}/pulls/${numero}`),
        listar(`/repos/${repo}/issues/${numero}/comments`),
        listar(`/repos/${repo}/pulls/${numero}/reviews`),
        listar(`/repos/${repo}/pulls/${numero}/comments`),
      ]);
      return {
        repo,
        numero,
        titulo: pr.title,
        url: pr.html_url,
        estado: pr.merged ? 'merged' : pr.state,
        comentarios,
        revisoes,
        comentariosCodigo,
      };
    },
  };
}
