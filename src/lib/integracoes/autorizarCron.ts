import { NextResponse } from "next/server";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

export function autorizarCron(req: Request): { ok: true } | { ok: false; resposta: NextResponse } {
  const cronSecret = process.env.CRON_SECRET;
  const chave = process.env.CHAVE_INTEGRACAO;
  if (!cronSecret && !chave) {
    return { ok: false, resposta: NextResponse.json({ erro: "não configurado" }, { status: 503, headers: semCache }) };
  }
  const autorizacao = req.headers.get("authorization") ?? "";
  const cabecalho = req.headers.get("x-chave-integracao") ?? "";
  const autorizado =
    (cronSecret && iguais(autorizacao, `Bearer ${cronSecret}`)) || (chave && iguais(cabecalho, chave));
  if (!autorizado) {
    return { ok: false, resposta: NextResponse.json({ erro: "não autorizado" }, { status: 401, headers: semCache }) };
  }
  return { ok: true };
}
