"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { decimal, porcento } from "@/lib/formato";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import type { EstadoDoCache } from "@/lib/cache/estado";
import { useEffect, useMemo, useState } from "react";
import { useAcessoDaTela, type AcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import {
  pontualidadeEmTexto,
  BASE_MINIMA_PARA_PERCENTUAL,
  type ClienteResumo,
  type EntregaCumprida,
  type ItemPendente,
  type Pontualidade,
} from "@/lib/dw/clientes";
import Ordenavel from "@/components/ui/Ordenavel";
import Janela from "@/components/ui/Janela";

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

const dataBr = (iso: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "sem data";
};

const horaBr = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

type Atrasada = EntregaCumprida & { atrasoDias: number | null };

type Resposta = {

  ok?: boolean;
  clientes: ClienteResumo[];
  pendentes: ItemPendente[];
  atrasadas: Atrasada[];
  geral: Pontualidade;
  janelaMeses: number;

  hoje: string;

  lidoEm: string;

  cache?: EstadoDoCache;
  ms: number;
  erro?: string;
  mensagem?: string;
};

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function corDoPercentual(p: Pontualidade): string {
  if (p.base === 0) return "text-slate-400";
  if (p.base < BASE_MINIMA_PARA_PERCENTUAL) return "text-slate-600 dark:text-slate-300";
  const v = p.percentual ?? 0;
  if (v >= 95) return "text-emerald-700 dark:text-emerald-400";
  if (v >= 85) return "text-amber-700 dark:text-amber-400";
  return "text-rose-700 dark:text-rose-400";
}

export default function VisaoPorCliente({ acessoDeFora, foco }: { acessoDeFora?: AcessoDaTela; foco?: string | null } = {}) {
  const proprio = useAcessoDaTela("comercial.clientes", ["admin"]);
  const acesso = acessoDeFora ?? proprio;
  const [dados, setDados] = useState<Resposta | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [soComPendente, setSoComPendente] = useState(false);

  async function carregar() {
    setFalha(null);
    try {
      const r = await fetch("/api/comercial/clientes");
      const corpo = (await r.json()) as Resposta;

      if (!r.ok || corpo.ok === false) {
        setFalha(corpo.erro ?? corpo.mensagem ?? `A rota respondeu ${r.status}.`);
        return;
      }
      setDados(corpo);
    } catch (e) {
      setFalha(`Não consegui falar com a rota: ${(e as Error).message}`);
    }
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar();
  }, []);

  /* eslint-enable react-hooks/set-state-in-effect */
  const visiveis = useMemo(() => {
    const q = semAcento(busca.trim());
    return (dados?.clientes ?? [])
      .filter((c) => (soComPendente ? c.itensPendentes > 0 : true))
      .filter((c) => (q ? semAcento(c.cliente).includes(q) : true))

      .filter((c) => (foco ? semAcento(c.cliente) === semAcento(foco) : true));
  }, [dados, busca, soComPendente, foco]);

  const doCliente = useMemo(() => {
    if (!aberto || !dados) return null;
    return {
      pendentes: dados.pendentes
        .filter((p) => p.cliente.trim().toUpperCase() === aberto)
        .sort((a, b) => (a.entrega ?? "9999").localeCompare(b.entrega ?? "9999")),
      atrasadas: dados.atrasadas.filter((a) => a.cliente.trim().toUpperCase() === aberto),
    };
  }, [aberto, dados]);

  if (!acesso.carregado) {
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
  if (falha) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
        <p className="text-sm font-semibold text-red-800 dark:text-red-300">
          Não foi possível ler o histórico
        </p>
        <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{falha}</p>

        <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">
          Fora da rede da empresa esta tela mostra o último retrato que o coletor trouxe. Não há
          nenhum guardado ainda: o coletor traz na próxima passada.
        </p>
        <button
          onClick={carregar}
          className="mt-3 rounded-md border border-red-300 px-3 py-1 text-xs text-red-700 dark:border-red-700 dark:text-red-300"
        >
          tentar de novo
        </button>
      </div>
    );
  }
  if (!dados) {
    return (
      <p className="py-10 text-center text-sm text-slate-400">
        Lendo o ERP: são 12 meses de itens de pedido cruzados com 1,5 milhão de
        itens de nota fiscal, e leva alguns segundos.
      </p>
    );
  }

  const g = dados.geral;
  const totalPendentes = dados.clientes.reduce((s, c) => s + c.itensPendentes, 0);
  const pecasPendentes = dados.clientes.reduce((s, c) => s + c.pecasPendentes, 0);
  const vencidos = dados.clientes.reduce((s, c) => s + c.pendentesVencidos, 0);

  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-400">
        Lido direto do banco do ERP
        {dados.lidoEm ? ` em ${horaBr(dados.lidoEm)}` : ""}, janela de{" "}
        {dados.janelaMeses} meses. O <strong>cumprido</strong> é a primeira nota
        fiscal não cancelada do item de pedido; o <strong>prometido</strong> é a
        data de entrega do item.
        A leitura se renova quando a plataforma alcança o ERP, de dentro da
        rede da empresa. <EstadoDoErp corpo={dados} />
      </p>

      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-500/10">
        <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
          O que este indicador mede, e o que ele não mede
        </p>
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-300/90">
          A data prometida é a que está valendo no ERP,{" "}
          <strong>renegociação incluída</strong>. Quando o PCP empurra a entrega
          e o cliente aceita, a entrega passa a ser julgada contra a data nova.
          Ou seja: este número responde <em>a fábrica cumpriu o combinado que
          estava valendo</em>, e não responde <em>quantas vezes a fábrica pediu
          para adiar</em>.
        </p>
        <p className="mt-1 text-sm text-amber-800 dark:text-amber-300/90">

          Inclui <strong>700 e 711</strong>: o 711 é pronto de estoque e não vira
          ordem de produção, mas é material a receber igual — e para o
          distribuidor é o principal deles. É o mesmo universo da Entrada de
          pedidos.
        </p>
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400/80">

          A data original da promessa ainda não está confirmada no ERP. A candidata é a
          Data Entrada Origem do item: a sub-aba Qualidade do dado mostra se ela se comporta
          como uma data original, e a régua do cumprimento, acima, pode julgar contra ela.
          O vencido que ainda não saiu conta como atrasado, e o atraso também sai em dias
          úteis, com o calendário de feriados.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">saiu no prazo</p>
          <p className={`mt-0.5 text-2xl font-semibold ${corDoPercentual(g)}`}>
            {g.percentual === null ? "sem base" : porcento(g.percentual)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {fmt(g.noPrazo)} de {fmt(g.base)} entregas em {dados.janelaMeses} meses
            {typeof g.percentualTerminou === "number" ? `; terminaram de sair no prazo: ${porcento(g.percentualTerminou)}` : ""}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">atrasaram</p>
          <p className="mt-0.5 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {fmt(g.atrasadas)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            quando atrasa, atrasa{" "}
            {g.atrasoMedioDias === null ? "sem dado" : `${decimal(g.atrasoMedioDias)} dias`} em
            média{typeof g.atrasoMedioUteis === "number" ? ` (${decimal(g.atrasoMedioUteis)} dias úteis)` : ""}; pior caso {g.atrasoMaximoDias ?? "sem dado"} dias
            {typeof g.emAbertoVencidas === "number" ? `; ${fmt(g.emAbertoVencidas)} ainda em aberto, vencidas, contadas como atrasadas` : ""}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">pendente hoje</p>
          <p className="mt-0.5 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {fmt(totalPendentes)}
            <span className="ml-2 text-sm font-normal text-slate-400">{fmt(pecasPendentes)} pç</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            itens de pedido abertos ou parciais, com saldo
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs uppercase tracking-wide text-slate-400">já venceram</p>
          <p
            className={`mt-0.5 text-2xl font-semibold ${
              vencidos > 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-900 dark:text-slate-100"
            }`}
          >
            {fmt(vencidos)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            pendentes com a data prometida já passada
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Ficaram fora da conta: <strong>{fmt(g.semNota)}</strong>{" "}
        {g.semNota === 1 ? "entrega que não achou" : "entregas que não acharam"} nota fiscal
        {g.semPrometido > 0 ? ` e ${fmt(g.semPrometido)} sem data prometida` : ""}. Não dá para
        dizer se saíram no prazo, então elas não entram nem como acerto nem como
        atraso.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar por cliente…"
          className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          onClick={() => setSoComPendente((s) => !s)}
          className={`rounded-md border px-3 py-1.5 text-sm transition ${
            soComPendente
              ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
              : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
          }`}
        >
          só quem tem pendente
        </button>
        <span className="ml-auto text-xs text-slate-400">
          {visiveis.length} de {dados.clientes.length} clientes
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <Ordenavel linhas={visiveis} ordemNatural="do maior volume" valorDe={(c, k) => (k === "noPrazo" ? c.pontualidade.percentual : k === "atraso" ? c.pontualidade.atrasoMedioDias : (c as unknown as Record<string, unknown>)[k])}>
          {(o) => (
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-4 py-2 font-medium">cliente</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pecasEntregues")} alinhamento="direita" className="px-4 py-2 font-medium">entregue (pç)</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("entregas")} alinhamento="direita" className="px-4 py-2 font-medium">entregas</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("noPrazo")} alinhamento="direita" className="px-4 py-2 font-medium">no prazo</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("atraso")} alinhamento="direita" className="px-4 py-2 font-medium">atraso médio</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("itensPendentes")} alinhamento="direita" className="px-4 py-2 font-medium">pendente</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("pendentesVencidos")} alinhamento="direita" className="px-4 py-2 font-medium">vencidos</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("proximaEntrega")} className="px-4 py-2 font-medium">próxima entrega</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((c) => {
                  const texto = pontualidadeEmTexto(c.pontualidade);
                  const estaAberto = aberto === c.cliente;
                  return (
                    <tr
                      key={c.cliente}
                      onClick={() => setAberto(estaAberto ? null : c.cliente)}
                      className={`cursor-pointer border-b border-slate-100 last:border-0 dark:border-slate-800/60 ${
                        estaAberto
                          ? "bg-teal-50 dark:bg-teal-500/10"
                          : "hover:bg-slate-50 dark:hover:bg-slate-900"
                      }`}
                    >
                      <td className="px-4 py-2 font-medium text-slate-900 dark:text-slate-100">
                        {c.cliente}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {fmt(c.pecasEntregues)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                        {c.entregas}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-semibold tabular-nums ${corDoPercentual(c.pontualidade)}`}
                        title={
                          c.pontualidade.base < BASE_MINIMA_PARA_PERCENTUAL && c.pontualidade.base > 0
                            ? `base curta: ${c.pontualidade.base} entregas. Percentual com essa base engana quando comparado ao de quem tem centenas.`
                            : undefined
                        }
                      >
                        {texto ?? "sem base"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-600 dark:text-slate-400">
                        {c.pontualidade.atrasoMedioDias === null
                          ? "nunca atrasou"
                          : typeof c.pontualidade.atrasoMedioUteis === "number"
                            ? `${decimal(c.pontualidade.atrasoMedioDias)} d (${decimal(c.pontualidade.atrasoMedioUteis)} du)`
                            : `${decimal(c.pontualidade.atrasoMedioDias)} d`}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {c.itensPendentes === 0 ? (
                          <span className="text-slate-300 dark:text-slate-600">nada</span>
                        ) : (
                          <>
                            {c.itensPendentes}
                            <span className="ml-1 text-xs text-slate-400">
                              {fmt(c.pecasPendentes)} pç
                            </span>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {c.pendentesVencidos > 0 ? (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">
                            {c.pendentesVencidos}
                          </span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">0</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-400">
                        {c.proximaEntrega ? dataBr(c.proximaEntrega) : "sem pendente"}
                      </td>
                    </tr>
                  );
                })}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-400">
                      Nenhum cliente com esse trecho no nome.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Ordenavel>
      </div>

      {aberto && doCliente && (
        <Janela titulo={aberto} aoFechar={() => setAberto(null)}>
          <div className="space-y-4">

            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Pendente ({doCliente.pendentes.length})
              </h3>
              {doCliente.pendentes.length === 0 ? (
                <p className="mt-1 text-sm text-slate-400">
                  Nada em aberto. Este cliente não tem item de pedido esperando.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <Ordenavel linhas={doCliente.pendentes} ordemNatural="da entrega">
                    {(o) => (
                      <table className="w-full min-w-[720px] text-sm">
                        <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                          <tr>
                            <ThOrdenavel {...o.cabecalho("pedido")} className="py-1 pr-3 font-medium">pedido</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("item", true)} className="py-1 pr-3 font-medium">item</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-1 pr-3 font-medium">material</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("saldo")} alinhamento="direita" className="py-1 pr-3 font-medium">saldo (pç)</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("entrega")} className="py-1 pr-3 font-medium">entrega</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("situacao", true)} className="py-1 font-medium">situação</ThOrdenavel>
                          </tr>
                        </thead>
                        <tbody>
                          {o.linhas.map((p) => {
                            const venceu = !!p.entrega && p.entrega < dados.hoje;
                            return (
                              <tr
                                key={`${p.pedido}|${p.sequencia}|${p.item}`}
                                className="border-t border-slate-100 dark:border-slate-800/60"
                              >
                                <td className="py-1.5 pr-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                                  {p.pedido}
                                  <span className="text-slate-400">/{p.sequencia}</span>
                                </td>
                                <td className="py-1.5 pr-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                                  {p.item}
                                </td>
                                <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-300">
                                  {p.descricao ?? "sem descrição no cadastro"}
                                </td>
                                <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                  {fmt(p.saldo)}
                                </td>
                                <td
                                  className={`py-1.5 pr-3 tabular-nums ${
                                    venceu
                                      ? "font-semibold text-rose-700 dark:text-rose-400"
                                      : "text-slate-600 dark:text-slate-400"
                                  }`}
                                >
                                  {dataBr(p.entrega)}
                                  {venceu ? " (venceu)" : ""}
                                </td>
                                <td className="py-1.5 text-xs text-slate-500 dark:text-slate-400">
                                  {p.situacao.toLowerCase()}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </Ordenavel>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Entregas que atrasaram ({doCliente.atrasadas.length})
              </h3>

              <p className="mt-0.5 text-xs text-slate-400">
                Só as atrasadas aparecem aqui. As que saíram no prazo entram no
                percentual lá em cima, e seriam {fmt(
                  (dados.clientes.find((c) => c.cliente === aberto)?.pontualidade.noPrazo ?? 0)
                )}{" "}
                linhas de nada acontecendo.
              </p>
              {doCliente.atrasadas.length === 0 ? (
                <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">
                  Nenhuma entrega atrasada nos últimos {dados.janelaMeses} meses.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <Ordenavel linhas={doCliente.atrasadas} ordemNatural="do maior atraso" valorDe={(a, c) => (c === "material" ? a.descricao ?? a.item : (a as unknown as Record<string, unknown>)[c])}>
                    {(o) => (
                      <table className="w-full min-w-[720px] text-sm">
                        <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                          <tr>
                            <ThOrdenavel {...o.cabecalho("pedido")} className="py-1 pr-3 font-medium">pedido</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("material", true)} className="py-1 pr-3 font-medium">material</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("pecas")} alinhamento="direita" className="py-1 pr-3 font-medium">peças</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("prometido")} className="py-1 pr-3 font-medium">prometido</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("cumprido")} className="py-1 pr-3 font-medium">nota fiscal</ThOrdenavel>
                            <ThOrdenavel {...o.cabecalho("atrasoDias")} alinhamento="direita" className="py-1 font-medium">atraso</ThOrdenavel>
                          </tr>
                        </thead>
                        <tbody>
                          {o.linhas.map((a) => (
                            <tr
                              key={`${a.pedido}|${a.sequencia}|${a.item}`}
                              className="border-t border-slate-100 dark:border-slate-800/60"
                            >
                              <td className="py-1.5 pr-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                                {a.pedido}
                                <span className="text-slate-400">/{a.sequencia}</span>
                              </td>
                              <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-300">
                                {a.descricao ?? a.item}
                              </td>
                              <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                                {fmt(a.pecas)}
                              </td>
                              <td className="py-1.5 pr-3 tabular-nums text-slate-600 dark:text-slate-400">
                                {dataBr(a.prometido)}
                              </td>
                              <td className="py-1.5 pr-3 tabular-nums text-slate-600 dark:text-slate-400">
                                {dataBr(a.cumprido)}
                              </td>
                              <td className="py-1.5 text-right font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                                {a.atrasoDias} {a.atrasoDias === 1 ? "dia" : "dias"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </Ordenavel>
                </div>
              )}
            </div>
          </div>
        </Janela>
      )}
    </div>
  );
}
