import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { montarCenarioNoServidor, previsoesDoCenario } from "@/lib/pcp/cenarioNoServidor";
import { lerEntregasDoErp } from "@/lib/comercial/entregasDoErp";
import { lerVinculos } from "@/lib/comercial/vinculos";
import { montarEntregasPendentes } from "@/lib/comercial/entregasPendentes";
import { montarEntregasProximas, type EntregasProximas, type RetiradaGravada } from "@/lib/pcp/entregasProximas";
import { calendarioCompleto, FERIADOS_SEMENTE, type Feriado } from "@/lib/datas/feriados";
import { chaveOp } from "@/lib/dw/producao";
import { hojeNaFabricaISO } from "@/lib/dw/hoje";
import { cadastroParaCliente, minimoAceito, reguaDeEntregaDe, type LinhaDeCliente } from "@/lib/comercial/tolerancia";

export const dynamic = "force-dynamic";

export type CorpoEntregasProximas =
  | ({ ok: true; lidoEm: string; carteiraVencida: boolean; planoImportadoEm: string | null; semPlano: boolean; calculadoEm: string; podeTirar?: boolean } & EntregasProximas)
  | { ok: false; mensagem: string };

export async function GET() {
  const a = await acessoPapeis(["admin", "gestor", "pcp"], ["pcp.carteira"]);
  if (!a.ok) return a.resposta;

  const [cenario, entregas, vinculos, feriadosLidos, clientesLidos, retiradasLidas] = await Promise.all([
    montarCenarioNoServidor(a.servico, a.empresaId),
    lerEntregasDoErp(a.servico, a.empresaId),
    lerVinculos(a.servico, a.empresaId),
    a.servico.from("calendario_feriado").select("dia, nome, origem"),

    a.servico.from("comercial_cliente").select("*").eq("empresa_id", a.empresaId),

    a.servico.from("pcp_entrega_retirada").select("chave, pendente, motivo, retirado_por_nome, retirado_em").eq("empresa_id", a.empresaId).limit(5000),
  ]);
  const retiradas = new Map<string, RetiradaGravada>();
  for (const r of (retiradasLidas.data ?? []) as { chave: string; pendente: number | string; motivo: string; retirado_por_nome: string | null; retirado_em: string }[]) {
    retiradas.set(r.chave, { pendente: Number(r.pendente) || 0, motivo: r.motivo, por: r.retirado_por_nome, em: r.retirado_em });
  }
  const clientes = ((clientesLidos.data ?? []) as LinhaDeCliente[]).filter((c): c is LinhaDeCliente & { cliente: string } => !!c.cliente);

  if (!entregas.dado.ok) {
    return NextResponse.json(
      { ok: false, mensagem: `Não consegui ler a carteira de pedidos no ERP: ${entregas.dado.mensagem}` } satisfies CorpoEntregasProximas,
      { status: 200, headers: SEM_CACHE }
    );
  }

  const agora = cenario.ok ? cenario.agora : new Date(Date.now() - 3 * 3_600_000);
  const hoje = hojeNaFabricaISO(agora);
  const feriados = calendarioCompleto([...FERIADOS_SEMENTE, ...((feriadosLidos.data ?? []) as Feriado[])]);
  const previsoes = cenario.ok ? previsoesDoCenario(cenario.roteiroPorOp) : {};

  const daVendaDireta = entregas.dado.itens.filter((i) => i.canal === "venda_direta");
  const pendentes = montarEntregasPendentes(daVendaDireta, (o) => previsoes[chaveOp(o)] ?? null, hoje, vinculos.porPedido);

  const infoDasOps = new Map<string, { saldo: number | null; termino: string | null }>();
  for (const i of daVendaDireta) for (const o of i.ops) infoDasOps.set(chaveOp(o.op), { saldo: o.saldo, termino: o.termino });

  const tela = montarEntregasProximas(
    pendentes,
    (op) => (cenario.ok ? (cenario.roteiroPorOp.get(chaveOp(op)) ?? null) : null),
    (op) => infoDasOps.get(chaveOp(op)) ?? { saldo: null, termino: null },
    (cliente, pendente) => minimoAceito(pendente, reguaDeEntregaDe(cadastroParaCliente(clientes, cliente))),
    hoje,
    agora,
    feriados,
    retiradas
  );

  return NextResponse.json(
    {
      ok: true,
      ...tela,
      lidoEm: entregas.gravadoEm,
      carteiraVencida: entregas.vencido,
      planoImportadoEm: cenario.ok ? cenario.importadoEm : null,
      semPlano: !cenario.ok || cenario.maquinas.length === 0,
      podeTirar: !retiradasLidas.error,
      calculadoEm: agora.toISOString(),
    } satisfies CorpoEntregasProximas,
    { status: 200, headers: SEM_CACHE }
  );
}
