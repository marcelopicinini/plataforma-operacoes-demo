"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EH_ADMIN_GESTOR_OU_MANUTENCAO, usePapel } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useParada } from "@/lib/manutencao/useParada";
import { useEquipamentos } from "@/lib/manutencao/useEquipamentos";
import {
  conciliarValores,
  diferencaDoDetalhamento,
  funcoesDivididas,
  paraDiretoria,
  pendencias,
  porFornecedor,
  resumo,
  rotulo,
  type ItemParada,
} from "@/lib/manutencao/parada";
import Ordenavel from "@/components/ui/Ordenavel";
import { Aviso, Carregando, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import ComboBox from "@/components/ui/ComboBox";
import { usePergunta } from "@/components/ui/Pergunta";

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const TIPOS = ["Manutencao", "Melhoria", "Preventiva"] as const;
const EXECUTORES = ["Interno", "Terceiro", "Misto"] as const;
const STATUS_ORC = ["A orcar", "Orcado", "Aprovado", "Comprado", "Realizado", "Dispensa orcamento"];
const STATUS_EXEC = ["Pendente", "Em andamento", "Concluido", "Cancelado"];

const FORA_DA_AGENDA = ["Concluido", "Cancelado"];

const OPCOES_ORC = STATUS_ORC.map((t) => ({ value: t, label: rotulo(t) }));

const DICA_DO_TIPO: Record<(typeof TIPOS)[number], string> = {
  Manutencao: "manter ou repor o que já existe (serviço, peça ou material)",
  Melhoria: "mudar ou acrescentar algo: vai para investimento",
  Preventiva: "evitar a quebra: o planejado, muitas vezes só mão de obra",
};
const OPCOES_TIPO = TIPOS.map((t) => ({ value: t, label: rotulo(t), dica: DICA_DO_TIPO[t] }));

const CELULA =
  "w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-sm outline-none hover:border-slate-300 focus:border-teal-500 focus:bg-white dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-900";

function CelulaTexto({
  valor,
  aoSalvar,
  largura,
  placeholder,
  negrito,
}: {
  valor: string;
  aoSalvar: (v: string) => void;
  largura: string;
  placeholder: string;
  negrito?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const ajustar = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => {
    ajustar(ref.current);
  }, [valor]);

  return (
    <textarea
      ref={ref}
      rows={1}
      defaultValue={valor}
      placeholder={placeholder}
      onInput={(e) => ajustar(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => e.target.value !== valor && aoSalvar(e.target.value)}
      className={`${CELULA} ${largura} resize-none overflow-hidden leading-snug ${
        negrito ? "font-medium" : ""
      }`}
    />
  );
}

const LISTA_EQUIPAMENTOS_ID = "equipamentos-da-parada";

function CelulaEquipamento({
  valor,
  aoSalvar,
  largura,
}: {
  valor: string;
  aoSalvar: (v: string) => void;
  largura: string;
}) {
  return (
    <input
      type="text"
      defaultValue={valor}
      list={LISTA_EQUIPAMENTOS_ID}
      placeholder="equipamento"
      title={valor || undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => e.target.value !== valor && aoSalvar(e.target.value)}
      className={`${CELULA} ${largura} font-medium`}
    />
  );
}

function DatasDaDemanda({
  inicio,
  fim,
  aoSalvar,
}: {
  inicio: string | null;
  fim: string | null;
  aoSalvar: (patch: { inicioPrevisto: string | null; fimPrevisto: string | null }) => void;
}) {
  const [ini, setIni] = useState(inicio ?? "");
  const [ate, setAte] = useState(fim ?? "");
  return (
    <div
      className="flex items-center gap-1"
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        if ((ini || null) === inicio && (ate || null) === fim) return;
        aoSalvar({ inicioPrevisto: ini || null, fimPrevisto: ate || null });
      }}
    >
      <input type="date" value={ini} onChange={(e) => setIni(e.target.value)} className={`${CELULA} w-36`} title="Início previsto" />
      <span className="text-xs text-slate-400">até</span>
      <input type="date" value={ate} min={ini || undefined} onChange={(e) => setAte(e.target.value)} className={`${CELULA} w-36`} title="Fim previsto" />
    </div>
  );
}

function Campo({
  rotulo: nome,
  dica,
  children,
}: {
  rotulo: string;
  dica?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {nome}
      </span>
      <div className="mt-0.5">{children}</div>
      {dica && <span className="mt-0.5 block text-xs text-slate-400">{dica}</span>}
    </label>
  );
}

function Secao({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{titulo}</h2>
      {nota && <p className="mt-1 mb-3 text-xs text-slate-400">{nota}</p>}
      <div className={nota ? "" : "mt-3"}>{children}</div>
    </section>
  );
}

export default function PlanejamentoParada() {
  const { carregado: papelCarregado } = usePapel();
  const acesso = useAcessoDaTela("manutencao.parada", EH_ADMIN_GESTOR_OU_MANUTENCAO);
  const { equipamentos } = useEquipamentos();
  const [anoEscolhido, setAnoEscolhido] = useState<number | undefined>(undefined);
  const { parada, itens, anos, carregado, erro, salvar, acrescentar, criarAno, remover } =
    useParada(anoEscolhido);

  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const [novaId, setNovaId] = useState<string | null>(null);

  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [vista, setVista] = useState<"planejar" | "executar" | "resumo">("planejar");

  const [filtroOrc, setFiltroOrc] = useState<string | null>(null);
  const pergunta = usePergunta();

  const listadas = useMemo(() => {
    const alvo = busca.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
    if (!alvo) return itens;
    return itens.filter((i) =>
      `${i.equipamento} ${i.atividade} ${i.grupoCusto} ${i.fornecedor}`
        .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
        .includes(alvo)
    );
  }, [itens, busca]);

  const filtradasOrc = useMemo(
    () => (filtroOrc ? listadas.filter((i) => i.statusOrcamento === filtroOrc) : listadas),
    [listadas, filtroOrc]
  );

  const encerrada = (i: ItemParada) => FORA_DA_AGENDA.includes(i.statusExecucao);

  const semData = useMemo(() => listadas.filter((i) => !i.inicioPrevisto && !encerrada(i)), [listadas]);

  const contagemExec = (s: string) => listadas.filter((i) => i.statusExecucao === s).length;

  const encerradas = useMemo(
    () =>
      listadas
        .filter(encerrada)
        .sort(
          (a, b) =>
            a.statusExecucao.localeCompare(b.statusExecucao) ||
            (a.inicioPrevisto ?? "9999").localeCompare(b.inicioPrevisto ?? "9999")
        ),
    [listadas]
  );

  const marcarExecucao = async (i: ItemParada, t: string) => {
    if (t === i.statusExecucao) return;
    if (FORA_DA_AGENDA.includes(t)) {
      const nome = [i.equipamento, i.atividade].filter(Boolean).join(": ") || "esta demanda";
      const concluir = t === "Concluido";
      const ok = await pergunta.confirmar({
        titulo: concluir ? "Concluir demanda" : "Cancelar demanda",
        texto:
          `Marcar "${nome}" como ${concluir ? "concluída" : "cancelada"}?\n\nEla sai da agenda de execução e passa para o Resumo, em "Encerradas". Dá para reabrir de lá.` +
          (concluir && !i.valorRealizado ? "\n\nO valor realizado ainda está vazio." : ""),
        sim: concluir ? "Concluir" : "Cancelar demanda",
        perigo: !concluir,
      });
      if (!ok) return;
    }
    await mudar(i, { statusExecucao: t });
  };

  const gruposExecucao = useMemo(() => {
    const porDia = new Map<string, ItemParada[]>();
    for (const i of listadas) {
      if (encerrada(i)) continue;
      const chave = i.inicioPrevisto ?? "sem-data";
      const lista = porDia.get(chave) ?? [];
      lista.push(i);
      porDia.set(chave, lista);
    }
    const dias = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b));
    const sem = porDia.has("sem-data") ? [["sem-data", porDia.get("sem-data")!] as const] : [];
    return [...sem, ...dias.filter(([d]) => d !== "sem-data")];
  }, [listadas]);

  const rotuloDia = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
    });

  const r = useMemo(() => resumo(listadas), [listadas]);
  const cartoes = useMemo(() => pendencias(listadas), [listadas]);
  const divididas = useMemo(() => funcoesDivididas(listadas), [listadas]);
  const diretoria = useMemo(() => paraDiretoria(listadas), [listadas]);
  const fornecedores = useMemo(() => porFornecedor(listadas), [listadas]);

  const campoBusca = (
    <input
      value={busca}
      onChange={(e) => setBusca(e.target.value)}
      placeholder="Procurar por equipamento, atividade, grupo ou fornecedor"
      className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    />
  );

  if (!papelCarregado || !carregado) {
    return <Carregando oQue="a parada" />;
  }

  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        O planejamento da parada é da equipe de manutenção.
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
  if (!parada) {
    return (
      <p className="rounded-lg border border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Nenhuma parada cadastrada ainda.
      </p>
    );
  }

  const mudar = async (i: ItemParada, patch: Partial<ItemParada>) =>
    setAviso(await salvar({ ...i, ...patch }));

  const mudarValor = async (
    i: ItemParada,
    campo: "previsto" | "material" | "maoObra",
    novo: number | null
  ) => {
    const r = conciliarValores(
      { previsto: i.valorPrevisto, material: i.valorMaterial, maoObra: i.valorMaoObra },
      campo,
      novo
    );
    const nada =
      r.valores.previsto === i.valorPrevisto &&
      r.valores.material === i.valorMaterial &&
      r.valores.maoObra === i.valorMaoObra;
    if (nada && !r.aviso) return;

    const erro = await salvar({
      ...i,
      valorPrevisto: r.valores.previsto,
      valorMaterial: r.valores.material,
      valorMaoObra: r.valores.maoObra,
    });
    setAviso([r.aviso, erro].filter(Boolean).join(" · ") || null);
  };

  return (
    <div className="space-y-5">

      <datalist id={LISTA_EQUIPAMENTOS_ID}>
        {equipamentos.filter((e) => e.ativo).map((e) => (
          <option key={e.nome} value={e.nome} />
        ))}
      </datalist>
      {pergunta.janela}
      <Aviso texto={aviso} tom="ruim" />

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
        <span className="text-sm text-slate-500 dark:text-slate-400">Ano da parada</span>
        <div className="w-28">
          <ComboBox
            opcoes={anos.map((a) => ({ value: String(a), label: String(a) }))}
            valor={String(parada.ano)}
            onChange={(v) => setAnoEscolhido(Number(v))}
          />
        </div>

        <button
          type="button"
          onClick={async () => {
            const proximo = Math.max(...anos, parada.ano) + 1;
            if (
              !(await pergunta.confirmar({
                titulo: `Criar o planejamento de ${proximo}`,
                texto: `As demandas marcadas como "repete todo ano" vêm junto, sem valor e sem status. O planejamento de ${parada.ano} continua intacto.`,
                sim: `Criar ${proximo}`,
              }))
            )
              return;
            const falha = await criarAno(proximo);
            setAviso(falha);
            if (!falha) setAnoEscolhido(proximo);
          }}
          className="rounded-md border border-teal-500 px-3 py-1.5 text-sm text-teal-700 transition hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
        >
          Criar o planejamento de {Math.max(...anos, parada.ano) + 1}
        </button>

        <span className="ml-auto text-xs text-slate-400">
          {itens.length} demanda{itens.length === 1 ? "" : "s"} em {parada.ano}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "planejar" as const, rotulo: "Planejar e orçar", sub: "levantar demandas, orçar e aprovar" },
          { id: "executar" as const, rotulo: "Executar a parada", sub: "a agenda dia a dia, andamento e realizado" },
          { id: "resumo" as const, rotulo: "Resumo da parada", sub: "custos, investimento e o que falta resolver" },
        ].map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setVista(a.id)}
            aria-pressed={vista === a.id}
            className={`rounded-lg border px-4 py-2 text-left transition ${
              vista === a.id
                ? "border-teal-500 bg-teal-50 dark:bg-teal-500/10"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            }`}
          >
            <span
              className={`block text-sm font-medium ${
                vista === a.id
                  ? "text-teal-700 dark:text-teal-300"
                  : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {a.rotulo}
            </span>
            <span className="block text-xs text-slate-400">{a.sub}</span>
          </button>
        ))}
      </div>

      {vista === "planejar" && (
        <Secao
          titulo="Planejar e orçar"
          nota="Clique na célula, digite, e sai do campo: grava sozinho. Os chips filtram pelo estado do orçamento — é a fila de trabalho de quem orça. Datas e execução ficam na aba Executar."
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {campoBusca}
            <button
              type="button"
              onClick={async () => {
                const { erro, id } = await acrescentar();
                setAviso(erro);
                setNovaId(id);
              }}
              className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
            >
              Acrescentar demanda
            </button>
          </div>

          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFiltroOrc(null)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                filtroOrc === null
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              Todas · {listadas.length}
            </button>
            {STATUS_ORC.map((s) => {
              const doEstado = listadas.filter((i) => i.statusOrcamento === s);
              if (doEstado.length === 0 && filtroOrc !== s) return null;
              const soma = doEstado.reduce((t, i) => t + i.valorPrevisto, 0);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFiltroOrc(filtroOrc === s ? null : s)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    filtroOrc === s
                      ? "border-teal-600 bg-teal-600 text-white"
                      : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  {rotulo(s)} · {doEstado.length}
                  {soma > 0 && ` · ${brl(soma)}`}
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
            <Ordenavel linhas={filtradasOrc} ordemNatural="da parada">
              {(o) => (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgb(226_232_240)] dark:bg-slate-950 dark:shadow-[0_1px_0_0_rgb(30_41_59)]">
                    <tr className="text-left text-xs uppercase text-slate-400">
                      <ThOrdenavel {...o.cabecalho("equipamento", true)} className="px-2 py-2">Equipamento</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("atividade", true)} className="px-2 py-2">Atividade</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("tipo", true)} className="px-2 py-2">Tipo</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("fornecedor", true)} className="px-2 py-2">Fornecedor</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("valorPrevisto")} alinhamento="direita" className="w-28 px-2 py-2 whitespace-nowrap">Custo previsto</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("valorMaterial")} alinhamento="direita" className="w-28 px-2 py-2">Material</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("valorMaoObra")} alinhamento="direita" className="w-28 px-2 py-2 whitespace-nowrap">Mão de obra</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("statusOrcamento", true)} className="px-2 py-2">Orçamento</ThOrdenavel>
                      <th className="px-2 py-2 text-right">Mais</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((i) => {
                      const dif = diferencaDoDetalhamento(i);
                      const naoFecha = dif !== null && dif !== 0;
                      const ehNova = i.id === novaId;
                      const aberta = abertas.has(i.id!) || ehNova;
                      return (
                        <Fragment key={i.id}>
                          <tr
                            ref={
                              ehNova
                                ? (el) => {
                                    if (!el) return;
                                    el.scrollIntoView({ block: "center", behavior: "smooth" });
                                    el.querySelector<HTMLTextAreaElement>("textarea")?.focus();
                                  }
                                : undefined
                            }
                            className={`group border-t border-slate-100 align-top hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900 ${
                              ehNova ? "ring-2 ring-inset ring-teal-500" : ""
                            }`}
                          >

                            <td className="min-w-[12rem] px-2 py-1">
                              <CelulaEquipamento
                                valor={i.equipamento}
                                aoSalvar={(v) => mudar(i, { equipamento: v })}
                                largura="w-full"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <CelulaTexto
                                valor={i.atividade}
                                aoSalvar={(v) => mudar(i, { atividade: v })}
                                largura="w-full min-w-96"
                                placeholder="O que será feito"
                              />
                            </td>
                            <td className="px-2 py-1">

                              <div className="w-36">
                                <ComboBox
                                  compacto
                                  opcoes={OPCOES_TIPO}
                                  valor={i.tipo}
                                  onChange={(v) => { if (v !== i.tipo) void mudar(i, { tipo: v as (typeof TIPOS)[number] }); }}
                                />
                              </div>
                            </td>
                            <td className="px-2 py-1">
                              <CelulaTexto
                                valor={i.fornecedor}
                                aoSalvar={(v) => mudar(i, { fornecedor: v })}
                                largura="w-full min-w-24"
                                placeholder="Fornecedor"
                              />
                            </td>
                            <td className="px-2 py-1">

                              <CampoDinheiro
                                key={`prev-${i.id}-${i.valorPrevisto}`}
                                valor={i.valorPrevisto || null}
                                forte
                                aoSair={(v) => mudarValor(i, "previsto", v)}
                              />
                            </td>

                            <td className="px-2 py-1">
                              <CampoDinheiro
                                key={`mat-${i.id}-${i.valorMaterial}`}
                                valor={i.valorMaterial}
                                alerta={naoFecha}
                                aoSair={(v) => mudarValor(i, "material", v)}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <CampoDinheiro
                                key={`mo-${i.id}-${i.valorMaoObra}`}
                                valor={i.valorMaoObra}
                                alerta={naoFecha}
                                titulo={
                                  naoFecha
                                    ? `material + mão de obra ${dif! > 0 ? "excede" : "não fecha"} em ${brl(Math.abs(dif!))}`
                                    : undefined
                                }
                                aoSair={(v) => mudarValor(i, "maoObra", v)}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <div className="w-40">
                                <ComboBox
                                  compacto
                                  opcoes={OPCOES_ORC}
                                  valor={i.statusOrcamento}
                                  onChange={(v) => { if (v !== i.statusOrcamento) void mudar(i, { statusOrcamento: v }); }}
                                />
                              </div>
                            </td>
                            <td className="px-2 py-1 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setAbertas((s) => {
                                    const n = new Set(s);
                                    if (n.has(i.id!)) n.delete(i.id!);
                                    else n.add(i.id!);
                                    return n;
                                  })
                                }
                                className="rounded px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                                title="Executor, repete todo ano e remover"
                              >
                                {aberta ? "fechar" : "abrir"}
                              </button>
                            </td>
                          </tr>

                          {aberta && (
                            <tr className="border-t border-slate-100 bg-slate-50/60 dark:border-slate-800/60 dark:bg-slate-900/40">
                              <td colSpan={9} className="px-4 py-3">
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                  <Campo rotulo="Executor" dica="Quem faz: a equipe, um terceiro, ou os dois juntos.">
                                    <div className="flex flex-wrap gap-1 py-1">
                                      {EXECUTORES.map((t) => (
                                        <button
                                          key={t}
                                          type="button"
                                          onClick={() => { if (t !== i.executor) void mudar(i, { executor: t }); }}
                                          className={botaoMiudo(i.executor === t)}
                                        >
                                          {rotulo(t)}
                                        </button>
                                      ))}
                                    </div>
                                  </Campo>
                                  <Campo rotulo="Repete todo ano">
                                    <label className="flex items-center gap-2 px-1.5 py-1 text-sm text-slate-600 dark:text-slate-300">
                                      <input
                                        type="checkbox"
                                        checked={i.recorrente}
                                        onChange={(e) => mudar(i, { recorrente: e.target.checked })}
                                        className="h-4 w-4 accent-teal-600"
                                      />
                                      entra sozinho no ano seguinte
                                    </label>
                                  </Campo>
                                </div>
                                <div className="mt-3 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!(await pergunta.confirmar({ titulo: "Remover demanda", texto: `Remover "${i.atividade || i.equipamento}" da parada?`, sim: "Remover", perigo: true }))) return;
                                      setAviso(await remover(i.id!));
                                    }}
                                    className="rounded px-2 py-1 text-xs text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                                  >
                                    Remover esta demanda
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </Secao>
      )}

      {vista === "executar" && (
        <Secao
          titulo="Executar a parada"
          nota="A agenda da parada, dia a dia. Dê data às demandas sem data, marque o andamento e registre o realizado. A demanda em si se edita na aba Planejar e orçar."
        >
          <div className="mb-3 flex">{campoBusca}</div>

          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            {[
              ["sem data", semData.length, semData.length > 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-500"],
              ["pendentes", contagemExec("Pendente"), "text-slate-500"],
              ["em andamento", contagemExec("Em andamento"), "text-teal-700 dark:text-teal-400"],
              ["concluídas (no Resumo)", contagemExec("Concluido"), "text-slate-500"],
              ["canceladas (no Resumo)", contagemExec("Cancelado"), "text-slate-400"],
            ].map(([nome, n, cor]) => (
              <span key={String(nome)} className={`rounded-full border border-slate-200 px-3 py-1 font-medium dark:border-slate-800 ${cor}`}>
                {String(n)} {nome}
              </span>
            ))}
          </div>

          {gruposExecucao.map(([dia, doDia]) => (
            <div key={dia} className="mb-4">
              <h3
                className={`mb-1 text-sm font-semibold ${
                  dia === "sem-data"
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-slate-700 dark:text-slate-300"
                }`}
              >
                {dia === "sem-data" ? `Sem data marcada · ${doDia.length}` : rotuloDia(dia)}
                {dia !== "sem-data" && (
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    {doDia.length} demanda(s) · {[...new Set(doDia.map((i) => i.fornecedor.trim()).filter((f) => f && f.toLowerCase() !== "interno"))].join(", ") || "só equipe interna"}
                  </span>
                )}
              </h3>
              <div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm">
                  <tbody>
                    {doDia.map((i) => (
                      <tr
                        key={i.id}
                        className="border-t border-slate-100 align-top first:border-t-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900"
                      >
                        <td className="w-1/3 px-3 py-2">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{i.equipamento || "—"}</span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400">{i.atividade || "—"}</span>
                        </td>
                        <td className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                          {i.fornecedor.trim() || rotulo(i.executor)}
                        </td>
                        <td className="px-2 py-1">
                          <DatasDaDemanda
                            key={`${i.id}-${i.inicioPrevisto ?? ""}-${i.fimPrevisto ?? ""}`}
                            inicio={i.inicioPrevisto ?? null}
                            fim={i.fimPrevisto ?? null}
                            aoSalvar={(patch) => mudar(i, patch)}
                          />
                        </td>
                        <td className="px-2 py-1">

                          <div className="flex flex-wrap gap-1">
                            {STATUS_EXEC.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => void marcarExecucao(i, t)}
                                className={botaoMiudo(i.statusExecucao === t)}
                              >
                                {rotulo(t)}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-2 py-1">

                          <CampoDinheiro
                            key={`real-${i.id}-${i.valorRealizado}`}
                            valor={i.valorRealizado}
                            aoSair={(v) => mudar(i, { valorRealizado: v })}
                            titulo={`Realizado (previsto: ${brl(i.valorPrevisto)})`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {gruposExecucao.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">
              {encerradas.length > 0
                ? "Nada pendente. As demandas concluídas e canceladas estão no Resumo."
                : "Nenhuma demanda neste ano ainda. Acrescente na aba Planejar e orçar."}
            </p>
          )}
        </Secao>
      )}

      {vista === "resumo" && (

        <>
        <div className="flex flex-wrap items-center gap-3">
          {campoBusca}
          {busca.trim() && (
            <span className="text-xs text-amber-700 dark:text-amber-400">
              Somando só {listadas.length} de {itens.length} demandas
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { r: "Manutenção (custo)", v: r.manutencao, d: "reposição do que já existe" },
            { r: "Melhoria (investimento)", v: r.investimento, d: "vai para o orçamento de investimento" },
            { r: "Preventiva", v: r.preventiva, d: "planejado, muitas vezes só mão de obra" },
            { r: "TOTAL previsto", v: r.total, d: `${r.itens} demanda(s)` },
          ].map((c) => (
            <div key={c.r} className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{brl(c.v)}</div>
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{c.r}</div>
              <div className="mt-0.5 text-xs text-slate-400">{c.d}</div>
            </div>
          ))}
        </div>

        <Secao
          titulo="Material x mão de obra"
          nota="Quanto da parada é peça e quanto é gente. O trecho cinza ainda não tem a divisão preenchida, e por isso não está nem de um lado nem do outro."
        >
          <div className="flex h-8 w-full overflow-hidden rounded">
            {[
              { v: r.material, cor: "bg-teal-600", nome: "Material" },
              { v: r.maoObra, cor: "bg-blue-600", nome: "Mão de obra" },
              { v: r.semDetalhamento, cor: "bg-slate-300 dark:bg-slate-700", nome: "Sem divisão" },
            ].map((f) =>
              f.v <= 0 ? null : (
                <div
                  key={f.nome}
                  className={`${f.cor} flex items-center justify-center text-xs font-medium text-white`}
                  style={{ width: `${(f.v / Math.max(1, r.total)) * 100}%` }}
                  title={`${f.nome}: ${brl(f.v)}`}
                >
                  {f.v / Math.max(1, r.total) > 0.12 ? brl(f.v) : ""}
                </div>
              )
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>Material {brl(r.material)}</span>
            <span>Mão de obra {brl(r.maoObra)}</span>
            <span className={r.semDetalhamento > 0 ? "text-amber-600 dark:text-amber-400" : ""}>
              Sem divisão {brl(r.semDetalhamento)}
            </span>
          </div>
        </Secao>

        <Secao
          titulo="O que falta resolver"
          nota="Ordem por gravidade, não por quantidade. Cada cartão mostra o critério e quanto dinheiro está preso no item."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cartoes.map((c) => (
              <div
                key={c.chave}
                className="rounded-md border border-slate-200 px-4 py-3 dark:border-slate-800"
              >
                <div className={`text-2xl font-semibold ${c.quantidade > 0 ? "text-slate-900 dark:text-slate-100" : "text-slate-300 dark:text-slate-700"}`}>
                  {c.quantidade}
                </div>
                <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{c.rotulo}</div>
                {c.valor > 0 && (
                  <div className="text-xs font-medium text-amber-700 dark:text-amber-400">{brl(c.valor)}</div>
                )}
                <div className="mt-1 text-xs text-slate-400">{c.criterio}</div>
              </div>
            ))}
          </div>
        </Secao>

        <Secao
          titulo={`Encerradas · ${contagemExec("Concluido")} concluída(s), ${contagemExec("Cancelado")} cancelada(s)`}
          nota="O que já saiu da agenda: feito ou cancelado, com o previsto ao lado do realizado. Marcou por engano? Reabrir devolve a demanda para a agenda do Executar."
        >
          {encerradas.length === 0 ? (
            <p className="py-3 text-sm text-slate-400">Nenhuma demanda concluída ou cancelada ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                    <th className="py-2">Demanda</th>
                    <th className="py-2">Situação</th>
                    <th className="py-2">Quem fez</th>
                    <th className="py-2">Data</th>
                    <th className="py-2 text-right">Previsto</th>
                    <th className="py-2 text-right">Realizado</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {encerradas.map((i) => (
                    <tr
                      key={i.id}
                      className={`border-b border-slate-100 align-top dark:border-slate-800/60 ${i.statusExecucao === "Cancelado" ? "opacity-60" : ""}`}
                    >
                      <td className="py-1.5">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{i.equipamento || "-"}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{i.atividade || "-"}</span>
                      </td>
                      <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{rotulo(i.statusExecucao)}</td>
                      <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{i.fornecedor.trim() || rotulo(i.executor)}</td>
                      <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">{i.inicioPrevisto ? rotuloDia(i.inicioPrevisto) : "sem data"}</td>
                      <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">{brl(i.valorPrevisto)}</td>
                      <td
                        className={`py-1.5 text-right font-medium ${
                          i.valorRealizado || i.statusExecucao === "Cancelado"
                            ? "text-slate-900 dark:text-slate-100"
                            : "text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {i.valorRealizado ? brl(i.valorRealizado) : i.statusExecucao === "Cancelado" ? "-" : "falta lançar"}
                      </td>
                      <td className="py-1.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => void mudar(i, { statusExecucao: "Em andamento" })}
                          className={botaoMiudo(false)}
                        >
                          Reabrir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Secao>

        {divididas.length > 0 && (
          <Secao
            titulo="Mais de uma empresa na mesma máquina"
            nota="Não é erro: dividir às vezes é o certo. Mas dois orçamentos para o mesmo serviço dão margem de negociação, e duas equipes na mesma função no mesmo dia disputam a máquina."
          >
            <table className="w-full text-sm">
              <tbody>
                {divididas.map((d) => (
                  <tr key={d.equipamento} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 font-medium text-slate-800 dark:text-slate-100">{d.equipamento}</td>
                    <td className="py-1.5 text-slate-600 dark:text-slate-300">{d.fornecedores.join("  +  ")}</td>
                    <td className="py-1.5 text-right text-xs text-slate-400">{d.itens} item(ns)</td>
                    <td className="py-1.5 text-right font-medium text-slate-800 dark:text-slate-100">{brl(d.previsto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Secao>
        )}

        <Secao titulo="Por equipamento" nota="É a visão da aprovação: custo e investimento em colunas separadas, não somados.">
          <div className="overflow-x-auto">
            <Ordenavel linhas={diretoria} ordemNatural="do equipamento">
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("equipamento", true)} className="py-2">Equipamento</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("manutencao")} alinhamento="direita" className="py-2">Manutenção</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("investimento")} alinhamento="direita" className="py-2">Melhoria</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("preventiva")} alinhamento="direita" className="py-2">Preventiva</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("total")} alinhamento="direita" className="py-2">Total</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l) => (
                      <tr key={l.equipamento} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1.5 text-slate-800 dark:text-slate-100">{l.equipamento}</td>
                        <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">{l.manutencao ? brl(l.manutencao) : "—"}</td>
                        <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">{l.investimento ? brl(l.investimento) : "—"}</td>
                        <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">{l.preventiva ? brl(l.preventiva) : "—"}</td>
                        <td className="py-1.5 text-right font-medium text-slate-900 dark:text-slate-100">{brl(l.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </Secao>

          <Secao titulo="Por fornecedor" nota="Quanto cada empresa representa na parada.">
            <table className="w-full text-sm">
              <tbody>
                {fornecedores.map((f) => (
                  <tr key={f.rotulo} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 text-slate-700 dark:text-slate-200">{f.rotulo}</td>
                    <td className="py-1.5 text-right text-xs text-slate-400">{f.itens}</td>
                    <td className="py-1.5 text-right font-medium text-slate-900 dark:text-slate-100">{brl(f.previsto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Secao>
        </>
      )}
    </div>
  );
}

function CampoDinheiro({
  valor,
  aoSair,
  alerta,
  forte,
  titulo,
}: {
  valor: number | null;
  aoSair: (v: number | null) => void;
  alerta?: boolean;
  forte?: boolean;
  titulo?: string;
}) {
  const cor = alerta ? "text-red-600 dark:text-red-400" : "";
  return (
    <span
      className={`flex items-center gap-1 ${alerta ? "text-red-600 dark:text-red-400" : "text-slate-400"}`}
      title={titulo}
    >
      <span className="text-[11px] select-none">R$</span>
      <input
        inputMode="decimal"
        defaultValue={valor ?? ""}
        placeholder="0"
        onBlur={(e) => {
          const t = e.target.value.replace(/[^\d,.-]/g, "").replace(",", ".");
          aoSair(t.trim() === "" ? null : Number(t));
        }}
        className={`${CELULA} w-20 text-right ${forte ? "font-medium" : ""} ${cor}`}
      />
    </span>
  );
}
