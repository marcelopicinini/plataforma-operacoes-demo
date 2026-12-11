import { NextResponse } from "next/server";
import { acessoPapeis, respostaDeFalha, SEM_CACHE } from "@/lib/mes/acesso";
import { lerEventos } from "@/lib/mes/ler";
import { resumirPorDia, resumirPorOpDia, resumirPorOps } from "@/lib/mes/eficiencia";
import { diaDaTv, logDeDoisDias, type DiaDoLog } from "@/lib/mes/hoje";
import { recursoDaLinha } from "@/lib/eficiencia/tipos";
import { comPrazo } from "@/lib/mes/passo";
import { chaveDoCache, lerVersaoDoMes } from "@/lib/mes/versao";
import { painelDoSensor } from "@/lib/sensores/diaDoSensor";

export const maxDuration = 60;

const passo = <T,>(nome: string, tarefa: Promise<T>) => comPrazo("mes/hoje", nome, tarefa);

const guardado = new Map<
  string,
  {
    coleta: string | null;
    painel: ReturnType<typeof diaDaTv>;

    log: DiaDoLog[];
    dia: string;
    em: number;
  }
>();

const eventosGuardados = new Map<string, { coleta: string | null; em: number; leitura: Promise<Awaited<ReturnType<typeof lerEventos>>> }>();

const PISO_DO_CACHE_MS = 3 * 60_000;

function hojeLocal(): string {
  return new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
}

function inicioDaJanela(hoje: string): string {
  const [ano, mes] = hoje.slice(0, 7).split("-").map(Number);
  const a = mes === 1 ? ano - 1 : ano;
  const m = mes === 1 ? 12 : mes - 1;
  return `${a}-${String(m).padStart(2, "0")}-01`;
}

export async function GET(req: Request) {

  try {
    return await responder(req);
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    console.error(`mes/hoje: ${mensagem}`);
    return NextResponse.json(
      { ok: false, mensagem },
      { status: 200, headers: SEM_CACHE }
    );
  }
}

async function responder(req: Request) {

  const acesso = await passo(
    "conferir o acesso (Supabase Auth + perfis)",
    acessoPapeis(["admin", "gestor", "pcp"], "eficiencia.gestao")
  );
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

    const hojeDoSensor = hojeLocal();
    const doSensor = await passo(
      "ler o sensor da plataforma (Supabase)",
      painelDoSensor(acesso.servico, acesso.empresaId, maquina, hojeDoSensor, `${inicioDaJanela(hojeDoSensor)}T00:00:00-03:00`)
    );
    if (doSensor && !doSensor.ok) {
      return NextResponse.json({ ok: false, fonte: "sensor", mensagem: doSensor.mensagem }, { status: 200, headers: SEM_CACHE });
    }
    if (doSensor) {
      return NextResponse.json(
        { ok: true, fonte: "sensor", painel: doSensor.painel, log: [], ultimaColeta: doSensor.ultimaColeta, serial: doSensor.serial },
        { status: 200, headers: SEM_CACHE }
      );
    }

    return NextResponse.json(
      { ok: true, semMes: true, maquina },
      { status: 200, headers: SEM_CACHE }
    );
  }

  const hoje = hojeLocal();

  const { data: coleta } = await passo(
    "ler a ultima coleta (Supabase)",
    (async () =>
      acesso.usuario
        .from("mes_coleta")
        .select("quando, ok")
        .order("quando", { ascending: false })
        .limit(1)
        .maybeSingle())()
  );
  const ultimaColeta = coleta
    ? { quando: coleta.quando as string, ok: coleta.ok as boolean }
    : null;

  const versao = await lerVersaoDoMes(acesso.servico, acesso.empresaId);
  const chaveAtual = chaveDoCache(versao, ultimaColeta?.quando ?? null);

  const naMemoria = guardado.get(`${acesso.empresaId}|${recurso}`);

  if (naMemoria && naMemoria.dia === hoje) {
    const mesmaColeta = naMemoria.coleta === chaveAtual;
    const aindaNovo = Date.now() - naMemoria.em < PISO_DO_CACHE_MS;
    if (mesmaColeta || aindaNovo) {
      return NextResponse.json(
        { ok: true, fonte: "mes", painel: naMemoria.painel, log: naMemoria.log, ultimaColeta, daMemoria: true },
        { status: 200, headers: SEM_CACHE }
      );
    }
  }

  const chaveDosEventos = `${acesso.empresaId}|${hoje}`;
  const comum = eventosGuardados.get(chaveDosEventos);
  const comumServe = comum && (comum.coleta === chaveAtual || Date.now() - comum.em < PISO_DO_CACHE_MS);
  let lendo: Promise<Awaited<ReturnType<typeof lerEventos>>>;
  if (comumServe) {
    lendo = comum.leitura;
  } else {
    lendo = lerEventos(acesso.servico, acesso.empresaId, {
      inicio: `${inicioDaJanela(hoje)}T00:00:00-03:00`,
      fim: `${hoje}T23:59:59-03:00`,
    });
    eventosGuardados.clear();
    eventosGuardados.set(chaveDosEventos, { coleta: chaveAtual, em: Date.now(), leitura: lendo });
    lendo.then(
      (l) => {
        if (!l.ok) eventosGuardados.delete(chaveDosEventos);
      },
      () => eventosGuardados.delete(chaveDosEventos)
    );
  }
  const leitura = await passo("ler os eventos (Supabase)", lendo);
  if (!leitura.ok) return respostaDeFalha(leitura.erro, leitura.faltaTabela);

  const dias = resumirPorDia(leitura.eventos);

  const ops = resumirPorOpDia(leitura.eventos);

  const painel = diaDaTv(dias, ops, recurso, hoje, leitura.eventos);

  const log = logDeDoisDias(dias, resumirPorOps(leitura.eventos), recurso, hoje);

  guardado.set(`${acesso.empresaId}|${recurso}`, {
    coleta: chaveAtual,
    painel,
    log,
    dia: hoje,
    em: Date.now(),
  });

  return NextResponse.json(
    { ok: true, fonte: "mes", painel, log, ultimaColeta, daMemoria: false },
    { status: 200, headers: SEM_CACHE }
  );
}
