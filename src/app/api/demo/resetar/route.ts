import { NextResponse } from "next/server";
import { clienteDeServico } from "@/lib/supabase/admin";
import { sincronizarProgramacao } from "@/lib/fabrica/programacao";
import { sincronizarQualidade } from "@/lib/fabrica/qualidade";
import { sincronizarEngenharia } from "@/lib/fabrica/engenharia";
import { autorizarCron } from "@/lib/integracoes/autorizarCron";

// Restaura a demonstração. A rota é pública (o agendamento diário da Vercel a chama), mas só
// regrava tudo quando o banco aceita o reset (no máximo um a cada 20 horas) ou quando a chamada
// traz o segredo do agendamento. Chamadas repetidas de fora não geram carga no banco.
export async function GET(req: Request) {
  const sb = clienteDeServico();
  if (!sb) return NextResponse.json({ erro: "não configurado" }, { status: 503 });
  const { data, error } = await sb.rpc("demo_resetar_diario");
  if (error) return NextResponse.json({ erro: "falhou" }, { status: 500 });
  const resetou = data === true;
  const autorizado = autorizarCron(req).ok;
  if (resetou || autorizado) {
    try {
      await sincronizarProgramacao(sb, true);
      await sincronizarQualidade(sb, true);
      await sincronizarEngenharia(sb, true);
    } catch {}
  }
  return NextResponse.json({ ok: true, resetou });
}
