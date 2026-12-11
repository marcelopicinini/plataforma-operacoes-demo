"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { useMemo, useState } from "react";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { AvisoFonte } from "./AvisoFonte";
import { ConfigMaquina, useParametros } from "@/lib/pcp/useParametros";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { planoDaMaquina } from "@/lib/pcp/plano";
import { analisarEntregas, analisarSetups, cargaPorDia, Risco } from "@/lib/pcp/analise";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { ParamCampo } from "./ParamCampo";
import ParametrosMedidos from "./ParametrosMedidos";
import Ordenavel from "@/components/ui/Ordenavel";
import { Carregando, ThOrdenavel } from "@/components/ui/base";

const CORES_RISCO: Record<Risco, string> = {
  vermelho: "bg-red-500",
  amarelo: "bg-amber-400",
  verde: "bg-emerald-500",
  "sem-data": "bg-slate-300 dark:bg-slate-600",
};

export default function AnaliseDesempenho() {
  const prog = useProgramacaoAtiva();
  const { maquinas, carregado } = prog;
  const { configDe, salvar, salvarComAtraso, erroSalvar } = useParametros();

  const podeEditar = useAcessoDaTela("pcp.analise", []).podeEditar;

  const [selecionada, setSelecionada] = useState<string>("");
  const [rascunho, setRascunho] = useState<Record<string, ConfigMaquina>>({});

  const maquina = useMemo(() => {
    if (maquinas.length === 0) return null;
    return maquinas.find((m) => m.centro === selecionada) ?? maquinas[0];
  }, [maquinas, selecionada]);

  const config: ConfigMaquina | null = maquina
    ? rascunho[maquina.centro] ?? configDe(maquina.centro, maquina.descricao)
    : null;

  const base = useMemo(() => baseDoPlano(new Date(), prog.importadoEmIso), [prog.importadoEmIso]);

  const estimativas = useMemo(() => {
    if (!maquina || !config) return null;

    return planoDaMaquina(maquina, config, { base });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    maquina,
    config?.vel,
    config?.setupMin,
    config?.paradaMin,
    config?.horaInicio,
    config?.jornadaHoras,
    config?.inicioDeDiaMin,
    config?.fimDeDiaMin,
    config?.intercalaIntervalo,
    config?.intervaloMin,
    base,
  ]);

  const risco = useMemo(
    () => (maquina && estimativas ? analisarEntregas(maquina.itens, estimativas, base) : null),
    [maquina, estimativas, base]
  );
  const setups = useMemo(
    () => (maquina ? analisarSetups(maquina.itens, config) : null),

    [maquina, config?.setupMin, config?.paradaMin]
  );
  const carga = useMemo(
    () => (maquina && estimativas ? cargaPorDia(maquina.itens, estimativas) : null),
    [maquina, estimativas]
  );
  const maxCargaMin = carga ? Math.max(...carga.map((c) => c.minutos), 1) : 1;

  function atualizar(patch: Partial<ConfigMaquina>) {
    if (!maquina || !config) return;
    const novo = { ...config, ...patch };
    setRascunho((r) => ({ ...r, [maquina.centro]: novo }));

    if (podeEditar) salvarComAtraso(maquina.centro, maquina.descricao, novo);
  }
  function salvarConfig() {
    if (podeEditar && maquina && config) salvar(maquina.centro, maquina.descricao, config);
  }

  if (carregado && maquinas.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Nenhuma programação importada ainda.
      </p>
    );
  }
  if (!maquina || !config) {
    return <Carregando />;
  }

  const emRisco = risco?.linhas.filter((l) => l.risco === "vermelho" || l.risco === "amarelo") ?? [];

  return (
    <div className="space-y-4">
      <AvisoFonte prog={prog} />

      {erroSalvar && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          Não foi possível salvar o parâmetro: {erroSalvar}. O valor exibido foi
          revertido para o que está no banco.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {maquinas.map((m) => (
          <button
            key={m.centro}
            onClick={() => setSelecionada(m.centro)}
            className={`rounded-md border px-3 py-1.5 text-sm transition ${
              maquina.centro === m.centro
                ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {m.descricao} <span className="text-xs text-slate-400">({m.itens.length})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-slate-50 px-4 py-2 text-xs text-slate-500 dark:bg-slate-900/40 dark:text-slate-400">
        <ParamCampo
          rotulo="Velocidade"
          sufixo="pç/min"
          valor={config.vel}
          editavel={podeEditar}
          onChange={(v) => atualizar({ vel: v })}
          onBlur={salvarConfig}
        />
        <ParamCampo
          rotulo="Mesma ferramenta"
          sufixo="min"
          valor={config.setupMin}
          editavel={podeEditar}
          onChange={(v) => atualizar({ setupMin: v })}
          onBlur={salvarConfig}
        />
        <ParamCampo
          rotulo="Troca de ferramenta"
          sufixo="min"
          valor={config.paradaMin}
          editavel={podeEditar}
          onChange={(v) => atualizar({ paradaMin: v })}
          onBlur={salvarConfig}
        />
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />
        {podeEditar ? (
          <>
            <label className="flex items-center gap-1">
              Início:
              <input
                type="time"
                value={config.horaInicio}
                onChange={(e) => atualizar({ horaInicio: e.target.value })}
                onBlur={salvarConfig}
                className="rounded border border-slate-300 px-1 py-0.5 text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="flex items-center gap-1">
              Jornada:
              <input
                type="number"
                step="0.5"
                min="1"
                value={config.jornadaHoras}
                onChange={(e) => atualizar({ jornadaHoras: Number(e.target.value) || 1 })}
                onBlur={salvarConfig}
                className="w-16 rounded border border-slate-300 px-1 py-0.5 text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              h/dia
            </label>
            <span className="text-slate-400">(por máquina: salva automático)</span>
          </>
        ) : (
          <>
            <span>Início: <strong>{config.horaInicio}</strong></span>
            <span>Jornada: <strong>{config.jornadaHoras}</strong> h/dia</span>
          </>
        )}
      </div>

      <div className="overflow-hidden rounded-md">
        <ParametrosMedidos
          centro={maquina.centro}
          config={config}
          podeEditar={podeEditar}
          onAplicar={(patch) => atualizar(patch)}
        />
      </div>

      {risco && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-sm mb-3 font-semibold text-slate-900 dark:text-slate-100">Risco de entrega</h2>
          <div className="mb-3 flex flex-wrap gap-4 text-sm">
            <Indicador cor="bg-red-500" rotulo="Atrasadas" valor={risco.vermelho} />
            <Indicador cor="bg-amber-400" rotulo="No limite" valor={risco.amarelo} />
            <Indicador cor="bg-emerald-500" rotulo="No prazo" valor={risco.verde} />
            {risco.semData > 0 && (
              <Indicador cor="bg-slate-300 dark:bg-slate-600" rotulo="Sem data" valor={risco.semData} />
            )}
          </div>
          {emRisco.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Nenhuma OP em risco na sequência atual. 👍
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Ordenavel linhas={emRisco} ordemNatural="do maior risco">
                {(o) => (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                        <th className="px-2 py-1.5"></th>
                        <ThOrdenavel {...o.cabecalho("op")} className="px-2 py-1.5">OP</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("item", true)} className="px-2 py-1.5">Item</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("entrega")} className="px-2 py-1.5">Entrega</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("fimEstimado")} className="px-2 py-1.5">Fim estimado</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("diasFolga")} alinhamento="direita" className="px-2 py-1.5">Folga</ThOrdenavel>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((l) => (
                        <tr key={l.indice} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="px-2 py-1.5">
                            <span className={`inline-block h-2.5 w-2.5 rounded-full ${CORES_RISCO[l.risco]}`} />
                          </td>
                          <td className="px-2 py-1.5 font-mono text-xs text-slate-700 dark:text-slate-200">{l.op}</td>
                          <td className="px-2 py-1.5 text-slate-800 dark:text-slate-100">{l.item}</td>
                          <td className="px-2 py-1.5 text-slate-500 dark:text-slate-400">{l.entrega || "—"}</td>
                          <td className="px-2 py-1.5 text-slate-500 dark:text-slate-400">{l.fimEstimado}</td>
                          <td className={`px-2 py-1.5 text-right font-medium ${l.diasFolga != null && l.diasFolga < 0 ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                            {l.diasFolga == null
                              ? "—"
                              : l.diasFolga < 0
                                ? `${Math.abs(l.diasFolga)}d atrasada`
                                : l.diasFolga === 0
                                  ? "no dia"
                                  : `${l.diasFolga}d`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
            </div>
          )}
        </section>
      )}

      {setups && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-sm mb-3 font-semibold text-slate-900 dark:text-slate-100">Setups evitáveis</h2>
          <div className="mb-3 flex flex-wrap gap-6 text-sm">
            <div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{setups.setupsAtuais}</div>
              <div className="text-xs text-slate-400">setups na sequência atual</div>
            </div>
            <div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{setups.setupsMinimos}</div>
              <div className="text-xs text-slate-400">mínimo (ferramentas distintas)</div>
            </div>
            <div>
              <div className={`text-2xl font-semibold ${setups.setupsEvitaveis > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                {setups.setupsEvitaveis}
              </div>
              <div className="text-xs text-slate-400">
                evitáveis
                {setups.minutosEvitaveis != null && setups.setupsEvitaveis > 0 && (
                  <> · ~{formatarDuracao(setups.minutosEvitaveis)}</>
                )}
              </div>
            </div>
          </div>
          {setups.fragmentadas.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Ferramentas já estão bem agrupadas. Nada a economizar. 👍
            </p>
          ) : (
            <>
              <p className="mb-2 text-xs text-slate-400">
                Ferramentas que aparecem em blocos separados (reagrupar reduz trocas):
              </p>
              <div className="flex flex-wrap gap-2">
                {setups.fragmentadas.map((f) => (
                  <span
                    key={f.ferramenta}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {f.ferramenta} <span className="text-amber-600 dark:text-amber-400">+{f.setupsExtras} troca(s)</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {carga && carga.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-sm mb-3 font-semibold text-slate-900 dark:text-slate-100">Carga por dia</h2>
          <div className="space-y-1.5">
            {carga.map((c) => (
              <div key={c.dia} className="flex items-center gap-3 text-sm">
                <span className="w-12 shrink-0 text-slate-500 dark:text-slate-400">Dia {c.dia}</span>
                <div className="h-5 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded bg-teal-500/70"
                    style={{ width: `${(c.minutos / maxCargaMin) * 100}%` }}
                  />
                </div>
                <span className="w-40 shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                  {c.ops} OPs · {c.pecas.toLocaleString("pt-BR")} pç · {formatarDuracao(c.minutos)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Indicador({ cor, rotulo, valor }: { cor: string; rotulo: string; valor: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block h-3 w-3 rounded-full ${cor}`} />
      <span className="font-semibold text-slate-900 dark:text-slate-100">{valor}</span>
      <span className="text-slate-500 dark:text-slate-400">{rotulo}</span>
    </div>
  );
}
