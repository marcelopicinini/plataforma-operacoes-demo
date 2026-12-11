import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";

export const dynamic = "force-dynamic";

const RECURSOS = ["manutencao.tecnico", "manutencao.painel", "manutencao.plano", "manutencao.solicitacoes", "manutencao.nr"];

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin"], RECURSOS);
  if (!acesso.ok) return acesso.resposta;
  const { servico, usuario, empresaId } = acesso;

  const chamadoId = new URL(req.url).searchParams.get("chamado");
  if (!chamadoId) return NextResponse.json({ erro: "Falta o chamado." }, { status: 400 });

  const c = await usuario.from("manutencao_chamados").select("origem_id").eq("id", chamadoId).maybeSingle();
  const origem = String(c.data?.origem_id ?? "");
  if (!origem.startsWith("nr:")) return NextResponse.json({ fotos: [] });

  const e = await servico.from("nr_pendencia_etapa").select("pendencia_id").eq("id", origem.slice(3)).eq("empresa_id", empresaId).maybeSingle();
  if (!e.data?.pendencia_id) return NextResponse.json({ fotos: [] });

  const a = await servico
    .from("nr_anexo")
    .select("id, nome, caminho, momento, enviado_em")
    .eq("empresa_id", empresaId)
    .eq("tabela", "nr_pendencia")
    .eq("registro_id", e.data.pendencia_id as string)
    .in("momento", ["antes", "depois"])
    .order("enviado_em");
  if (a.error) return NextResponse.json({ fotos: [], erro: a.error.message });

  const fotos = [];
  for (const x of a.data ?? []) {
    const s = await servico.storage.from("nr-anexos").createSignedUrl(String(x.caminho), 600);
    if (s.data?.signedUrl) fotos.push({ id: x.id, nome: x.nome, momento: x.momento, url: s.data.signedUrl });
  }
  return NextResponse.json({ fotos }, { headers: { "Cache-Control": "no-store" } });
}
