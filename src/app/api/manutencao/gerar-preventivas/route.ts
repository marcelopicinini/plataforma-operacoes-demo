import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { acessoPapeis } from "@/lib/mes/acesso";
import { chamadosDoMes } from "@/lib/manutencao/gerarMes";
import { chaveMaquina, type TarefaPlano } from "@/lib/manutencao/plano";
import {
  horasNaUltimaExecucao as calcularHorasNaUltimaExecucao,
  type LeituraDoHorimetro,
} from "@/lib/manutencao/horasDaExecucao";

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

interface LinhaPlano {
  id: string;
  setor: string | null;
  maquina: string;
  componente: string;
  servico: string | null;
  meses: number[] | null;
  horas_intervalo: number | null;
  ativo: boolean | null;
}

async function gerar(ano: number, mes: number) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const servico = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !servico) {
    return NextResponse.json({ erro: "não configurado" }, { status: 503 });
  }
  const admin = createClient(url, servico, { auth: { persistSession: false } });

  const { data: linhas, error: erroPlano } = await admin
    .from("manutencao_plano")
    .select("id, setor, maquina, componente, servico, meses, horas_intervalo, ativo")
    .eq("ativo", true);
  if (erroPlano) {
    console.error("gerar preventivas: falha ao ler o plano.", erroPlano.message);
    return NextResponse.json({ erro: "falha ao ler o plano" }, { status: 500 });
  }

  const tarefas: TarefaPlano[] = (linhas ?? []).map((r) => {
    const l = r as unknown as LinhaPlano;
    return {
      id: l.id,
      setor: l.setor ?? "",
      maquina: l.maquina,
      componente: l.componente,
      servico: l.servico ?? "",
      meses: l.meses ?? [],
      horasIntervalo: l.horas_intervalo,
      ativo: l.ativo ?? true,
    };
  });

  type JaGerado = { plano_id: string | null; plano_ids: string[] | null };
  let existentes: JaGerado[] = [];
  {
    const r = await admin
      .from("manutencao_chamados")
      .select("plano_id, plano_ids")
      .eq("plano_ano", ano)
      .eq("plano_mes", mes)
      .not("plano_id", "is", null);
    if (r.error?.code === "42703") {

      const antigo = await admin
        .from("manutencao_chamados")
        .select("plano_id")
        .eq("plano_ano", ano)
        .eq("plano_mes", mes)
        .not("plano_id", "is", null);
      if (antigo.error) {
        console.error("gerar preventivas: falha ao ler o já gerado.", antigo.error.message);
        return NextResponse.json({ erro: "falha ao conferir o mês" }, { status: 500 });
      }
      existentes = (antigo.data ?? []).map((c) => ({
        plano_id: (c as { plano_id: string }).plano_id,
        plano_ids: null,
      }));
    } else if (r.error) {
      console.error("gerar preventivas: falha ao ler o já gerado.", r.error.message);
      return NextResponse.json({ erro: "falha ao conferir o mês" }, { status: 500 });
    } else {
      existentes = (r.data ?? []) as unknown as JaGerado[];
    }
  }
  const jaGerados = new Set<string>();
  for (const c of existentes) {
    if (c.plano_id) jaGerados.add(c.plano_id);
    for (const id of c.plano_ids ?? []) jaGerados.add(id);
  }

  const { data: leituras } = await admin
    .from("manutencao_horimetro")
    .select("maquina, ano, mes, horas")
    .order("ano", { ascending: false })
    .order("mes", { ascending: false });

  const horasPorMaquina = new Map<string, number>();
  for (const l of (leituras ?? []) as { maquina: string; horas: number }[]) {
    const k = chaveMaquina(l.maquina);

    if (!horasPorMaquina.has(k)) horasPorMaquina.set(k, Number(l.horas));
  }

  type Feita = { plano_id: string | null; plano_ids?: string[] | null; realizado_em: string | null; plano_ano: number | null; plano_mes: number | null };
  let feitas: Feita[] = [];
  {
    const r = await admin
      .from("manutencao_chamados")
      .select("plano_id, plano_ids, realizado_em, plano_ano, plano_mes")
      .not("plano_id", "is", null)
      .eq("estado", "concluido");
    if (r.error?.code === "42703") {
      const antigo = await admin
        .from("manutencao_chamados")
        .select("plano_id, realizado_em, plano_ano, plano_mes")
        .not("plano_id", "is", null)
        .eq("estado", "concluido");
      feitas = (antigo.data ?? []) as unknown as Feita[];
    } else {
      feitas = (r.data ?? []) as unknown as Feita[];
    }
  }
  const horasNaUltimaExecucao = calcularHorasNaUltimaExecucao(
    tarefas,
    feitas,
    (leituras ?? []) as LeituraDoHorimetro[]
  );

  const temPlanoIds = await (async () => {
    const r = await admin.from("manutencao_chamados").select("plano_ids").limit(1);
    return r.error?.code !== "42703";
  })();

  const plano = chamadosDoMes(
    tarefas, ano, mes, jaGerados, horasPorMaquina, horasNaUltimaExecucao,
    new Date().toISOString(), temPlanoIds
  );

  if (plano.antesDaVirada) {
    return NextResponse.json({
      ano, mes, criados: 0,
      mensagem:
        "mês anterior à virada de chave: quem gerou foi o Power Automate. " +
        "A plataforma passa a gerar a partir de 09/2026.",
    });
  }

  if (plano.gerar.length === 0) {
    return NextResponse.json({
      ano, mes, criados: 0, jaExistiam: plano.jaExistiam,
      mensagem: "nada a gerar: o mês já estava completo",
    });
  }

  const { data: empresas, error: erroEmpresa } = await admin
    .from("empresas").select("id").limit(2);
  if (erroEmpresa || !empresas?.length) {
    console.error("gerar preventivas: não li `empresas`.", erroEmpresa?.message ?? "vazio");
    return NextResponse.json({ erro: "empresa não encontrada" }, { status: 500 });
  }
  if (empresas.length > 1) {

    return NextResponse.json({ erro: "mais de uma empresa cadastrada" }, { status: 500 });
  }
  const empresaId = (empresas[0] as { id: string }).id;

  let criados = 0;
  for (let i = 0; i < plano.gerar.length; i += 200) {
    const lote = plano.gerar.slice(i, i + 200).map((c) => {
      const { plano_ids, ...resto } = c;
      return temPlanoIds
        ? { ...resto, plano_ids, empresa_id: empresaId }
        : { ...resto, empresa_id: empresaId };
    });
    const { error } = await admin.from("manutencao_chamados").insert(lote);
    if (error) {

      if (error.code === "23505") {
        console.warn("gerar preventivas: corrida detectada, o índice único barrou.", error.message);
        break;
      }
      console.error("gerar preventivas: falha ao inserir.", error.message);
      return NextResponse.json(
        { erro: "falha ao gerar", criados, ano, mes },
        { status: 500 }
      );
    }
    criados += lote.length;
  }

  console.log(`gerar preventivas ${mes}/${ano}: ${criados} criados, ${plano.jaExistiam} já existiam.`);
  return NextResponse.json({
    ano, mes, criados,
    jaExistiam: plano.jaExistiam,
    porHoras: plano.porHoras,
  });
}

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const chave = process.env.CHAVE_INTEGRACAO;
  if (!cronSecret && !chave) {
    return NextResponse.json({ erro: "não configurado" }, { status: 503 });
  }

  const autorizacao = req.headers.get("authorization") ?? "";
  const cabecalho = req.headers.get("x-chave-integracao") ?? "";
  const ok =
    (cronSecret && iguais(autorizacao, `Bearer ${cronSecret}`)) ||
    (chave && iguais(cabecalho, chave));
  if (!ok) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }

  return gerar(...mesCorrente());
}

function mesCorrente(): [number, number] {
  const agora = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return [agora.getUTCFullYear(), agora.getUTCMonth() + 1];
}

export async function POST() {

  const acesso = await acessoPapeis(["admin"], "manutencao.plano", "editar");
  if (!acesso.ok) return acesso.resposta;

  return gerar(...mesCorrente());
}
