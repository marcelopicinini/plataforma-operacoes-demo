import { NextResponse } from "next/server";
import { acessoPapeis, respostaDeFalha, SEM_CACHE } from "@/lib/mes/acesso";
import { lerEventos } from "@/lib/mes/ler";
import {
  discordanciasDeQuantidade,
  fatiarPorHora,
  resumirPorDia,
  resumirPorOps,
} from "@/lib/mes/eficiencia";
import { opsImplausiveis } from "@/lib/mes/paradas";
import { chaveDoCache, lerVersaoDoMes } from "@/lib/mes/versao";

export const maxDuration = 60;

type Resumo = {
  dias: ReturnType<typeof resumirPorDia>;
  fatias: ReturnType<typeof fatiarPorHora>;
  ops: ReturnType<typeof resumirPorOps>;
  opsRecusadas: number;
  discordancias: ReturnType<typeof discordanciasDeQuantidade>;
  eventos: number;
  paginas: number;
  truncado: boolean;
  calculadoEm: string;
  msDeLeitura: number;
};

const guardado = new Map<string, { coleta: string | null; quando: number; resumo: Resumo }>();

const PRAZO_MAXIMO_MS = 15 * 60_000;

const TABELA_RESUMO = "mes_resumo";

const PARTES_GUARDADAS = ["dias", "fatias", "ops", "leve"] as const;

type Servico = Parameters<typeof lerEventos>[0];

async function resumoDoBanco(
  servico: Servico,
  empresaId: string,
  coleta: string | null,
  partes: readonly string[]
): Promise<{ resumo: Partial<Resumo>; completo: boolean } | null> {

  const querPartes = [...new Set([...partes, "leve"])];
  const r = await servico
    .from(TABELA_RESUMO)
    .select("parte, dado, coleta")
    .eq("empresa_id", empresaId)
    .in("parte", querPartes);

  if (r.error || !r.data || r.data.length !== querPartes.length) return null;

  const junta: Record<string, unknown> = {};
  for (const linha of r.data as { parte: string; dado: string; coleta: string | null }[]) {

    if ((linha.coleta ?? null) !== coleta) return null;
    try {
      const valor = JSON.parse(linha.dado);
      if (linha.parte === "leve") Object.assign(junta, valor);
      else junta[linha.parte] = valor;
    } catch {
      return null;
    }
  }

  for (const p of partes) if (junta[p] === undefined) return null;

  const completo = PARTES_GUARDADAS.every((p) => p === "leve" || junta[p] !== undefined);
  return { resumo: junta as Partial<Resumo>, completo };
}

async function guardarNoBanco(
  servico: Servico,
  empresaId: string,
  coleta: string | null,
  resumo: Resumo
): Promise<void> {
  const { dias, fatias, ops, ...leve } = resumo;
  const linhas = [
    { parte: "dias", dado: JSON.stringify(dias) },
    { parte: "fatias", dado: JSON.stringify(fatias) },
    { parte: "ops", dado: JSON.stringify(ops) },
    { parte: "leve", dado: JSON.stringify(leve) },
  ].map((l) => ({
    ...l,
    empresa_id: empresaId,
    coleta,
    calculado_em: new Date().toISOString(),
  }));
  await servico.from(TABELA_RESUMO).upsert(linhas, { onConflict: "empresa_id,parte" });
}

export async function GET(req: Request) {

  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.geral");
  if (!acesso.ok) return acesso.resposta;

  const recarregar = new URL(req.url).searchParams.get("recarregar") === "1";

  const { data: coleta } = await acesso.usuario
    .from("mes_coleta")
    .select("quando, ok, eventos_novos, mensagem")
    .order("quando", { ascending: false })
    .limit(1)
    .maybeSingle();

  const ultimaColeta = coleta
    ? {
        quando: coleta.quando as string,
        ok: coleta.ok as boolean,
        novos: coleta.eventos_novos as number | null,
        mensagem: coleta.mensagem as string | null,
      }
    : null;

  const versao = recarregar ? null : await lerVersaoDoMes(acesso.servico, acesso.empresaId);
  const coletaAtual = chaveDoCache(versao, ultimaColeta?.quando ?? null);

  const naMemoria = guardado.get(acesso.empresaId);
  const serve =
    !recarregar &&
    naMemoria !== undefined &&
    naMemoria.coleta === coletaAtual &&
    Date.now() - naMemoria.quando < PRAZO_MAXIMO_MS;

  const pedidas = partesPedidas(req);
  const grandesPedidas: readonly string[] = pedidas ? [...pedidas] : PARTES_GRANDES;

  let resumo: Partial<Resumo>;
  let veioDoBanco = false;
  const doBanco =
    serve || recarregar
      ? null
      : await resumoDoBanco(acesso.servico, acesso.empresaId, coletaAtual, grandesPedidas);

  if (serve && naMemoria) {
    resumo = naMemoria.resumo;
  } else if (doBanco) {
    resumo = doBanco.resumo;
    veioDoBanco = true;

    if (doBanco.completo) {
      guardado.set(acesso.empresaId, {
        coleta: coletaAtual,
        quando: Date.now(),
        resumo: doBanco.resumo as Resumo,
      });
    }
  } else {
    const comecou = Date.now();
    const leitura = await lerEventos(acesso.servico, acesso.empresaId);
    if (!leitura.ok) return respostaDeFalha(leitura.erro, leitura.faltaTabela);

    const dias = resumirPorDia(leitura.eventos);

    const fatias = fatiarPorHora(leitura.eventos);
    const ops = resumirPorOps(leitura.eventos);
    const opsRecusadas = opsImplausiveis(leitura.eventos).size;

    const discordancias = discordanciasDeQuantidade(leitura.eventos, 10);

    resumo = {
      dias,
      fatias,
      ops,
      opsRecusadas,
      discordancias,
      eventos: leitura.eventos.length,
      paginas: leitura.paginas,
      truncado: leitura.truncado,
      calculadoEm: new Date().toISOString(),
      msDeLeitura: Date.now() - comecou,
    };

    const inteiro: Resumo = resumo as Resumo;

    if (!inteiro.truncado) {
      guardado.set(acesso.empresaId, {
        coleta: coletaAtual,
        quando: Date.now(),
        resumo: inteiro,
      });

      void guardarNoBanco(acesso.servico, acesso.empresaId, coletaAtual, inteiro).catch(() => {

      });
    }
  }

  return NextResponse.json(

    {
      ok: true,
      ...recortar(resumo, pedidas),
      daMemoria: serve,
      daTabela: veioDoBanco,
      ultimaColeta,
    },
    { status: 200, headers: SEM_CACHE }
  );
}

const PARTES_GRANDES = ["dias", "fatias", "ops"] as const;
type ParteGrande = (typeof PARTES_GRANDES)[number];

const SO_O_LEVE = "nenhuma";

function partesPedidas(req: Request): Set<ParteGrande> | null {
  const cru = new URL(req.url).searchParams.get("partes");
  if (!cru) return null;

  if (cru.trim() === SO_O_LEVE) return new Set<ParteGrande>();
  const pedidas = cru
    .split(",")
    .map((p) => p.trim())
    .filter((p): p is ParteGrande => (PARTES_GRANDES as readonly string[]).includes(p));
  return pedidas.length ? new Set(pedidas) : null;
}

function recortar(resumo: Partial<Resumo>, partes: Set<ParteGrande> | null): Partial<Resumo> {
  if (!partes) return resumo;
  const saida: Partial<Resumo> = { ...resumo };
  for (const p of PARTES_GRANDES) if (!partes.has(p)) delete saida[p];
  return saida;
}
