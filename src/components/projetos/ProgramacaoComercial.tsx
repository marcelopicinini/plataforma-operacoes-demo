"use client";

import { useEntreguesHoje } from "@/lib/projetos/useEntreguesHoje";
import { Carregando } from "@/components/ui/base";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useFilaDaProgramacao } from "@/lib/projetos/useFilaDaProgramacao";
import type { LinhaDaFila } from "@/lib/projetos/filaComRepeticoes";
import { ESTADOS, nomeDaFicha, segmentoDoCanal, type Estado } from "@/lib/projetos/tipos";
import { hojeLocal, semDataDefinida, situacaoDoPrazo } from "@/lib/projetos/fila";
import { marcarAoClicar, marcarLeva, moverBloco } from "@/lib/ordenacao/mover";
import BarraDeMover from "@/components/ui/BarraDeMover";
import { Fragment } from "react";
import { dividirEmDias, conflitoDePrazo, chaveDaFicha, entregaDaFicha, ordemComAPartirDe } from "@/lib/projetos/diasDaFila";
import { useCapacidade } from "@/lib/projetos/useCapacidade";
import { CabecalhoDoDia, PainelDeCapacidade } from "./CapacidadeDoDia";
import {
  CHAVE_PROGRAMACAO_COMERCIAL,
  SEM_MUDANCAS,
  compararComVisita,
  fraseDasMudancas,
  guardarVisita,
  lerVisita,
  visitaDe,
  type Visita,
} from "@/lib/projetos/mudancasDaFila";
import {
  BotaoCancelar,
  Cartao,
  MarcaHeranca,
  MarcaUrgente,
  ROTULO_PRAZO,
  TOM_PRAZO,
  combina,
  dataBr,
  oQueProduzir,
} from "./comuns";

export default function ProgramacaoComercial() {
  const acesso = useAcessoDaTela("projetos.programacao", ["admin"]);

  const {
    fila: publicada,
    semMae,
    reps,
    carregado,
    tabelasExistem,
    reordenar,
    feriados,
    mudarEstado,
    marcarEntregaNoDia,
    marcarEntregaAPartirDe,
    marcarSemData,
  } = useFilaDaProgramacao();

  const [cancelando, setCancelando] = useState<string | null>(null);

  const [marcandoEntrega, setMarcandoEntrega] = useState<string | null>(null);

  const [marcandoSemData, setMarcandoSemData] = useState<string | null>(null);
  const [motivoSemData, setMotivoSemData] = useState("");

  const [marcandoAPartir, setMarcandoAPartir] = useState<string | null>(null);
  const [diaAPartir, setDiaAPartir] = useState("");
  const [horaDaEntrega, setHoraDaEntrega] = useState("12:00");
  const cap = useCapacidade();
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [rascunho, setRascunho] = useState<string[] | null>(null);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  const [ancora, setAncora] = useState<string | null>(null);
  const hoje = hojeLocal();

  const entreguesHoje = useEntreguesHoje();
  const aberto = (e: Estado) => ESTADOS[e].aberto;

  const semOrdem = (f: LinhaDaFila) => f.prioridade === null;

  const [visitaAnterior, setVisitaAnterior] = useState<Visita | null>(null);
  const [leuVisita, setLeuVisita] = useState(false);

  const visitaGravada = useRef(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setVisitaAnterior(lerVisita(CHAVE_PROGRAMACAO_COMERCIAL));
    setLeuVisita(true);
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const linhasDaFila = useMemo(() => publicada.map((f, i) => ({ id: f.id, posicao: i + 1 })), [publicada]);
  const mudancas = useMemo(
    () => (leuVisita ? compararComVisita(linhasDaFila, visitaAnterior) : SEM_MUDANCAS),
    [leuVisita, linhasDaFila, visitaAnterior]
  );
  useEffect(() => {
    if (visitaGravada.current || !leuVisita || !carregado || linhasDaFila.length === 0) return;
    guardarVisita(visitaDe(linhasDaFila), CHAVE_PROGRAMACAO_COMERCIAL);
    visitaGravada.current = true;
  }, [leuVisita, carregado, linhasDaFila]);
  const novasVersoes = useMemo(
    () => publicada.filter((f) => mudancas.novas.has(f.id) && f.versao > 1).length,
    [publicada, mudancas]
  );

  const naTela = useMemo(() => {
    if (rascunho === null) return publicada;
    const porId = new Map(publicada.map((f) => [f.id, f]));
    const emOrdem = rascunho.map((id) => porId.get(id)).filter(Boolean) as LinhaDaFila[];

    const jaEstao = new Set(rascunho);
    return [...emOrdem, ...publicada.filter((f) => !jaEstao.has(f.id))];
  }, [rascunho, publicada]);

  const emDias = useMemo(
    () => dividirEmDias(naTela, cap.capacidade, cap.cortes, { de: hoje, feriados, entreguesHoje }),
    [naTela, cap.capacidade, cap.cortes, hoje, feriados, entreguesHoje]
  );

  const visiveis = useMemo(() => naTela.filter((f) => combina(f, busca)), [naTela, busca]);
  const temRascunho = rascunho !== null;

  const resumo = useMemo(() => {
    const s = (e: LinhaDaFila) => situacaoDoPrazo(e, hoje, aberto);
    return {
      total: naTela.length,
      naFila: naTela.filter((f) => f.estado === "aguardando").length,
      noEng: naTela.filter((f) => f.estado === "desenvolvendo").length,
      urgentes: naTela.filter((f) => f.urgente).length,
      repeticoes: naTela.filter((f) => f.deOnde === "repeticao").length,
      semOrdem: naTela.filter(semOrdem).length,

      atrasadas: naTela.filter((f) => s(f) === "atrasada").length,
    };
  }, [naTela, hoje]);

  const temOQuePublicar = temRascunho || resumo.semOrdem > 0;

  const mover = useCallback(
    (direcao: number) => {
      const ordem = naTela.map((f) => f.id);
      const nova = moverBloco(ordem, marcadas, direcao, new Set<string>());
      if (nova.join() !== ordem.join()) setRascunho(nova);
    },
    [naTela, marcadas]
  );

  function clicar(id: string, e: React.MouseEvent) {
    const r = marcarAoClicar(
      naTela.map((f) => f.id),
      marcadas,
      ancora,
      id,
      { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }
    );
    setMarcadas(r.marcadas);
    setAncora(r.ancora);
  }

  function marcarPorCampo(campo: "cliente" | "produto" | "geometria", valor: string) {
    setMarcadas(marcarLeva(naTela, (f) => f[campo], valor, (f) => f.id));
  }

  async function salvar() {

    if (!temOQuePublicar) return;
    setSalvando(true);
    setAviso(null);

    const entregas = new Map<string, { dia: string; hora: string | null }>();
    for (const f of naTela) {

      const e = entregaDaFicha(emDias.lugarDe.get(chaveDaFicha(f)), f, feriados);
      if (!e) continue;
      entregas.set(f.idReal, { dia: e.data, hora: e.hora });
    }

    const erro = await reordenar(naTela, entregas, reps.publicarOrdem);
    setSalvando(false);
    if (erro) return setAviso(erro);
    setRascunho(null);
    setMarcadas(new Set());
    await reps.recarregar();
    setAviso(
      `Sequência publicada. A engenharia já vê esta ordem, e os representantes passam a ver a data de entrega de ${entregas.size} ${
        entregas.size === 1 ? "ficha" : "fichas"
      } no Acompanhamento.`
    );
  }

  useEffect(() => {

    if (!temRascunho) return;
    const aoSair = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aoSair);
    return () => window.removeEventListener("beforeunload", aoSair);
  }, [temRascunho]);

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        A programação do comercial é de quem sequencia a fila da engenharia.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Rode <code className="font-mono">63-engenharia-de-variantes.sql</code> no SQL Editor do
        Supabase.
      </p>
    );
  }

  const podeMexer = acesso.podeEditar;

  async function cancelar(f: LinhaDaFila, motivo: string) {
    setCancelando(f.id);
    setAviso(
      f.deOnde === "repeticao"
        ? await reps.mudarEstado(f, "cancelado")
        : await mudarEstado(f, "cancelado", { motivo_situacao: motivo })
    );
    setCancelando(null);
  }

  async function semData(f: LinhaDaFila, motivo: string | null) {
    if (f.deOnde === "repeticao") {
      return setAviso("A marca de 'sem data' é da ficha; a repetição segue a data da fila.");
    }
    if (motivo !== null && motivo.trim() === "") {
      return setAviso("Diga o que falta (por exemplo: aguardando padrão de variante).");
    }
    setAviso(null);
    const e = await marcarSemData(f, motivo);
    if (e) return setAviso(e);
    setMarcandoSemData(null);
    setMotivoSemData("");
    setAviso(
      motivo
        ? `Ficha ${nomeDaFicha(f)}: sem data até resolver — ${motivo.trim()}. Foi para o fim da fila.`
        : `Ficha ${nomeDaFicha(f)}: voltou a ter data.`
    );
  }

  async function entregarAPartirDe(f: LinhaDaFila, dia: string | null) {
    if (dia !== null && !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return setAviso("Escolha o dia da entrega.");
    if (dia !== null && dia <= hoje) return setAviso("Escolha um dia depois de hoje: para hoje, a fila já resolve.");
    setAviso(null);
    const e = f.deOnde === "repeticao" ? await reps.marcarEntregaAPartirDe(f, dia) : await marcarEntregaAPartirDe(f, dia);
    if (e) return setAviso(e);
    setMarcandoAPartir(null);
    setDiaAPartir("");

    let desceu = false;
    if (dia) {
      const marcada = { ...f, entrega_a_partir_de: dia };
      const comMarca = naTela.map((x) => (x.id === f.id ? marcada : x));
      const nova = ordemComAPartirDe(comMarca, marcada, cap.capacidade, cap.cortes, { de: hoje, feriados, entreguesHoje }).map((x) => x.id);
      if (nova.join() !== naTela.map((x) => x.id).join()) {
        setRascunho(nova);
        desceu = true;
      }
    }
    setAviso(
      dia
        ? `Ficha ${nomeDaFicha(f)}: entrega a partir de ${dataBr(dia)}. ${desceu ? "Desceu na fila até o dia dela; " : ""}até lá ela não ocupa vaga da engenharia. Salve as alterações para publicar.`
        : `Ficha ${nomeDaFicha(f)}: volta a seguir a fila.`
    );
  }

  async function entregarNoDia(f: LinhaDaFila, hora: string | null) {
    if (hora !== null && !/^[0-2][0-9]:[0-5][0-9]$/.test(hora)) {
      return setAviso("Escolha a hora da entrega (por exemplo 14:00).");
    }
    setAviso(null);

    const e = f.deOnde === "repeticao" ? await reps.marcarEntregaNoDia(f, hora) : await marcarEntregaNoDia(f, hora);
    if (e) return setAviso(e);
    setMarcandoEntrega(null);
    setAviso(
      hora
        ? `Ficha ${nomeDaFicha(f)}: a engenharia entrega no mesmo dia em que fizer, até ${hora}.`
        : `Ficha ${nomeDaFicha(f)}: entrega volta ao padrão, dia útil seguinte até 08:30.`
    );
  }

  return (
    <div className="space-y-4">
      {aviso && (
        <p className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-800 print:hidden dark:bg-teal-500/10 dark:text-teal-300">
          {aviso}
        </p>
      )}

      {fraseDasMudancas(mudancas, { soNovas: true, novasVersoes }) && (
        <p
          className={`rounded-md border px-3 py-2 text-xs print:hidden ${
            mudancas.primeiraVez
              ? "border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              : "border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-700/50 dark:bg-teal-500/10 dark:text-teal-200"
          }`}
        >
          {fraseDasMudancas(mudancas, { soNovas: true, novasVersoes })}
          {mudancas.ultimaVisita && (
            <span className="ml-1 font-normal opacity-80">
              Você olhou pela última vez em{" "}
              {new Date(mudancas.ultimaVisita).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. As
              novas estão pintadas de verde e ficam assim até você fechar a tela.
            </span>
          )}
        </p>
      )}

      {resumo.semOrdem > 0 && (
        <p className="rounded-md border border-violet-300 bg-violet-50 px-3 py-2 text-xs text-violet-900 print:hidden dark:border-violet-700/50 dark:bg-violet-500/10 dark:text-violet-200">
          <strong>
            {resumo.semOrdem} {resumo.semOrdem === 1 ? "ficha ainda sem ordem publicada" : "fichas ainda sem ordem publicada"}
          </strong>
          , no fim da fila e pintadas de roxo (mesmo as urgentes). Mova para onde quiser e clique em{" "}
          <strong>Salvar alterações</strong>; se o fim da fila já está bom, é só salvar.
        </p>
      )}

      {semMae.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 print:hidden dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-200">
          <strong>
            {semMae.length} {semMae.length === 1 ? "repetição não entrou na fila" : "repetições não entraram na fila"}
          </strong>
          : a ficha de origem ({semMae.map((r) => `${r.ficha}/${r.versao}/${r.seq}`).join(", ")}) não está na
          plataforma. A engenharia continua tendo de fazê-las.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 print:hidden sm:grid-cols-3 lg:grid-cols-6">
        <Cartao titulo="Na programação" valor={resumo.total} sufixo="variantes" />
        <Cartao titulo="Aguardando a engenharia" valor={resumo.naFila} sufixo="variantes" />
        <Cartao titulo="Em desenvolvimento" valor={resumo.noEng} sufixo="variantes" />
        <Cartao
          titulo="Repetições"
          valor={resumo.repeticoes}
          sufixo="ocupam vaga"
          tom={resumo.repeticoes > 0 ? "atencao" : "neutro"}
        />
        <Cartao
          titulo="Urgentes"
          valor={resumo.urgentes}
          sufixo="variantes"
          tom={resumo.urgentes > 0 ? "urgente" : "neutro"}
        />
        <Cartao
          titulo="Atrasadas"
          valor={resumo.atrasadas}
          sufixo="prazo vencido"
          tom={resumo.atrasadas > 0 ? "ruim" : "neutro"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por ficha, cliente, família, variante…"
          className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />

        {temOQuePublicar && podeMexer && (
          <span className="ml-auto flex items-center gap-2">
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {temRascunho
                ? "ordem alterada, ainda não publicada"
                : resumo.semOrdem === 1
                  ? "1 ficha sem ordem publicada"
                  : `${resumo.semOrdem} fichas sem ordem publicada`}
            </span>

            {temRascunho && (
              <button
                type="button"
                onClick={() => {
                  setRascunho(null);
                  setMarcadas(new Set());
                }}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 transition dark:border-slate-700 dark:text-slate-300"
              >
                Descartar
              </button>
            )}
            <button
              type="button"
              disabled={salvando}
              onClick={salvar}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
            >
              {salvando ? "Publicando…" : "Salvar alterações"}
            </button>
          </span>
        )}

        {!temRascunho && (
          <button
            type="button"
            onClick={() => window.print()}
            className={`${temOQuePublicar && podeMexer ? "" : "ml-auto "}rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300`}
          >
            Imprimir
          </button>
        )}
      </div>

      <p className="text-xs text-slate-400 print:hidden">
        Clique no número da ordem para marcar. <strong>Ctrl</strong> marca vários,{" "}
        <strong>Shift</strong> marca a faixa — e os botões movem a leva inteira junta. Clicando no
        cliente ou no produto você marca a leva daquele valor de uma vez.
      </p>

      <section className="rounded-lg border border-slate-200 bg-white p-4 print:border-0 print:p-0 dark:border-slate-800 dark:bg-slate-950">
        <div className="hidden print:mb-2 print:block">
          <h1 className="text-lg font-bold">Programação do comercial</h1>
          <p className="text-xs">
            {new Date().toLocaleString("pt-BR")} · {resumo.total} variantes
          </p>
        </div>

        {visiveis.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            {naTela.length === 0
              ? "Nenhuma ficha na programação. Cadastre em Nova ficha."
              : `Nenhuma das ${naTela.length} casa com “${busca}”.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            {cap.faltaMigracao ? (
              <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
                A fila aparece inteira, mas ainda <strong>sem a divisão por dia</strong>: falta
                rodar a migração <code className="font-mono">114-variantes-capacidade-e-desfecho.sql</code>.
              </p>
            ) : cap.erro ? (
              <p className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
                Não consegui ler a capacidade da engenharia, então não divido a fila em dias:{" "}
                {cap.erro}
              </p>
            ) : (
              <div className="mb-3">
                <PainelDeCapacidade
                  padrao={cap.padrao}
                  excecoes={cap.excecoes}
                  podeEditar={podeMexer}
                  onSalvar={cap.salvarCapacidade}
                  onApagar={cap.apagarExcecao}
                />
              </div>
            )}

            <table className="w-full text-xs [&_td]:pr-2 [&_td:last-child]:pr-0 [&_th]:pr-2 [&_th:last-child]:pr-0">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
                  <th className="pb-1 font-medium">ordem</th>
                  <th className="pb-1 font-medium">Ficha</th>

                  <th className="pb-1 font-medium">Cliente</th>
                  <th className="pb-1 font-medium">Família · geometria · liga</th>
                  <th className="pb-1 font-medium">Variante</th>
                  <th className="pb-1 font-medium">Pranchetas/peças</th>

                  <th className="pb-1 font-medium" title="A data que o cliente quer a peça piloto.">Pedida pelo cliente</th>

                  <th className="pb-1 font-medium" title="Quando a peça piloto chega ao comercial: a fila alcança a ficha num dia e a engenharia entrega no dia útil seguinte até 08:30, salvo marca de mesmo dia. É o MESMO nome e a MESMA data da coluna na Programação da engenharia.">Data de entrega</th>
                  <th className="pb-1 font-medium">Situação</th>

                  <th className="pb-1 font-medium" title="A exceção que a líder enxerga e a conta não: depois desta ficha, o dia acabou. A marca vence a capacidade cadastrada.">Fecha o dia</th>
                  <th className="pb-1 font-medium" title="Padrão: dia útil seguinte até 08:30. Marque aqui quando a variante tem de sair no mesmo dia em que for feita, e até que hora.">Entrega</th>

                  <th className="pb-1 font-medium" title="Para a variante que não pode ter data ainda: marque o que falta (por exemplo, o padrão de variante do cliente). Ela vai para o fim da fila e deixa de mostrar data prometida em todas as telas.">Sem data</th>
                  <th className="pb-1 font-medium" title="Para a variante que só pode ser entregue a partir de um dia (por exemplo, esperando matéria-prima). Ao marcar, ela desce na ordem até o primeiro dia cuja entrega cai nesta data ou depois, mesmo além do fim da programação, e entra na frente das variantes desse dia. Até lá não ocupa vaga da engenharia.">Entregar a partir de</th>
                  <th className="pb-1 font-medium" title="Encerrar o desenvolvimento. Pede o motivo.">Cancelar</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((f, iVisivel) => {
                  const s = situacaoDoPrazo(f, hoje, aberto);
                  const pos = naTela.findIndex((x) => x.id === f.id);
                  const marcada = marcadas.has(f.id);
                  const lugar = emDias.lugarDe.get(chaveDaFicha(f));
                  const anterior = iVisivel > 0 ? visiveis[iVisivel - 1] : null;
                  const diaAnterior = anterior
                    ? emDias.lugarDe.get(chaveDaFicha(anterior))?.dia
                    : null;
                  const abreDia = lugar !== undefined && lugar.dia !== diaAnterior;
                  const oDia = abreDia ? emDias.dias.find((d) => d.dia === lugar.dia) : null;
                  const entrega = entregaDaFicha(lugar, f, feriados);

                  const conflito = conflitoDePrazo(
                    f.data_solicitada ?? f.entrega_prevista,
                    entrega?.data ?? null
                  );
                  return (
                    <Fragment key={`g-${f.id}`}>

                    {oDia && <CabecalhoDoDia dia={oDia} colunas={13} hoje={hoje} />}
                    <tr
                      key={f.id}
                      className={`border-b border-slate-100 align-top last:border-0 dark:border-slate-900 ${
                        marcada
                          ? "bg-teal-50 dark:bg-teal-500/10"
                          : semOrdem(f)
                            ? "bg-violet-50 dark:bg-violet-500/10"
                            : f.urgente
                              ? "bg-rose-50/50 dark:bg-rose-500/5"
                              : ""
                      } ${mudancas.novas.has(f.id) ? "ring-1 ring-inset ring-teal-400/70" : ""}`}
                    >
                      <td className="py-1">
                        <button
                          type="button"
                          disabled={!podeMexer}
                          onClick={(e) => clicar(f.id, e)}
                          title="clique para marcar · Ctrl soma · Shift faz faixa"
                          className={`h-7 w-9 rounded border text-xs tabular-nums transition ${
                            marcada
                              ? "border-teal-500 bg-teal-600 font-semibold text-white"
                              : "border-slate-300 text-slate-500 hover:border-teal-400 dark:border-slate-700 dark:text-slate-400"
                          }`}
                        >
                          {pos + 1}
                        </button>
                      </td>

                      <td className="py-1 font-medium tabular-nums text-slate-800 dark:text-slate-200">
                        {nomeDaFicha(f)}

                        {f.deOnde === "repeticao" && (
                          <span
                            className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-violet-800 dark:bg-violet-500/20 dark:text-violet-300"
                            title="A mesma variante pedida de novo. Ocupa uma vaga do dia como qualquer outra."
                          >
                            {f.repeticao}ª repetição
                          </span>
                        )}
                        <MarcaUrgente urgente={f.urgente} />
                        <MarcaHeranca f={f} />

                        {semOrdem(f) && (
                          <span
                            className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-violet-800 dark:bg-violet-500/20 dark:text-violet-300"
                            title="Entrou depois da última publicação e ainda não tem posição: está no fim da fila até você posicionar e salvar."
                          >
                            sem ordem
                          </span>
                        )}

                        {mudancas.novas.has(f.id) && (
                          <span
                            className="ml-1.5 rounded bg-teal-100 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-teal-800 dark:bg-teal-500/20 dark:text-teal-300"
                            title={f.versao > 1 ? "Nova versão criada a partir de uma reprovação, desde a sua última visita." : "Cadastrada desde a sua última visita a esta tela."}
                          >
                            {f.versao > 1 ? "nova versão" : "nova"}
                          </span>
                        )}

                        <span className="block text-[0.7rem] text-slate-400">{f.motivo}</span>
                      </td>

                      <td className="py-1 text-slate-700 dark:text-slate-300">

                        <button
                          type="button"
                          disabled={!podeMexer}
                          onClick={() => marcarPorCampo("cliente", f.cliente)}
                          title="marcar todas deste cliente"
                          className="text-left hover:underline"
                        >
                          {f.cliente}
                        </button>
                        <span className="block max-w-[12rem] truncate text-[0.7rem] text-slate-400" title={[f.marca, segmentoDoCanal(f.canal_venda)].filter(Boolean).join(" · ")}>
                          {[f.marca, segmentoDoCanal(f.canal_venda)].filter(Boolean).join(" · ")}
                        </span>
                      </td>

                      <td className="py-1">
                        <button
                          type="button"
                          disabled={!podeMexer}
                          onClick={() => marcarPorCampo("produto", f.produto)}
                          title="marcar todas deste produto"
                          className="text-left font-medium text-slate-800 hover:underline dark:text-slate-200"
                        >
                          {f.produto}
                        </button>
                        {f.geometria && (
                          <button
                            type="button"
                            disabled={!podeMexer}
                            onClick={() => marcarPorCampo("geometria", f.geometria ?? "")}
                            title="marcar todas desta geometria — é o agrupamento por perfil"
                            className="block text-left text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
                          >
                            {f.geometria}
                          </button>
                        )}

                        {f.variante_base?.trim() || f.familia_base?.trim() ? (
                          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                            {f.variante_base?.trim() || f.familia_base}
                          </span>
                        ) : (
                          <span className="block text-xs text-amber-700 dark:text-amber-500">
                            liga: a engenharia define
                          </span>
                        )}
                      </td>

                      <td className="py-1 font-medium text-slate-800 dark:text-slate-200">
                        {f.variante_comercial}
                      </td>

                      <td className="py-1 text-xs text-slate-700 dark:text-slate-300">
                        {oQueProduzir(f)}
                      </td>

                      <td className={`py-1 tabular-nums whitespace-nowrap ${TOM_PRAZO[s]}`}>
                        {dataBr(f.data_solicitada ?? f.entrega_prevista)}
                        {ROTULO_PRAZO[s] && (
                          <span className="ml-1 text-[0.7rem] font-normal">{ROTULO_PRAZO[s]}</span>
                        )}
                      </td>

                      <td className="py-1 tabular-nums text-xs">
                        {lugar && entrega ? (
                          <span
                            className={
                              conflito.atrasa
                                ? "font-semibold text-rose-700 dark:text-rose-400"
                                : "text-slate-600 dark:text-slate-400"
                            }
                            title={`A fila faz em ${dataBr(lugar.data)}; ${
                              entrega.mesmoDia ? "marcada para sair no mesmo dia" : "entrega no dia útil seguinte até 08:30"
                            }.`}
                          >
                            {dataBr(entrega.data)}
                            <span className="ml-1 text-[0.7rem] font-normal text-slate-400">
                              {entrega.mesmoDia ? (entrega.hora ? `até ${entrega.hora}` : "mesmo dia") : "até 08:30"}
                            </span>
                            {conflito.atrasa && (
                              <span className="block text-[0.7rem] font-normal">
                                {conflito.dias} d além do prometido
                              </span>
                            )}
                          </span>
                        ) : semDataDefinida(f) ? (
                          <span className="text-amber-700 dark:text-amber-400" title={f.sem_data_motivo ?? ""}>
                            sem data
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      <td className="py-1 text-xs">
                        {f.estado === "desenvolvendo" ? (
                          <span className="text-teal-700 dark:text-teal-400">
                            na engenharia
                            {f.eng_inicio && (
                              <span className="block text-slate-400">
                                desde {dataBr(f.eng_inicio.slice(0, 10))}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-500">aguardando a engenharia pegar</span>
                        )}
                      </td>

                      <td className="py-1 text-xs">
                        {cap.faltaMigracao || cap.erro ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!podeMexer}
                            onClick={async () => {
                              const e = await cap.alternarCorte(f, lugar?.data ?? null);
                              if (e) setAviso(e);
                            }}
                            className={`rounded border px-2 py-0.5 text-[0.7rem] font-medium transition ${
                              cap.cortes.has(chaveDaFicha(f))
                                ? "border-amber-500 bg-amber-400 text-amber-950"
                                : "border-slate-300 text-slate-500 hover:border-amber-400 dark:border-slate-700 dark:text-slate-400"
                            } ${podeMexer ? "" : "opacity-50"}`}
                          >
                            {cap.cortes.has(chaveDaFicha(f)) ? "FECHA O DIA" : "fecha o dia"}
                          </button>
                        )}
                      </td>

                      <td className="py-1 text-xs">

                        {f.entrega_no_dia ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <span className="rounded border border-rose-400 bg-rose-100 px-2 py-0.5 text-[0.7rem] font-semibold text-rose-800 dark:border-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                              mesmo dia{f.entrega_hora ? ` até ${f.entrega_hora}` : ""}
                            </span>
                            {podeMexer && (
                              <button
                                type="button"
                                onClick={() => void entregarNoDia(f, null)}
                                className="text-[0.7rem] text-slate-400 underline hover:text-slate-600"
                                title="Volta ao padrão: dia útil seguinte até 08:30."
                              >
                                padrão
                              </button>
                            )}
                          </span>
                        ) : marcandoEntrega === f.id ? (
                          <span className="flex items-center gap-1 print:hidden">
                            <input
                              type="time"
                              value={horaDaEntrega}
                              onChange={(e) => setHoraDaEntrega(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void entregarNoDia(f, horaDaEntrega);
                                }
                                if (e.key === "Escape") setMarcandoEntrega(null);
                              }}
                              autoFocus
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => void entregarNoDia(f, horaDaEntrega)}
                              className="rounded bg-rose-600 px-1.5 py-0.5 text-[0.7rem] font-medium text-white hover:bg-rose-700"
                            >
                              ok
                            </button>
                            <button
                              type="button"
                              onClick={() => setMarcandoEntrega(null)}
                              className="text-[0.7rem] text-slate-400 hover:text-slate-600"
                            >
                              sair
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!podeMexer}
                            onClick={() => setMarcandoEntrega(f.id)}
                            className={`rounded border border-slate-300 px-2 py-0.5 text-[0.7rem] font-medium text-slate-500 transition hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 ${
                              podeMexer ? "" : "opacity-50"
                            }`}
                            title="Esta variante tem de sair no mesmo dia em que for feita. Pede a hora."
                          >
                            mesmo dia
                          </button>
                        )}
                      </td>

                      <td className="py-1 text-xs">
                        {f.deOnde === "repeticao" ? (
                          <span className="text-slate-300" title="A marca é da ficha; a repetição segue a data da fila.">—</span>
                        ) : semDataDefinida(f) ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <span
                              className="rounded border border-amber-400 bg-amber-100 px-2 py-0.5 text-[0.7rem] font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                              title={f.sem_data_motivo ?? ""}
                            >
                              sem data
                            </span>
                            {podeMexer && (
                              <button
                                type="button"
                                onClick={() => void semData(f, null)}
                                className="text-[0.7rem] text-slate-400 underline decoration-dotted hover:text-slate-600"
                                title="Devolve a ficha ao fluxo normal: volta a receber data pela fila."
                              >
                                tirar
                              </button>
                            )}
                          </span>
                        ) : marcandoSemData === f.id ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <input
                              value={motivoSemData}
                              onChange={(e) => setMotivoSemData(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void semData(f, motivoSemData);
                                if (e.key === "Escape") setMarcandoSemData(null);
                              }}
                              autoFocus
                              placeholder="o que falta?"
                              list="motivos-sem-data"
                              className="w-40 rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => void semData(f, motivoSemData)}
                              className="rounded bg-amber-600 px-1.5 py-0.5 text-[0.7rem] font-medium text-white hover:bg-amber-700"
                            >
                              ok
                            </button>
                            <button
                              type="button"
                              onClick={() => setMarcandoSemData(null)}
                              className="text-[0.7rem] text-slate-400 hover:text-slate-600"
                            >
                              sair
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!podeMexer}
                            onClick={() => {
                              setMotivoSemData("");
                              setMarcandoSemData(f.id);
                            }}
                            className={`rounded border border-slate-300 px-2 py-0.5 text-[0.7rem] font-medium text-slate-500 transition hover:border-amber-400 hover:text-amber-700 dark:border-slate-700 dark:text-slate-400 ${podeMexer ? "" : "opacity-50"}`}
                            title="Esta variante não pode ter data ainda (por exemplo: aguardando o padrão de variante do cliente). Vai para o fim da fila e some das datas prometidas."
                          >
                            sem data
                          </button>
                        )}
                      </td>

                      <td className="py-1 text-xs">
                        {f.entrega_a_partir_de ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <span
                              className="rounded border border-sky-400 bg-sky-100 px-2 py-0.5 text-[0.7rem] font-semibold whitespace-nowrap text-sky-900 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                              title="A fila só faz esta variante num dia cuja entrega cai nesta data ou depois."
                            >
                              a partir de {dataBr(f.entrega_a_partir_de)}
                            </span>
                            {podeMexer && (
                              <button
                                type="button"
                                onClick={() => void entregarAPartirDe(f, null)}
                                className="text-[0.7rem] text-slate-400 underline decoration-dotted hover:text-slate-600"
                                title="Volta a seguir a fila normal."
                              >
                                tirar
                              </button>
                            )}
                          </span>
                        ) : marcandoAPartir === f.id ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <input
                              type="date"
                              value={diaAPartir}
                              min={hoje}
                              onChange={(e) => setDiaAPartir(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void entregarAPartirDe(f, diaAPartir);
                                if (e.key === "Escape") setMarcandoAPartir(null);
                              }}
                              autoFocus
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => void entregarAPartirDe(f, diaAPartir)}
                              className="rounded bg-sky-600 px-1.5 py-0.5 text-[0.7rem] font-medium text-white hover:bg-sky-700"
                            >
                              ok
                            </button>
                            <button type="button" onClick={() => setMarcandoAPartir(null)} className="text-[0.7rem] text-slate-400 hover:text-slate-600">
                              sair
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!podeMexer}
                            onClick={() => {
                              setDiaAPartir("");
                              setMarcandoAPartir(f.id);
                            }}
                            className={`rounded border border-slate-300 px-2 py-0.5 text-[0.7rem] font-medium text-slate-500 transition hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:text-slate-400 ${podeMexer ? "" : "opacity-50"}`}
                            title="Esta variante só pode ser entregue a partir de um dia (por exemplo, esperando matéria-prima)."
                          >
                            escolher dia
                          </button>
                        )}
                      </td>

                      <td className="py-1 text-xs">
                        <BotaoCancelar
                          ficha={f}
                          desabilitado={!podeMexer}
                          salvando={cancelando === f.id}
                          aoCancelar={(motivo) => cancelar(f, motivo)}
                        />
                      </td>
                    </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-400 print:hidden">
        A ordem só chega à engenharia quando você clica em <strong>Salvar alterações</strong>. Ficha
        nova entra no <strong>fim</strong>, urgente ou não, e fica roxa até você posicionar e salvar; a marca
        de <strong>urgente</strong> continua vermelha para você decidir onde ela entra. A entrega padrão é no{" "}
        dia útil seguinte até 08:30; a exceção &ldquo;mesmo dia&rdquo; se marca na coluna Entrega.
      </p>

      <BarraDeMover
        quantas={marcadas.size}
        fila="fila da engenharia"
        posicoes={naTela
          .map((f, i) => (marcadas.has(f.id) ? i + 1 : 0))
          .filter((i) => i > 0)}
        total={naTela.length}
        podeEditar={podeMexer}
        ocupado={salvando}
        onMover={mover}
        onLimpar={() => setMarcadas(new Set())}
      />
    </div>
  );
}
