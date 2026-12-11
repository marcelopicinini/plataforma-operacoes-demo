"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita, faltaTabela, mensagemErroBanco } from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import { usePergunta } from "@/components/ui/Pergunta";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { Aviso, Campo, Carregando, Cartao, Chip, INPUT, SemTabela, Secao, ThOrdenavel, botao, botaoMiudo } from "@/components/ui/base";
import { decimal, porcento } from "@/lib/formato";
import {
  COLUNAS_DA_ACAO,
  JANELA_DOS_INDICADORES,
  MOTIVO_DESFEITO,
  ROTULO_DA_ORIGEM,
  SETORES_DA_REUNIAO,
  conferirAcao,
  deLinha,
  diaLocal,
  diaMes,
  estaVencida,
  fechadasNaJanela,
  feitaNoPrazo,
  hojeNaFabrica,
  indicadoresDaRotina,
  montarQuadro,
  prazosRapidos,
  rotuloDoPrazo,
  somarDias,
  sugerirResponsaveis,
  type Acao,
  type Origem,
  type RascunhoDeAcao,
} from "@/lib/reuniao/acoes";

const DIAS_DE_FECHADAS = 60;

interface Campos {
  oQue: string;
  setor: string;
  responsavel: string;
  prazo: string;
  contexto: string;
}

const VAZIO: Campos = { oQue: "", setor: "", responsavel: "", prazo: "", contexto: "" };

export default function AcoesDaReuniao({
  origem,
  soDaOrigem = false,
  setores = SETORES_DA_REUNIAO,
  setorPadrao = "",
  explica,
  rascunho = null,
}: {

  origem: Origem;

  soDaOrigem?: boolean;

  setores?: readonly string[];

  setorPadrao?: string;
  explica?: string;

  rascunho?: RascunhoDeAcao | null;
}) {
  const hoje = useMemo(() => hojeNaFabrica(), []);
  const pergunta = usePergunta();
  const [acoes, setAcoes] = useState<Acao[] | null>(null);
  const [semTabela, setSemTabela] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [ultimaFeita, setUltimaFeita] = useState<Acao | null>(null);

  const [form, setForm] = useState<"nova" | string | null>(null);
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [verFechadas, setVerFechadas] = useState(false);

  const carregar = useCallback(async () => {
    const sb = criarClienteNavegador();
    const corte = somarDias(hoje, -DIAS_DE_FECHADAS);
    const r = await lerPaginado<Record<string, unknown>>((de, ate, contar) => {
      let q = sb
        .from("reuniao_acao")
        .select(COLUNAS_DA_ACAO, contar ? { count: "exact" } : undefined)
        .or(`situacao.eq.aberta,concluida_em.gte.${corte}`);
      if (soDaOrigem) q = q.eq("origem", origem);
      return q.order("prazo").order("id").range(de, ate);
    });
    if (!r.ok) {

      if (faltaTabela(r.erro.code)) {
        setSemTabela(true);
        setAcoes([]);
        return;
      }
      setErro(mensagemErroBanco(r.erro, "Não consegui ler as ações"));
      setAcoes([]);
      return;
    }
    setSemTabela(false);
    setAcoes(r.linhas.map(deLinha));
  }, [hoje, origem, soDaOrigem]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!rascunho) return;
    setForm("nova");
    setCampos({ ...VAZIO, oQue: rascunho.oQue, setor: rascunho.setor ?? setorPadrao, contexto: rascunho.contexto ?? "" });
  }, [rascunho, setorPadrao]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const quadro = useMemo(() => montarQuadro(acoes ?? [], hoje, setores), [acoes, hoje, setores]);
  const numeros = useMemo(() => indicadoresDaRotina(acoes ?? [], hoje), [acoes, hoje]);
  const fechadas = useMemo(() => fechadasNaJanela(acoes ?? [], hoje), [acoes, hoje]);

  async function mudar(a: Acao, valores: Record<string, unknown>, oQue: string, soSe?: { situacao: string }): Promise<boolean> {
    setErro(null);
    const sb = criarClienteNavegador();

    const r = await sb
      .from("reuniao_acao")
      .update(valores)
      .eq("id", a.id)
      .eq("situacao", soSe?.situacao ?? a.situacao)
      .select("id");
    const problema = conferirEscrita(r, oQue);
    if (problema) {
      setErro(problema);
      return false;
    }
    await carregar();
    return true;
  }

  async function marcarFeita(a: Acao) {
    if (await mudar(a, { situacao: "feita" }, "marcar a ação como feita", { situacao: "aberta" })) setUltimaFeita(a);
  }

  async function anotar(a: Acao) {
    const nota = await pergunta.pedirTexto({
      titulo: "O que foi feito",
      texto: a.oQue,
      rotulo: "O que foi feito",
      placeholder: "ex.: trocado o rolamento; a perda voltou a 3%",
      inicial: a.notaFechamento ?? "",
      obrigatorio: true,
      sim: "Guardar",
    });
    if (nota === null) return;

    if (await mudar(a, { nota_fechamento: nota.trim() }, "guardar o que foi feito", { situacao: "feita" })) setUltimaFeita(null);
  }

  async function desfazer(a: Acao) {
    if (await mudar(a, { situacao: "aberta", motivo_reabertura: MOTIVO_DESFEITO }, "desfazer", { situacao: "feita" })) setUltimaFeita(null);
  }

  async function reabrir(a: Acao) {
    const motivo = await pergunta.pedirTexto({
      titulo: "Reabrir a ação",
      texto: a.oQue,
      rotulo: "Por que reabrir?",
      placeholder: "ex.: o problema voltou na Linha Beta",
      obrigatorio: true,
      sim: "Reabrir",
    });
    if (motivo === null) return;
    await mudar(a, { situacao: "aberta", motivo_reabertura: motivo.trim() }, "reabrir a ação", { situacao: a.situacao });
  }

  async function cancelar(a: Acao) {
    const motivo = await pergunta.pedirTexto({
      titulo: "Cancelar a ação",
      texto: `${a.oQue}. A ação não é apagada: fica nas fechadas, com o motivo.`,
      rotulo: "Por que cancelar?",
      placeholder: "ex.: o cliente desistiu do pedido",
      obrigatorio: true,
      perigo: true,
      sim: "Cancelar a ação",
      nao: "Voltar",
    });
    if (motivo === null) return;
    await mudar(a, { situacao: "cancelada", nota_fechamento: motivo.trim() }, "cancelar a ação", { situacao: "aberta" });
  }

  function abrirNova(setor?: string) {
    setForm("nova");
    setCampos({ ...VAZIO, setor: setor ?? setorPadrao });
  }

  function abrirEdicao(a: Acao) {
    setForm(a.id);
    setCampos({ oQue: a.oQue, setor: a.setor, responsavel: a.responsavel, prazo: a.prazo, contexto: a.contexto ?? "" });
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando) return;
    const conferido = conferirAcao(campos, hoje);
    if (conferido.falta) return setErro(conferido.falta);
    if (conferido.perguntar && !(await pergunta.confirmar({ titulo: "Confere o prazo?", texto: conferido.perguntar, sim: "Gravar assim" }))) return;
    const editando = form && form !== "nova" ? (acoes ?? []).find((a) => a.id === form) ?? null : null;
    if (editando && editando.prazo !== campos.prazo && diaLocal(editando.criadoEm) !== hoje) {
      const ok = await pergunta.confirmar({
        titulo: "Mudar o prazo",
        texto:
          `De ${diaMes(editando.prazo)} para ${diaMes(campos.prazo)}. A mudança fica registrada, e o "no prazo" continua contando ` +
          `o prazo combinado quando a ação nasceu (${diaMes(editando.prazoInicial ?? editando.prazo)}): adiar não transforma atraso em prazo cumprido.`,
        sim: "Mudar o prazo",
      });
      if (!ok) return;
    }
    setSalvando(true);
    setErro(null);
    const valores = {
      o_que: campos.oQue.trim(),
      setor: campos.setor.trim(),
      responsavel: campos.responsavel.trim(),
      prazo: campos.prazo,
      contexto: campos.contexto.trim() || null,
    };
    if (editando) {
      const ok = await mudar(editando, valores, "gravar a mudança na ação");
      setSalvando(false);
      if (ok) setForm(null);
      return;
    }
    const sb = criarClienteNavegador();
    const r = await sb
      .from("reuniao_acao")
      .insert({ ...valores, origem })
      .select("id");
    setSalvando(false);
    const problema = conferirEscrita(r, "gravar a ação");
    if (problema) return setErro(problema);

    setCampos({ ...VAZIO, setor: valores.setor });
    await carregar();
  }

  if (acoes === null) return <Carregando oQue="as ações da reunião" />;

  if (semTabela) {
    return (
      <Secao titulo="Ações da reunião" explica="O que foi combinado, com dono e prazo, para a reunião seguinte cobrar.">
        <div className="space-y-2 pt-2">
          <SemTabela migracao="supabase/231-reuniao-acoes.sql" />
          <p className="text-xs text-slate-500 dark:text-slate-400">Enquanto isso, as anotações por setor continuam funcionando como sempre.</p>
        </div>
      </Secao>
    );
  }

  const opcoesDeSetor = [...new Set([...setores, ...quadro.porSetor.map((s) => s.setor), campos.setor].filter(Boolean))].map((s) => ({ value: s, label: s }));
  const sugestoes = form ? sugerirResponsaveis(acoes, campos.responsavel) : [];

  const linhaDaAcao = (a: Acao, mostrarSetor: boolean) => {
    const vencida = estaVencida(a, hoje);
    return (
      <li key={a.id} className="flex items-start gap-2 py-2">
        <button
          type="button"
          onClick={() => void marcarFeita(a)}
          title="Marcar como feita. A nota do que foi feito vem depois, se quiser."
          className={botao("calmo", "pequeno") + " shrink-0"}
        >
          Feita
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-900 dark:text-slate-100">{a.oQue}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {mostrarSetor && <span className="font-medium text-slate-700 dark:text-slate-300">{a.setor} · </span>}
            {a.responsavel} ·{" "}
            <span className={vencida ? "font-semibold text-rose-700 dark:text-rose-400" : ""} title={`Prazo ${diaMes(a.prazo)}`}>
              {rotuloDoPrazo(a.prazo, hoje)}
            </span>
            {a.contexto && <> · {a.contexto}</>}
            {a.origem !== origem && <> · {ROTULO_DA_ORIGEM[a.origem]}</>}
          </p>
          {a.motivoReabertura && a.motivoReabertura !== MOTIVO_DESFEITO && (
            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">Reaberta: {a.motivoReabertura}</p>
          )}
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => abrirEdicao(a)} className={botaoMiudo(false)} title="Mudar o texto, o responsável ou o prazo">
            Editar
          </button>
          <button type="button" onClick={() => void cancelar(a)} className={botaoMiudo(false)} title="Cancelar não apaga: a ação fica nas fechadas, com o motivo">
            Cancelar
          </button>
        </div>
      </li>
    );
  };

  return (
    <Secao
      titulo="Ações da reunião"
      explica={
        explica ??
        "O que foi combinado, com dono e prazo. A reunião começa pelas vencidas; o que não tem dono nem prazo não é cobrado por ninguém."
      }
      acoes={
        form === null ? (
          <button type="button" onClick={() => abrirNova()} className={botao("firme", "medio")}>
            Nova ação
          </button>
        ) : undefined
      }
    >
      <div className="space-y-4 pt-3">
        {pergunta.janela}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cartao titulo="Abertas" valor={numeros.abertas} />
          <Cartao titulo="Vencidas" valor={numeros.vencidas} tom={numeros.vencidas > 0 ? "ruim" : "bom"} />
          <Cartao
            titulo={`No prazo (${JANELA_DOS_INDICADORES} dias)`}
            valor={numeros.pctNoPrazo === null ? "sem feitas" : porcento(numeros.pctNoPrazo, 0)}
            tom={numeros.pctNoPrazo === null ? "neutro" : numeros.pctNoPrazo >= 80 ? "bom" : "atencao"}
            sufixo={`${numeros.noPrazo} de ${numeros.feitas} feitas${numeros.canceladas ? ` · ${numeros.canceladas} canceladas` : ""}`}
          />
          <Cartao
            titulo="Tempo médio para fechar"
            valor={numeros.tempoMedioDias === null ? "sem feitas" : `${decimal(numeros.tempoMedioDias, 1)} dias`}
            sufixo={`da criação à feita, ${JANELA_DOS_INDICADORES} dias`}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          O &ldquo;no prazo&rdquo; conta contra o prazo combinado quando a ação nasceu: adiar fica registrado, mas não
          transforma atraso em prazo cumprido. Cancelada fica fora das duas contas, porque não foi feita.
        </p>

        <Aviso texto={erro} tom="ruim" />

        {ultimaFeita && (
          <div className="flex flex-wrap items-center gap-2 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
            <span className="min-w-0 flex-1">Feita: {ultimaFeita.oQue}</span>
            <button type="button" onClick={() => void anotar(ultimaFeita)} className={botaoMiudo(false)}>
              Anotar o que foi feito
            </button>
            <button type="button" onClick={() => void desfazer(ultimaFeita)} className={botaoMiudo(false)}>
              Desfazer
            </button>
          </div>
        )}

        {form !== null && (
          <form onSubmit={(e) => void salvar(e)} className="space-y-3 rounded-lg border border-teal-300 p-3 dark:border-teal-700/60">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{form === "nova" ? "Nova ação" : "Editar a ação"}</p>
            <Campo rotulo="O que fazer" obrigatorio>
              <input
                autoFocus
                value={campos.oQue}
                onChange={(e) => setCampos({ ...campos, oQue: e.target.value })}
                maxLength={500}
                placeholder="ex.: conferir a temperatura da estufa da Linha Beta"
                className={INPUT}
              />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Setor" obrigatorio>
                <ComboBox opcoes={opcoesDeSetor} valor={campos.setor} onChange={(v) => setCampos({ ...campos, setor: v })} placeholder="Escolha o setor" />
              </Campo>
              <Campo rotulo="Responsável" obrigatorio ajuda="um nome">
                <input
                  value={campos.responsavel}
                  onChange={(e) => setCampos({ ...campos, responsavel: e.target.value })}
                  placeholder="Quem vai fazer"
                  autoComplete="off"
                  className={INPUT}
                />
              </Campo>
            </div>
            {sugestoes.length > 0 && (
              <div className="-mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Já usados:</span>
                {sugestoes.map((n) => (
                  <button key={n} type="button" onClick={() => setCampos({ ...campos, responsavel: n })} className={botaoMiudo(false, true)}>
                    {n}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Prazo" obrigatorio>
                <div className="space-y-1">
                  <input type="date" value={campos.prazo} onChange={(e) => setCampos({ ...campos, prazo: e.target.value })} className={INPUT} />
                  <div className="flex flex-wrap gap-1">
                    {prazosRapidos(hoje).map((p) => (
                      <button key={p.dia} type="button" onClick={() => setCampos({ ...campos, prazo: p.dia })} className={botaoMiudo(campos.prazo === p.dia, true)}>
                        {p.rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              </Campo>
              <Campo rotulo="Contexto" ajuda="de onde saiu">
                <input
                  value={campos.contexto}
                  onChange={(e) => setCampos({ ...campos, contexto: e.target.value })}
                  placeholder="ex.: refugo Linha Beta 5,2% ontem"
                  className={INPUT}
                />
              </Campo>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={salvando} className={botao("firme", "medio")}>
                {salvando ? "Gravando…" : form === "nova" ? "Gravar a ação" : "Gravar a mudança"}
              </button>
              <button type="button" onClick={() => setForm(null)} className={botao("calmo", "medio")}>
                Fechar
              </button>
            </div>
          </form>
        )}

        {quadro.vencidas.length > 0 && (
          <div className="rounded-lg border border-rose-300 bg-rose-50/60 p-3 dark:border-rose-800 dark:bg-rose-950/30">
            <p className="text-sm font-semibold text-rose-800 dark:text-rose-300">
              Vencidas ({quadro.vencidas.length}): a reunião começa por aqui
            </p>
            <p className="text-xs text-rose-700/80 dark:text-rose-400/80">Para cada uma: feita, prazo novo (editar) ou cancelada com motivo.</p>
            <ul className="divide-y divide-rose-200/70 dark:divide-rose-900/60">{quadro.vencidas.map((a) => linhaDaAcao(a, true))}</ul>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quadro.porSetor.map((s) => (
            <div key={s.setor} className="flex flex-col rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {s.setor} {s.acoes.length > 0 && <span className="font-normal text-slate-400">({s.acoes.length})</span>}
                </p>
                <div className="flex items-center gap-1">
                  {s.vencidas > 0 && <Chip rotulo={`${s.vencidas} vencida${s.vencidas > 1 ? "s" : ""}`} tom="ruim" title="Estão no bloco das vencidas, acima" />}
                  <button type="button" onClick={() => abrirNova(s.setor)} className={botaoMiudo(false)} title={`Nova ação para ${s.setor}`}>
                    + ação
                  </button>
                </div>
              </div>
              {s.acoes.length === 0 ? (
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Nada aberto no prazo.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">{s.acoes.map((a) => linhaDaAcao(a, false))}</ul>
              )}
            </div>
          ))}
        </div>

        <div>
          <button type="button" onClick={() => setVerFechadas((v) => !v)} className={botaoMiudo(verFechadas)}>
            {verFechadas ? "Esconder as fechadas" : `Ver as fechadas nos últimos ${JANELA_DOS_INDICADORES} dias (${fechadas.length})`}
          </button>
          {verFechadas &&
            (fechadas.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">Nenhuma ação fechada nos últimos {JANELA_DOS_INDICADORES} dias.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <Ordenavel
                  linhas={fechadas}
                  ordemNatural="da mais recente"
                  valorDe={(a, c) =>
                    c === "oQue" ? a.oQue : c === "setor" ? a.setor : c === "responsavel" ? a.responsavel : c === "prazo" ? a.prazoInicial ?? a.prazo : c === "fechada" ? a.concluidaEm : c === "resultado" ? resultado(a) : a.notaFechamento
                  }
                >
                  {(o) => (
                    <table className="w-full min-w-[48rem] text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <ThOrdenavel {...o.cabecalho("oQue", true)} className="py-2 pr-3">O que</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("setor", true)} className="py-2 pr-3">Setor</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("responsavel", true)} className="py-2 pr-3">Responsável</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("prazo")} className="py-2 pr-3" title="O prazo combinado quando a ação nasceu">Prazo</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("fechada")} className="py-2 pr-3">Fechada</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("resultado", true)} className="py-2 pr-3">Resultado</ThOrdenavel>
                          <ThOrdenavel {...o.cabecalho("nota", true)} className="py-2 pr-3">O que foi feito</ThOrdenavel>
                          <th className="py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {o.linhas.map((a) => (
                          <tr key={a.id} className="border-b border-slate-50 align-top last:border-0 dark:border-slate-900">
                            <td className="py-2 pr-3 text-slate-800 dark:text-slate-100">{a.oQue}</td>
                            <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{a.setor}</td>
                            <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{a.responsavel}</td>
                            <td className="py-2 pr-3 tabular-nums text-slate-500">{diaMes(a.prazoInicial ?? a.prazo)}</td>
                            <td className="py-2 pr-3 tabular-nums text-slate-500">{diaMes(diaLocal(a.concluidaEm) ?? "")}</td>
                            <td className="py-2 pr-3">
                              <Chip rotulo={resultado(a)} tom={a.situacao === "cancelada" ? "neutro" : feitaNoPrazo(a) ? "bom" : "espera"} />
                            </td>
                            <td className="py-2 pr-3 text-xs text-slate-600 dark:text-slate-300">{a.notaFechamento ?? ""}</td>
                            <td className="py-2 text-right">
                              <button type="button" onClick={() => void reabrir(a)} className={botaoMiudo(false)} title="Reabrir pede o motivo, e fica registrado">
                                Reabrir
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Ordenavel>
              </div>
            ))}
        </div>
      </div>
    </Secao>
  );
}

function resultado(a: Acao): string {
  if (a.situacao === "cancelada") return "cancelada";
  return feitaNoPrazo(a) ? "no prazo" : "atrasada";
}
