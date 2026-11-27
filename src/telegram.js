// Envio de mensagens pelo Bot API do Telegram

export async function enviarTelegram({ token, chatId }, texto) {
  const resposta = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: texto.slice(0, 4000),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok || !corpo.ok) {
    // Nunca inclui o token na mensagem de erro
    throw new Error(`Telegram recusou a mensagem (${resposta.status}): ${corpo.description ?? 'sem detalhes'}`);
  }
}
