"use client";

import type { ParametrosMedidos as Medidos } from "@/lib/mes/parametrosMedidos";
import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import { useMedidos } from "@/lib/mes/useMedidos";

const hhmm = (min: number | null) =>
  min === null
    ? "—"
    : `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

function Medido({
  rotulo,
  valor,
  sufixo,
  atual,
  onUsar,
}: {
  rotulo: string;
  valor: number | null;
  sufixo: string;
  atual: number;
  onUsar: (() => void) | null;
}) {
  if (valor === null) {
    return (
      <span className="text-slate-400 dark:text-slate-500">
        {rotulo}: sem base para medir
      </span>
    );
  }

  const longe = atual > 0 && Math.abs(valor - atual) / atual > 0.2;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>
        {rotulo}:{" "}
        <strong className={longe ? "text-amber-700 dark:text-amber-400" : ""}>
          {valor.toLocaleString("pt-BR")}
        </strong>{" "}
        {sufixo}
        {longe && (
          <span className="text-slate-400"> (configurado: {atual.toLocaleString("pt-BR")})</span>
        )}
      </span>
      {onUsar && (
        <button
          onClick={onUsar}
          className="rounded border border-teal-600 px-1.5 py-0.5 text-[11px] leading-none text-teal-700 transition hover:bg-teal-50 dark:border-teal-500 dark:text-teal-400 dark:hover:bg-teal-500/10"
          title={`Escrever ${valor} no parâmetro`}
        >
          usar
        </button>
      )}
    </span>
  );
}

export default function ParametrosMedidos({
  centro,
  config,
  podeEditar,
  onAplicar,
}: {
  centro: string;
  config: ConfigMaquina;
  podeEditar: boolean;

  onAplicar: (patch: Partial<ConfigMaquina>) => void;
}) {
  const r = useMedidos();

  if (!r.ok || !r.medidos) return null;
  const m: Medidos | undefined = r.medidos[centro];
  if (!m) return null;

  const usar = (patch: Partial<ConfigMaquina>) => (podeEditar ? () => onAplicar(patch) : null);

  return (
    <div className="border-b border-slate-100 bg-teal-50/40 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-teal-500/5 dark:text-slate-300">
      <p className="mb-1 font-medium text-teal-800 dark:text-teal-300">
        Medido no MES · últimos 60 dias ({m.diasMedidos} dias com produção, {m.ops} OPs)
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <Medido
          rotulo="Velocidade"
          valor={m.velocidade}
          sufixo="pç/min"
          atual={config.vel}
          onUsar={usar({ vel: m.velocidade ?? config.vel })}
        />
        <Medido
          rotulo="Mesma ferramenta"
          valor={m.sugestaoMesmaFerramenta}
          sufixo="min/OP"
          atual={config.setupMin}
          onUsar={usar({ setupMin: m.sugestaoMesmaFerramenta ?? config.setupMin })}
        />
        <Medido
          rotulo="Troca de ferramenta"
          valor={m.sugestaoTroca}
          sufixo="min/OP"
          atual={config.paradaMin}
          onUsar={usar({ paradaMin: m.sugestaoTroca ?? config.paradaMin })}
        />
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        Troca de ferramenta = paradas do miolo do dia ({m.paradaMioloPorOp ?? "—"} min/OP) sendo{" "}
        {m.trocaDeMatrizMediana ?? "—"} min a mediana de uma troca de ferramenta ({m.trocasDeMatriz}{" "}
        trocas medidas).
        Bordas do turno ficam FORA destes números e viraram os campos início/fim do dia: a produção começa às{" "}
        {hhmm(m.producaoComecaMin)} e termina às {hhmm(m.producaoTerminaMin)} na mediana — essa perda se acerta nos campos de borda, não na parada/OP.
        {podeEditar ? " O botão “usar” escreve o medido no parâmetro; nada muda sem ele." : ""}
      </p>
    </div>
  );
}
