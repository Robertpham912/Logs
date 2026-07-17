/**
 * Minimal OpenAI-compatible chat client with streaming support.
 * Works with any provider exposing a /chat/completions endpoint
 * (OpenAI, OpenRouter, Groq, local Ollama with an OpenAI shim, etc.).
 */

function trimBaseUrl(url) {
  return (url || '').replace(/\/+$/, '');
}

/**
 * Stream a chat completion. Calls onDelta(textChunk) for each token chunk.
 * Returns the full assembled text. Throws on HTTP / network errors.
 *
 * @param {object} cfg { baseUrl, apiKey, model }
 * @param {Array<{role:string, content:string}>} messages
 * @param {(chunk:string)=>void} onDelta
 * @param {AbortSignal} [signal]
 */
async function streamChat(cfg, messages, onDelta, signal) {
  const base = trimBaseUrl(cfg.baseUrl) || 'https://api.openai.com/v1';
  if (!cfg.apiKey) {
    throw new Error('Chưa cấu hình API key. Mở Cài đặt (⚙) để thêm khóa AI.');
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model || 'gpt-4o-mini',
      messages,
      stream: true,
      temperature: 0.4,
      max_tokens: 4096
    }),
    signal
  });

  if (!res.ok) {
    let detail = '';
    try {
      detail = await res.text();
    } catch { /* ignore */ }
    throw new Error(`AI API lỗi ${res.status}: ${detail.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        // partial JSON across chunks — will be handled by buffering next round
      }
    }
  }

  return full;
}

/**
 * One-shot (non-streaming) chat completion. Returns the assembled text.
 * Used for classification / safety checks / agent planning.
 */
async function chatOnce(cfg, messages, signal) {
  const base = trimBaseUrl(cfg.baseUrl) || 'https://api.openai.com/v1';
  if (!cfg.apiKey) {
    throw new Error('Chưa cấu hình API key. Mở Cài đặt (⚙) để thêm khóa AI.');
  }
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model || 'gpt-4o-mini',
      messages,
      temperature: 0.2,
      max_tokens: 1024
    }),
    signal
  });
  if (!res.ok) {
    let detail = '';
    try { detail = await res.text(); } catch { /* ignore */ }
    throw new Error(`AI API lỗi ${res.status}: ${detail.slice(0, 300)}`);
  }
  const json = await res.json();
  return json.choices?.[0]?.message?.content || '';
}

module.exports = { streamChat, chatOnce };
