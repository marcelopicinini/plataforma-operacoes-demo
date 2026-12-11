"use client";

import { baseDoPlano } from "@/lib/pcp/plano";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSequencia, OperacaoSequencia } from "@/lib/pcp/useSequencia";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { conciliar } from "@/lib/pcp/conciliar";
import { roteiroMudouHaPouco } from "@/lib/pcp/reconciliarSequencia";
import { DIAS_FORA_DO_TXT, resumoDaUltimaLimpeza, type UltimaLimpeza } from "@/lib/pcp/limparOrfas";
import { useParametros, type ConfigMaquina } from "@/lib/pcp/useParametros";
import { corteDaOp, useTodosOsCortes } from "@/lib/pcp/useCortesDoDia";
import { useMedidos } from "@/lib/mes/useMedidos";
import { formatarData } from "@/lib/pcp/roteiro";
import { formatarDuracao } from "@/lib/pcp/estimativa";
import { diasDoPlano, planoDaFabrica, type DiaDoPlano } from "@/lib/pcp/plano";
import { useEtapasFeitas } from "@/lib/pcp/useEtapasFeitas";
import { formatarDiaSemana, formatarHora } from "@/lib/pcp/calendario";
import type { MaquinaProgramacao } from "@/lib/pcp/parse";
import { posicoesAoSoltar } from "@/lib/pcp/ordenar";
import { marcarAoClicar, marcarLeva, moverBloco } from "@/lib/ordenacao/mover";
import {
  ORDEM_DAS_FAIXAS,
  PRAZO,
  situacaoDoPrazo,
  type SituacaoPrazo,
} from "@/lib/pcp/prazo";
import { UltimaPublicacao } from "./UltimaPublicacao";
import { AvisoFonte } from "./AvisoFonte";
import ListaSequencia from "./ListaSequencia";
import { SeloFimDeDia } from "./ControleCorte";
import BarraDeMover from "@/components/ui/BarraDeMover";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import ParadaDeFabrica from "./ParadaDeFabrica";
import { useCalendario } from "./leadTime/comum";
import { useFeriadoTrabalhado } from "@/lib/pcp/useFeriadoTrabalhado";
import { lembretesDeFeriado } from "@/lib/pcp/lembreteDeFeriado";
import { hojeNaFabrica } from "@/lib/reuniao/acoes";
import { montarCenario } from "@/lib/pcp/cenario";
import { chaveDaOperacao, recomendarSequencia, type PresetDaRecomendacao, type Recomendacao } from "@/lib/pcp/recomendar";
import { ehNovaSemPosicao, resumoDasNovas } from "@/lib/pcp/sugestaoDePosicao";
import { ehRevisaoFinal } from "@/lib/pcp/roteiro";
import SugestaoDePosicao, { type EtapaGravada, type PedidoDeAplicacao } from "./SugestaoDePosicao";
import RecomendacaoDaSequencia, { type LinhaDaRecomendacao } from "./RecomendacaoDaSequencia";
import SugestaoDeEntrega from "./SugestaoDeEntrega";
import type { OperacaoParaEntrega } from "@/lib/pcp/sugerirEntrega";
import { identidadeDoCentro } from "@/lib/pcp/identidade";
import { Carregando, botaoMiudo } from "@/components/ui/base";
import { useRiscadasDaFabrica } from "@/lib/producao/useMarcasDeProduzido";
import { concluidasQueValem } from "@/lib/pcp/concluidaPeloPcp";

import { chaveDaOperacao as chaveOpSeq } from "@/lib/pcp/conciliar";
import ComboBox from "@/components/ui/ComboBox";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";

function paraMaquinas(ops: OperacaoSequencia[]): MaquinaProgramacao[] {
  const porCentro = new Map<string, OperacaoSequencia[]>();
  for (const o of ops) {
    if (!porCentro.has(o.centro)) porCentro.set(o.centro, []);
    porCentro.get(o.centro)!.push(o);
  }
  return [...porCentro.entries()].map(([centro, lista]) => {
    lista.sort((a, b) => a.posicao - b.posicao);
    return {
      centro,
      descricao: lista[0].descricao,
      itens: lista.map((o) => ({
        cliente: o.cliente,
        op: o.op,
        seq: String(o.seq),
        dtTermino: o.dtTermino,
        item: o.item,
        ferramenta: o.ferramenta,
        referencia: "",
        qtdPrev: o.qtd,
        erpInicio: "",
        erpFim: "",

        ...(o.naoAntesDe ? { naoAntesDe: o.naoAntesDe } : {}),
      })),
    };
  });
}

function corFolga(folga: number | null | undefined): string {
  return PRAZO[situacaoDoPrazo(folga)].borda;
}

export default function QuadroSequencia() {

  const podeEditar = useAcessoDaTela("pcp.sequenciar", []).podeEditar;
  const { sequenciadas, carregado, erro, atualizar, inserirNovas, publicarNaProgramacao, concluidasPeloPcp, concluirPeloPcp, reabrirConcluida, marcarPassaAPartirDe } =
    useSequencia();

  const riscadas = useRiscadasDaFabrica();

  const programacao = useProgramacaoAtiva();
  const { configDe, sementeDe, salvar, salvarComAtraso, erroSalvar, carregado: paramsOk, parada, fimDeSemana } =
    useParametros();

  const calendario = useCalendario();
  const trabalho = useFeriadoTrabalhado();
  const [hoje] = useState(() => hojeNaFabrica());
  const lembretes = useMemo(() => {

    if (!calendario.carregado || !parada.carregado || parada.erro || !trabalho.carregado || !paramsOk) return [];
    return lembretesDeFeriado({
      hoje,
      feriados: calendario.feriados,
      diasComParada: parada.porDia.keys(),
      diasTrabalhados: trabalho.lista.map((t) => t.dia),
      rodaNoSabado: fimDeSemana.sabado,
      rodaNoDomingo: fimDeSemana.domingo,
    });
  }, [calendario.carregado, calendario.feriados, parada.carregado, parada.erro, parada.porDia, trabalho.carregado, trabalho.lista, paramsOk, fimDeSemana, hoje]);

  const cortes = useTodosOsCortes();

  const { medidos } = useMedidos();

  const [rascunho, setRascunho] = useState<Map<string, number> | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);

  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());

  const [linhaAlvo, setLinhaAlvo] = useState<{ centro: string; indice: number } | null>(null);

  const [modo, setModo] = useState<"quadro" | "lista">("lista");

  const [recomendacao, setRecomendacao] = useState<{ tipo: "alteracoes"; r: Recomendacao } | null>(null);
  const [preset, setPreset] = useState<PresetDaRecomendacao>("equilibrado");
  const [recomendando, setRecomendando] = useState(false);

  const [escopo, setEscopo] = useState("");

  const [opAberta, setOpAberta] = useState<string | null>(null);

  const [pintadas, setPintadas] = useState<Set<string>>(new Set());

  const [tocadas, setTocadas] = useState<Map<string, "manual" | "sugerida">>(new Map());
  const tocar = (ids: Iterable<string>, origem: "manual" | "sugerida") =>
    setTocadas((t) => {
      const n = new Map(t);
      for (const id of ids) n.set(id, origem);
      return n;
    });

  const [maquinas, setMaquinas] = useState<Set<string>>(new Set());

  const [faixas, setFaixas] = useState<Set<SituacaoPrazo>>(new Set());

  const [ancora, setAncora] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const [rascunhoConfig, setRascunhoConfig] = useState<Record<string, ConfigMaquina>>({});

  const base = useMemo(() => baseDoPlano(new Date(), programacao.importadoEmIso), [programacao.importadoEmIso]);

  const conciliado = useMemo(
    () => conciliar(programacao.maquinas, sequenciadas),
    [programacao.maquinas, sequenciadas]
  );

  const [ultimaLimpeza, setUltimaLimpeza] = useState<UltimaLimpeza | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    fetch("/api/pcp/sequencia/ultima-limpeza", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok?: boolean; limpeza?: UltimaLimpeza | null }) => {
        if (vivo) setUltimaLimpeza(d.ok ? (d.limpeza ?? null) : undefined);
      })
      .catch(() => {

      });
    return () => {
      vivo = false;
    };
  }, []);
  const orfasForaDasMaquinasDoTxt = useMemo(() => {
    const centros = new Set(programacao.maquinas.map((m) => m.centro));
    return conciliado.orfas.filter((o) => !centros.has(o.centro)).length;
  }, [conciliado.orfas, programacao.maquinas]);

  const comRascunho = useMemo(() => {
    if (!rascunho) return conciliado.operacoes;
    return conciliado.operacoes.map((o) =>
      rascunho.has(o.id) ? { ...o, posicao: rascunho.get(o.id)! } : o
    );
  }, [conciliado, rascunho]);

  const colunas = useMemo(() => {
    const porCentro = new Map<string, OperacaoSequencia[]>();
    for (const o of comRascunho) {
      if (!porCentro.has(o.centro)) porCentro.set(o.centro, []);
      porCentro.get(o.centro)!.push(o);
    }
    return [...porCentro.entries()]
      .map(([centro, lista]) => ({
        centro,
        descricao: lista[0].descricao,
        operacoes: [...lista].sort((a, b) => a.posicao - b.posicao),
      }))
      .sort((a, b) => a.descricao.localeCompare(b.descricao));
  }, [comRascunho]);

  const configEfetiva = useCallback(
    (centro: string, descricao: string): ConfigMaquina | null =>
      rascunhoConfig[centro] ?? configDe(centro, descricao),
    [rascunhoConfig, configDe]
  );
  function aplicarConfig(centro: string, descricao: string, patch: Partial<ConfigMaquina>) {

    const atual = configEfetiva(centro, descricao) ?? sementeDe(descricao);
    const novo = { ...atual, ...patch };
    setRascunhoConfig((r) => ({ ...r, [centro]: novo }));

    if (podeEditar) salvarComAtraso(centro, descricao, novo);
  }
  function salvarConfig(centro: string, descricao: string) {
    if (podeEditar) {
      const atual = configEfetiva(centro, descricao) ?? sementeDe(descricao);
      salvar(centro, descricao, atual);
    }
  }

  const maquinasDoRascunho = useMemo(() => paraMaquinas(comRascunho), [comRascunho]);
  const maquinasPublicadas = useMemo(
    () => paraMaquinas(conciliado.operacoes),
    [conciliado.operacoes]
  );

  const etapasFeitas = useEtapasFeitas();
  const plano = useMemo(
    () =>
      maquinasDoRascunho.length && paramsOk
        ? planoDaFabrica(maquinasDoRascunho, configEfetiva, {
            base,
            cortesPorCentro: cortes.porCentro,
            etapasFeitas,
          })
        : null,
    [maquinasDoRascunho, configEfetiva, base, cortes.porCentro, paramsOk, etapasFeitas]
  );

  const planoPublicado = useMemo(
    () =>
      maquinasPublicadas.length && paramsOk
        ? planoDaFabrica(maquinasPublicadas, configEfetiva, {
            base,
            cortesPorCentro: cortes.porCentro,
          })
        : null,
    [maquinasPublicadas, configEfetiva, base, cortes.porCentro, paramsOk]
  );

  const cenario = useMemo(
    () =>
      maquinasDoRascunho.length && paramsOk
        ? montarCenario({
            maquinas: maquinasDoRascunho,
            configDe: configEfetiva,
            base,
            regra: "fila",
            cortes: cortes.porCentro,
          })
        : null,
    [maquinasDoRascunho, configEfetiva, base, paramsOk, cortes.porCentro]
  );
  const publicado = useMemo(
    () =>
      maquinasPublicadas.length && paramsOk
        ? montarCenario({

            maquinas: maquinasPublicadas,
            configDe: configEfetiva,
            base,
            regra: "fila",
            cortes: cortes.porCentro,
          })
        : null,
    [maquinasPublicadas, configEfetiva, base, paramsOk, cortes.porCentro]
  );

  const folgaDaOp = useCallback(
    (op: string) => cenario?.porOp.get(op)?.folgaDias ?? null,
    [cenario]
  );

  const diasPorCentro = useMemo(() => {
    const m = new Map<string, DiaDoPlano[]>();
    if (!plano) return m;
    for (const maq of maquinasDoRascunho) {

      const cfg = configEfetiva(maq.centro, maq.descricao);
      if (cfg === null) continue;
      m.set(maq.centro, diasDoPlano(maq.itens, plano.porCentro.get(maq.centro) ?? [], cfg));
    }
    return m;
  }, [plano, maquinasDoRascunho, configEfetiva]);

  const resumoPorCentro = useMemo(() => {
    const m = new Map<string, { dias: number; termina: Date | null }>();
    if (!plano) return m;
    for (const [centro, ests] of plano.porCentro) {
      let termina: Date | null = null;
      for (const e of ests) if (!termina || e.fimEm.getTime() > termina.getTime()) termina = e.fimEm;
      m.set(centro, { dias: new Set(ests.map((e) => e.dia)).size, termina });
    }
    return m;
  }, [plano]);

  const estimativaDe = useCallback(
    (o: OperacaoSequencia) => plano?.estimativaDe(o.centro, o.op, o.seq),
    [plano]
  );

  const operacoesParaEntrega = useMemo<OperacaoParaEntrega[]>(
    () =>
      maquinasDoRascunho.flatMap((m) =>
        m.itens.map((it) => {
          const est = plano?.estimativaDe(m.centro, it.op, it.seq);
          return {
            op: it.op,
            seq: Number(String(it.seq).replace(/\D/g, "")) || 0,
            centro: m.centro,
            maquina: m.descricao,
            item: it.item,
            cliente: it.cliente,
            dtTermino: it.dtTermino,
            inicio: est?.inicioEm ?? null,
            fim: est?.fimEm ?? null,
          };
        })
      ),
    [maquinasDoRascunho, plano]
  );

  const paradaDaFabrica = useMemo(() => {
    const todas = new Set(maquinasDoRascunho.map((m) => identidadeDoCentro(m.centro)));
    const inteira = new Map<string, string>();
    const parcial = new Map<string, string>();
    for (const [dia, lista] of parada.porDia) {
      const param = new Set(lista.map((p) => identidadeDoCentro(p.centro)));
      const motivo = lista.map((p) => p.motivo).find((x) => x) ?? "";
      if (todas.size > 0 && [...todas].every((c) => param.has(c))) inteira.set(dia, motivo);
      else {
        const nomes = maquinasDoRascunho
          .filter((m) => param.has(identidadeDoCentro(m.centro)))
          .map((m) => m.descricao);
        if (nomes.length) parcial.set(dia, nomes.join(", "));
      }
    }
    return {
      doDia: (iso: string) => inteira.get(iso) ?? null,
      parcialDoDia: (iso: string) => parcial.get(iso) ?? null,
    };
  }, [parada.porDia, maquinasDoRascunho]);

  const corteDe = useCallback(

    (centro: string, op: string, seq: string | number) => corteDaOp(cortes.porCentro, centro, op, seq, base),
    [cortes.porCentro, base]
  );

  const visiveis = useMemo(() => {
    const porMaquina =
      maquinas.size === 0 ? colunas : colunas.filter((c) => maquinas.has(c.centro));
    if (faixas.size === 0) return porMaquina;

    return porMaquina.map((c) => ({
      ...c,
      operacoes: c.operacoes.filter((o) => faixas.has(situacaoDoPrazo(folgaDaOp(o.op)))),
    }));
  }, [colunas, maquinas, faixas, folgaDaOp]);

  const contagemPorFaixa = useMemo(() => {
    const conta = new Map<SituacaoPrazo, number>();
    for (const o of comRascunho) {
      const s = situacaoDoPrazo(folgaDaOp(o.op));
      conta.set(s, (conta.get(s) ?? 0) + 1);
    }
    return conta;
  }, [comRascunho, folgaDaOp]);

  const atrasoPorCentro = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of comRascunho) {
      if (situacaoDoPrazo(folgaDaOp(o.op)) === "vai-atrasar") m.set(o.centro, (m.get(o.centro) ?? 0) + 1);
    }
    return m;
  }, [comRascunho, folgaDaOp]);

  const levaMarcada = useMemo(() => {
    const marcadas = colunas
      .map((c) => ({
        centro: c.centro,
        descricao: c.descricao,
        total: c.operacoes.length,
        posicoes: c.operacoes
          .map((o, i) => (selecionadas.has(o.id) ? i + 1 : 0))
          .filter((n) => n > 0),
      }))
      .filter((c) => c.posicoes.length > 0);
    return marcadas.length === 1 ? marcadas[0] : null;
  }, [colunas, selecionadas]);

  function moverNaMaquina(centro: string, direcao: number) {
    const col = colunas.find((c) => c.centro === centro);
    if (!col) return;
    const ordem = col.operacoes.map((o) => o.id);
    const nova = moverBloco(ordem, selecionadas, direcao);
    if (nova.join() === ordem.join()) return;
    setErroLocal(null);
    tocar([...selecionadas].filter((id) => ordem.includes(id)), "manual");
    setRascunho((r) => {
      const n = new Map(r ?? []);

      nova.forEach((id, i) => n.set(id, i + 1));
      return n;
    });
    rolarParaALeva(nova.find((id) => selecionadas.has(id)));
  }

  function rolarParaALeva(id: string | undefined) {
    if (!id) return;
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-op="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function clicarNaLista(o: OperacaoSequencia, e: React.MouseEvent) {
    if (!podeEditar) return;
    const col = colunas.find((c) => c.centro === o.centro);
    const r = marcarAoClicar(
      (col?.operacoes ?? []).map((x) => x.id),
      selecionadas,
      ancora,
      o.id,
      { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }
    );
    setSelecionadas(r.marcadas);
    setAncora(r.ancora);
  }

  function levaNaMaquina(centro: string, campo: "ferramenta" | "item", valor: string) {
    const col = colunas.find((c) => c.centro === centro);
    if (!col) return;
    setSelecionadas(marcarLeva(col.operacoes, (o) => o[campo], valor, (o) => o.id));
  }

  const temMudanca = rascunho !== null && rascunho.size > 0;

  function aoClicarCartao(o: OperacaoSequencia, e: React.MouseEvent) {
    if (!podeEditar) return;
    const acumular = e.ctrlKey || e.metaKey;
    setSelecionadas((s) => {
      const n = new Set(acumular ? s : []);
      if (acumular && s.has(o.id)) n.delete(o.id);
      else n.add(o.id);
      return n;
    });
  }

  function iniciarArrasto(o: OperacaoSequencia) {
    setArrastando(o.id);

    if (!selecionadas.has(o.id)) setSelecionadas(new Set([o.id]));
  }

  function indicePeloCursor(coluna: HTMLElement, clientY: number): number {
    const cartoes = [...coluna.querySelectorAll<HTMLElement>("[data-indice]")];
    for (const el of cartoes) {
      const r = el.getBoundingClientRect();
      if (clientY < r.top + r.height / 2)
        return Number(el.dataset.indice ?? cartoes.length);
    }
    return cartoes.length;
  }

  function soltarEm(centroDestino: string, antesDe: string | null) {
    if (!arrastando) return;
    const arrastada = comRascunho.find((o) => o.id === arrastando);
    setArrastando(null);
    if (!arrastada) return;

    if (arrastada.centro !== centroDestino) {
      setErroLocal(
        "A máquina de cada operação vem do roteiro da OP. Dá para mudar a ordem, não a máquina."
      );
      return;
    }
    setErroLocal(null);

    const daColuna = colunas.find((c) => c.centro === centroDestino)?.operacoes ?? [];
    const indiceDestino =
      antesDe === null ? daColuna.length : daColuna.findIndex((o) => o.id === antesDe);
    if (indiceDestino < 0) return;

    const naLeva = selecionadas.has(arrastada.id)
      ? daColuna.filter((o) => selecionadas.has(o.id))
      : [arrastada];
    const mover = naLeva.length > 0 ? naLeva : [arrastada];
    const novas = posicoesAoSoltar(daColuna, new Set(mover.map((o) => o.id)), indiceDestino);
    tocar(novas.keys(), "manual");

    setRascunho((r) => {
      const n = new Map(r ?? []);
      novas.forEach((pos, id) => n.set(id, pos));
      return n;
    });
  }

  const chavesFixas = useMemo(
    () => new Set(comRascunho.filter((o) => o.fixada).map((o) => chaveDaOperacao(o.op, o.seq, o.centro))),
    [comRascunho]
  );

  const novasSemPosicao = useMemo(
    () =>
      conciliado.operacoes.filter(
        (o) => ehNovaSemPosicao(o, programacao.importadoEmIso) && !ehRevisaoFinal(o.centro) && !ehRevisaoFinal(o.descricao)
      ),
    [conciliado.operacoes, programacao.importadoEmIso]
  );
  const chavesNovas = useMemo(() => new Set(novasSemPosicao.map((o) => chaveDaOperacao(o.op, o.seq, o.centro))), [novasSemPosicao]);
  const idsNovas = useMemo(() => new Set(novasSemPosicao.map((o) => o.id)), [novasSemPosicao]);
  const resumoNovas = useMemo(() => resumoDasNovas(novasSemPosicao, configEfetiva), [novasSemPosicao, configEfetiva]);
  const fixasPublicadas = useMemo(
    () => new Set(conciliado.operacoes.filter((o) => o.fixada).map((o) => chaveDaOperacao(o.op, o.seq, o.centro))),
    [conciliado.operacoes]
  );

  const centrosNoRascunho = useMemo(
    () => new Set(rascunho ? comRascunho.filter((o) => rascunho.has(o.id)).map((o) => o.centro) : []),
    [rascunho, comRascunho]
  );

  function recomendar() {
    if (!paramsOk) return;
    setRecomendando(true);
    setErroLocal(null);

    window.setTimeout(() => {
      try {
        const entrada = {
          maquinas: maquinasDoRascunho,
          configDe: configEfetiva,
          base,
          cortes: cortes.porCentro,
          fixas: chavesFixas,
          centros: escopo ? new Set([escopo]) : undefined,
        };
        setRecomendacao({ tipo: "alteracoes", r: recomendarSequencia(entrada, preset) });
      } catch (e) {
        setErroLocal("Não consegui montar a recomendação: " + (e instanceof Error ? e.message : String(e)));
      } finally {
        setRecomendando(false);
      }
    }, 30);
  }

  function aplicarRecomendacao() {
    if (!recomendacao) return;
    const filas = recomendacao.r.filas;

    const ids = new Set<string>();
    for (const x of recomendacao.r.movimentos) {
      const o = comRascunho.find((y) => y.centro === x.centro && y.op === x.op && String(y.seq).trim() === String(x.seq).trim());
      if (o) ids.add(o.id);
    }
    setPintadas((p) => new Set([...p, ...ids]));
    tocar(ids, "sugerida");
    setRascunho((r) => {
      const n = new Map(r ?? []);
      for (const col of colunas) {
        const fila = filas[col.centro];
        if (!fila) continue;
        fila.forEach((it, i) => {
          const o = col.operacoes.find((x) => x.op === it.op && String(x.seq).trim() === String(it.seq).trim());
          if (o) n.set(o.id, i + 1);
        });
      }
      return n;
    });
    setRecomendacao(null);
  }

  const linhasDaRecomendacao: LinhaDaRecomendacao[] = !recomendacao
    ? []
    : recomendacao.r.movimentos.map((m) => ({ chave: `${m.centro}|${m.op}|${m.seq}`, maquina: m.maquina, op: m.op, item: m.item, de: m.de, para: m.para, motivo: m.motivo }));

  async function gravarFilas(filas: Record<string, { op: string; seq: string }[]>, origemDe: (o: OperacaoSequencia) => OperacaoSequencia["origem"] | undefined, oQue: string): Promise<boolean> {
    setOcupado(true);
    setErroLocal(null);
    setMsg(null);
    const mudancas: { id: string; posicao: number; origem?: string }[] = [];
    const inserir: OperacaoSequencia[] = [];
    for (const [centro, fila] of Object.entries(filas)) {
      const daMaquina = conciliado.operacoes.filter((o) => o.centro === centro);
      fila.forEach((it, i) => {
        const o = daMaquina.find((x) => x.op === it.op && x.seq === (Number(String(it.seq).replace(/\D/g, "")) || 0));
        if (!o) return;
        const origem = origemDe(o);
        if (o.id.startsWith("nova:")) inserir.push({ ...o, posicao: i + 1, origem: origem ?? o.origem });
        else mudancas.push({ id: o.id, posicao: i + 1, ...(origem ? { origem } : {}) });
      });
    }
    const falhou = (texto: string) => {
      setOcupado(false);
      setErroLocal(texto);
      return false;
    };
    if (inserir.length > 0) {
      const e1 = await inserirNovas(inserir);
      if (e1) return falhou(`Não deu para ${oQue}: ${e1}`);
    }
    const e2 = await atualizar(mudancas);
    if (e2) return falhou(`Não deu para ${oQue}: ${e2}`);
    const e3 = await publicarNaProgramacao(Object.keys(filas));
    if (e3) return falhou(`A fila foi gravada, mas NÃO chegou nas outras telas: ${e3}. Publique de novo antes de mandar a fábrica seguir esta ordem.`);
    await programacao.recarregar();
    setOcupado(false);
    return true;
  }

  async function aplicarSugestao(p: PedidoDeAplicacao) {
    const sugeridas = new Set(p.sugeridas.map((s) => chaveDaOperacao(s.op, s.seq, s.centro)));
    const ok = await gravarFilas(p.filas, (o) => (sugeridas.has(chaveDaOperacao(o.op, o.seq, o.centro)) ? "sugerida" : undefined), "aplicar a sugestão");
    if (ok) setMsg("Sugestão aplicada e publicada: a fila já está no Visualizar programação e nas outras telas.");
  }

  async function deixarNovas(etapas: EtapaGravada[]) {
    const chaves = new Set(etapas.map((s) => chaveDaOperacao(s.op, s.seq, s.centro)));
    const alvo = conciliado.operacoes.filter((o) => chaves.has(chaveDaOperacao(o.op, o.seq, o.centro)));
    setOcupado(true);
    setErroLocal(null);
    const naFila = alvo.filter((o) => o.id.startsWith("nova:"));
    const e1 = naFila.length ? await inserirNovas(naFila.map((o) => ({ ...o, origem: "manual" as const }))) : null;
    const e2 = e1 ?? (await atualizar(alvo.filter((o) => !o.id.startsWith("nova:")).map((o) => ({ id: o.id, origem: "manual" }))));
    setOcupado(false);
    if (e2) setErroLocal(`Não deu para tirar da lista de novas: ${e2}`);
    else setMsg("Fica onde está: a OP saiu da lista de novas.");
  }

  async function publicar() {
    if (!rascunho || rascunho.size === 0) return;
    setOcupado(true);

    const novasNoRascunho = comRascunho
      .filter((o) => o.id.startsWith("nova:") && rascunho.has(o.id))
      .map((o) => ({ ...o, origem: tocadas.get(o.id) ?? o.origem }));
    if (novasNoRascunho.length > 0) {
      const errNovas = await inserirNovas(novasNoRascunho);
      if (errNovas) {
        setOcupado(false);
        setErroLocal("Erro ao gravar as operações novas: " + errNovas);
        return;
      }
    }

    const err = await atualizar(
      [...rascunho.entries()]
        .filter(([id]) => !id.startsWith("nova:"))
        .map(([id, posicao]) => {
          const origem = tocadas.get(id);
          return origem ? { id, posicao, origem } : { id, posicao };
        })
    );
    if (err) {
      setOcupado(false);
      setErroLocal("Erro ao publicar: " + err);
      return;
    }

    const centrosTocados = [
      ...new Set(comRascunho.filter((o) => rascunho.has(o.id)).map((o) => o.centro)),
    ];
    const erroProg = await publicarNaProgramacao(centrosTocados);
    setOcupado(false);
    if (erroProg) {
      setErroLocal(
        "A sequência foi salva, mas NÃO chegou nas outras telas: " +
          erroProg +
          ". Publique de novo antes de mandar a fábrica seguir esta ordem."
      );
      return;
    }
    setRascunho(null);
    setPintadas(new Set());
    setTocadas(new Map());
    setSelecionadas(new Set());

    await programacao.recarregar();
    setMsg(
      "Sequência publicada. É essa a ordem que vale para o chão de fábrica, e ela já está no Visualizar programação e nas outras telas."
    );
  }

  if (!carregado || !programacao.carregado) {
    return <Carregando oQue="a sequência" />;
  }
  if (erro) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-500/10">
        <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
          A sequência da plataforma ainda não está disponível.
        </p>
        <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">
          Falta rodar a migração <code>13-sequencia-plataforma.sql</code>.
        </p>
      </div>
    );
  }
  if (comRascunho.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          A sequência da plataforma está vazia.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Comece em <strong>Novas liberações</strong>: importe a programação e aceite as OPs.
        </p>
      </div>
    );
  }

  const delta = (atual: number, antes: number | undefined, bomSeMenor = true) => {
    if (antes === undefined || atual === antes) return null;
    const melhorou = bomSeMenor ? atual < antes : atual > antes;
    return (
      <strong
        className={
          melhorou ? "ml-1 text-emerald-600 dark:text-emerald-400" : "ml-1 text-red-600 dark:text-red-400"
        }
      >
        ({atual < antes ? "−" : "+"}
        {Math.abs(atual - antes)})
      </strong>
    );
  };

  return (
    <div className="space-y-4">

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {comRascunho.length} operações · {colunas.length} máquinas
            {conciliado.novas > 0 && (
              <span className="ml-2 text-sky-700 dark:text-sky-400">
                {conciliado.novas} nova(s) da última importação
              </span>
            )}
            {conciliado.orfas.length > 0 && (
              <span
                className="ml-2 text-slate-400"
                title={
                  `Etapas que a fila tem e a importação não trouxe. A limpeza automática, que roda junto com a coleta do ERP, ` +
                  `tira da fila as que o ERP dá como terminadas e as que estão fora da importação há ${DIAS_FORA_DO_TXT} dias ou mais, ` +
                  `nas máquinas que a importação de agora traz.` +
                  (orfasForaDasMaquinasDoTxt > 0
                    ? ` ${orfasForaDasMaquinasDoTxt} estão em máquinas que a importação de agora não traz: essas ficam, porque sem a máquina no arquivo não dá para saber o que sobrou nela.`
                    : "") +
                  (ultimaLimpeza !== undefined ? ` ${resumoDaUltimaLimpeza(ultimaLimpeza)}.` : "")
                }
              >
                {conciliado.orfas.length} fora da importação
                {ultimaLimpeza !== undefined && (
                  <span className="ml-1">
                    {ultimaLimpeza
                      ? `(limpeza automática, a última em ${new Date(ultimaLimpeza.passadaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})`
                      : "(limpeza automática ainda não rodou)"}
                  </span>
                )}
              </span>
            )}
          </span>
          {selecionadas.size > 0 && (
            <span className="flex items-center gap-2">
              <span className="rounded bg-sky-100 px-1.5 py-0.5 font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                {selecionadas.size} selecionada(s)
              </span>
              <button
                onClick={() => setSelecionadas(new Set())}
                className="text-slate-400 underline hover:text-slate-600 dark:hover:text-slate-300"
              >
                limpar
              </button>
            </span>
          )}
          {cenario && (
            <span
              className="text-slate-500 dark:text-slate-400"
              title="Pelo roteiro: a OP esperando a etapa anterior terminar, mais a revisão final. Entre parênteses, o que o seu rascunho muda em relação ao publicado."
            >
              {cenario.atrasadas} vão atrasar
              {delta(cenario.atrasadas, publicado?.atrasadas)}
            </span>
          )}
          {plano && (
            <>
              <span
                className="text-slate-500 dark:text-slate-400"
                title="Trocas de ferramenta em todas as filas, na ordem que está na tela. É o que agrupar economiza."
              >
                {plano.paradas} trocas de ferramenta
                {delta(plano.paradas, planoPublicado?.paradas)}
              </span>
              {plano.furos > 0 && (
                <span
                  className="font-medium text-red-600 dark:text-red-400"
                  title="OPs com alguma etapa programada antes de a etapa anterior terminar. Veja 'vem de' e 'vai para' em vermelho."
                >
                  {plano.furos} OP{plano.furos === 1 ? "" : "s"} com furo no roteiro
                  {delta(plano.furos, planoPublicado?.furos)}
                </span>
              )}
              <span className="text-slate-400" title="Quando a última OP de toda a programação termina, pelo plano das máquinas.">
                fim {formatarData(plano.fimJanela)}
              </span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {temMudanca && (
            <>
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                {rascunho!.size} alteração(ões) não publicada(s)
              </span>
              <button
                onClick={() => {
                  setRascunho(null);
                  setPintadas(new Set());
                  setTocadas(new Map());
                }}
                disabled={ocupado}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Descartar
              </button>
            </>
          )}

          <div
            className="inline-flex items-center gap-1"
            title="O foco da recomendação de alterações: quanto vale a entrega contra as trocas de ferramenta."
          >
            <span className="text-xs text-slate-400">foco:</span>
            {(
              [
                ["produtividade", "menos trocas"],
                ["equilibrado", "equilibrado"],
                ["entrega", "entrega"],
              ] as const
            ).map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setPreset(valor)}
                disabled={recomendando}
                className={botaoMiudo(preset === valor)}
              >
                {rotulo}
              </button>
            ))}
          </div>

          <div
            className="w-56 text-xs"
            title="Onde a sugestão pode mexer. O placar continua o da fábrica inteira: adiantar uma OP numa máquina muda quando ela chega na seguinte."
          >
            <ComboBox
              opcoes={[
                { value: "", label: "em: toda a programação" },
                ...colunas.map((c) => ({ value: c.centro, label: `só: ${c.descricao}` })),
              ]}
              valor={escopo}
              onChange={setEscopo}
              disabled={recomendando}
            />
          </div>
          <button
            type="button"
            onClick={recomendar}
            disabled={recomendando || ocupado || !podeEditar || !paramsOk}
            className="rounded-md border border-teal-600 px-3 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-40 dark:text-teal-300 dark:hover:bg-teal-500/10"
            title="Sugere melhorias na fila inteira (ou só na máquina escolhida) pela regra do foco. Hoje e amanhã ficam como estão. Nada muda até você aplicar e publicar."
          >
            {recomendando ? "Calculando…" : escopo ? "Sugerir para esta máquina" : "Sugerir para toda a programação"}
          </button>

          <a
            href="#novas-sem-posicao"
            className={`rounded-md border border-teal-600 px-3 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10 ${resumoNovas.ops === 0 ? "pointer-events-none opacity-40" : ""}`}
            title={
              resumoNovas.ops === 0
                ? "Nenhuma OP nova sem posição: todas as que entraram já foram posicionadas."
                : "Vai para o quadro das OPs novas sem posição, com a sugestão de onde encaixar cada uma."
            }
          >
            Onde encaixar as novas{resumoNovas.ops ? ` (${resumoNovas.ops})` : ""}
          </a>
          <button
            onClick={publicar}
            disabled={!temMudanca || ocupado || !podeEditar}
            className="rounded-md bg-teal-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
          >
            {ocupado ? "Publicando…" : "Publicar sequência"}
          </button>

          <SugestaoDeEntrega
            operacoes={operacoesParaEntrega}
            base={base}
            paradaDoDia={paradaDaFabrica.doDia}
            paradaParcialDoDia={paradaDaFabrica.parcialDoDia}
            semPlano={!plano}
            avisoParada={
              parada.erro
                ? `Não consegui ler a parada de fábrica (${parada.erro}): as sugestões só pulam sábado e domingo.`
                : parada.faltaMigracao
                  ? "A parada de fábrica ainda não está no banco: as sugestões só pulam sábado e domingo."
                  : null
            }
          />
        </div>
      </div>

      {recomendacao && (
        <RecomendacaoDaSequencia
          titulo="Recomendação de alterações na fila"
          explica={
            "Cada fila reordenada pela regra do foco (entrega × trocas de ferramenta), com o cadeado no lugar. O placar é o da fábrica inteira, pela fila sequenciada." +
            ` Hoje e amanhã ficam como estão${recomendacao.r.protegidas ? ` (${recomendacao.r.protegidas} operação(ões) nesses dias, não mexidas)` : ""}.` +
            (escopo ? ` Só em ${colunas.find((c) => c.centro === escopo)?.descricao ?? escopo}.` : "") +
            " Ao aplicar, as OPs mexidas ficam pintadas na fila até você publicar ou descartar."
          }
          antes={recomendacao.r.placarAntes}
          depois={recomendacao.r.placarDepois}
          melhora={recomendacao.r.melhora}
          linhas={linhasDaRecomendacao}
          onAplicar={aplicarRecomendacao}
          onFechar={() => setRecomendacao(null)}
          podeAplicar={podeEditar && !ocupado}
        />
      )}

      <UltimaPublicacao prog={programacao} />

      <AvisoFonte prog={programacao} />

      <ParadaDeFabrica
        maquinas={maquinasDoRascunho}
        porDia={parada.porDia}
        faltaMigracao={parada.faltaMigracao}
        erro={parada.erro}
        podeEditar={podeEditar}
        onMarcar={parada.marcar}
        onDesmarcar={parada.desmarcar}
        onDesmarcarDia={parada.desmarcarDia}
        hoje={hoje}
        lembretes={lembretes}
        trabalhados={trabalho.lista}
        trabalhoFaltaMigracao={trabalho.faltaMigracao}
        trabalhoErro={trabalho.erro}
        onTrabalhar={trabalho.registrar}
        onDesfazerTrabalho={trabalho.desfazer}
      />

      {erroLocal && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          {erroLocal}
        </p>
      )}
      {erroSalvar && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          Não foi possível salvar o tempo da máquina: {erroSalvar}. O valor exibido foi revertido
          para o que está no banco.
        </p>
      )}
      {cortes.erro && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400">
          Não foi possível gravar a marca de fim de dia: {cortes.erro}
        </p>
      )}
      {msg && (
        <p className="rounded-md border border-teal-300 bg-teal-50 px-3 py-2 text-xs text-teal-700 dark:border-teal-900 dark:bg-teal-500/10 dark:text-teal-400">
          {msg}
        </p>
      )}

      {paramsOk && (
        <div id="novas-sem-posicao" className="scroll-mt-4">
          <SugestaoDePosicao
            maquinas={maquinasPublicadas}
            configDe={configEfetiva}
            base={base}
            cortes={cortes.porCentro}
            novas={chavesNovas}
            fixas={fixasPublicadas}
            resumo={resumoNovas}
            podeEditar={podeEditar}
            ocupado={ocupado}
            bloqueadas={centrosNoRascunho}
            abrirOp={setOpAberta}
            onAplicar={aplicarSugestao}
            onDeixar={deixarNovas}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">Sequenciar por</span>
        {(
          [
            { v: "lista" as const, r: "Lista", t: "a bancada: horários, dias, tempos e a marca de fim de dia, máquina por máquina" },
            { v: "quadro" as const, r: "Quadro", t: "as máquinas lado a lado, arrastando cartões" },
          ]
        ).map((m) => (
          <button
            key={m.v}
            type="button"
            onClick={() => setModo(m.v)}
            title={m.t}
            className={`rounded-md border px-3 py-1 text-sm transition ${
              modo === m.v
                ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {m.r}
          </button>
        ))}

        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">Máquinas</span>

        {colunas.map((c) => {
          const ativa = maquinas.size === 0 || maquinas.has(c.centro);
          const atrasam = atrasoPorCentro.get(c.centro) ?? 0;
          return (
            <button
              key={c.centro}
              type="button"
              onClick={() =>
                setMaquinas((s) => {
                  const n = new Set(s);

                  if (n.size === 0) return new Set([c.centro]);
                  if (n.has(c.centro)) n.delete(c.centro);
                  else n.add(c.centro);
                  return n;
                })
              }
              title={`${c.descricao}: ${c.operacoes.length} operações${atrasam > 0 ? `, ${atrasam} vão atrasar` : ""}. Clique para isolar; clique de novo para somar ou tirar.`}
              className={`rounded-md border px-2 py-1 text-xs transition ${
                ativa
                  ? "border-sky-400 bg-sky-50 font-medium text-sky-800 dark:border-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
                  : "border-slate-300 text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              }`}
            >
              {c.descricao}
              <span className="ml-1 opacity-60">{c.operacoes.length}</span>
              {atrasam > 0 && (
                <span className="ml-1 font-semibold text-red-600 dark:text-red-400" title={`${atrasam} vão atrasar`}>
                  {atrasam}
                </span>
              )}
            </button>
          );
        })}
        {maquinas.size > 0 && (
          <button
            type="button"
            onClick={() => setMaquinas(new Set())}
            className="text-xs text-slate-500 underline dark:text-slate-400"
          >
            todas
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">Prazo</span>
        {ORDEM_DAS_FAIXAS.map((f) => {
          const quantas = contagemPorFaixa.get(f) ?? 0;
          const ativa = faixas.has(f);
          return (
            <button
              key={f}
              type="button"
              title={PRAZO[f].explica}
              onClick={() =>
                setFaixas((s) => {
                  const n = new Set(s);
                  if (n.has(f)) n.delete(f);
                  else n.add(f);
                  return n;
                })
              }
              className={`rounded-md border px-2 py-1 text-xs transition ${
                ativa
                  ? `border-current font-medium ${PRAZO[f].classe}`
                  : quantas === 0
                    ? "border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-600"
                    : `border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 ${PRAZO[f].classe}`
              }`}
            >
              {PRAZO[f].curto}
              <span className="ml-1 opacity-60">{quantas}</span>
            </button>
          );
        })}
        {faixas.size > 0 && (
          <button
            type="button"
            onClick={() => setFaixas(new Set())}
            className="text-xs text-slate-500 underline dark:text-slate-400"
          >
            limpar
          </button>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Clique no <strong>número da ordem</strong> (primeira coluna) para marcar (<strong>Ctrl</strong> soma, <strong>Shift</strong> faz
        faixa) e <strong>arraste-o</strong> para mover; os botões movem a leva inteira junta. OP{" "}
        <span className="line-through">riscada</span> é a que a produção marcou como produzida; <strong>✓ concluída</strong> tira a
        etapa da programação até a próxima importação da programação. Clicar na{" "}
        <strong>ferramenta</strong> marca todas que a usam, que é o agrupamento que economiza setup. Os
        horários recalculam a cada mudança; <strong>fecha o dia</strong> marca onde o dia termina, e{" "}
        <strong>tempos</strong> abre a velocidade e o turno da máquina. Na entrega e no vem de / vai
        para, <strong>a cor é a legenda</strong>: verde sobra, vermelho atrasa. Nada vale para o chão de
        fábrica até você <strong>publicar</strong>.
      </p>

      {(() => {

        const valem = concluidasQueValem(concluidasPeloPcp, programacao.importadoEmIso);
        const lista = concluidasPeloPcp.filter((c) => valem.has(chaveOpSeq(c.op, c.seq)));
        if (!lista.length) return null;
        return (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <strong>Concluídas pelo PCP desde a importação da programação ({lista.length}):</strong> fora da programação até a próxima
            importação.{" "}
            {lista.map((c) => (
              <span key={c.id} className="mr-2 inline-flex items-center gap-1 whitespace-nowrap">
                <span className="font-mono">
                  {c.op}/{c.seq}
                </span>
                <span className="text-slate-400">{c.centro}</span>
                {podeEditar && (
                  <button
                    type="button"
                    className="text-teal-700 underline decoration-dotted dark:text-teal-400"
                    onClick={async () => {
                      const problema = await reabrirConcluida(c.id);
                      if (problema) setMsg(problema);
                      else {
                        setMsg(`A OP ${c.op}/${c.seq} voltou para a fila.`);
                        await programacao.recarregar();
                      }
                    }}
                  >
                    desfazer
                  </button>
                )}
              </span>
            ))}
          </div>
        );
      })()}

      {visiveis.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white py-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-950">
          Nenhuma máquina escolhida. Clique em <strong>todas</strong> acima.
        </p>
      ) : modo === "lista" ? (
        <ListaSequencia
          riscadaDe={(o) => riscadas.riscada(o.centro, o.op, o.seq)}
          concluir={async (o) => {
            const problema = await concluirPeloPcp([o.id]);
            if (problema) setMsg(problema);
            else {
              setMsg(`A OP ${o.op}/${o.seq} foi concluída: saiu da programação até a próxima importação da programação.`);
              await programacao.recarregar();
            }
          }}
          colunas={visiveis}
          marcadas={selecionadas}
          pintadas={pintadas}
          novas={idsNovas}
          podeEditar={podeEditar}
          ocupado={ocupado}
          onClicar={clicarNaLista}
          onLeva={levaNaMaquina}
          plano={{
            estimativaDe,
            diasDe: (centro) => diasPorCentro.get(centro) ?? [],
            resumoDe: (centro) => resumoPorCentro.get(centro) ?? null,

            vizinhasDe: (o) => plano?.vizinhasDe(o.op, o.seq) ?? { anterior: null, seguinte: null, semRoteiro: true, anteriorFeita: false },
            folgaDe: (o) => folgaDaOp(o.op),

            prontaEm: (o) => cenario?.porOp.get(o.op)?.fimComRevisao ?? null,
            temFuro: (op) => plano?.temFuro(op) ?? false,
          }}
          fimDeDia={{
            disponivel: cortes.existeTabela && podeEditar,
            corteDe,
            marcar: (centro, op, seq, pecas, calculado) => void cortes.marcar(centro, op, seq, pecas, calculado),
            desmarcar: (centro, op, seq) => void cortes.desmarcar(centro, op, seq),
          }}
          tempos={{
            configDe: configEfetiva,
            sementeDe,
            medidoDe: (centro) => medidos?.[centro] ?? null,
            aplicar: aplicarConfig,
            salvar: salvarConfig,
          }}
          arrasto={{
            arrastando,
            iniciar: iniciarArrasto,
            terminar: () => setArrastando(null),
            soltar: soltarEm,
          }}
          furo={{

            marcar: async (o, iso) => {
              if (rascunho && rascunho.size > 0) {
                setMsg("Publique ou descarte o rascunho antes de marcar a data: a marca publica esta máquina, e o rascunho dela iria junto pela metade.");
                return;
              }
              const problema = await marcarPassaAPartirDe(o.id, iso);
              if (problema) setMsg(problema);
              else {
                setMsg(iso ? `OP ${o.op}/${o.seq}: passa nesta máquina a partir de ${new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Publicado.` : `OP ${o.op}/${o.seq}: marca de data tirada. Publicado.`);
                await programacao.recarregar();
              }
            },

            moverAntesDe: (o, antesDe) => {
              const daColuna = colunas.find((c) => c.centro === o.centro)?.operacoes ?? [];
              const indiceDestino = daColuna.findIndex((x) => x.id === antesDe);
              if (indiceDestino < 0) return;
              const novas = posicoesAoSoltar(daColuna, new Set([o.id]), indiceDestino);
              tocar(novas.keys(), "manual");
              setRascunho((r) => {
                const n = new Map(r ?? []);
                novas.forEach((pos, id) => n.set(id, pos));
                return n;
              });
            },
          }}
        />
      ) : (

        <div className="flex gap-3 overflow-x-auto pb-3">
          {visiveis.map((col) => (
            <div
              key={col.centro}
              className="flex w-72 shrink-0 flex-col rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40"
            >
              <div className="sticky top-0 rounded-t-lg border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {col.descricao}
                </p>
                <p className="text-xs text-slate-400">
                  {col.operacoes.length} operação(ões)
                  {resumoPorCentro.get(col.centro)?.termina && (
                    <> · termina {formatarData(resumoPorCentro.get(col.centro)!.termina)}</>
                  )}
                </p>
              </div>

              <div
                className="flex-1 space-y-1.5 p-2"
                onDragOver={(e) => {
                  e.preventDefault();
                  setLinhaAlvo({
                    centro: col.centro,
                    indice: indicePeloCursor(e.currentTarget, e.clientY),
                  });
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setLinhaAlvo(null);
                }}
                onDrop={(e) => {

                  const idx = indicePeloCursor(e.currentTarget, e.clientY);
                  soltarEm(col.centro, col.operacoes[idx]?.id ?? null);
                  setLinhaAlvo(null);
                }}
              >
                {col.operacoes.map((o, i) => {
                  const est = estimativaDe(o);
                  const anterior = i > 0 ? estimativaDe(col.operacoes[i - 1]) : undefined;
                  const abreDia = est !== undefined && est.dia !== anterior?.dia;
                  const folga = folgaDaOp(o.op);
                  const situacao = situacaoDoPrazo(folga);
                  return (
                    <div key={o.id} className="contents">

                      {abreDia && est && (
                        <div className="flex items-center gap-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                          <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
                          dia {est.dia} · {formatarDiaSemana(est.inicioEm)}
                          <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
                        </div>
                      )}
                      {linhaAlvo?.centro === col.centro && linhaAlvo.indice === i && (
                        <div className="h-0.5 rounded bg-sky-500" />
                      )}
                      <div
                        data-indice={i}
                        draggable={podeEditar}
                        onDragStart={() => iniciarArrasto(o)}
                        onDragEnd={() => setArrastando(null)}
                        onClick={(e) => aoClicarCartao(o, e)}
                        className={`rounded-md border border-l-4 bg-white p-2 shadow-sm transition dark:bg-slate-950 ${corFolga(
                          folga
                        )} ${arrastando === o.id ? "opacity-40" : ""} ${podeEditar ? "cursor-grab" : ""} ${
                          selecionadas.has(o.id)
                            ? "ring-2 ring-sky-500"
                            : pintadas.has(o.id)
                              ? "bg-amber-50 ring-2 ring-amber-500 dark:bg-amber-500/10"
                              : rascunho?.has(o.id)
                              ? "ring-2 ring-amber-400 dark:ring-amber-600"
                              : "border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            <NumeroDaOp op={o.op} abrir={setOpAberta} className="font-mono">{o.op}</NumeroDaOp>
                            <span className="ml-1 font-normal text-slate-400">seq {o.seq}</span>
                            {plano?.temFuro(o.op) && (
                              <span className="ml-1 text-[0.65rem] text-red-600 dark:text-red-400">furo</span>
                            )}
                          </p>
                          <p className="truncate text-xs text-slate-600 dark:text-slate-300">{o.item}</p>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                          {o.ferramenta && <span className="text-sky-700 dark:text-sky-400">{o.ferramenta}</span>}
                          <span>{o.qtd.toLocaleString("pt-BR")} pç</span>
                          {o.dtTermino && <span>entrega {o.dtTermino}</span>}
                          {roteiroMudouHaPouco(o.roteiroMudouEm) && (
                            <span
                              className="rounded bg-amber-100 px-1 font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                              title="O roteiro desta OP mudou no ERP na última importação: esta etapa entrou no fim da fila."
                            >
                              roteiro mudou
                            </span>
                          )}
                        </div>

                        {est && (
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px]">
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">
                              {formatarHora(est.inicioEm)} → {formatarHora(est.fimEm)}
                              {est.fimEm.getDate() !== est.inicioEm.getDate() && (
                                <span className="ml-1 text-slate-400">{formatarDiaSemana(est.fimEm)}</span>
                              )}
                            </span>
                            <span className="text-slate-400">{formatarDuracao(est.duracaoMin)}</span>
                            {est.trocouFerramenta && (
                              <span
                                className="text-amber-600 dark:text-amber-400"
                                title={`Troca de ferramenta: ${Math.round(est.ajusteMin)} min de parada`}
                              >
                                troca
                              </span>
                            )}
                            {est.cortadaManualmente && (
                              <SeloFimDeDia pecasParaAmanha={est.pecasParaAmanha ?? 0} />
                            )}
                          </div>
                        )}

                        {situacao !== "no-prazo" && situacao !== "sem-data" && (
                          <p className={`mt-1 text-[11px] font-semibold ${PRAZO[situacao].classe}`}>
                            {PRAZO[situacao].rotulo}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {linhaAlvo?.centro === col.centro && linhaAlvo.indice >= col.operacoes.length && (
                  <div className="h-0.5 rounded bg-sky-500" />
                )}

                {col.operacoes.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-400">Fila vazia</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {levaMarcada && (
        <BarraDeMover
          quantas={levaMarcada.posicoes.length}
          fila={levaMarcada.descricao}
          posicoes={levaMarcada.posicoes}
          total={levaMarcada.total}
          podeEditar={podeEditar}
          ocupado={ocupado}
          onMover={(d) => moverNaMaquina(levaMarcada.centro, d)}
          onLimpar={() => setSelecionadas(new Set())}
        />
      )}
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}
