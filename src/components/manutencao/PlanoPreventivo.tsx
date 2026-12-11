"use client";

import { useMemo, useState } from "react";
import { EH_ADMIN_GESTOR_OU_MANUTENCAO, usePapel } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { usePlano } from "@/lib/manutencao/usePlano";
import { useEquipamentos } from "@/lib/manutencao/useEquipamentos";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import { frequenciaDe, MESES, type TarefaPlano } from "@/lib/manutencao/plano";
import Ordenavel from "@/components/ui/Ordenavel";
import { Carregando, ThOrdenavel, botao } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import PendenciasDoPlano from "./PendenciasDoPlano";

const INICIAIS = MESES.map((m) => m[0]);

export default function PlanoPreventivo() {
  const { carregado: papelCarregado } = usePapel();
  const acesso = useAcessoDaTela("manutencao.plano", EH_ADMIN_GESTOR_OU_MANUTENCAO);
  const { tarefas, carregado, erro, salvar, criar } = usePlano();
  const { equipamentos } = useEquipamentos();

  const [criando, setCriando] = useState(false);
  const [salvandoNova, setSalvandoNova] = useState(false);
  const [nova, setNova] = useState({ maquina: "", componente: "", servico: "", setor: "" });

  const [busca, setBusca] = useState("");
  const [setor, setSetor] = useState("");
  const [soSemQuando, setSoSemQuando] = useState(false);

  const [mesFiltro, setMesFiltro] = useState<number | null>(null);
  const [situacao, setSituacao] = useState<"todas" | "ativas" | "inativas">("todas");
  const [aviso, setAviso] = useState<string | null>(null);

  const [vista, setVista] = useState<"pendencias" | "plano">("pendencias");

  const setores = useMemo(
    () => [...new Set(tarefas.map((t) => t.setor).filter(Boolean))].sort(),
    [tarefas]
  );

  const semQuando = useMemo(
    () => tarefas.filter((t) => t.meses.length === 0 && !t.horasIntervalo),
    [tarefas]
  );

  const semOMes = useMemo(() => {
    const alvo = busca
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim();
    return tarefas.filter((t) => {
      if (setor && t.setor !== setor) return false;
      if (soSemQuando && (t.meses.length > 0 || t.horasIntervalo)) return false;
      if (situacao === "ativas" && !t.ativo) return false;
      if (situacao === "inativas" && t.ativo) return false;
      if (!alvo) return true;

      const texto = `${t.maquina} ${t.componente} ${t.servico} ${t.setor}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "");
      return texto.includes(alvo);
    });
  }, [tarefas, busca, setor, soSemQuando, situacao]);

  const listadas = useMemo(
    () => (mesFiltro === null ? semOMes : semOMes.filter((t) => t.meses.includes(mesFiltro))),
    [semOMes, mesFiltro]
  );

  const porMes = useMemo(() => {
    const n = new Array(13).fill(0);
    for (const t of semOMes) if (t.ativo || situacao === "inativas") for (const m of t.meses) n[m]++;
    return n;
  }, [semOMes, situacao]);
  const pico = Math.max(1, ...porMes.slice(1));

  const doMes = useMemo(() => {
    if (mesFiltro === null) return null;
    const ativas = listadas.filter((t) => t.ativo);
    return {
      ativas: ativas.length,
      maquinas: new Set(ativas.map((t) => t.maquina)).size,
      inativas: listadas.length - ativas.length,
    };
  }, [listadas, mesFiltro]);
  const temFiltro = !!(busca || setor || soSemQuando || mesFiltro !== null || situacao !== "todas");

  if (!papelCarregado || !carregado) {
    return <Carregando oQue="o plano" />;
  }

  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        O plano de preventivas é da equipe de manutenção.
      </p>
    );
  }
  if (erro) {
    return (
      <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700/50 dark:bg-red-500/10 dark:text-red-300">
        {erro}
      </p>
    );
  }

  if (vista === "pendencias") {
    return <PendenciasDoPlano tarefas={tarefas} aoVerPlano={() => setVista("plano")} />;
  }

  async function alternarMes(t: TarefaPlano, mes: number) {
    const meses = t.meses.includes(mes)
      ? t.meses.filter((m) => m !== mes)
      : [...t.meses, mes];
    setAviso(await salvar({ ...t, meses }));
  }

  async function alternarAtivo(t: TarefaPlano) {
    setAviso(await salvar({ ...t, ativo: !t.ativo }));
  }

  async function mudarHoras(t: TarefaPlano, valor: string) {
    const so = valor.replace(/\D/g, "");
    setAviso(await salvar({ ...t, horasIntervalo: so ? Number(so) : null }));
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setVista("pendencias")}
        className={`inline-flex min-h-10 items-center ${botao("calmo", "medio")}`}
      >
        ‹ O que falta fazer no mês
      </button>
      {aviso && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-700/50 dark:bg-red-500/10 dark:text-red-300">
          {aviso}
        </p>
      )}

      {semQuando.length > 0 && !soSemQuando && (
        <button
          type="button"
          onClick={() => setSoSemQuando(true)}
          className="w-full rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800 transition hover:bg-amber-100 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
        >
          <strong>{semQuando.length}</strong> tarefa(s) sem mês e sem intervalo de
          horas: estão no plano e <strong>nunca vão vencer</strong>. Clique para ver
          e definir quando fazer.
        </button>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs text-slate-400">
            Tarefas {situacao === "inativas" ? "inativas" : "ativas"} por mês{" "}
            {setor || busca || situacao !== "todas" ? "(no que está filtrado)" : "(plano inteiro)"}
          </p>
          <p className="text-xs text-slate-400">clique num mês para ver só as preventivas dele</p>
        </div>
        <div className="mt-2 flex items-end gap-1">
          {MESES.map((m, i) => {
            const mes = i + 1;
            const escolhido = mesFiltro === mes;
            const apagado = mesFiltro !== null && !escolhido;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMesFiltro(escolhido ? null : mes)}
                aria-pressed={escolhido}
                title={escolhido ? `${m}: clique para ver todos os meses` : `${m}: ${porMes[mes]} tarefa(s). Clique para ver só as de ${m.toLowerCase()}`}
                className="group flex flex-1 flex-col items-center gap-1 rounded-md pt-1 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-500 dark:hover:bg-slate-900"
              >
                <span
                  className={`text-xs tabular-nums ${
                    escolhido ? "font-semibold text-teal-700 dark:text-teal-300" : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {porMes[mes]}
                </span>
                <span
                  className={`block w-full rounded-sm transition ${
                    escolhido ? "bg-teal-600" : apagado ? "bg-teal-500/25 group-hover:bg-teal-500/50" : "bg-teal-500/70 group-hover:bg-teal-500"
                  }`}
                  style={{ height: `${Math.max(2, (porMes[mes] / pico) * 48)}px` }}
                />
                <span
                  className={`text-[10px] ${escolhido ? "font-semibold text-teal-700 dark:text-teal-300" : "text-slate-400"}`}
                >
                  {INICIAIS[i]}
                </span>
              </button>
            );
          })}
        </div>
        {mesFiltro !== null && doMes && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
            <span className="font-medium text-slate-800 dark:text-slate-100">{MESES[mesFiltro - 1]}:</span>
            <span className="text-slate-600 dark:text-slate-300">
              {doMes.ativas} preventiva(s) ativa(s) em {doMes.maquinas} máquina(s)
              {doMes.inativas > 0 && <span className="text-slate-400"> · mais {doMes.inativas} inativa(s) marcada(s) no mês</span>}
            </span>
            <button
              type="button"
              onClick={() => setMesFiltro(null)}
              className="ml-auto rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              ver todos os meses
            </button>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Procurar por máquina, componente ou serviço"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <div className="w-52">
          <ComboBox
            opcoes={[{ value: "", label: "Todos os setores" }, ...setores.map((s) => ({ value: s, label: s }))]}
            valor={setor}
            onChange={setSetor}
          />
        </div>
        <div className="w-40">
          <ComboBox
            opcoes={[
              { value: "todas", label: "Ativas e inativas" },
              { value: "ativas", label: "Só ativas" },
              { value: "inativas", label: "Só inativas" },
            ]}
            valor={situacao}
            onChange={(v) => setSituacao(v as typeof situacao)}
          />
        </div>
        {temFiltro && (
          <button
            type="button"
            onClick={() => {
              setBusca("");
              setSetor("");
              setSoSemQuando(false);
              setMesFiltro(null);
              setSituacao("todas");
            }}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Limpar
          </button>
        )}
        <span className="text-sm text-slate-500 dark:text-slate-400">
          {listadas.length} de {tarefas.length}
        </span>

        <button
          type="button"
          onClick={() => setCriando((v) => !v)}
          className="rounded-md border border-teal-500 px-3 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/40"
        >
          {criando ? "Fechar" : "Nova preventiva"}
        </button>
        <button
          type="button"
          onClick={async () => {
            const maquinas = [...new Set(listadas.filter((t) => t.ativo).map((t) => t.maquina))];
            const { imprimirPlanoPorMaquinaPDF } = await import("@/lib/manutencao/imprimir");
            if (!imprimirPlanoPorMaquinaPDF(tarefas, { apenasMaquinas: maquinas })) {
              setAviso("Nada para exportar com este filtro.");
            }
          }}
          className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
          title="Uma folha por máquina, com a grade dos 12 meses para a equipe marcar o que foi feito"
        >
          Exportar PDF ({new Set(listadas.filter((t) => t.ativo).map((t) => t.maquina)).size} máquina(s))
        </button>
      </div>

      {criando && (
        <div className="rounded-lg border border-teal-300 bg-teal-50/40 p-4 dark:border-teal-800 dark:bg-teal-950/20">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Nova preventiva
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Nasce <strong>desativada</strong>: marque os meses na grade e ative quando estiver
            conferida. Assim uma linha pela metade não vira demanda na virada do mês.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Máquina *
              <div className="mt-1">
                <CampoComSugestao
                  valor={nova.maquina}
                  onChange={(v) => setNova((n) => ({ ...n, maquina: v }))}
                  opcoes={equipamentos.filter((e) => e.ativo).map((e) => e.nome)}
                  placeholder="escolha do cadastro"
                />
              </div>
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Componente *
              <input
                type="text"
                value={nova.componente}
                onChange={(e) => setNova((n) => ({ ...n, componente: e.target.value }))}
                placeholder="ex.: Filtro do compressor"
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Serviço
              <input
                type="text"
                value={nova.servico}
                onChange={(e) => setNova((n) => ({ ...n, servico: e.target.value }))}
                placeholder="o que é feito"
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Setor
              <div className="mt-1">
                <CampoComSugestao
                  valor={nova.setor}
                  onChange={(v) => setNova((n) => ({ ...n, setor: v }))}
                  opcoes={setores as string[]}
                  placeholder="opcional"
                />
              </div>
            </label>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={salvandoNova || !nova.maquina.trim() || !nova.componente.trim()}
              onClick={async () => {
                setSalvandoNova(true);
                const falha = await criar({
                  setor: nova.setor,
                  maquina: nova.maquina,
                  componente: nova.componente,
                  servico: nova.servico,
                  meses: [],
                  horasIntervalo: null,
                });
                setSalvandoNova(false);
                if (falha) {
                  setAviso(falha);
                  return;
                }
                setAviso(
                  `"${nova.componente.trim()}" criada desativada em ${nova.maquina.trim()}: marque os meses na grade e ative.`
                );
                setNova({ maquina: "", componente: "", servico: "", setor: "" });
                setCriando(false);
                setBusca(nova.maquina);
                setMesFiltro(null);
                setSituacao("todas");
              }}
              className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
            >
              {salvandoNova ? "criando..." : "Criar (nasce desativada)"}
            </button>
            <span className="text-xs text-slate-400">máquina e componente são obrigatórios</span>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <Ordenavel linhas={listadas} ordemNatural="da máquina" valorDe={(t, c) => (c === "frequencia" ? t.meses.length : c === "ativo" ? (t.ativo ? 1 : 0) : (t as unknown as Record<string, unknown>)[c])}>
          {(o) => (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-900/40">
                  <ThOrdenavel {...o.cabecalho("maquina", true)} className="px-3 py-2">Máquina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("componente", true)} className="px-3 py-2">Componente</ThOrdenavel>
                  <th className="px-3 py-2 text-center" colSpan={12}>
                    Meses{mesFiltro !== null && <span className="normal-case text-teal-600 dark:text-teal-400"> · {MESES[mesFiltro - 1]}</span>}
                  </th>
                  <ThOrdenavel {...o.cabecalho("frequencia")} className="px-3 py-2">Frequência</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("horasIntervalo")} alinhamento="direita" className="px-3 py-2">A cada</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("ativo")} alinhamento="direita" className="px-3 py-2">Ativa</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((t) => (
                  <tr
                    key={t.id}
                    className={`border-b border-slate-100 dark:border-slate-800/60 ${
                      t.ativo ? "" : "opacity-50"
                    }`}
                  >
                    <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">

                      <button
                        type="button"
                        onClick={() => setBusca(t.maquina)}
                        title={`Ver só ${t.maquina}`}
                        className="text-left hover:text-teal-700 hover:underline dark:hover:text-teal-300"
                      >
                        {t.maquina}
                      </button>
                    </td>
                    <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">
                      {t.componente}
                      {t.servico && (
                        <span className="block text-xs text-slate-400" title={t.servico}>
                          {t.servico.length > 60 ? `${t.servico.slice(0, 60)}…` : t.servico}
                        </span>
                      )}
                    </td>
                    {MESES.map((m, i) => {
                      const mes = i + 1;
                      const marcado = t.meses.includes(mes);
                      return (
                        <td
                          key={m}
                          className={`px-0.5 py-1.5 text-center ${mesFiltro === mes ? "bg-teal-50 dark:bg-teal-950/40" : ""}`}
                        >
                          <button
                            type="button"
                            onClick={() => alternarMes(t, mes)}
                            title={`${m}: ${marcado ? "clique para tirar" : "clique para marcar"}`}
                            className={`h-6 w-6 rounded text-[10px] font-medium transition ${
                              marcado
                                ? "bg-teal-600 text-white hover:bg-teal-700"
                                : "bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
                            }`}
                          >
                            {INICIAIS[i]}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">

                      {frequenciaDe(t.meses)}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <input
                        inputMode="numeric"
                        defaultValue={t.horasIntervalo ?? ""}
                        onBlur={(e) => {
                          const novo = e.target.value.replace(/\D/g, "");
                          if (novo !== String(t.horasIntervalo ?? "")) mudarHoras(t, novo);
                        }}
                        placeholder="—"
                        title="A cada quantas horas de máquina também vence. Vale o que vier primeiro: o mês ou as horas."
                        className="w-16 rounded border border-slate-300 px-1 py-0.5 text-right text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <span className="ml-1 text-xs text-slate-400">h</span>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => alternarAtivo(t)}
                        title={
                          t.ativo
                            ? "Desativar: para de gerar chamado, sem apagar o histórico"
                            : "Reativar"
                        }
                        className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {t.ativo ? "Ativa" : "Inativa"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>

      <p className="text-xs text-slate-400">
        Clique num mês para marcar ou desmarcar: salva na hora. A frequência é
        calculada dos meses, por isso não se digita. Desativar não apaga nada,
        só para de gerar chamado novo.
      </p>
    </div>
  );
}
