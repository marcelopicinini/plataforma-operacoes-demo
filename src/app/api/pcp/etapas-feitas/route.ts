import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { etapasFeitas, type EtapaFeita, type FotoDeMaquina } from "@/lib/pcp/etapaFeita";
import type { ItemProgramacao } from "@/lib/pcp/parse";

const JANELA_DIAS = 45;

const PAGINA = 40;

export type CorpoEtapasFeitas = { ok: false; mensagem: string } | { ok: true; porOp: Record<string, EtapaFeita[]> };

export async function GET() {

  const acesso = await acessoPapeis(["admin", "gestor", "pcp", "consulta"], ["pcp.sequenciar", "pcp.visualizar", "producao.quimicosPesador", "producao.quimicosProjetista"]);
  if (!acesso.ok) return acesso.resposta;
  const falha = (mensagem: string) => NextResponse.json({ ok: false, mensagem } satisfies CorpoEtapasFeitas, { status: 200, headers: SEM_CACHE });

  const hoje = await acesso.servico.from("programacao_pcp").select("centro, descricao, itens").eq("empresa_id", acesso.empresaId);
  if (hoje.error) return falha("A programação de hoje não pôde ser lida agora.");

  const desde = new Date(Date.now() - JANELA_DIAS * 86_400_000).toISOString().slice(0, 10);
  const fotos: FotoDeMaquina[] = [];
  for (let de = 0; ; de += PAGINA) {
    const r = await acesso.servico
      .from("programacao_snapshot")
      .select("referencia, centro, descricao, itens")
      .eq("empresa_id", acesso.empresaId)
      .gte("referencia", desde)
      .order("referencia")
      .range(de, de + PAGINA - 1);
    if (r.error) return falha("As fotos da programação não puderam ser lidas agora.");
    for (const l of r.data ?? []) {
      fotos.push({ referencia: String(l.referencia), centro: String(l.centro), descricao: String(l.descricao ?? ""), itens: ((l.itens as ItemProgramacao[]) ?? []).map((i) => ({ op: i.op, seq: i.seq })) });
    }
    if ((r.data ?? []).length < PAGINA) break;
  }

  const atuais = (hoje.data ?? []).map((l) => ({ centro: String(l.centro), descricao: String(l.descricao ?? ""), itens: ((l.itens as ItemProgramacao[]) ?? []).map((i) => ({ op: i.op, seq: i.seq })) }));
  const porOp = Object.fromEntries(etapasFeitas(fotos, atuais));
  return NextResponse.json({ ok: true, porOp } satisfies CorpoEtapasFeitas, { headers: SEM_CACHE });
}
