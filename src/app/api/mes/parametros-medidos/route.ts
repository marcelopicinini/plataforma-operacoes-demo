import { NextResponse } from "next/server";
import { acessoPapeis, respostaDeFalha, SEM_CACHE } from "@/lib/mes/acesso";
import { lerEventos } from "@/lib/mes/ler";
import { resumirPorOps } from "@/lib/mes/eficiencia";
import { medirParametros, type ParametrosMedidos } from "@/lib/mes/parametrosMedidos";
import { familiasDaMaquina, type FamiliaMedida } from "@/lib/mes/velocidadeDaFamilia";
import { velocidadePorProduto } from "@/lib/mes/eficiencia";
import { padroesDe, type PadraoDaFamilia } from "@/lib/eficiencia/metaTeorica";
import { recursoDaLinha } from "@/lib/eficiencia/tipos";
import { horaParaMinutos, JORNADA_PADRAO } from "@/lib/pcp/jornada";
import { comPrazo } from "@/lib/mes/passo";

export const maxDuration = 60;

export const DIAS_DE_JANELA = 60;

function hojeLocal(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

function diasAtras(hoje: string, dias: number): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

const passo = <T,>(nome: string, tarefa: Promise<T>) =>
  comPrazo("mes/parametros-medidos", nome, tarefa);

const guardado = new Map<
  string,
  { em: number; dia: string; corpo: unknown }
>();
const VALIDADE_MS = 5 * 60_000;

const RECURSOS_QUE_LEEM = [
  "pcp.sequenciar",
  "pcp.visualizar",
  "pcp.tv",
  "eficiencia.gestao",
  "eficiencia.metas",
];

export async function GET() {
  const acesso = await passo(
    "conferir o acesso (Supabase Auth + perfis)",
    acessoPapeis(["admin", "gestor", "pcp"], RECURSOS_QUE_LEEM)
  );
  if (!acesso.ok) return acesso.resposta;

  const chave = acesso.empresaId;
  const naMemoria = guardado.get(chave);
  if (naMemoria && naMemoria.dia === hojeLocal() && Date.now() - naMemoria.em < VALIDADE_MS) {
    return NextResponse.json(naMemoria.corpo, { status: 200, headers: SEM_CACHE });
  }

  const { data: maquinas, error: erroParams } = await acesso.usuario
    .from("parametros_maquina")
    .select("centro, descricao, hora_inicio, jornada_horas");
  if (erroParams) {
    return NextResponse.json(
      { ok: false, mensagem: `não li os parâmetros: ${erroParams.message}` },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const comMes = (maquinas ?? [])
    .map((m) => ({
      centro: m.centro as string,
      descricao: m.descricao as string,
      recurso: recursoDaLinha((m.descricao as string) ?? ""),
      inicioMin: horaParaMinutos((m.hora_inicio as string) ?? JORNADA_PADRAO.horaInicio),
      jornadaMin:
        Math.max(1, Number(m.jornada_horas ?? JORNADA_PADRAO.jornadaHoras)) * 60,
    }))
    .filter((m): m is typeof m & { recurso: string } => m.recurso !== null);

  if (comMes.length === 0) {
    return NextResponse.json(
      { ok: true, medidos: {}, aviso: "nenhuma máquina configurada tem MES" },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const hoje = hojeLocal();
  const inicio = diasAtras(hoje, DIAS_DE_JANELA);
  const leitura = await passo(
    "ler os eventos do MES (Supabase)",
    lerEventos(acesso.servico, acesso.empresaId, {
      inicio: `${inicio}T00:00:00-03:00`,
      fim: `${hoje}T23:59:59-03:00`,
    })
  );
  if (!leitura.ok) return respostaDeFalha(leitura.erro, leitura.faltaTabela);

  const ops = resumirPorOps(leitura.eventos);

  const medidos: Record<string, ParametrosMedidos> = {};

  const familias: Record<string, FamiliaMedida[]> = {};

  const padroes: Record<string, PadraoDaFamilia[]> = {};
  for (const m of comMes) {
    const pecasPorOp = new Map(
      ops
        .filter((o) => o.maquina === m.recurso)
        .map((o) => [o.ordem, { pecas: o.pecas, minutosProduzindo: o.minutosProduzindo }])
    );
    medidos[m.centro] = medirParametros(
      leitura.eventos,
      m.recurso,
      { inicioMin: m.inicioMin, fimMin: m.inicioMin + m.jornadaMin },
      pecasPorOp
    );
    familias[m.centro] = familiasDaMaquina(ops, m.recurso);
    padroes[m.centro] = padroesDe(
      velocidadePorProduto(ops.filter((o) => o.maquina === m.recurso)).produtos
    );
  }

  const corpo = { ok: true, medidos, familias, padroes, janela: { de: inicio, ate: hoje } };
  guardado.set(chave, { em: Date.now(), dia: hoje, corpo });

  return NextResponse.json(corpo, { status: 200, headers: SEM_CACHE });
}
