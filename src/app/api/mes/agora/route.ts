import { NextResponse } from "next/server";
import { simulacaoAtual } from "@/lib/fabrica/servidor";
import { acessoPapeis, SEM_CACHE } from "@/lib/mes/acesso";
import { recursoDaLinha } from "@/lib/eficiencia/tipos";
import { MINIMO_PADRAO_M_MIN } from "@/lib/mes/eficiencia";
import { agoraDoSensor } from "@/lib/sensores/diaDoSensor";

export const maxDuration = 15;

type Agora = {
  situacao: "produzindo" | "parada" | "outro";
  ordem: string | null;
  item: string | null;
  motivo: string | null;

  desde: string;
  padraoDoItem: number | null;
};

export async function GET(req: Request) {
  try {
    return await responder(req);
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    console.error(`mes/agora: ${mensagem}`);

    return NextResponse.json({ ok: false, mensagem }, { status: 200, headers: SEM_CACHE });
  }
}

async function responder(req: Request) {
  const acesso = await acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.gestao");
  if (!acesso.ok) return acesso.resposta;

  const maquina = new URL(req.url).searchParams.get("maquina")?.trim();
  if (!maquina) {
    return NextResponse.json(
      { ok: false, mensagem: "informe a máquina" },
      { status: 400, headers: SEM_CACHE }
    );
  }

  const recurso = recursoDaLinha(maquina);
  if (recurso === null) {

    const doSensor = await agoraDoSensor(acesso.servico, acesso.empresaId, maquina);
    if (doSensor && !doSensor.ok) {
      return NextResponse.json({ ok: false, fonte: "sensor", mensagem: doSensor.mensagem }, { status: 200, headers: SEM_CACHE });
    }
    if (doSensor) {
      return NextResponse.json({ ok: true, fonte: "sensor", agora: doSensor.agora, maquina }, { status: 200, headers: SEM_CACHE });
    }
    return NextResponse.json(
      { ok: true, semMes: true, maquina },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const sim = await simulacaoAtual();
  const doRecurso = sim.eventos.filter((x) => x.recurso === recurso);
  const data = doRecurso.length ? [doRecurso[doRecurso.length - 1]] : [];
  const error = null as { message: string } | null;

  if (error) {
    return NextResponse.json(
      { ok: false, mensagem: `não consegui ler o status: ${error.message}` },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const e = data?.[0];
  if (!e) {

    return NextResponse.json(
      { ok: true, agora: null, maquina },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const estado = (e.estado ?? "").toUpperCase();
  const padrao = Number(e.performance_padrao ?? 0);
  const agora: Agora = {
    situacao: estado === "PRODUCAO" ? "produzindo" : estado === "PARADA" ? "parada" : "outro",
    ordem: (e.ordem ?? "").trim() || null,
    item: (e.item ?? "").trim() || null,
    motivo: estado === "PARADA" ? (e.parada_nome ?? "").trim() || null : null,
    desde: e.inicio,

    padraoDoItem: Number.isFinite(padrao) && padrao >= MINIMO_PADRAO_M_MIN ? padrao : null,
  };

  return NextResponse.json({ ok: true, fonte: "mes", agora, maquina }, { status: 200, headers: SEM_CACHE });
}
