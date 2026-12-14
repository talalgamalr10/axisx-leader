const api = (method: string) => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

export async function tg(method: string, body: any) {
  const res = await fetch(api(method), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return res.json();
}

export async function send(text: string, buttons?: { text: string; data: string }[][], chatId?: string | number) {
  const chat_id = chatId ?? process.env.TELEGRAM_OWNER_ID;
  if (!chat_id || !process.env.TELEGRAM_BOT_TOKEN) return;
  const chunks = text.match(/[\s\S]{1,3800}/g) ?? [''];
  for (let i = 0; i < chunks.length; i++) {
    await tg('sendMessage', {
      chat_id, text: chunks[i], disable_web_page_preview: true,
      ...(buttons && i === chunks.length - 1 ? { reply_markup: { inline_keyboard: buttons.map(r => r.map(b => ({ text: b.text, callback_data: b.data }))) } } : {}),
    });
  }
}

export async function fileBlob(fileId: string) {
  const f = await tg('getFile', { file_id: fileId });
  const path = f.result?.file_path;
  if (!path) throw new Error('مقدرتش أجيب الملف');
  const res = await fetch(`https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${path}`);
  return { blob: await res.blob(), name: path.split('/').pop() || 'voice.ogg' };
}
