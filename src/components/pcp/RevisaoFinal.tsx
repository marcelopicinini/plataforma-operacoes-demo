"use client";

import EstadoDoErp from "@/components/ui/EstadoDoErp";

import { Carregando, botaoMiudo } from "@/components/ui/base";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { numeroDaOp, laudoReprovado, type LaudoDaOp } from "@/lib/qualidade/laudoPorOp";
import { buscarJson } from "@/lib/buscar";
import { combina, type FilaDaRevisao, type LinhaRevisao } from "@/lib/pcp/rastrear";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import { usePergunta } from "@/components/ui/Pergunta";
import { ordenarPorRegua, trocarNaFila, type ReguaDaFila } from "@/lib/pcp/carteira";

type Janela = "hojeAmanha" | "hoje" | "todas";

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

type Resposta = {
  ok: boolean;
  mensagem?: string;
  oQueFazer?: string;
  fila: FilaDaRevisao;
  importadoEm: string | null;
  carteira: { pecas: number; ops: number };
  comDw: boolean;
  semProgramacao: boolean;
  lidoEm: string;
  validadeMin: number;

  basePintadaFora?: { ops: number; pecas: number; comCodigo: boolean };
};

function diasAte(iso: string | null, hoje: Date): number | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  if (!Number.isFinite(d.getTime())) return null;
  const base = new Date(hoje);
  base.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - base.getTime()) / 86400000);
}

function Prazo({ dias }: { dias: number | null }) {
  if (dias === null) {
    return (
      <span
        className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
        title="o ERP não mandou data de entrega nesta OP. Alguém precisa buscar a data."
      >
        sem data
      </span>
    );
  }
  if (dias < 0) {
    return (
      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">
        venceu há {Math.abs(dias)} d
      </span>
    );
  }
  if (dias === 0) {
    return (
      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">
        vence hoje
      </span>
    );
  }
  const urgente = dias <= 2;
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs font-medium ${
        urgente
          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      em {dias} d
    </span>
  );
}

function FonteDoCliente({ l }: { l: LinhaRevisao }) {
  if (l.clienteDe === "programacao") return null;
  if (l.clienteDe === "nao-informado") {
    return (
      <span
        className="text-xs text-slate-400"
        title="o ERP não mandou o cliente nesta OP, e nenhum pedido em aberto casa com ela por item e quantidade."
      >
        não informado
      </span>
    );
  }
  return (
    <span
      className={`ml-1 rounded px-1 py-0.5 text-[10px] font-medium ${
        l.clienteAmbiguo
          ? "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"
          : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
      }`}
      title={
        l.clienteAmbiguo
          ? "mais de um cliente casa com esta OP com a mesma força. Este nome é UM DOS possíveis, não o dono."
          : `o ERP não trouxe o cliente. Este veio do pedido em aberto que casa com a OP por item e quantidade (vínculo ${l.vinculo}). Não é o ERP dizendo.`
      }
    >
      {l.clienteAmbiguo ? "palpite ambíguo" : `inferido (${l.vinculo})`}
    </span>
  );
}

export default function RevisaoFinal() {
  const acesso = useAcessoDaTela("pcp.revisaoFinal", ["admin"]);
  const pergunta = usePergunta();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [revisora, setRevisora] = useState<string | null>(null);

  const [opAberta, setOpAberta] = useState<string | null>(null);
  const [hoje] = useState(() => new Date());

  const [janela, setJanela] = useState<Janela>("todas");
  const [regua, setRegua] = useState<ReguaDaFila>("vence-antes");
  const [posicoes, setPosicoes] = useState<Map<string, number>>(new Map());
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [gravandoOrdem, setGravandoOrdem] = useState(false);
  const [avisoOrdem, setAvisoOrdem] = useState<string | null>(null);

  const [laudos, setLaudos] = useState<Record<string, LaudoDaOp>>({});

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    (async () => {
      const sb = criarClienteNavegador();
      const { data, error } = await sb.from("revisao_fila").select("op, posicao");
      if (error) {
        if (error.code === "42P01" || error.code === "PGRST205") setFaltaMigracao(true);
        return;
      }
      setPosicoes(new Map(((data ?? []) as { op: string; posicao: number }[]).map((x) => [x.op, x.posicao])));
    })();
  }, []);

  const carregar = useCallback(async (recalcular = false) => {
    setCarregando(true);
    setErro(null);
    const r = await buscarJson<Resposta>(
      `/api/pcp/revisao-final${recalcular ? "?recalcular=1" : ""}`
    );
    setCarregando(false);
    if (!r.ok) {
      setErro(r.mensagem);
      return;
    }
    if (!r.dados.ok) {
      setErro([r.dados.mensagem, r.dados.oQueFazer].filter(Boolean).join(" "));
      return;
    }
    setDados(r.dados);
  }, []);

  useEffect(() => {
    const ops = [...new Set((dados?.fila.linhas ?? []).map((l) => numeroDaOp(l.op)).filter(Boolean))];
    if (!ops.length) return;
    let vivo = true;
    (async () => {
      const r = await buscarJson<{ ok: boolean; laudos?: Record<string, LaudoDaOp> }>(
        `/api/qualidade/laudos-por-op?ops=${ops.join(",")}`
      );
      if (vivo && r.ok && r.dados.ok && r.dados.laudos) setLaudos(r.dados.laudos);
    })();
    return () => { vivo = false; };
  }, [dados]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const visiveis = useMemo(() => {
    if (!dados) return [];
    const filtradas = dados.fila.linhas
      .filter((l) => (revisora ? l.centro === revisora : true))
      .filter((l) => combina([l.op, l.cliente, l.item, l.base, l.entrega, ...l.pedidos], busca))
      .filter((l) => {
        if (janela === "todas") return true;
        const d = diasAte(l.entregaIso, hoje);

        if (d === null) return false;
        return janela === "hoje" ? d <= 0 : d <= 1;
      });

    return ordenarPorRegua(
      filtradas.map((l) => ({ l, op: l.op, dias: diasAte(l.entregaIso, hoje), tamanho: l.pecas })),
      posicoes,
      regua
    ).map((x) => x.l);
  }, [dados, busca, revisora, janela, hoje, posicoes, regua]);

  const todasOrdenadas = useMemo(() => {
    if (!dados) return [];
    return ordenarPorRegua(
      dados.fila.linhas.map((l) => ({
        l,
        op: l.op,
        dias: diasAte(l.entregaIso, hoje),
        tamanho: l.pecas,
      })),
      posicoes,
      regua
    ).map((x) => x.l);
  }, [dados, hoje, posicoes, regua]);

  async function mover(op: string, direcao: -1 | 1) {

    const nova = trocarNaFila(todasOrdenadas, visiveis, op, direcao);
    if (!nova) return;

    setGravandoOrdem(true);
    setAvisoOrdem(null);
    const sb = criarClienteNavegador();
    const { data: quem } = await sb.auth.getUser();
    const { error: erroLimpa } = await sb.from("revisao_fila").delete().gte("posicao", 0);
    const { error: erroGrava } = erroLimpa
      ? { error: erroLimpa }
      : await sb.from("revisao_fila").insert(
          nova.map((l, i) => ({
            op: l.op.replace(/\D/g, ""),
            posicao: i + 1,
            atualizado_por: quem?.user?.id ?? null,
          }))
        );
    setGravandoOrdem(false);
    if (erroGrava) {
      setAvisoOrdem(
        erroGrava.code === "42P01" || erroGrava.code === "PGRST205"
          ? "A ordem manual precisa da migração 101-revisao-fila.sql."
          : `Não gravei a ordem: ${erroGrava.message}`
      );
      return;
    }
    setPosicoes(new Map(nova.map((l, i) => [l.op.replace(/\D/g, ""), i + 1])));
  }

  async function limparOrdemManual() {

    const ok = await pergunta.confirmar({
      titulo: "Voltar para a ordem automática",
      texto: `Apagar a ordem manual desta fila (${posicoes.size} OPs)? Ela vale para todo mundo: quem estiver usando a fila passa a ver a ordem automática, e a manual não volta.`,
      sim: "Apagar a ordem manual",
      perigo: true,
    });
    if (!ok) return;
    setGravandoOrdem(true);
    const sb = criarClienteNavegador();
    const r = await sb.from("revisao_fila").delete().gte("posicao", 0).select("id");
    setGravandoOrdem(false);
    const problema = conferirEscrita(r, "voltar para a ordem automática");
    if (problema) {
      setAvisoOrdem(problema);
      return;
    }
    setPosicoes(new Map());
  }

  if (!acesso.carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta aba é nova e ainda está restrita. Fale com o administrador para liberar o acesso.
      </p>
    );
  }
  if (erro) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
        <p className="text-sm font-semibold text-red-800 dark:text-red-300">
          Não consegui montar a fila
        </p>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{erro}</p>
        <p className="mt-2 text-xs text-red-700/80 dark:text-red-300/70">
          Isto <strong>não</strong> significa que a fila está vazia. Fila vazia e fila que não
          carregou pedem reações opostas, então a tela não mostra uma no lugar da outra.
        </p>
      </div>
    );
  }
  if (carregando && !dados) {
    return <p className="py-10 text-center text-sm text-slate-400">Lendo a programação…</p>;
  }
  if (!dados) return null;

  if (dados.semProgramacao) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Não há programação importada, e a fila da revisão é um recorte dela. Importe o TXT do ERP
        em Importar programação.
      </p>
    );
  }

  const f = dados.fila;
  const fatia = dados.carteira.pecas ? Math.round((f.totalPecas / dados.carteira.pecas) * 100) : 0;
  const vencidas = f.linhas.filter((l) => {
    const d = diasAte(l.entregaIso, hoje);
    return d !== null && d < 0;
  }).length;
  const semData = f.linhas.filter((l) => l.entregaIso === null).length;

  return (
    <div className="space-y-5">
      {pergunta.janela}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">Esperando revisão</p>
          <p className="mt-0.5 text-2xl font-semibold text-amber-700 dark:text-amber-400">
            {fmt(f.totalPecas)} <span className="text-sm font-normal text-slate-400">pç</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {f.totalOps} OPs · {fatia}% da carteira
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">Já venceram</p>
          <p className="mt-0.5 text-2xl font-semibold text-rose-700 dark:text-rose-400">
            {vencidas}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            material pronto que já passou da data prometida
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">Sem data no ERP</p>
          <p className="mt-0.5 text-2xl font-semibold text-slate-700 dark:text-slate-200">
            {semData}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            alguém precisa buscar a data destas
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Por revisora
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            elas rodam <strong>em paralelo</strong>, e por isso não entram no prazo de entrega.
            Esta é a ordem de ataque de cada uma, não uma data.
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => setRevisora(null)}
            className={`rounded-md border px-3 py-1.5 text-xs ${
              revisora === null
                ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            todas <span className="text-slate-400">({f.totalOps})</span>
          </button>
          {f.porRevisora.map((r) => (
            <button
              key={r.centro}
              onClick={() => setRevisora(revisora === r.centro ? null : r.centro)}
              className={`rounded-md border px-3 py-1.5 text-left text-xs ${
                revisora === r.centro
                  ? "border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              }`}
              title={`centro ${r.centro}`}
            >
              {r.revisora} <span className="font-mono text-slate-400">{r.centro}</span>
              <span className="ml-1 text-slate-400">
                {fmt(r.pecas)} pç · {r.ops} OPs
              </span>
            </button>
          ))}
        </div>

        <p className="mt-2 text-xs text-slate-400">
          O código do centro aparece porque duas revisoras têm o mesmo nome no ERP.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por OP, cliente, item, pedido…"
          className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["hojeAmanha", "hoje e amanhã"],
              ["hoje", "hoje e atrasadas"],
              ["todas", "toda a fila"],
            ] as [Janela, string][]
          ).map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              onClick={() => setJanela(id)}
              className={`rounded-md border px-2.5 py-1 text-xs transition ${
                janela === id
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <div
          className="flex flex-wrap items-center gap-1"
          title="A ordem automática da fila. O ajuste manual, quando existe, vem sempre por cima."
        >
          <span className="text-xs text-slate-400">ordem:</span>
          {(
            [
              ["vence-antes", "vence antes primeiro"],
              ["recente-primeiro", "data mais recente primeiro"],
            ] as [ReguaDaFila, string][]
          ).map(([v, rotulo]) => (
            <button key={v} type="button" onClick={() => setRegua(v)} className={botaoMiudo(regua === v)}>
              {rotulo}
            </button>
          ))}
        </div>
        <button
          onClick={() => carregar(true)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          recarregar
        </button>
        {carregando && <span className="text-xs text-slate-400">lendo…</span>}
        <span className="ml-auto text-xs text-slate-400">
          {visiveis.length === f.linhas.length
            ? `${visiveis.length} linhas`
            : `${visiveis.length} de ${f.linhas.length}`}
          {" · "}
          {fmt(visiveis.reduce((s, l) => s + l.pecas, 0))} pç
        </span>
      </div>

      {dados.basePintadaFora && dados.basePintadaFora.ops > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {dados.basePintadaFora.ops === 1 ? "1 OP" : `${dados.basePintadaFora.ops} OPs`} de{" "}
          <strong>base pintada</strong> ({fmt(dados.basePintadaFora.pecas)} pç) fora da fila: é pré-acabamento, não
          entrega.{" "}
          {dados.basePintadaFora.comCodigo
            ? "Reconhecidas pelo código do item no ERP (começa com 5)."
            : "O ERP não respondeu agora, então foram reconhecidas pelo nome \"BASE PINTADA\"."}
        </p>
      )}

      {!dados.comDw && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          O ERP não respondeu agora. A fila está inteira (OP, peças, item, revisora e a
          data prometida na OP vêm da programação), mas a coluna <strong>cliente</strong> fica
          vazia onde o ERP não a preencheu, porque é o ERP que a completa.
        </p>
      )}

      {faltaMigracao && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          A ordem manual (as setas) precisa da migração{" "}
          <code className="font-mono">101-revisao-fila.sql</code>. Sem ela a fila segue a ordem
          automática.
        </p>
      )}
      {avisoOrdem && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          {avisoOrdem}
        </p>
      )}
      {posicoes.size > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 dark:border-teal-700/50 dark:bg-teal-500/10 dark:text-teal-200">
          <span>
            Esta fila tem <strong>ordem manual</strong> gravada ({posicoes.size} OPs), e ela vale
            para todo mundo, por cima da ordem automática.
          </span>
          {acesso.podeEditar && (
            <button
              type="button"
              onClick={limparOrdemManual}
              disabled={gravandoOrdem}
              className="ml-auto rounded-md border border-teal-400 px-2 py-0.5 text-xs text-teal-800 hover:bg-teal-100 disabled:opacity-40 dark:border-teal-600 dark:text-teal-200"
            >
              voltar para a ordem automática
            </button>
          )}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">
              {acesso.podeEditar && <th className="px-2 py-2" title="Subir ou descer na fila. A ordem vale para todo mundo."></th>}
              <th className="px-3 py-2">Entrega</th>
              <th className="px-3 py-2">Prazo</th>
              <th className="px-3 py-2">OP</th>
              <th className="px-3 py-2 text-right">Peças</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Pedido</th>
              <th className="px-3 py-2">Revisora</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l, indice) => {
              const dias = diasAte(l.entregaIso, hoje);
              const atrasada = dias !== null && dias < 0;
              return (
                <tr
                  key={`${l.op}|${l.centro}`}
                  className={`border-b border-slate-100 last:border-0 dark:border-slate-800/60 ${
                    atrasada ? "bg-rose-50/50 dark:bg-rose-500/5" : ""
                  }`}
                >
                  {acesso.podeEditar && (
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={gravandoOrdem || indice === 0}
                        onClick={() => mover(l.op, -1)}
                        title="Subir na fila (grava para todo mundo)"
                        className="rounded border border-slate-300 px-1.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={gravandoOrdem || indice === visiveis.length - 1}
                        onClick={() => mover(l.op, 1)}
                        title="Descer na fila (grava para todo mundo)"
                        className="ml-1 rounded border border-slate-300 px-1.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        ↓
                      </button>
                    </td>
                  )}
                  <td className="px-3 py-1.5 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                    {l.entrega && l.entrega !== "00/00" ? l.entrega : "—"}
                  </td>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <Prazo dias={dias} />
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap text-slate-700 dark:text-slate-200">
                    <NumeroDaOp op={l.op} abrir={setOpAberta}>{l.op}</NumeroDaOp>
                    <SeloDoLaudo laudo={laudos[numeroDaOp(l.op)]} />
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-slate-800 dark:text-slate-100">
                    {fmt(l.pecas)}
                  </td>
                  <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">
                    {l.item}
                    {l.base && (
                      <span className="ml-2 text-xs text-slate-400">{l.base}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-xs whitespace-nowrap">
                    {l.cliente ? (
                      <>
                        <span className="text-slate-700 dark:text-slate-200">{l.cliente}</span>
                        <FonteDoCliente l={l} />
                      </>
                    ) : (
                      <FonteDoCliente l={l} />
                    )}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">
                    {l.pedidos.length ? (
                      <span title={l.entregaDoPedido ? `entrega do pedido: ${l.entregaDoPedido}` : undefined}>
                        {l.pedidos.slice(0, 2).join(", ")}
                        {l.pedidos.length > 2 && ` +${l.pedidos.length - 2}`}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">
                    {l.revisora} <span className="font-mono text-slate-400">{l.centro}</span>
                  </td>
                </tr>
              );
            })}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={acesso.podeEditar ? 9 : 8} className="px-4 py-6 text-center text-sm text-slate-400">
                  {f.linhas.length === 0
                    ? "Nenhuma OP esperando só revisão agora."
                    : "Nenhuma OP com esse filtro."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-400 dark:border-slate-800">
        <p>
          Lido em {new Date(dados.lidoEm).toLocaleString("pt-BR")} (guardado por{" "}
          {dados.validadeMin} min). <EstadoDoErp corpo={dados} /> A fila vem da programação importada
          {dados.importadoEm ? ` em ${new Date(dados.importadoEm).toLocaleString("pt-BR")}` : ""},
          com a mesma regra da Carteira: entra a OP cujas máquinas restantes são{" "}
          <strong>todas</strong> de revisão, ou seja, o material já está feito.
        </p>
        <p>
          A ordem é pela data prometida na OP, do que vence antes para o que vence depois. Sem data
          vai para o fim, porque &ldquo;não sei quando vence&rdquo; não é &ldquo;vence
          hoje&rdquo;.
        </p>
        <p>
          O cliente vem do ERP quando ele o preenche ({f.comCliente > 0 ? "" : "hoje quase nunca"}
          ), e do pedido em aberto que casa com a OP quando não. As linhas marcadas
          &ldquo;inferido&rdquo; são palpite com fonte, e as marcadas &ldquo;palpite
          ambíguo&rdquo; têm mais de um cliente possível.
        </p>
      </div>
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}

function SeloDoLaudo({ laudo }: { laudo: LaudoDaOp | undefined }) {
  if (!laudo?.resultado) return null;
  const reprovado = laudoReprovado(laudo);
  const rotulo = laudo.numero ? `laudo ${laudo.numero}` : "laudo";
  if (reprovado) {
    return (
      <span
        className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"
        title={`O laboratório REPROVOU este material${laudo.data ? ` em ${laudo.data}` : ""}. Confirme com a Qualidade antes de revisar.`}
      >
        {rotulo}: reprovado
      </span>
    );
  }
  return (
    <span
      className="ml-2 font-sans text-[10px] text-emerald-700 dark:text-emerald-400"
      title={`${laudo.resultado}${laudo.data ? ` em ${laudo.data}` : ""}`}
    >
      {rotulo} ✓
    </span>
  );
}
