"use client";

import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useDadosDw, EntradaSaida, Liberacoes, OpsNovas } from "@/components/dw/ProducaoDw";
import OpsZumbis from "./OpsZumbis";
import { TarjaValidacao, EsperandoDw } from "./TelasDw";
import { Carregando, ThOrdenavel } from "@/components/ui/base";
import JanelaDaOp, { NumeroDaOp } from "@/components/comercial/JanelaDaOp";
import RevisaoFinal from "./RevisaoFinal";
import EntregasProximas from "./EntregasProximas";
import {
  calcularCarteiraDetalhada,
  comForaDaProgramacao,
  type OpForaDaProgramacaoNaCarteira,
  diasAteEntrega,
  ordenarCarteira,
  type ColunaCarteira,
  type SaldoDaOpNaCarteira,
  type DirecaoOrdem,
  type LinhaCarteira,
} from "@/lib/pcp/carteira";
import { baixarPlanilha } from "@/lib/pcp/exportarPlanilha";
import { hojeLocal } from "@/lib/projetos/fila";
import { chaveOp } from "@/lib/dw/producao";
import { DISTRIBUIDORA, useVinculos } from "@/lib/comercial/useVinculos";
import VinculoDaOp from "@/components/comercial/VinculoDaOp";

const fmt = (n: number) => n.toLocaleString("pt-BR");
const mil = (n: number) => `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;

type Filtro = "tudo" | "producao" | "revisao" | "atencao" | "semPedido" | "fora";

function combina(l: LinhaCarteira, busca: string): boolean {
  const q = busca.trim().toLowerCase();
  if (!q) return true;
  return [l.op, l.cliente, l.item, l.base, l.entrega, ...l.maquinas.map((m) => m.desc)]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function Cartao({
  titulo,
  pecas,
  ops,
  tom,
  nota,
}: {
  titulo: string;
  pecas: number;
  ops: number;
  tom: "neutro" | "teal" | "ambar" | "vermelho";
  nota?: string;
}) {
  const cor = {
    neutro: "text-slate-900 dark:text-slate-100",
    teal: "text-teal-700 dark:text-teal-400",
    ambar: "text-amber-700 dark:text-amber-400",
    vermelho: "text-rose-700 dark:text-rose-400",
  }[tom];
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <p className="text-xs uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className={`mt-0.5 text-2xl font-semibold ${cor}`}>
        {fmt(pecas)} <span className="text-sm font-normal text-slate-400">pç</span>
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {ops} OP{ops === 1 ? "" : "s"}
        {nota ? ` · ${nota}` : ""}
      </p>
    </div>
  );
}

type SubAba = "carteira" | "entregas" | "revisao" | "es" | "liberacoes";

export default function Carteira() {
  const acesso = useAcessoDaTela("pcp.carteira", ["admin"]);
  const [sub, setSub] = useState<SubAba>("carteira");
  const [jaAbriuDw, setJaAbriuDw] = useState(false);
  const [jaAbriuRevisao, setJaAbriuRevisao] = useState(false);
  const [jaAbriuEntregas, setJaAbriuEntregas] = useState(false);

  const [jaAbriuZumbis] = useState(true);

  function trocar(destino: SubAba) {
    if (destino === "es" || destino === "liberacoes") setJaAbriuDw(true);
    if (destino === "revisao") setJaAbriuRevisao(true);
    if (destino === "entregas") setJaAbriuEntregas(true);
    setSub(destino);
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

  const ABAS: [SubAba, string][] = [
    ["carteira", "Carteira"],

    ["entregas", "Entregas: hoje + 2 dias"],
    ["es", "Entrada vs saída"],
    ["liberacoes", "Novas liberações"],
  ];

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {ABAS.map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            onClick={() => trocar(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
              sub === id
                ? "border-teal-500 text-teal-700 dark:text-teal-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      <div hidden={sub !== "carteira"} className="space-y-5">

        <AbaCarteira mostrarZumbis={jaAbriuZumbis} />
      </div>

      {jaAbriuEntregas && (
        <div hidden={sub !== "entregas"}>
          <EntregasProximas />
        </div>
      )}
      {jaAbriuRevisao && (
        <div hidden={sub !== "revisao"}>
          <RevisaoFinal />
        </div>
      )}
      {jaAbriuDw && <DadosDoDw sub={sub} />}
    </div>
  );
}

function AbaCarteira({ mostrarZumbis }: { mostrarZumbis: boolean }) {
  const { dados } = useDadosDw();

  const saldos = useMemo(() => (dados?.ok ? (dados.saldos ?? []) : []), [dados]);
  const fora = useMemo(() => (dados?.ok ? (dados.foraDaProgramacao ?? []) : []), [dados]);
  return (
    <>
      <CarteiraDaProgramacao saldos={saldos} fora={fora} />

      {mostrarZumbis && dados?.ok && dados.carteira?.zumbisLista && (
        <OpsZumbis zumbis={dados.carteira.zumbisLista} />
      )}
    </>
  );
}

function DadosDoDw({ sub }: { sub: SubAba }) {
  const { dados } = useDadosDw();
  return (
    <>
      <div hidden={sub !== "es"} className="space-y-5">
        <TarjaValidacao
          geradoEm={dados?.ok ? dados.geradoEm : undefined}
          texto="Pedidos que entram contra a produção que sai, dia a dia. A tendência da carteira no médio e no longo prazo mostra com antecedência quando vai faltar capacidade (e cabe hora extra) ou quando sobra (e dá para planejar uma parada de máquina)."
        />
        <EsperandoDw dados={dados} />
        {dados?.ok && sub === "es" && <EntradaSaida d={dados} />}
      </div>
      <div hidden={sub !== "liberacoes"} className="space-y-4">
        <TarjaValidacao
          geradoEm={dados?.ok ? dados.geradoEm : undefined}
          texto="O que o comercial liberou no ERP chega aqui sozinho: o PCP vê na hora o pedido do cliente, o item e a quantidade, e as OPs que nasceram desde então, sem esperar e-mail nem planilha."
        />
        <EsperandoDw dados={dados} />
        {dados?.ok && sub === "liberacoes" && (
          <>
            <Liberacoes d={dados} />
            <OpsNovas d={dados} />
          </>
        )}
      </div>
    </>
  );
}

function CarteiraDaProgramacao({ saldos, fora }: { saldos: SaldoDaOpNaCarteira[]; fora: OpForaDaProgramacaoNaCarteira[] }) {
  const acesso = useAcessoDaTela("pcp.carteira", ["admin"]);
  const { maquinas, importadoEm, carregado, erro } = useProgramacaoAtiva();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("tudo");

  const [opAberta, setOpAberta] = useState<string | null>(null);

  const [ordem, setOrdem] = useState<{ col: ColunaCarteira; dir: DirecaoOrdem }>({
    col: "qtd",
    dir: "desc",
  });
  const [hoje] = useState(() => hojeLocal());
  const [exportando, setExportando] = useState(false);

  const vinc = useVinculos();
  const vinculosDa = (op: string) => vinc.vinculos?.porOp.get(chaveOp(op)) ?? [];
  const { automaticosDaOp } = vinc;

  const clienteDaOpPeloPedido = vinc.clienteDaOp;
  const c = useMemo(
    () =>
      maquinas.length
        ? calcularCarteiraDetalhada(comForaDaProgramacao(maquinas, fora), new Date(), saldos, () => null, clienteDaOpPeloPedido)
        : null,
    [maquinas, saldos, fora, clienteDaOpPeloPedido]
  );

  const semSaldoAinda = saldos.length === 0;

  const visiveis = useMemo(() => {
    if (!c) return [];
    const porFiltro = c.linhas.filter((l) =>
      filtro === "tudo"
        ? true
        : filtro === "revisao"
          ? l.soRevisao
          : filtro === "producao"
            ? !l.soRevisao && !l.foraDaProgramacao
            : filtro === "fora"
              ? Boolean(l.foraDaProgramacao)
              : filtro === "semPedido"
              ? (vinc.vinculos?.porOp.get(chaveOp(l.op)) ?? []).length === 0 && automaticosDaOp(l.op).length === 0
              : l.atencao
    );
    return ordenarCarteira(
      porFiltro.filter((l) => combina(l, busca)),
      ordem.col,
      ordem.dir,
      hoje
    );
  }, [c, busca, filtro, ordem, hoje, vinc.vinculos, automaticosDaOp]);

  function ordenarPor(col: ColunaCarteira) {
    setOrdem((atual) =>
      atual.col === col
        ? { col, dir: atual.dir === "asc" ? "desc" : "asc" }
        : { col, dir: col === "qtd" ? "desc" : "asc" }
    );
  }

  function dataDaEntrega(entrega: string): Date | null {
    const dias = diasAteEntrega(entrega, hoje);
    if (dias === null) return null;
    const d = new Date(`${hoje}T12:00:00`);
    d.setDate(d.getDate() + dias);
    return d;
  }

  async function exportar() {
    setExportando(true);
    try {
      await baixarPlanilha(
        `carteira-de-producao-${hoje}`,

        ["Entrega", "OP", "Qt Ordem", "Qt Saldo", "Entrou no estoque", "Estado no ERP", "Cliente", "Pedido", "Item", "Base", "Onde ainda passa", "Situação"],
        visiveis.map((l) => [
          dataDaEntrega(l.entrega),
          l.op,
          Math.round(l.qtd),

          l.saldo === null ? "" : Math.round(l.saldo),
          l.entrouNoEstoque === null ? "" : Math.round(l.entrouNoEstoque),
          l.estadoErp ?? "",
          l.cliente,

          (vinculosDa(l.op).length
            ? vinculosDa(l.op).map((v) => `${v.pedido}/${v.sequencia} ${Math.round(v.pecas)} pç`)
            : automaticosDaOp(l.op).map((a) => `${a.pedido}/${a.sequencia} ${Math.round(a.pecas)} pç (auto)`)
          ).join("; "),
          l.item,
          l.base,
          l.foraDaProgramacao
            ? "fora da programação"
            : l.soRevisao
            ? "só revisão"
            : l.maquinas
                .filter((m) => !m.desc.match(/REVIS/i))
                .map((m) => m.desc)
                .join(" · "),
          l.foraDaProgramacao ? "fora da programação" : l.atencao ? "vencida ou sem data" : l.soRevisao ? "só falta revisar" : "em produção",
        ])
      );
    } finally {
      setExportando(false);
    }
  }

  const th = (col: ColunaCarteira, rotulo: string, direita = false) => (
    <ThOrdenavel
      coluna={col}
      ordem={{ coluna: ordem.col, direcao: ordem.dir }}
      ordenar={(c) => ordenarPor(c as ColunaCarteira)}
      ordemNatural="maior quantidade primeiro"
      alinhamento={direita ? "direita" : "esquerda"}
      className="px-3 py-2"
    >
      {rotulo}
    </ThOrdenavel>
  );

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta aba é nova e ainda está restrita. Fale com o administrador para liberar o
        acesso.
      </p>
    );
  }

  if (erro) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
        <p className="text-sm font-semibold text-red-800 dark:text-red-300">
          Não foi possível ler a programação
        </p>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{erro}</p>
        <p className="mt-2 text-xs text-red-700/80 dark:text-red-300/70">
          Isto <strong>não</strong> significa que a programação foi perdida. Não
          reimporte o TXT antes de resolver o erro: a importação apaga a
          programação atual antes de gravar a nova.
        </p>
      </div>
    );
  }

  if (!c || c.linhas.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-400">
        Nenhuma programação importada ainda.
      </p>
    );
  }

  const FILTROS: [Filtro, string, number][] = [
    ["tudo", "tudo", c.total.ops],
    ["producao", "em produção", c.emProducao.ops],
    ["revisao", "só falta revisar", c.soRevisao.ops],
    ["fora", "fora da programação", c.foraDaProgramacao.ops],
    ["atencao", "vencida ou sem data", c.atencao.ops],

    ["semPedido", "sem pedido", c.linhas.filter((l) => vinculosDa(l.op).length === 0 && vinc.automaticosDaOp(l.op).length === 0).length],
  ];

  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-400">
        Lido da programação importada
        {importadoEm ? ` em ${importadoEm}` : ""}. Cada OP conta{" "}
        <strong>uma vez</strong>, mesmo passando por cinco máquinas.

        {c.basePintadaFora.ops > 0 && (
          <>
            {" "}Fora da carteira: {c.basePintadaFora.ops === 1 ? "1 OP" : `${c.basePintadaFora.ops} OPs`} de{" "}
            <strong>base pintada</strong> ({c.basePintadaFora.pecas.toLocaleString("pt-BR")} pç), que é pré-acabamento e não entrega.
          </>
        )}
      </p>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">

        <Cartao
          titulo="Carteira (saldo)"
          pecas={c.saldoTotal}
          ops={c.total.ops}
          tom="neutro"
          nota={`ordem ${fmt(c.total.pecas)} pç`}
        />
        <Cartao
          titulo="Em produção"
          pecas={c.emProducao.pecas}
          ops={c.emProducao.ops}
          tom="teal"
          nota="ainda passa por máquina"
        />
        <Cartao
          titulo="Só falta revisar"
          pecas={c.soRevisao.pecas}
          ops={c.soRevisao.ops}
          tom="ambar"
          nota="material feito"
        />

        <Cartao
          titulo="Fora da programação"
          pecas={c.foraDaProgramacao.pecas}
          ops={c.foraDaProgramacao.ops}
          tom="vermelho"
          nota="aberta no ERP, sem fila"
        />
        <Cartao
          titulo="Vencida ou sem data"
          pecas={c.atencao.pecas}
          ops={c.atencao.ops}
          tom="vermelho"
          nota="precisa de gente"
        />
      </div>

      {c.revisoras.length > 0 && (
      <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Revisão final
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            são {c.revisoras.length} máquina{c.revisoras.length === 1 ? "" : "s"}, em
            paralelo, e por isso <strong>não entram no prazo de entrega</strong>
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
          {c.revisoras.map((r) => (
            <div key={r.rotulo}>
              <p className="text-xs text-slate-500 dark:text-slate-400">{r.rotulo}</p>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {fmt(r.pecas)} pç <span className="text-slate-400">· {r.ops} OPs</span>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 max-w-3xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <strong>{mil(c.soRevisao.pecas)} peças</strong> em {c.soRevisao.ops} OPs
          estão prontos e só esperam revisão. O resto do que passa pelas revisoras
          ainda tem trabalho de máquina antes.
        </p>
      </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por OP, cliente, item, base…"
          className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />

        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {FILTROS.map(([id, rotulo, quantas]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition ${
                filtro === id
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {rotulo} <span className="text-slate-400">({quantas})</span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-400">
          {visiveis.length === c.linhas.length
            ? `${visiveis.length} OPs`
            : `${visiveis.length} de ${c.linhas.length} OPs`}
          {" · "}
          {fmt(Math.round(visiveis.reduce((s, l) => s + l.qtd, 0)))} pç

          {!semSaldoAinda && (
            <>
              {" · falta "}
              {fmt(
                Math.round(
                  visiveis.reduce((s, l) => s + Math.max(0, l.saldo ?? l.qtd), 0)
                )
              )}{" "}
              pç
            </>
          )}
        </span>

        <button
          type="button"
          onClick={exportar}
          disabled={exportando || visiveis.length === 0}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {exportando ? "gerando…" : "Exportar para Excel"}
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400 dark:border-slate-800">

              {th("entrega", "Entrega")}
              {th("op", "OP")}
              {th("cliente", "Cliente")}
              <th className="px-3 py-2" title="O pedido do cliente que esta OP atende, com as peças. Vinculado aqui, pelo PCP; a Expedição e o Rastrear leem.">
                Pedido
              </th>
              {th("item", "Item")}
              {th("qtd", "Qtd ordem", true)}

              {th("saldo", "Saldo", true)}
              {th("base", "Base")}
              <th className="px-3 py-2">Onde ainda passa</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l) => (
              <tr
                key={l.op}
                className="border-b border-slate-100 last:border-0 dark:border-slate-800/60"
              >
                <td className="px-3 py-1.5 whitespace-nowrap text-xs">
                  <span
                    className={
                      l.atencao
                        ? "font-medium text-rose-600 dark:text-rose-400"
                        : "text-slate-600 dark:text-slate-300"
                    }
                    title={l.atencao ? "a promessa já venceu, ou o ERP não mandou data" : undefined}
                  >
                    {l.entrega || "sem data"}
                  </span>
                </td>
                <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap text-slate-700 dark:text-slate-200">
                  <NumeroDaOp op={l.op} abrir={setOpAberta}>{l.op}</NumeroDaOp>
                </td>
                <td className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {l.cliente ? (
                    <span
                      title={
                        l.cliente === DISTRIBUIDORA
                          ? "O maior pedido que esta OP atende é da distribuidora (implantado fora das analistas da venda direta): o material vai para o estoque dela, e ela decide qual cliente leva."
                          : l.clienteDoPedido
                            ? "O cliente do maior pedido que esta OP atende."
                            : "O cliente que a programação do ERP traz."
                      }
                    >
                      {l.cliente}
                    </span>
                  ) : (
                    <span className="text-slate-400">não informado</span>
                  )}
                </td>
                <td className="px-3 py-1.5 align-top">
                  {vinc.semTabela ? (
                    <span className="text-xs text-slate-400" title={vinc.erro ?? undefined}>migração 184</span>
                  ) : (
                    <VinculoDaOp
                      op={l.op}
                      saldoDaOp={vinc.saldoDaOp.get(chaveOp(l.op)) ?? (l.saldo !== null && l.saldo > 0 ? l.saldo : null)}
                      vinculos={vinculosDa(l.op)}
                      automaticos={vinc.automaticosDaOp(l.op)}
                      candidatos={vinc.candidatosDaOp(l.op)}
                      podeEditar={acesso.podeEditar}
                      gravando={vinc.gravando}
                      vincular={vinc.vincular}
                      desfazer={vinc.desfazer}
                    />
                  )}
                </td>
                <td className="px-3 py-1.5 text-slate-800 dark:text-slate-100">{l.item}</td>
                <td
                  className="px-3 py-1.5 text-right tabular-nums text-slate-800 dark:text-slate-100"
                  title={
                    l.qtdOrigem === "ordem"
                      ? "A quantidade da ordem, no ERP."
                      : "A quantidade que veio no TXT: o ERP ainda não respondeu sobre esta OP."
                  }
                >
                  {fmt(Math.round(l.qtd))}
                </td>

                <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
                  {l.saldo === null ? (
                    <span className="text-slate-300 dark:text-slate-600" title="o ERP ainda não respondeu sobre esta OP">
                      …
                    </span>
                  ) : l.saldo <= 0 ? (
                    <span
                      className="text-xs text-emerald-700 dark:text-emerald-400"
                      title={`${l.estadoErp ?? "sem estado"} no ERP: nada a produzir`}
                    >
                      0
                      {l.estadoErp && (
                        <span className="ml-1 text-slate-400">{l.estadoErp.toLowerCase()}</span>
                      )}
                    </span>
                  ) : (
                    <span
                      className={
                        l.saldo < l.qtd
                          ? "text-slate-800 dark:text-slate-100"
                          : "text-slate-500 dark:text-slate-400"
                      }
                      title={
                        (l.saldoRegua === "revisar"
                          ? `falta revisar ${fmt(Math.round(l.saldo))} pç: já revisou ${fmt(Math.round(l.qtd - l.saldo))} dos ${fmt(Math.round(l.qtd))} pç da ordem`
                          : `o item não tem roteiro cadastrado, então este é o saldo do ERP (falta entrar no estoque): ${fmt(Math.round(l.saldo))} pç`) +
                        (l.entrouNoEstoque !== null ? ` · entrou no estoque ${fmt(Math.round(l.entrouNoEstoque))} pç` : "")
                      }
                    >
                      {fmt(Math.round(l.saldo))}
                      {l.saldoRegua === "estoque" && (
                        <span className="ml-1 text-xs text-amber-600 dark:text-amber-400" title="sem roteiro cadastrado: saldo do ERP, não o que falta revisar">*</span>
                      )}
                    </span>
                  )}
                </td>
                <td className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {l.base}
                </td>
                <td className="px-3 py-1.5 text-xs">
                  {l.foraDaProgramacao ? (
                    <span
                      className="rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-300"
                      title="Aberta no ERP, sem nada produzido, e em nenhuma fila da programação importada. Entra na carteira porque o ERP a conta (o DVSF051 traz)."
                    >
                      fora da programação
                    </span>
                  ) : l.soRevisao ? (
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                      só revisão
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {l.maquinas
                        .filter((m) => !m.desc.match(/REVIS/i))
                        .map((m) => m.desc)
                        .join(" · ")}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-sm text-slate-400">
                  Nenhuma OP com esse filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Por mês de entrega
          </h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {c.porMes.map((f) => (
                <tr key={f.rotulo}>
                  <td className="py-1 text-slate-600 dark:text-slate-300">{f.rotulo}</td>
                  <td className="py-1 text-right tabular-nums text-slate-800 dark:text-slate-100">
                    {fmt(f.pecas)} pç
                  </td>
                  <td className="py-1 pl-3 text-right text-xs text-slate-400">{f.ops} OPs</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Maiores clientes
          </h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {c.porCliente.map((f) => (
                <tr key={f.rotulo}>
                  <td className="py-1 text-slate-600 dark:text-slate-300">{f.rotulo}</td>
                  <td className="py-1 text-right tabular-nums text-slate-800 dark:text-slate-100">
                    {fmt(f.pecas)} pç
                  </td>
                  <td className="py-1 pl-3 text-right text-xs text-slate-400">{f.ops} OPs</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {opAberta && <JanelaDaOp key={opAberta} op={opAberta} aoFechar={() => setOpAberta(null)} />}
    </div>
  );
}
