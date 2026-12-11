"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CEP, REGRAS, formatarIndice, type Caracteristica } from "@/lib/qualidade/capacidade";
import { dataBr } from "@/lib/formato";
import { ESTILO_TOOLTIP, ESTILO_TOOLTIP_ITEM, ESTILO_TOOLTIP_ROTULO } from "@/components/ui/estiloDeGrafico";

const COR_PONTO = "#0d9488";
const COR_ALARME = "#d97706";
const COR_REPROVADO = "#dc2626";
const COR_PROCESSO = "#64748b";

interface Ponto {
  i: number;
  valor: number;
  rotulo: string;
  numero: string;
  produto: string | null;
  op: string | null;
  reprovada: boolean;
  emAlarme: boolean;
}

const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export default function GraficoDeControle({
  caracteristica: c,
  abrirLaudo,
}: {
  caracteristica: Caracteristica;
  abrirLaudo?: (id: string, rotulo: string) => void;
}) {
  const { indices: ix, limites } = c;
  const ativos = c.alarmes.filter((a) => a.ativo);
  const emAlarme = new Set(ativos.filter((a) => a.rumoAoLimite).flatMap((a) => a.pontos));
  const pontos: Ponto[] = c.medicoes.map((m, i) => ({
    i,
    valor: m.valor,
    rotulo: dataBr(m.dia),
    numero: m.numero,
    produto: m.produto,
    op: m.op,
    reprovada: m.reprovada,
    emAlarme: emAlarme.has(i),
  }));
  const temIndice = ix.semIndice === null;
  const lsc = ix.media + 3 * ix.sigmaCurto;
  const lic = ix.media - 3 * ix.sigmaCurto;
  const tudo = [...pontos.map((p) => p.valor), ...(temIndice ? [lsc, lic] : []), ...(limites.lie !== null ? [limites.lie] : []), ...(limites.lse !== null ? [limites.lse] : [])];
  const folga = (Math.max(...tudo) - Math.min(...tudo)) * 0.08 || 1;
  const dominio: [number, number] = [Math.min(...tudo) - folga, Math.max(...tudo) + folga];
  const laudosEmAlarme = c.medicoes.filter((_, i) => emAlarme.has(i) && c.medicoes[i].ensaioId);

  return (
    <div className="space-y-3">
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pontos} margin={{ top: 12, right: 56, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b833" />
            <XAxis dataKey="i" tickFormatter={(i: number) => pontos[i]?.rotulo ?? ""} tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis domain={dominio} tick={{ fontSize: 11 }} tickFormatter={(v: number) => num(v)} width={56} />
            <Tooltip content={<Caixinha />} />
            {limites.lie !== null && (
              <ReferenceLine y={limites.lie} stroke={COR_REPROVADO} strokeDasharray="6 3" label={{ value: `mín. ${num(limites.lie)}`, position: "right", fontSize: 11, fill: COR_REPROVADO }} />
            )}
            {limites.lse !== null && (
              <ReferenceLine y={limites.lse} stroke={COR_REPROVADO} strokeDasharray="6 3" label={{ value: `máx. ${num(limites.lse)}`, position: "right", fontSize: 11, fill: COR_REPROVADO }} />
            )}
            {temIndice && (
              <>
                <ReferenceLine y={ix.media} stroke={COR_PROCESSO} label={{ value: "média", position: "right", fontSize: 11, fill: COR_PROCESSO }} />
                <ReferenceLine y={lsc} stroke={COR_PROCESSO} strokeDasharray="2 3" label={{ value: "+3σ", position: "right", fontSize: 11, fill: COR_PROCESSO }} />
                <ReferenceLine y={lic} stroke={COR_PROCESSO} strokeDasharray="2 3" label={{ value: "−3σ", position: "right", fontSize: 11, fill: COR_PROCESSO }} />
              </>
            )}
            <Line
              type="linear"
              dataKey="valor"
              stroke={COR_PONTO}
              strokeWidth={1.5}
              isAnimationActive={false}
              dot={(p: { cx?: number; cy?: number; index?: number; payload?: Ponto }) => {
                const d = p.payload;
                if (p.cx === undefined || p.cy === undefined || !d) return <g key={p.index} />;
                const cor = d.reprovada ? COR_REPROVADO : d.emAlarme ? COR_ALARME : COR_PONTO;
                const r = d.reprovada || d.emAlarme ? 5 : 3;
                return <circle key={p.index} cx={p.cx} cy={p.cy} r={r} fill={cor} stroke="var(--background, #fff)" strokeWidth={1.5} />;
              }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <Legenda cor={COR_PONTO} texto="laudo" />
        <Legenda cor={COR_ALARME} texto="laudo que forma um alarme" />
        <Legenda cor={COR_REPROVADO} texto="laudo reprovado" />
        <span>tracejado vermelho: a especificação · cinza: a média e ±3σ do processo</span>
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="space-y-1 text-slate-600 dark:text-slate-300">
          <p>
            <strong>{ix.n}</strong> laudos mais recentes (de {c.total}), de {dataBr(c.medicoes[0]?.dia)} a {dataBr(c.ultimaMedicao)}.
            {ix.amostraCurta && ` Amostra curta: com menos de ${CEP.amostraMinima} laudos o índice ainda oscila muito.`}
          </p>
          {temIndice ? (
            <>
              <p>
                Média {num(ix.media)} · σ de curto prazo {num(ix.sigmaCurto)} (de um laudo para o seguinte) · σ global {num(ix.sigmaGlobal)} (o período todo).
              </p>
              <p>
                Cp {formatarIndice(ix.cp)} · <strong>Cpk {formatarIndice(ix.cpk)}</strong> · Pp {formatarIndice(ix.pp)} · Ppk {formatarIndice(ix.ppk)}
                {ix.unilateral && " · especificação só de " + (ix.unilateral === "inferior" ? "mínimo" : "máximo") + ": Cp e Pp não existem, o Cpk mede só o lado que tem limite"}
              </p>
              {ix.ppk !== null && ix.cpk !== null && ix.cpk - ix.ppk >= 0.2 && (
                <p className="text-amber-700 dark:text-amber-400">
                  O Ppk está bem abaixo do Cpk: o processo muda de patamar entre um período e outro (troca de lote, de matéria-prima, de ajuste). Estabilizar vale mais que apertar.
                </p>
              )}
            </>
          ) : (
            <p>Sem índice: {ix.semIndice}.</p>
          )}
        </div>
        <div className="space-y-1">
          {ativos.length === 0 ? (
            <p className="text-slate-500 dark:text-slate-400">Nenhum alarme de tendência nos últimos {CEP.ativoNosUltimos} laudos.</p>
          ) : (
            ativos.map((a) => (
              <p key={`${a.regra}-${a.lado}`} className={a.rumoAoLimite ? "text-amber-800 dark:text-amber-300" : "text-slate-500 dark:text-slate-400"}>
                <strong>{REGRAS[a.regra].nome}</strong> ({a.lado}){!a.rumoAoLimite && ", para o lado bom"}: {REGRAS[a.regra].frase}
              </p>
            ))
          )}
          {abrirLaudo && laudosEmAlarme.length > 0 && (
            <p className="flex flex-wrap items-baseline gap-x-2 text-slate-500 dark:text-slate-400">
              Laudos do alarme:
              {laudosEmAlarme.map((m) => (
                <button key={m.ensaioId!} type="button" onClick={() => abrirLaudo(m.ensaioId!, `Laudo ${m.numero}`)} className="font-mono font-semibold text-teal-700 hover:underline dark:text-teal-400">
                  {m.numero || "s/ nº"}
                </button>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: cor }} />
      {texto}
    </span>
  );
}

function Caixinha({ active, payload }: { active?: boolean; payload?: { payload?: Ponto }[] }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div style={ESTILO_TOOLTIP} className="min-w-44 rounded-lg px-2.5 py-2">
      <div style={ESTILO_TOOLTIP_ROTULO}>
        Laudo {d.numero || "s/ nº"} · {d.rotulo}
      </div>
      <div style={ESTILO_TOOLTIP_ITEM} className="tabular-nums">
        {num(d.valor)}
        {d.reprovada && " · reprovou"}
        {d.emAlarme && !d.reprovada && " · faz parte do alarme"}
      </div>
      <div style={{ color: "var(--grafico-tooltip-rotulo)" }}>
        {d.produto ?? "sem produto"}
        {d.op && ` · OP ${d.op}`}
      </div>
    </div>
  );
}
