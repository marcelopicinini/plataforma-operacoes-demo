"use client";

import { useMemo, useState } from "react";

import EficienciaProducao from "@/components/mes/EficienciaProducao";
import {
  baseDisponivel,
  janelaDaOpcao,
  NOME_DO_MES,
  OPCOES_BASE,
  type Cobertura,
  type Disponibilidade,
  type OpcaoBase,
} from "@/lib/mes/base";
import {
  filtrar,
  filtrarOps,
  resumirPeriodo,
  opMedeVelocidade,
} from "@/lib/mes/eficiencia";
import type { DiaMaquina, OpDaMaquina } from "@/lib/mes/eficiencia";
import { desviosDaMaquina, MINIMO_OPS_BASE } from "@/lib/mes/desvios";
import {
  MAQUINAS_CONFIAVEIS,
  hojeLocal,
  nomeDe,
  nf,
  pct,
} from "@/components/mes/AnaliseProducao";
import { TOLERANCIA_NA_BASE } from "@/lib/eficiencia/metricas";

import { intervaloDaColetaEmTexto } from "@/lib/mes/coletar";
import { ComAnalise, resumoDeSetups } from "./Vivo";

function janelas(hoje: string, base: OpcaoBase, livre: { de: string; ate: string } | null = null) {
  const seteDe = new Date(`${hoje}T12:00:00Z`);
  seteDe.setUTCDate(seteDe.getUTCDate() - 6);
  return {
    sete: {
      de: seteDe.toISOString().slice(0, 10),
      ate: hoje,
      rotulo: "últimos 7 dias",
    },
    atual: livre
      ? { de: livre.de, ate: livre.ate, rotulo: `${livre.de.slice(8, 10)}/${livre.de.slice(5, 7)} a ${livre.ate.slice(8, 10)}/${livre.ate.slice(5, 7)}` }
      : {
          de: `${hoje.slice(0, 7)}-01`,
          ate: hoje,
          rotulo: `${NOME_DO_MES[Number(hoje.slice(5, 7)) - 1]} até ${hoje.slice(8, 10)}/${hoje.slice(5, 7)}`,
        },
    base: janelaDaOpcao(hoje, base),
  };
}

const PADRAO_DA_BASE: OpcaoBase = 3;

const CHAVE_BASE = "eficiencia.base.v1";

function baseGuardada(): OpcaoBase {
  try {
    const cru = window.sessionStorage.getItem(CHAVE_BASE);
    const v: unknown = cru === null ? null : JSON.parse(cru);
    if (v === "ano" || v === 1 || v === 3 || v === 6) return v;
  } catch {

  }
  return PADRAO_DA_BASE;
}

function coberturaDos(dias: DiaMaquina[]): Cobertura {
  let primeiroDia: string | null = null;
  const porMes = new Map<string, Set<string>>();
  for (const d of dias) {
    if (!MAQUINAS_CONFIAVEIS.includes(d.maquina) || d.ops.length === 0) continue;
    if (primeiroDia === null || d.dia < primeiroDia) primeiroDia = d.dia;
    const m = d.dia.slice(0, 7);
    let s = porMes.get(m);
    if (!s) {
      s = new Set<string>();
      porMes.set(m, s);
    }
    for (const o of d.ops) s.add(o);
  }
  const opsPorMes: Record<string, number> = {};
  for (const [m, s] of porMes) opsPorMes[m] = s.size;
  return { primeiroDia, opsPorMes };
}

function periodoFalado(de: string, ate: string): string {
  const dia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return de.slice(0, 4) === ate.slice(0, 4)
    ? `${dia(de)} a ${dia(ate)}/${ate.slice(0, 4)}`
    : `${dia(de)}/${de.slice(0, 4)} a ${dia(ate)}/${ate.slice(0, 4)}`;
}

function SeletorDeBase({
  escolhida,
  disponibilidade,
  janela,
  onEscolher,
  children,
}: {
  escolhida: OpcaoBase;
  disponibilidade: Map<OpcaoBase, Disponibilidade>;
  janela: { de: string; ate: string; rotulo: string };
  onEscolher: (o: OpcaoBase) => void;

  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500 dark:text-slate-400">Comparar contra:</span>
        {OPCOES_BASE.map((o) => {
          const d = disponibilidade.get(o.valor) ?? { ok: true as const };
          const ativo = o.valor === escolhida;
          return (
            <button
              key={String(o.valor)}
              type="button"
              disabled={!d.ok}
              onClick={() => onEscolher(o.valor)}
              aria-pressed={ativo}
              title={d.ok ? undefined : `Sem dado: ${d.porque}`}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                !d.ok
                  ? "cursor-not-allowed border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-600"
                  : ativo
                    ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-300"
                    : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {o.botao}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        A base é <strong className="font-semibold text-slate-700 dark:text-slate-200">{janela.rotulo}</strong>{" "}
        ({periodoFalado(janela.de, janela.ate)}), sempre meses fechados. Vale para a tabela e para os avisos ⚠.
      </p>

      {OPCOES_BASE.filter((o) => disponibilidade.get(o.valor)?.ok === false).map((o) => {
        const d = disponibilidade.get(o.valor);
        return (
          <p key={String(o.valor)} className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            &ldquo;{o.botao}&rdquo; está fora: {d && !d.ok ? d.porque : ""}.
          </p>
        );
      })}
      {children}
    </div>
  );
}

function janelaDaMaquina(
  dias: DiaMaquina[],
  ops: OpDaMaquina[],
  maquina: string,
  de: string,
  ate: string
) {
  const diasF = filtrar(dias, de, ate, maquina);
  const opsF = filtrarOps(ops, de, ate, maquina);
  const resumo = resumirPeriodo(diasF);
  const setups = resumoDeSetups(diasF);

  let pecas = 0;
  let minutos = 0;
  for (const o of opsF) {
    if (!opMedeVelocidade(o)) continue;
    pecas += o.pecas;
    minutos += o.minutosProduzindo;
  }

  return {
    velocidade: minutos > 0 ? pecas / minutos : null,
    setupPorOp: resumo.ops > 0 ? setups.totalMin / resumo.ops : null,

    outrasParadasPorOp:
      resumo.ops > 0
        ? Math.max(0, (resumo.minutosParadaProducao - setups.totalMin) / resumo.ops)
        : null,
    paradaPorOp: resumo.ops > 0 ? resumo.minutosParadaPorOp : null,
    ocupacao: resumo.ocupacao > 0 ? resumo.ocupacao : null,

    pecasPorDiaTipico: resumo.diasComProducao > 0 ? resumo.pecasPorDiaTipico : null,

    loteMedio: resumo.opsApontadas > 0 ? resumo.pecas / resumo.opsApontadas : null,
    opsPorDia: resumo.diasComProducao > 0 ? resumo.ops / resumo.diasComProducao : null,
    pecas: resumo.pecas,
    ops: resumo.ops,
    diasComProducao: resumo.diasComProducao,
  };
}

type Janela = ReturnType<typeof janelaDaMaquina>;

const TOLERANCIA = TOLERANCIA_NA_BASE;

function Celula({
  valor,
  base,
  formatar,
  maiorEhMelhor,
  ehBase = false,
  neutro = false,
}: {
  valor: number | null;
  base: number | null;
  formatar: (n: number) => string;
  maiorEhMelhor: boolean;

  ehBase?: boolean;

  neutro?: boolean;
}) {
  if (valor === null) {
    return <td className="px-3 py-2 text-right text-slate-400">—</td>;
  }
  let veredito: { texto: string; classe: string } | null = null;
  if (!ehBase && base !== null && base > 0) {
    const magnitude = Math.abs(valor / base - 1);
    if (neutro) {
      veredito =
        magnitude > TOLERANCIA
          ? {
              texto: `${valor > base ? "▲" : "▼"} ${pct(magnitude)} ${valor > base ? "maior" : "menor"}`,
              classe: "text-slate-500 dark:text-slate-400",
            }
          : { texto: "= na base", classe: "text-slate-400" };
    } else {
      const desvio = (maiorEhMelhor ? 1 : -1) * (valor / base - 1);
      veredito =
        desvio > TOLERANCIA
          ? { texto: `▲ ${pct(magnitude)} melhor`, classe: "text-teal-700 dark:text-teal-400" }
          : desvio < -TOLERANCIA
            ? { texto: `▼ ${pct(magnitude)} pior`, classe: "text-amber-700 dark:text-amber-400" }
            : { texto: "= na base", classe: "text-slate-400" };
    }
  }
  return (
    <td className="px-3 py-2 text-right">
      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {formatar(valor)}
      </span>
      {veredito && (
        <span className={`ml-2 text-xs font-medium whitespace-nowrap ${veredito.classe}`}>
          {veredito.texto}
        </span>
      )}
    </td>
  );
}

function TabelaDeJanelas({
  sete,
  atual,
  base,
  rotulos,
}: {
  sete: Janela;
  atual: Janela;
  base: Janela;
  rotulos: { sete: string; atual: string; base: string };
}) {
  const linhas: {
    nome: string;
    campo:
      | "velocidade"
      | "setupPorOp"
      | "outrasParadasPorOp"
      | "paradaPorOp"
      | "ocupacao"
      | "pecasPorDiaTipico"
      | "loteMedio"
      | "opsPorDia";
    formatar: (n: number) => string;
    maiorEhMelhor: boolean;
    neutro?: boolean;
  }[] = [
    { nome: "Velocidade limpa", campo: "velocidade", formatar: (n) => `${nf(n, 1)} pç/min`, maiorEhMelhor: true },
    { nome: "Setup por OP", campo: "setupPorOp", formatar: (n) => `${nf(n)} min`, maiorEhMelhor: false },
    { nome: "Outras paradas por OP", campo: "outrasParadasPorOp", formatar: (n) => `${nf(n)} min`, maiorEhMelhor: false },
    { nome: "Parada total por OP (setup + outras)", campo: "paradaPorOp", formatar: (n) => `${nf(n)} min`, maiorEhMelhor: false },
    { nome: "Ocupação", campo: "ocupacao", formatar: (n) => pct(n), maiorEhMelhor: true },

    { nome: "Peças por dia (típico)", campo: "pecasPorDiaTipico", formatar: (n) => `${nf(n)} pç`, maiorEhMelhor: true },

    { nome: "Lote médio", campo: "loteMedio", formatar: (n) => `${nf(n)} pç`, maiorEhMelhor: true, neutro: true },
    { nome: "OPs por dia", campo: "opsPorDia", formatar: (n) => nf(n, 1), maiorEhMelhor: true, neutro: true },
  ];

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
            <th className="px-3 py-2">Indicador</th>
            <th className="px-3 py-2 text-right">{rotulos.sete}</th>
            <th className="px-3 py-2 text-right">{rotulos.atual}</th>
            <th className="px-3 py-2 text-right">
              {rotulos.base} <span className="normal-case text-slate-500">(a base do %)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.nome} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
              <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{l.nome}</td>
              <Celula valor={sete[l.campo]} base={base[l.campo]} formatar={l.formatar} maiorEhMelhor={l.maiorEhMelhor} neutro={l.neutro} />
              <Celula valor={atual[l.campo]} base={base[l.campo]} formatar={l.formatar} maiorEhMelhor={l.maiorEhMelhor} neutro={l.neutro} />
              <Celula valor={base[l.campo]} base={null} formatar={l.formatar} maiorEhMelhor={l.maiorEhMelhor} ehBase />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-400 dark:border-slate-800">
        Bases: {sete.ops} OPs nos 7 dias · {atual.ops} OPs no mês ({nf(atual.pecas)} pç em{" "}
        {atual.diasComProducao} dias) · {base.ops} OPs na base histórica. Fora de ±
        {nf(TOLERANCIA * 100, 1)}% vira melhor/pior; dentro é &ldquo;na base&rdquo;.
      </p>
    </div>
  );
}

export default function VisaoGeralVivo() {
  return <ComAnalise partes={["dias", "ops"]}>{(r) => <Conteudo dias={r.dias!} ops={r.ops!} />}</ComAnalise>;
}

function Conteudo({ dias, ops }: { dias: DiaMaquina[]; ops: OpDaMaquina[] }) {
  const hoje = hojeLocal();
  const [escolha, setEscolha] = useState<OpcaoBase>(baseGuardada);
  const [livre, setLivre] = useState<{ de: string; ate: string } | null>(null);

  const primeiroDia = useMemo(() => dias.reduce((m, d) => (d.dia < m ? d.dia : m), hoje), [dias, hoje]);

  const cobertura = useMemo(() => coberturaDos(dias), [dias]);

  const disponibilidade = useMemo(() => {
    const m = new Map<OpcaoBase, Disponibilidade>();
    for (const o of OPCOES_BASE) {
      m.set(o.valor, baseDisponivel(janelaDaOpcao(hoje, o.valor), cobertura, MINIMO_OPS_BASE));
    }
    return m;
  }, [hoje, cobertura]);

  const escolhida: OpcaoBase = disponibilidade.get(escolha)?.ok
    ? escolha
    : (OPCOES_BASE.find((o) => disponibilidade.get(o.valor)?.ok)?.valor ?? 1);

  const j = useMemo(() => janelas(hoje, escolhida, livre), [hoje, escolhida, livre]);

  function escolher(o: OpcaoBase) {
    setEscolha(o);
    try {
      window.sessionStorage.setItem(CHAVE_BASE, JSON.stringify(o));
    } catch {

    }
  }

  const maquinas = useMemo(
    () =>
      MAQUINAS_CONFIAVEIS.map((maquina) => ({
        maquina,

        avisos: desviosDaMaquina(
          dias.filter((d) => d.maquina === maquina),
          hoje,
          escolhida
        ),
        sete: janelaDaMaquina(dias, ops, maquina, j.sete.de, j.sete.ate),
        atual: janelaDaMaquina(dias, ops, maquina, j.atual.de, j.atual.ate),
        base: janelaDaMaquina(dias, ops, maquina, j.base.de, j.base.ate),
      })),
    [dias, ops, hoje, j, escolhida]
  );

  return (
    <div className="space-y-6">
      <SeletorDeBase
        escolhida={escolhida}
        disponibilidade={disponibilidade}
        janela={j.base}
        onEscolher={escolher}
      >
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
        <span className="text-slate-500 dark:text-slate-400">Período analisado:</span>
        {([[false, "Este mês"], [true, "Livre"]] as const).map(([ehLivre, rotulo]) => (
          <button
            key={rotulo}
            type="button"
            aria-pressed={!!livre === ehLivre}
            onClick={() => setLivre(ehLivre ? livre ?? { de: `${hoje.slice(0, 7)}-01`, ate: hoje } : null)}
            className={`rounded-md border px-3 py-1 transition ${
              !!livre === ehLivre
                ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {rotulo}
          </button>
        ))}
        {livre && (
          <>
            <input type="date" value={livre.de} min={primeiroDia} max={hoje} onChange={(e) => e.target.value && setLivre({ de: e.target.value, ate: livre.ate < e.target.value ? e.target.value : livre.ate })} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            <span className="text-slate-400">a</span>
            <input type="date" value={livre.ate} min={livre.de} max={hoje} onChange={(e) => e.target.value && setLivre({ de: livre.de, ate: e.target.value })} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          </>
        )}
        <span className="ml-auto text-xs text-slate-400">{j.atual.rotulo}, contra a base ({j.base.rotulo})</span>
      </div>
      </SeletorDeBase>

      {maquinas.map(({ maquina, avisos, sete, atual, base }) => (
        <section key={maquina} className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {nomeDe(maquina)}
            </h2>
            <span className="text-xs text-slate-400">
              % sempre contra a base histórica ({j.base.rotulo})
            </span>
          </div>

          {avisos.length > 0 && (
            <div className="space-y-2">
              {avisos.map((a) => (
                <div
                  key={a.metrica}
                  className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-700/60 dark:bg-amber-950/40"
                >
                  <span className="font-semibold text-amber-900 dark:text-amber-200">
                    ⚠ {a.rotulo} piorou {pct(a.piora)}
                  </span>
                  <span className="text-amber-800 dark:text-amber-300">
                    {nf(a.recente, 1)} {a.unidade} nos {a.rotuloRecente} contra {nf(a.base, 1)} em{" "}
                    {a.rotuloBase}
                  </span>
                  <span className="text-xs text-amber-700/80 dark:text-amber-400/80">
                    {a.opsRecente} OPs recentes x {a.opsBase} na base
                  </span>
                </div>
              ))}
            </div>
          )}

          <TabelaDeJanelas
            sete={sete}
            atual={atual}
            base={base}
            rotulos={{ sete: j.sete.rotulo, atual: j.atual.rotulo, base: j.base.rotulo }}
          />
        </section>
      ))}

      <p className="text-xs text-slate-400">
        Fonte: apontamento automático do MES (sensor das linhas), coletado{" "}
        {intervaloDaColetaEmTexto()}.
        Peça boa por regras de física (a peça precisa caber no tempo produzindo), validadas contra o relatório do próprio MES. Os avisos de piora (⚠) usam o próprio motor deles — últimos 7 dias contra{" "}
        {j.base.rotulo}, incluindo motivo a motivo — e podem acender antes de a tabela acusar;
        silêncio é o estado bom.
      </p>

      <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Conferência contra o MES
        </h2>
        <p className="mb-4 mt-1 text-sm text-slate-500 dark:text-slate-400">
          Cada número com o denominador junto, para dar para conferir contra a fábrica.{" "}
          <strong>Este bloco tem recorte próprio</strong>, no seletor abaixo — ele não segue o
          período escolhido no topo da página.
        </p>
        <EficienciaProducao />
      </section>
    </div>
  );
}
