import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { consultar } from "@/lib/dw/cliente";
import { montarOpNoErp, numeroDaOp, opNosRetratos, sqlOperacoesDaOp, sqlOpNoErp } from "@/lib/dw/opNoErp";
import { lerRetrato, CHAVE_DO_RETRATO_DAS_ABERTAS } from "@/lib/cache/retrato";

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export async function GET(req: Request) {
  const a = await acessoPapeis(["admin"], "pcp.consultaOp");
  if (!a.ok) return a.resposta;

  const op = numeroDaOp(new URL(req.url).searchParams.get("op") ?? "");
  if (!op) {
    return NextResponse.json(
      { ok: false, mensagem: "Número de OP inválido: mande o número inteiro." },
      { status: 400, headers: SEM_CACHE }
    );
  }

  const [cab, oper] = await Promise.all([
    consultar<Record<string, unknown>>(sqlOpNoErp(op), process.env),
    consultar<Record<string, unknown>>(sqlOperacoesDaOp(op), process.env),
  ]);
  if (!cab.ok) {

    if (a.servico && a.empresaId) {
      const [abertas, produzidos] = await Promise.all([
        lerRetrato(a.servico, a.empresaId, CHAVE_DO_RETRATO_DAS_ABERTAS),
        lerRetrato(a.servico, a.empresaId, "dw.produzidos.v1"),
      ]);
      const achou = opNosRetratos(
        op,
        (abertas?.dado.ordens as Parameters<typeof opNosRetratos>[1]) ?? null,
        (produzidos?.dado.linhas as Parameters<typeof opNosRetratos>[2]) ?? null
      );
      if (achou) {
        const retrato = achou.fonte === "abertas" ? abertas! : produzidos!;
        const deOnde = achou.fonte === "abertas" ? "das OPs abertas" : "do que entrou no estoque";
        return NextResponse.json(
          {
            ok: true,
            op: achou.op,
            operacoesLidas: false,
            avisoOperacoes: null,
            doRetrato:
              `Lido do retrato ${deOnde} do ERP, de ${quando(retrato.gravadoEm)}` +
              (achou.rodandoEm ? `; estava rodando em ${achou.rodandoEm}` : "") +
              (achou.fonte === "produzidos" ? `; os ${achou.op.qtde.toLocaleString("pt-BR")} pç acima são o que entrou no estoque, não a quantidade da ordem` : "") +
              ". Daqui a plataforma não alcança o ERP, e o retrato não traz as operações uma a uma.",
          },
          { headers: SEM_CACHE }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          mensagem:
            "Esta OP não está na programação nem nos retratos do ERP (as abertas dos últimos 120 dias e as que entraram no estoque nos últimos 45). " +
            "A consulta direta ao ERP só funciona de dentro da rede da fábrica.",
        },
        { headers: SEM_CACHE }
      );
    }
    return NextResponse.json(
      { ok: false, mensagem: cab.diagnostico, oQueFazer: cab.oQueFazer },
      { headers: SEM_CACHE }
    );
  }

  const resultado = montarOpNoErp(cab.linhas, oper.ok ? oper.linhas : []);
  return NextResponse.json(
    {
      ok: true,
      op: resultado,
      operacoesLidas: oper.ok,
      avisoOperacoes: oper.ok ? null : oper.diagnostico,
    },
    { headers: SEM_CACHE }
  );
}
