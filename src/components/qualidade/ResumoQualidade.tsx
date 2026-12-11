"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import { dataDoEnsaioISO } from "@/lib/qualidade/datas";
import { filtroDoLaudoPelaOp, opsDoLaudo } from "@/lib/qualidade/laudoPorOp";
import { validadeConferida } from "@/lib/sgq/area";
import { lerRecebidosDoCq } from "@/lib/qualidade/lerRecebidos";
import type { RecebidoParaOCq } from "@/lib/qualidade/recebidos";
import {
  chegadasPorRegistrar,
  laudosPorFazer,
  resumirEnsaios,
  DIAS_DE_LAUDO,
  DIAS_DE_REPROVACAO,
  type EnsaioDoCabecalho,
  type LinhaDoCabecalho,
  type ProduzidoDoErp,
} from "@/lib/qualidade/cabecalho";
import type { TesteComResultado } from "@/lib/qualidade/avaliar";
import { CaixaDeCabecalho } from "@/components/ui/base";

const fmt = (n: number) => n.toLocaleString("pt-BR");
const pct = (p: number | null) =>
  p === null ? "—" : `${(p * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const hojeISO = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

type L = Record<string, unknown>;

export default function ResumoQualidade() {
  const { podeVer, carregado } = usePermissoes();
  if (!carregado) return null;
  const verEnsaios = podeVer("qualidade.controle");
  const verLaudos = podeVer("qualidade.entregas");
  const verDocs = podeVer("qualidade.documentos");
  if (!verEnsaios && !verLaudos && !verDocs) return null;
  return <Cabecalho verEnsaios={verEnsaios} verLaudos={verLaudos} verDocs={verDocs} />;
}

function Lista({ linhas, total, vazio, caminho, rotuloDoResto }: { linhas: LinhaDoCabecalho[]; total: number; vazio: string; caminho: string; rotuloDoResto: string }) {
  if (!linhas.length) return <p className="mt-2 text-xs text-slate-400">{vazio}</p>;
  return (
    <ul className="mt-2 space-y-1">
      {linhas.map((l) => (
        <li key={l.id} className="flex items-baseline gap-2 text-xs">
          <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200" title={`${l.titulo}${l.detalhe ? ` · ${l.detalhe}` : ""}`}>
            <strong className="font-medium">{l.titulo}</strong>
            {l.detalhe && <span className="text-slate-500 dark:text-slate-400"> · {l.detalhe}</span>}
          </span>
          <span className="shrink-0 tabular-nums text-slate-400">{l.quando}</span>
        </li>
      ))}
      {total > linhas.length && (
        <li className="text-xs">
          {caminho ? (
            <Link href={caminho} className="text-teal-700 underline decoration-dotted hover:text-teal-800 dark:text-teal-400">
              e mais {total - linhas.length} {rotuloDoResto}
            </Link>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">e mais {total - linhas.length}</span>
          )}
        </li>
      )}
    </ul>
  );
}

function Contador({ valor, rotulo, tom = "neutro" }: { valor: number | string; rotulo: string; tom?: "vermelho" | "ambar" | "neutro" }) {
  const zero = valor === 0;
  const cor = zero
    ? "text-slate-400"
    : tom === "vermelho"
      ? "text-red-600 dark:text-red-400"
      : tom === "ambar"
        ? "text-amber-600 dark:text-amber-400"
        : "text-slate-800 dark:text-slate-100";
  return (
    <div>
      <p className={`text-base font-semibold tabular-nums ${cor}`}>{typeof valor === "number" ? fmt(valor) : valor}</p>
      <p className="text-xs text-slate-400">{rotulo}</p>
    </div>
  );
}

function Cabecalho({ verEnsaios, verLaudos, verDocs }: { verEnsaios: boolean; verLaudos: boolean; verDocs: boolean }) {
  const { escalaDe, carregado: tiposOk } = useTiposTeste();
  const [ensaios, setEnsaios] = useState<EnsaioDoCabecalho[] | null>(null);
  const [produzidos, setProduzidos] = useState<{ lista: ProduzidoDoErp[]; comLaudo: Set<string> } | null>(null);
  const [docs, setDocs] = useState<{ vencidos: number; venceLogo: number; emRevisao: number } | null>(null);

  const [recebidos, setRecebidos] = useState<RecebidoParaOCq[] | null | false>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const sb = criarClienteNavegador();
    const hoje = hojeISO();

    if (verEnsaios) {
      const corte = new Date(Date.now() - 60 * 86_400_000).toISOString();
      void sb
        .from("ensaios")
        .select("id, op, produto, familia, data_texto, testado, resultado_geral, testes")
        .gte("criado_em", corte)
        .limit(3000)
        .then(({ data, error }) => {
          if (!vivo) return;
          if (error) return setErro(`ensaios: ${error.message}`);
          setEnsaios(
            ((data ?? []) as L[]).map((r) => ({
              id: String(r.id),
              op: (r.op as string | null) ?? null,
              produto: (r.produto as string | null) ?? null,
              familia: (r.familia as string | null) ?? null,
              dataISO: dataDoEnsaioISO(r.data_texto as string | null),
              testado: (r.testado as boolean | null) !== false,
              resultadoGeral: (r.resultado_geral as string | null) ?? null,
              testes: (r.testes as TesteComResultado[]) ?? [],
            }))
          );
        });
    }

    if (verLaudos) {
      void (async () => {
        try {
          const r = await fetch("/api/dw/produzidos", { cache: "no-store" });
          const corpo = (await r.json()) as { ok?: boolean; linhas?: ProduzidoDoErp[] };
          if (!vivo || !r.ok || corpo.ok === false) return;
          const lista = corpo.linhas ?? [];
          const corte = new Date(`${hoje}T12:00:00`);
          corte.setDate(corte.getDate() - DIAS_DE_LAUDO);

          const refs = lista.filter((p) => p.ultimoDia >= corte.toISOString().slice(0, 10)).map((p) => String(p.op));
          const { data } = refs.length ? await sb.from("ensaios").select("op, outras_ops").or(filtroDoLaudoPelaOp(refs)) : { data: [] };
          if (!vivo) return;
          setProduzidos({ lista, comLaudo: new Set(((data ?? []) as { op: string | null; outras_ops: string[] | null }[]).flatMap((e) => opsDoLaudo(e.op, e.outras_ops))) });
        } catch {

        }
      })();
      void (async () => {
        const r = await lerRecebidosDoCq(sb);
        if (vivo) setRecebidos(r.ok ? r.lista : false);
      })();
    }

    if (verDocs) {
      void (async () => {
        const [vig, andamento, tipos, documentos] = await Promise.all([
          sb.from("sgq_revisao").select("documento_id, data_revisao, data_proxima_revisao").eq("status", "vigente").limit(2000),
          sb.from("sgq_revisao").select("documento_id").in("status", ["em_elaboracao", "em_aprovacao"]).limit(2000),
          sb.from("sgq_tipo").select("sigla, periodicidade_meses"),
          sb.from("sgq_documento").select("id, tipo, periodicidade_meses").eq("ativo", true).limit(2000),
        ]);
        if (!vivo || vig.error || tipos.error || documentos.error) return;
        const revDe = new Map(((vig.data ?? []) as L[]).map((r) => [String(r.documento_id), r]));
        const mesesDoTipo = new Map(((tipos.data ?? []) as L[]).map((t) => [String(t.sigla).toUpperCase(), (t.periodicidade_meses as number | null) ?? null]));
        let vencidos = 0;
        let venceLogo = 0;
        for (const d of (documentos.data ?? []) as L[]) {
          const rev = revDe.get(String(d.id)) ?? null;
          const v = validadeConferida(
            {
              periodicidadeDocumento: (d.periodicidade_meses as number | null) ?? null,
              periodicidadeTipo: mesesDoTipo.get(String(d.tipo ?? "").toUpperCase()) ?? null,
              temRevisao: rev !== null,
              dataRevisao: (rev?.data_revisao as string | null) ?? null,
              dataProximaGravada: (rev?.data_proxima_revisao as string | null) ?? null,
            },
            hoje
          );
          if (v.situacao === "vencido") vencidos++;
          else if (v.situacao === "vence_logo") venceLogo++;
        }
        setDocs({ vencidos, venceLogo, emRevisao: new Set(((andamento.data ?? []) as L[]).map((r) => String(r.documento_id))).size });
      })();
    }
    return () => {
      vivo = false;
    };
  }, [verEnsaios, verLaudos, verDocs]);

  const hoje = hojeISO();
  const e = useMemo(() => (ensaios && tiposOk ? resumirEnsaios(ensaios, escalaDe, hoje) : null), [ensaios, tiposOk, escalaDe, hoje]);
  const faltam = useMemo(() => (produzidos ? laudosPorFazer(produzidos.lista, produzidos.comLaudo, hoje) : null), [produzidos, hoje]);
  const chegadas = useMemo(() => (recebidos ? chegadasPorRegistrar(recebidos, hoje) : null), [recebidos, hoje]);

  if (erro) {
    return (
      <div className="mb-5 rounded-lg border border-red-300 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-500/10 dark:text-red-300">
        Não consegui montar o resumo da Qualidade: {erro}
      </div>
    );
  }

  return (
    <CaixaDeCabecalho className="mb-5">
      <div className="grid gap-x-8 gap-y-5 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)]">

        {verEnsaios && (
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-slate-400" title="Laudos com data neste mês (a data escrita no laudo). Veredito pela mesma conta das telas de Controle e Reprovações.">
              Ensaios do mês
            </p>
            {!e ? (
              <p className="mt-2 h-16 animate-pulse rounded bg-slate-100 dark:bg-slate-900" />
            ) : (
              <>
                <Link href="/qualidade/controle" className="mt-0.5 block text-3xl font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-100 dark:hover:text-teal-400">
                  {fmt(e.testados)} <span className="text-lg font-normal text-slate-400">testados</span>
                </Link>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {e.aprovados} aprovados
                  {e.ar > 0 && ` · ${e.ar} AR`}
                  {" "}· <span className={e.reprovados > 0 ? "font-semibold text-red-600 dark:text-red-400" : ""}>{e.reprovados} reprovados</span>
                  {e.guardados > 0 && ` · ${e.guardados} guardados (sem teste)`}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                  <Contador valor={pct(e.taxaDeReprovacao)} rotulo="de reprovação" tom={e.taxaDeReprovacao ? "vermelho" : "neutro"} />
                  <Contador valor={e.semResultado} rotulo="laudos em branco" tom="ambar" />
                </div>
              </>
            )}
          </div>
        )}

        {verEnsaios && (
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-slate-400">
              Reprovações · {DIAS_DE_REPROVACAO} dias{e ? <span className="normal-case tracking-normal text-slate-500"> ({e.reprovadosRecentes.total})</span> : null}
            </p>
            {e && (
              <Lista
                linhas={e.reprovadosRecentes.lista}
                total={e.reprovadosRecentes.total}
                vazio={`Nenhuma reprovação nos últimos ${DIAS_DE_REPROVACAO} dias.`}
                caminho="/qualidade/consulta"
                rotuloDoResto="na Consulta"
              />
            )}
          </div>
        )}

        {(verLaudos || verDocs) && (
          <div className="min-w-0">
            {verLaudos && (
              <>
                <p className="text-xs uppercase tracking-wide text-slate-400" title="OPs que entraram no estoque no ERP nos últimos 7 dias e ainda não têm laudo com o mesmo número de OP (a conta da tela Importar).">
                  Laudos por fazer · {DIAS_DE_LAUDO} dias{faltam ? <span className="normal-case tracking-normal text-slate-500"> ({faltam.total})</span> : null}
                </p>
                {faltam ? (
                  <>
                    <Lista linhas={faltam.lista} total={faltam.total} vazio="Toda OP produzida na semana já tem laudo." caminho="" rotuloDoResto="" />
                  </>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">Lendo o produzido do ERP…</p>
                )}

                <p
                  className="mt-3 text-xs uppercase tracking-wide text-slate-400"
                  title="Matérias-primas, componentes e insumos que entraram por NF no ERP nos últimos 7 dias e ainda não têm laudo nem registro de armazenar (a conta da tela Importar, seção 4)."
                >
                  Matéria-prima chegou · {DIAS_DE_LAUDO} dias{chegadas ? <span className="normal-case tracking-normal text-slate-500"> ({chegadas.total} sem laudo ou ok para armazenar)</span> : null}
                </p>
                {chegadas ? (
                  <Lista linhas={chegadas.lista} total={chegadas.total} vazio="Toda matéria-prima que chegou na semana já tem laudo ou ok para armazenar." caminho="" rotuloDoResto="" />
                ) : recebidos === false ? (
                  <p className="mt-2 text-xs text-slate-400">Não consegui ler as notas de entrada do ERP agora.</p>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">Lendo as notas de entrada do ERP…</p>
                )}
              </>
            )}
            {verDocs && docs && (
              <div className={verLaudos ? "mt-3" : ""}>
                <p className="text-xs uppercase tracking-wide text-slate-400">Documentos do SGQ</p>
                <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
                  <Contador valor={docs.vencidos} rotulo="vencidos" tom="vermelho" />
                  <Contador valor={docs.venceLogo} rotulo="vencem em 60 dias" tom="ambar" />
                  <Contador valor={docs.emRevisao} rotulo="em revisão" />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </CaixaDeCabecalho>
  );
}
