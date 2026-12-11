"use client";

import { useEffect, useMemo, useState } from "react";
import { EH_ADMIN_GESTOR_OU_MANUTENCAO, EH_ADMIN_OU_GESTOR, usePapel } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useChamadosVivos } from "@/lib/manutencao/useChamadosVivos";
import {
  concluidoRecente,
  diasAberto,
  estaTravado,
  estaVivo,
  filtrarFila,
  mudancaAoAssumir,
  ordenarFila,
  pesoUrgencia,
  resumir,
  tecnicosConhecidos,
  DIAS_CONCLUIDO_EDITAVEL,
  ROTULO_ESTADO,
  FILTRO_VAZIO,
  type ChamadoVivo,
  type EstadoChamado,
  type Filtro,
} from "@/lib/manutencao/chamadoVivo";
import { ehPreventiva } from "@/lib/manutencao/tipo";
import {
  naturezaDaDemanda,
  contarPorNatureza,
  grafiasPorNatureza,
  ROTULO_NATUREZA,
  type Natureza,
} from "@/lib/manutencao/natureza";
import Triagem, { orfaosDaTriagem } from "./Triagem";
import GavetaDoFechamento, { useEquipamentosParaCorrigir, useQuemTrabalha } from "./GavetaDoFechamento";
import FotosDaNrNoChamado from "./FotosDaNrNoChamado";
import { MiniaturasDoChamado, useFotosDosChamados } from "./FotosDoChamado";
import { usePergunta } from "@/components/ui/Pergunta";
import { Carregando, botaoMiudo } from "@/components/ui/base";
import { situacaoPeloPrazo } from "@/lib/manutencao/prazo";

import { type DemandaImpressa } from "@/lib/manutencao/imprimir";
import { ROTULO_ESTADO as ROTULOS } from "@/lib/manutencao/chamadoVivo";
import AbasDemanda, { type AbaDemanda } from "./AbasDemanda";
import AvisarNesteAparelho from "@/components/layout/AvisarNesteAparelho";
import { separarMinhasDemandas } from "@/lib/manutencao/minhasDemandas";

const hoje = () => new Date();

const CORES_ESTADO: Record<EstadoChamado, string> = {
  aberto: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  em_andamento: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
  aguardando_peca: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  aguardando_fornecedor: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  concluido: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  cancelado: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-500",
};

function corDaUrgencia(urgencia: string): string | null {
  const u = urgencia
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

  if (u.includes("parada")) {
    return "bg-rose-600 text-white ring-2 ring-rose-300 dark:ring-rose-800";
  }
  if (u.startsWith("alta")) return "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300";
  if (u.startsWith("med")) return "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300";
  return null;
}

const CORES_NATUREZA: Record<Natureza, string> = {
  industrial: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
  predial: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  melhoria: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  preventiva: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",

  outra: "bg-slate-200 text-slate-700 ring-1 ring-slate-400 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-500",
};

export default function TelaTecnico() {

  const { carregado: papelCarregado } = usePapel();
  const acesso = useAcessoDaTela("manutencao.tecnico", EH_ADMIN_GESTOR_OU_MANUTENCAO);

  const fotos = useFotosDosChamados();
  const { chamados, carregado, erro, gravar } = useChamadosVivos();

  const {
    tecnico,
    tecnicoVinculado,
    escolher,
    carregado: tecnicoCarregado,
    cadastro: { ativos: tecnicosAtivos, tabelaExiste: tabelaDeTecnicos },
  } = useQuemTrabalha();

  const [filtro, setFiltro] = useState<Filtro>(FILTRO_VAZIO);

  const [aba, setAba] = useState<AbaDemanda>("manutencao");
  const [aberto, setAberto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const pergunta = usePergunta();

  const agora = hoje();
  const vivos = useMemo(() => chamados.filter(estaVivo), [chamados]);
  const [emTriagem, setEmTriagem] = useState(false);
  const orfaos = useMemo(() => orfaosDaTriagem(vivos), [vivos]);

  const gestaoDaManutencao = useAcessoDaTela("manutencao.painel", EH_ADMIN_OU_GESTOR);
  const ehGestao = gestaoDaManutencao.podeVer;

  const naAba = useMemo(
    () => vivos.filter((c) => ehPreventiva(c.tipo) === (aba === "preventiva")),
    [vivos, aba]
  );
  const contagemAbas = useMemo(
    () => ({
      manutencao: vivos.filter((c) => !ehPreventiva(c.tipo)).length,
      preventiva: vivos.filter((c) => ehPreventiva(c.tipo)).length,
    }),
    [vivos]
  );

  const nomes = useMemo(
    () => (tabelaDeTecnicos ? tecnicosAtivos : tecnicosConhecidos(chamados)),
    [tabelaDeTecnicos, tecnicosAtivos, chamados]
  );

  const equipamentosConhecidos = useEquipamentosParaCorrigir(chamados);

  const resumo = useMemo(() => resumir(naAba, tecnico, agora), [naAba, tecnico, agora]);

  const naturezas = useMemo(() => contarPorNatureza(naAba), [naAba]);
  const grafias = useMemo(() => grafiasPorNatureza(naAba), [naAba]);
  const urgentes = useMemo(() => naAba.filter((c) => pesoUrgencia(c.urgencia) >= 3).length, [naAba]);

  const concluidosEditaveis = useMemo(
    () =>
      chamados.filter(
        (c) => concluidoRecente(c, agora) && ehPreventiva(c.tipo) === (aba === "preventiva")
      ),
    [chamados, aba, agora]
  );
  const vendoConcluidos = filtro.estado === "concluido";

  const fila = useMemo(() => {
    if (vendoConcluidos) {

      return filtrarFila(concluidosEditaveis, filtro, tecnico, agora)
        .slice()
        .sort((a, b) => (b.fechadoEm?.getTime() ?? 0) - (a.fechadoEm?.getTime() ?? 0));
    }
    return ordenarFila(filtrarFila(naAba, filtro, tecnico, agora), tecnico, agora, filtro.ordem);
  }, [vendoConcluidos, concluidosEditaveis, naAba, filtro, tecnico, agora]);

  const semFiltro =
    !vendoConcluidos &&
    !filtro.texto &&
    !filtro.estado &&
    !filtro.dono &&
    !filtro.urgencia &&
    !filtro.soUrgentes &&
    !filtro.prazo &&
    !filtro.tipo;
  const minhas = useMemo(
    () => separarMinhasDemandas(fila, tecnicoVinculado && semFiltro ? tecnicoVinculado : null, agora),
    [fila, tecnicoVinculado, semFiltro, agora]
  );
  const comBlocos = tecnicoVinculado !== null && semFiltro;
  const listaDeBaixo = minhas.resto;

  const [pedidoPeloEndereco, setPedidoPeloEndereco] = useState<string | null | undefined>(undefined);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (pedidoPeloEndereco !== undefined || !carregado) return;
    const id = new URLSearchParams(window.location.search).get("chamado");
    setPedidoPeloEndereco(id);
    const c = id ? chamados.find((x) => x.id === id && estaVivo(x)) : undefined;
    if (!c) return;
    setAba(ehPreventiva(c.tipo) ? "preventiva" : "manutencao");
    setFiltro(FILTRO_VAZIO);
    setAberto(c.id);
    window.setTimeout(() => document.getElementById(`chamado-${c.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
  }, [pedidoPeloEndereco, carregado, chamados]);

  /* eslint-enable react-hooks/set-state-in-effect */
  if (!papelCarregado || !carregado || !tecnicoCarregado) {
    return <Carregando oQue="os chamados" />;
  }

  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é da equipe de manutenção.
      </p>
    );
  }
  if (erro) return <p className="py-12 text-center text-sm text-rose-500">{erro}</p>;

  async function exportarPDF() {
    const linhas: DemandaImpressa[] = fila.map((c) => {
      const s = situacaoPeloPrazo(
        { tipo: c.tipo, urgencia: c.urgencia, abertura: c.abertoEm },
        agora
      );
      return {
        local: c.local,
        descricao: c.descricao,
        tipo: c.tipo,
        urgencia: c.urgencia,
        estado: ROTULOS[c.estado] ?? c.estado,
        tecnico: c.tecnico,
        abertoEm: c.abertoEm,
        diasAberto: diasAberto(c, agora),
        prazo: s?.estado ?? null,
      };
    });

    const filtros = [
      aba === "preventiva" ? "preventivas" : "demandas de manutenção",
      filtro.dono === "meus" ? `de ${tecnico}` : "",
      filtro.estado ? ROTULOS[filtro.estado] : "",
      filtro.urgencia ? `urgência ${filtro.urgencia.toLowerCase()}` : "",

      filtro.soUrgentes ? "só urgentes" : "",
      filtro.prazo === "atrasado" ? "atrasados" : filtro.prazo === "atencao" ? "perto de atrasar" : "",
      filtro.tipo ? ROTULO_NATUREZA[filtro.tipo].toLowerCase() : "",
      filtro.texto ? `busca "${filtro.texto}"` : "",
    ].filter(Boolean);

    const { imprimirDemandasPDF } = await import("@/lib/manutencao/imprimir");
    if (!imprimirDemandasPDF(linhas, {
      titulo: aba === "preventiva" ? "Preventivas pendentes" : "Demandas de manutenção",
      subtitulo: filtros.join(" · "),
    })) {
      setAviso("Nada para exportar: a lista está vazia com estes filtros.");
    }
  }

  async function acao(id: string, mudanca: Record<string, unknown>): Promise<string | null> {
    setSalvando(true);
    const erro = await gravar(id, mudanca);
    setAviso(erro);
    setSalvando(false);
    return erro;
  }

  async function assumir(c: ChamadoVivo) {
    if (!tecnico) {
      setAviso("Escolha quem você é antes de assumir um chamado.");
      return;
    }

    await acao(c.id, mudancaAoAssumir(c, tecnico, new Date()));
  }

  function abrirGaveta(c: ChamadoVivo) {
    setAberto(aberto === c.id ? null : c.id);
  }

  function cartao(c: ChamadoVivo) {
    const dias = diasAberto(c, agora);
    const meu = tecnico !== null && c.tecnico === tecnico;
    return (
      <li
        key={c.id}
        id={`chamado-${c.id}`}
        className={`scroll-mt-20 rounded-lg border bg-white p-4 dark:bg-slate-950 ${
          meu && c.estado === "em_andamento"
            ? "border-teal-400 dark:border-teal-700"
            : "border-slate-200 dark:border-slate-800"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">

            <div className="flex flex-wrap items-center gap-2">
              {(() => {

                const nat = naturezaDaDemanda(c.tipo);
                if (aba === "preventiva") return null;
                return (
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${CORES_NATUREZA[nat]}`}

                    title={c.tipo ? `tipo no cadastro: ${c.tipo}` : "sem tipo no cadastro"}
                  >
                    {ROTULO_NATUREZA[nat]}
                  </span>
                );
              })()}
              {(() => {
                const cor = corDaUrgencia(c.urgencia);
                if (!cor) return null;
                return (
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${cor}`}>
                    {c.urgencia}
                  </span>
                );
              })()}
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${CORES_ESTADO[c.estado]}`}>
                {ROTULO_ESTADO[c.estado]}
              </span>
              {c.tecnico && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {meu ? "com você" : `com ${c.tecnico}`}
                </span>
              )}
              {dias !== null && (
                <span
                  className={`text-xs ${
                    dias > 15 ? "font-medium text-rose-600 dark:text-rose-400" : "text-slate-400"
                  }`}
                >
                  {dias} dia{dias === 1 ? "" : "s"} em aberto
                </span>
              )}
            </div>
            <p className="mt-1.5 font-medium text-slate-900 dark:text-slate-100">
              {c.local || "sem local"}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{c.descricao}</p>

            {c.origemId?.startsWith("nr:") && <FotosDaNrNoChamado chamadoId={c.id} compacto />}
            <MiniaturasDoChamado fotos={fotos.porChamado.get(c.id)} />

            <p className="mt-1 text-xs text-slate-400">
              {c.solicitante}
              {c.setor && ` · ${c.setor}`}
              {c.urgencia && !corDaUrgencia(c.urgencia) && ` · urgência ${c.urgencia.toLowerCase()}`}
            </p>
            {estaTravado(c) && c.aguardandoOQue && (
              <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {c.aguardandoOQue}
              </p>
            )}

            {c.estado === "concluido" && (
              <p className="mt-2 rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                {c.servicoRealizado || "sem registro do serviço"}
                {c.horasTrabalhadas !== null &&
                  ` · ${c.horasTrabalhadas.toLocaleString("pt-BR")} h`}
                {c.tecnicosApoio.length > 0 && ` · com ${c.tecnicosApoio.join(" e ")}`}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">

            {c.estado !== "concluido" && !(c.estado === "em_andamento" && meu) && (
              <button
                type="button"
                disabled={salvando}
                onClick={() => assumir(c)}
                className="min-h-10 rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
              >
                {c.estado === "em_andamento" ? "Passar para mim" : "Assumir"}
              </button>
            )}

            <button
              type="button"
              disabled={salvando}
              onClick={() => abrirGaveta(c)}
              className="min-h-10 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {aberto === c.id ? "Fechar" : "Editar"}
            </button>
          </div>
        </div>

        {aberto === c.id && (
          <GavetaDoFechamento
            c={c}
            tecnico={tecnico}
            salvando={salvando}
            executar={(m) => acao(c.id, m)}
            avisar={setAviso}
            pergunta={pergunta}
            equipamentos={equipamentosConhecidos}
            apoiosPossiveis={tabelaDeTecnicos && tecnicosAtivos.length > 1 ? tecnicosAtivos : null}

            aoTerminar={() => setAberto(null)}
          />
        )}
      </li>
    );
  }

  return (
    <div className="space-y-4">
      {pergunta.janela}

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Quem está trabalhando:
          </span>
          {nomes.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => escolher(n)}
              className={`min-h-10 rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                n === tecnico
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={async () => {
              const novo = await pergunta.pedirTexto({
                titulo: "Quem está trabalhando",
                texto: "Nome de quem está trabalhando:",
                obrigatorio: true,
              });
              if (novo) escolher(novo);
            }}
            className="min-h-10 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-500 transition hover:border-teal-400 dark:border-slate-700"
          >
            outro
          </button>
        </div>
        {!tecnico && (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
            Escolha seu nome para poder assumir e fechar chamados.
          </p>
        )}

        {tecnicoVinculado && tecnico !== tecnicoVinculado && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
            Esta conta é de {tecnicoVinculado}, mas quem assume e fecha agora é {tecnico}.
            <button
              type="button"
              onClick={() => escolher(null)}
              className="min-h-10 rounded-md border border-amber-400 px-3 text-sm font-medium transition hover:bg-amber-50 dark:hover:bg-amber-500/10"
            >
              Voltar para {tecnicoVinculado}
            </button>
          </p>
        )}

        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <AvisarNesteAparelho tema="manutencao.chamado_novo" rotulo="Avisar chamado novo" />
        </div>
      </section>

      <AbasDemanda
        aba={aba}
        onTrocar={(nova) => {
          setAba(nova);

          setFiltro(FILTRO_VAZIO);
        }}
        contagem={contagemAbas}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { rotulo: "Comigo agora", n: resumo.meus, aplicar: { dono: "meus" as const, estado: "" as const } },
          { rotulo: "Em andamento", n: resumo.emAndamento, aplicar: { dono: "" as const, estado: "em_andamento" as const } },
          { rotulo: "Aguardando peça", n: resumo.aguardandoPeca, aplicar: { dono: "" as const, estado: "aguardando_peca" as const } },
          { rotulo: "Aguardando fornecedor", n: resumo.aguardandoFornecedor, aplicar: { dono: "" as const, estado: "aguardando_fornecedor" as const } },
          { rotulo: "Abertos", n: resumo.abertos, aplicar: { dono: "" as const, estado: "aberto" as const } },
        ].map((c) => (
          <button
            key={c.rotulo}
            type="button"
            onClick={() => setFiltro({ ...FILTRO_VAZIO, ...c.aplicar })}
            className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {c.n}
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-400">{c.rotulo}</div>
          </button>
        ))}
      </div>

      {aba === "manutencao" && naturezas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Natureza:</span>
          {naturezas.map((n) => {
            const ativo = filtro.tipo === n.natureza;
            return (
              <button
                key={n.natureza}
                type="button"
                onClick={() =>
                  setFiltro((f) => ({ ...f, tipo: ativo ? "" : n.natureza }))
                }
                className={`rounded-full px-3 py-1 text-xs font-medium transition pointer-coarse:min-h-10 ${
                  CORES_NATUREZA[n.natureza]
                } ${ativo ? "ring-2 ring-slate-900 dark:ring-slate-100" : "hover:opacity-80"}`}

                title={
                  (grafias.get(n.natureza) ?? []).length > 1
                    ? `soma as grafias: ${(grafias.get(n.natureza) ?? []).join(" · ")}`
                    : (grafias.get(n.natureza) ?? [])[0]
                }
              >
                {n.rotulo} {n.quantos}
              </button>
            );
          })}

          {urgentes > 0 && (
            <>
              <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() =>
                  setFiltro((f) => ({ ...f, prazo: "", urgencia: "", soUrgentes: !f.soUrgentes }))
                }
                className={`rounded-full px-3 py-1 text-xs font-semibold transition pointer-coarse:min-h-10 ${
                  filtro.soUrgentes
                    ? "bg-rose-600 text-white ring-2 ring-rose-300 dark:ring-rose-800"
                    : "bg-rose-100 text-rose-800 hover:opacity-80 dark:bg-rose-500/15 dark:text-rose-300"
                }`}
              >
                Urgentes {urgentes}
              </button>
            </>
          )}
        </div>
      )}

      {comBlocos && (
        <>
          {aviso && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              {aviso}
            </p>
          )}
          <section aria-labelledby="bloco-com-voce" className="space-y-2">
            <h2 id="bloco-com-voce" className="flex items-baseline gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              Com você
              <span className="font-mono text-sm font-normal tabular-nums text-slate-500 dark:text-slate-400">
                {minhas.comVoce.length}
              </span>
            </h2>
            {minhas.comVoce.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Nenhuma demanda com você nesta aba.
                {minhas.semNinguem.length > 0 && " Veja abaixo as que estão sem ninguém."}
              </p>
            ) : (
              <ul className="space-y-2">{minhas.comVoce.map(cartao)}</ul>
            )}
          </section>
          <section aria-labelledby="bloco-sem-ninguem" className="space-y-2">
            <h2 id="bloco-sem-ninguem" className="flex items-baseline gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              Sem ninguém
              <span className="font-mono text-sm font-normal tabular-nums text-slate-500 dark:text-slate-400">
                {minhas.semNinguem.length}
              </span>
            </h2>
            {minhas.semNinguem.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Toda demanda desta aba já tem alguém.
              </p>
            ) : (
              <ul className="space-y-2">{minhas.semNinguem.map(cartao)}</ul>
            )}
          </section>
          <h2 className="border-t border-slate-200 pt-4 text-base font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
            Todo o resto
          </h2>
        </>
      )}

      {(concluidosEditaveis.length > 0 || vendoConcluidos) && (
        <button
          type="button"
          onClick={() =>
            setFiltro(vendoConcluidos ? FILTRO_VAZIO : { ...FILTRO_VAZIO, estado: "concluido" })
          }
          className="text-sm text-teal-700 underline-offset-2 hover:underline dark:text-teal-400"
        >
          {vendoConcluidos
            ? "Voltar para a fila"
            : `Corrigir algo que já concluí (${concluidosEditaveis.length} dos últimos ${DIAS_CONCLUIDO_EDITAVEL} dias)`}
        </button>
      )}

      {ehGestao && orfaos.length > 0 && !emTriagem && (
        <button
          type="button"
          onClick={() => setEmTriagem(true)}
          className="flex w-full items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-left transition hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/40"
        >
          <span className="text-sm text-amber-900 dark:text-amber-200">
            <strong>{orfaos.length} chamado(s) sem dono ou sem data.</strong> Chamado sem dono envelhece em silêncio.
          </span>
          <span className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white">
            Triar agora
          </span>
        </button>
      )}
      {ehGestao && emTriagem && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Triagem da fila
            </h2>
            <button
              type="button"
              onClick={() => setEmTriagem(false)}
              className="text-sm text-teal-700 underline-offset-2 hover:underline dark:text-teal-400"
            >
              Voltar para a fila
            </button>
          </div>
          <Triagem vivos={vivos} nomes={nomes} gravar={gravar} hoje={agora} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={filtro.texto}
          onChange={(e) => setFiltro((f) => ({ ...f, texto: e.target.value }))}
          placeholder="Procurar por equipamento, problema ou quem pediu"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["", "Toda urgência"],
              ["Alta", "Alta"],
              ["Média", "Média"],
              ["Baixa", "Baixa"],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFiltro((f) => ({ ...f, urgencia: v }))}
              className={botaoMiudo(filtro.urgencia === v, true)}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["", "Todo prazo"],
              ["atrasado", "Atrasados"],
              ["atencao", "Perto de atrasar"],
              ["no_prazo", "No prazo"],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFiltro((f) => ({ ...f, prazo: v as Filtro["prazo"] }))}
              className={botaoMiudo(filtro.prazo === v, true)}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {aba === "manutencao" && (
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ["", "Todo tipo"],
                ["industrial", "Industrial"],
                ["predial", "Predial"],
                ["melhoria", "Melhorias"],
              ] as const
            ).map(([v, rotulo]) => (
              <button
                key={v}
                type="button"
                onClick={() => setFiltro((f) => ({ ...f, tipo: v as Filtro["tipo"] }))}
                className={botaoMiudo(filtro.tipo === v, true)}
              >
                {rotulo}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1" title="Como a fila é ordenada">
          <span className="text-xs text-slate-400">Ordem:</span>
          {(
            [
              ["prioridade", "prioridade"],
              ["mais_antigo", "aberto há mais tempo"],
              ["mais_parado", "parado há mais tempo"],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFiltro((f) => ({ ...f, ordem: v as Filtro["ordem"] }))}
              className={botaoMiudo(filtro.ordem === v, true)}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {(filtro.texto ||
          filtro.estado ||
          filtro.dono ||
          filtro.urgencia ||
          filtro.soUrgentes ||
          filtro.prazo ||
          filtro.tipo ||
          filtro.ordem !== "prioridade") && (
          <button
            type="button"
            onClick={() => setFiltro(FILTRO_VAZIO)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Limpar
          </button>
        )}
        <span className="text-sm text-slate-500 dark:text-slate-400">
          {fila.length} de {naAba.length}
        </span>
        <button
          type="button"
          onClick={exportarPDF}
          disabled={fila.length === 0}
          title="Gera um PDF com o que está filtrado, para levar impresso"
          className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Exportar PDF
        </button>
      </div>

      {aviso && !comBlocos && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso}
        </p>
      )}

      {fila.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">
          {vivos.length === 0
            ? "Nenhum chamado em aberto. Tudo fechado."
            : "Nenhum chamado com esse filtro."}
        </p>
      ) : listaDeBaixo.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          Nada além do que está com você e sem ninguém.
        </p>
      ) : (
        <ul className="space-y-2">
          {listaDeBaixo.map(cartao)}
        </ul>
      )}
    </div>
  );
}
