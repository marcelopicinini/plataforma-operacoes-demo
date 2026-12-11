"use client";

import type { ConfigMaquina } from "@/lib/pcp/useParametros";
import { horaParaMinutos } from "@/lib/pcp/jornada";
import type { CalendarioDaMaquina, DiaExtra } from "@/lib/pcp/calendario";
import type { ParametrosMedidos } from "@/lib/mes/parametrosMedidos";
import { useSetupReal } from "@/lib/mes/useSetupReal";
import type { Estatistica } from "@/lib/mes/matrizDeSetup";
import HistoricoDeParametros from "./HistoricoDeParametros";

const nf = (n: number, casas = 1) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });

const minutosParaHora = (min: number) =>
  `${String(Math.floor(((min % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const CAMPO =
  "w-16 rounded border border-slate-300 px-1 py-0.5 text-right text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const CAMPO_HORA =
  "rounded border border-slate-300 px-1 py-0.5 text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

function Mes({
  valor,
  texto,
  atual,
  podeEditar,
  onUsar,
}: {
  valor: number | null;
  texto: string;
  atual: number;
  podeEditar: boolean;
  onUsar: () => void;
}) {
  if (valor === null) return null;
  const longe = atual > 0 && Math.abs(valor - atual) / atual > 0.2;
  return (
    <span className="inline-flex items-center gap-1">
      <span className={longe ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-400"}>
        MES {texto}
      </span>
      {podeEditar && (
        <button
          type="button"
          onClick={onUsar}
          className="rounded border border-teal-600 px-1 py-0 text-[10px] leading-4 text-teal-700 transition hover:bg-teal-50 dark:border-teal-500 dark:text-teal-400 dark:hover:bg-teal-500/10"
          title="Escrever o medido no campo"
        >
          usar
        </button>
      )}
    </span>
  );
}

export default function PainelDeParametros({
  config,
  medido,
  podeEditar,
  aplicar,
  salvar,
  centro,
}: {
  config: ConfigMaquina;
  medido: ParametrosMedidos | null;
  podeEditar: boolean;
  aplicar: (patch: Partial<ConfigMaquina>) => void;
  salvar: () => void;

  centro?: string;
}) {
  const inicioTurnoMin = horaParaMinutos(config.horaInicio);
  const fimTurnoMin = inicioTurnoMin + Math.round(config.jornadaHoras * 60);

  const setupReal = useSetupReal(medido !== null);
  const real = setupReal?.ok && medido ? (setupReal.maquinas[medido.maquina]?.sugestao ?? null) : null;
  const textoDoReal = (e: Estatistica | null) =>
    e === null ? "sem base" : `${nf(e.mediana ?? 0)} min na mediana, ${nf(e.media ?? 0)} na média (${e.n} trocas)`;

  const sugestaoInicioDia =
    medido?.producaoComecaMin != null
      ? Math.max(0, medido.producaoComecaMin - inicioTurnoMin)
      : null;
  const sugestaoFimDia =
    medido?.producaoTerminaMin != null
      ? Math.max(0, fimTurnoMin - medido.producaoTerminaMin)
      : null;

  const numero = (
    valor: number,
    patch: (v: number) => Partial<ConfigMaquina>,
    titulo: string
  ) =>
    podeEditar ? (
      <input
        type="number"
        step="0.1"
        min="0"
        value={valor}
        title={titulo}
        onChange={(e) => aplicar(patch(Number(e.target.value) || 0))}
        onBlur={salvar}
        className={CAMPO}
      />
    ) : (
      <strong title={titulo}>{nf(valor)}</strong>
    );

  return (
    <div className="space-y-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <label className="flex items-center gap-1" title="pç/min rodando; a produção da OP é peças ÷ isto">
          Velocidade: {numero(config.vel, (v) => ({ vel: v }), "pç/min rodando")} pç/min
        </label>
        {medido && (
          <Mes
            valor={medido.velocidade}
            texto={`${nf(medido.velocidade ?? 0)}`}
            atual={config.vel}
            podeEditar={podeEditar}
            onUsar={() => {
              aplicar({ vel: medido.velocidade ?? config.vel });
              salvar();
            }}
          />
        )}
        <label
          className="flex items-center gap-1"
          title="min/OP quando a OP seguinte usa a MESMA ferramenta (só muda o acabamento)"
        >
          Mesma ferramenta:{" "}
          {numero(config.setupMin, (v) => ({ setupMin: v }), "min/OP com a mesma ferramenta")} min/OP
        </label>
        {medido && (
          <Mes
            valor={medido.sugestaoMesmaFerramenta}
            texto={`${nf(medido.sugestaoMesmaFerramenta ?? 0)}`}
            atual={config.setupMin}
            podeEditar={podeEditar}
            onUsar={() => {
              aplicar({ setupMin: medido.sugestaoMesmaFerramenta ?? config.setupMin });
              salvar();
            }}
          />
        )}
        <label
          className="flex items-center gap-1"
          title="min/OP quando muda a ferramenta — é o que agrupar economiza"
        >
          Troca de ferramenta:{" "}
          {numero(config.paradaMin, (v) => ({ paradaMin: v }), "min/OP quando troca a ferramenta")} min/OP
        </label>
        {medido && (
          <Mes
            valor={medido.sugestaoTroca}
            texto={`${nf(medido.sugestaoTroca ?? 0)}`}
            atual={config.paradaMin}
            podeEditar={podeEditar}
            onUsar={() => {
              aplicar({ paradaMin: medido.sugestaoTroca ?? config.paradaMin });
              salvar();
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <label className="flex items-center gap-1" title="O horário do pessoal. As paradas do dia já estão nas verbas ao lado.">
          Turno:
          {podeEditar ? (
            <>
              <input
                type="time"
                value={config.horaInicio}
                onChange={(e) => aplicar({ horaInicio: e.target.value })}
                onBlur={salvar}
                className={CAMPO_HORA}
              />
              <span className="text-slate-400">a</span>
              <input
                type="time"
                value={minutosParaHora(fimTurnoMin)}
                onChange={(e) => {
                  const fim = horaParaMinutos(e.target.value);
                  const horas = Math.max(1, (fim - inicioTurnoMin) / 60);
                  aplicar({ jornadaHoras: Math.round(horas * 100) / 100 });
                }}
                onBlur={salvar}
                className={CAMPO_HORA}
              />
            </>
          ) : (
            <strong>
              {config.horaInicio}–{minutosParaHora(fimTurnoMin)}
            </strong>
          )}
        </label>

        {(["sabado", "domingo"] as const).map((dia) => {
          const atual = config.calendario?.[dia] ?? null;

          const comDia = (valor: DiaExtra | null): CalendarioDaMaquina => ({
            sabado: dia === "sabado" ? valor : (config.calendario?.sabado ?? null),
            domingo: dia === "domingo" ? valor : (config.calendario?.domingo ?? null),

            paradas: config.calendario?.paradas ?? new Set<string>(),
          });
          const rotulo = dia === "sabado" ? "Sábado" : "Domingo";
          const padrao = dia === "sabado" ? { inicio: "06:30", fim: "11:30" } : { inicio: "07:30", fim: "11:30" };
          return (
            <label
              key={dia}
              className="flex items-center gap-1"
              title={`Marque quando ESTA máquina for rodar ${rotulo.toLowerCase()}. Desmarcado, ${rotulo.toLowerCase()} não conta como dia de produção.`}
            >
              <input
                type="checkbox"
                checked={atual !== null}
                disabled={!podeEditar}
                onChange={(e) => {
                  aplicar({ calendario: comDia(e.target.checked ? padrao : null) });
                  salvar();
                }}
                className="h-3.5 w-3.5 accent-teal-600"
              />
              {rotulo}
              {atual && podeEditar && (
                <>
                  <input
                    type="time"
                    value={atual.inicio}
                    onChange={(e) => {
                      aplicar({ calendario: comDia({ ...atual, inicio: e.target.value }) });
                    }}
                    onBlur={salvar}
                    className={CAMPO_HORA}
                  />
                  <span className="text-slate-400">a</span>
                  <input
                    type="time"
                    value={atual.fim}
                    onChange={(e) => {
                      aplicar({ calendario: comDia({ ...atual, fim: e.target.value }) });
                    }}
                    onBlur={salvar}
                    className={CAMPO_HORA}
                  />
                </>
              )}
              {atual && !podeEditar && (
                <strong>
                  {atual.inicio}–{atual.fim}
                </strong>
              )}
            </label>
          );
        })}
        <label
          className="flex items-center gap-1"
          title="Preparo: minutos entre o início do turno e a produção começar. Todo dia perde isto."
        >
          Início do dia:{" "}
          {numero(config.inicioDeDiaMin, (v) => ({ inicioDeDiaMin: v }), "preparo da manhã")} min
        </label>
        {medido && (
          <Mes
            valor={sugestaoInicioDia}
            texto={`${nf(sugestaoInicioDia ?? 0, 0)} (produção começa ${medido.producaoComecaMin != null ? minutosParaHora(medido.producaoComecaMin) : "—"})`}
            atual={config.inicioDeDiaMin}
            podeEditar={podeEditar}
            onUsar={() => {
              aplicar({ inicioDeDiaMin: sugestaoInicioDia ?? config.inicioDeDiaMin });
              salvar();
            }}
          />
        )}
        <label
          className="flex items-center gap-1"
          title="Limpeza: minutos entre a produção terminar e o fim do turno. Todo dia perde isto."
        >
          Fim do dia: {numero(config.fimDeDiaMin, (v) => ({ fimDeDiaMin: v }), "limpeza do fim")} min
        </label>
        {medido && (
          <Mes
            valor={sugestaoFimDia}
            texto={`${nf(sugestaoFimDia ?? 0, 0)} (produção termina ${medido.producaoTerminaMin != null ? minutosParaHora(medido.producaoTerminaMin) : "—"})`}
            atual={config.fimDeDiaMin}
            podeEditar={podeEditar}
            onUsar={() => {
              aplicar({ fimDeDiaMin: sugestaoFimDia ?? config.fimDeDiaMin });
              salvar();
            }}
          />
        )}
        <label
          className="flex items-center gap-1"
          title="A equipe se reveza no almoço e a máquina não para. Desmarcado, a máquina para: o dia perde o intervalo + as duas bordas (limpar antes, preparar depois)."
        >
          {podeEditar ? (
            <input
              type="checkbox"
              checked={config.intercalaIntervalo}
              onChange={(e) => {
                aplicar({ intercalaIntervalo: e.target.checked });
                salvar();
              }}
              className="accent-teal-600"
            />
          ) : (
            <strong>{config.intercalaIntervalo ? "✓" : "✗"}</strong>
          )}
          intercala intervalo
        </label>
        {!config.intercalaIntervalo && (
          <label className="flex items-center gap-1" title="Quanto a máquina fica parada no almoço. O dia perde isto + as duas bordas.">
            Intervalo: {numero(config.intervaloMin, (v) => ({ intervaloMin: v }), "almoço parado")} min
          </label>
        )}
        {podeEditar && <span className="text-slate-400">(salva automático)</span>}
      </div>

      {medido && (
        <p className="text-[11px] text-slate-400">
          Medido nos últimos 60 dias ({medido.diasMedidos} dias, {medido.ops} OPs, peça boa) ·
          troca de ferramenta inclui a troca de ferramenta ({medido.trocaDeMatrizMediana !== null ? `${nf(medido.trocaDeMatrizMediana)} min na mediana` : "sem base"}) ·
          as bordas saem de todo dia útil, então mesma ferramenta e troca NÃO as contêm.
        </p>
      )}
      {real && (real.mesmaFerramenta || real.trocaDeFerramenta) && (
        <p
          className="text-[11px] text-slate-500 dark:text-slate-400"
          title="Parada real da OP em cada troca medida no MES (o setup entre as OPs + as paradas durante a OP), separada por a ferramenta mudar ou não. A matriz completa está em Eficiência, Setup real. Nada muda sozinho."
        >
          Setup medido por troca · mesma ferramenta: {textoDoReal(real.mesmaFerramenta)} · troca de ferramenta:{" "}
          {textoDoReal(real.trocaDeFerramenta)}
        </p>
      )}
      {centro && <HistoricoDeParametros centro={centro} />}
    </div>
  );
}
