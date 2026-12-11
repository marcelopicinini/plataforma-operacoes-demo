export const maxDuration = 300;

import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { comCache } from "@/lib/cache/compartilhado";
import { estadoDoCache, leituraDireta, recalcularPedido, SERVIR_VENCIDO } from "@/lib/cache/erp";
import { consultar } from "@/lib/dw/cliente";
import {
  chaveDasMaquinas,
  compactarMaquinas,
  sqlNomesDasMaquinas,
  sqlOperacoesPorMaquina,
  type AnoDasMaquinas,
  type OperacaoLida,
} from "@/lib/dw/maquinasErp";

const semCache = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;

const VALIDADE_DO_ANO_CORRENTE_MS = 30 * 60 * 1000;
const VALIDADE_DO_ANO_FECHADO_MS = 24 * 60 * 60 * 1000;

const PRIMEIRO_ANO = 2024;

function hojeBr(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

type LeituraDoAno = ({ ok: true } & AnoDasMaquinas) | { ok: false; mensagem: string; oQueFazer?: string };

export type CorpoDasMaquinas =
  | { ok: false; mensagem: string; oQueFazer?: string }
  | { ok: true; hoje: string; dado: AnoDasMaquinas; lidoEm: string | null; aviso?: string };

export async function GET(req: Request) {
  const recalcular = recalcularPedido(req);
  const acesso = await acessoPapeis([], "eficiencia.maquinas");
  if (!acesso.ok) return acesso.resposta;

  const hoje = hojeBr();
  const corrente = Number(hoje.slice(0, 4));
  const pedido = Number(new URL(req.url).searchParams.get("ano"));
  const ano = Number.isInteger(pedido) && pedido >= PRIMEIRO_ANO && pedido <= corrente ? pedido : corrente;
  const fechado = ano < corrente;
  const ler = () => lerAno(ano, fechado ? `${ano}-12-31` : hoje);

  const r =
    acesso.servico && acesso.empresaId
      ? await comCache<LeituraDoAno>(
          acesso.servico,
          {
            empresaId: acesso.empresaId,
            chave: chaveDasMaquinas(ano),
            validadeMs: fechado ? VALIDADE_DO_ANO_FECHADO_MS : VALIDADE_DO_ANO_CORRENTE_MS,
            recalcular: fechado ? false : recalcular,

            guardarSe: (c) => c.ok === true,
            ...SERVIR_VENCIDO,
          },
          ler
        )
      : leituraDireta(await ler());
  const estado = estadoDoCache(r, (f) => (f.ok ? undefined : f.mensagem));
  const d = r.dado;
  const corpo: CorpoDasMaquinas = d.ok
    ? {
        ok: true,
        hoje,
        dado: { ano: d.ano, ate: d.ate, centros: d.centros, nomes: d.nomes, itens: d.itens, linhas: d.linhas },
        lidoEm: estado.lidoEm ?? null,
        aviso: estado.aviso,
      }
    : { ok: false, mensagem: d.mensagem, oQueFazer: d.oQueFazer ?? "A próxima passada do coletor da fábrica lê de novo." };
  return NextResponse.json({ ...corpo, cache: estado }, { status: 200, headers: semCache });
}

async function lerAno(ano: number, ate: string): Promise<LeituraDoAno> {

  const fim = new Date(`${ate}T12:00:00Z`);
  fim.setUTCDate(fim.getUTCDate() + 1);
  const r = await consultar<OperacaoLida>(sqlOperacoesPorMaquina(`${ano}-01-01`, fim.toISOString().slice(0, 10)), process.env);
  if (!r.ok) return { ok: false, mensagem: r.diagnostico, oQueFazer: r.oQueFazer };

  const n = await consultar<{ centro: string; nome: string }>(sqlNomesDasMaquinas(), process.env);
  const nomes: Record<string, string> = {};
  if (n.ok) for (const l of n.linhas) if (l.centro) nomes[String(l.centro).trim()] = String(l.nome ?? "").trim();
  return { ok: true, ...compactarMaquinas(ano, ate, r.linhas, nomes) };
}
