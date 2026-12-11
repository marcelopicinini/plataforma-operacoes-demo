// Limite de uso por visitante, em memória da instância. A demonstração é pública e o
// plano gratuito do Gemini tem cota diária: isto evita que um único visitante a consuma.
const POR_MINUTO = 6;
const POR_DIA = 40;
const uso = new Map<string, number[]>();

export function podeUsar(chave: string, agora = Date.now()): { ok: true } | { ok: false; motivo: string } {
  const dia = 86_400_000;
  const lista = (uso.get(chave) ?? []).filter((t) => agora - t < dia);
  if (lista.filter((t) => agora - t < 60_000).length >= POR_MINUTO) return { ok: false, motivo: "Muitas perguntas seguidas. Espere um minuto." };
  if (lista.length >= POR_DIA) return { ok: false, motivo: "Limite diário de perguntas da demonstração atingido." };
  lista.push(agora);
  uso.set(chave, lista);
  if (uso.size > 5000) uso.clear();
  return { ok: true };
}
