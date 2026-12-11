import { NextResponse } from "next/server";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { calcularPromessa, listarItensDaPromessa } from "@/lib/pcp/promessaNoServidor";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const acesso = await acessoPapeis(["admin"], "pcp.promessa");
  if (!acesso.ok) return acesso.resposta;
  const url = new URL(req.url);
  const item = (url.searchParams.get("item") ?? "").trim();
  const r = item
    ? await calcularPromessa(acesso.servico, acesso.empresaId, {
        item,
        pecas: Number(String(url.searchParams.get("pecas") ?? "").replace(",", ".")),
        data: url.searchParams.get("data") ?? "",
      })
    : await listarItensDaPromessa(acesso.servico, acesso.empresaId);
  return NextResponse.json(r.corpo, { status: r.status, headers: SEM_CACHE });
}
