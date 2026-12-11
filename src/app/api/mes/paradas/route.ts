import { NextResponse } from "next/server";
import { acessoAdmin, respostaDeFalha, SEM_CACHE } from "@/lib/mes/acesso";
import { lerEventos } from "@/lib/mes/ler";
import { resumirEventos, periodo, type EventoGuardado } from "@/lib/mes/paradas";

export const maxDuration = 60;

const DIAS_ACEITOS = [1, 7, 30];

export async function GET(request: Request) {
  const acesso = await acessoAdmin();
  if (!acesso.ok) return acesso.resposta;

  const pedido = Number(new URL(request.url).searchParams.get("dias"));
  const dias = DIAS_ACEITOS.includes(pedido) ? pedido : 7;
  const janela = periodo(new Date(), dias);

  const leitura = await lerEventos(acesso.servico, acesso.empresaId, janela);
  if (!leitura.ok) return respostaDeFalha(leitura.erro, leitura.faltaTabela);

  const maquinas = resumirEventos(leitura.eventos as unknown as EventoGuardado[]);

  const { data: coleta } = await acesso.usuario
    .from("mes_coleta")
    .select("quando, ok, eventos_novos, mensagem")
    .order("quando", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json(
    {
      ok: true,
      dias,
      janela,
      maquinas,
      eventos: leitura.eventos.length,
      truncado: leitura.truncado,
      ultimaColeta: coleta
        ? {
            quando: coleta.quando,
            ok: coleta.ok,
            novos: coleta.eventos_novos,
            mensagem: coleta.mensagem,
          }
        : null,
    },
    { status: 200, headers: SEM_CACHE }
  );
}
