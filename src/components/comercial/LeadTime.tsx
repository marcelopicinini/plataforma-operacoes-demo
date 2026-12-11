"use client";

import EstadoDoErp from "@/components/ui/EstadoDoErp";
import ListasLeadTime from "./ListasLeadTime";
import LeadTimeCarteira from "./LeadTimeCarteira";

import { Carregando, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import { porcento } from "@/lib/formato";
import { DEFINICAO_DIAS_UTEIS, UTEIS_NA_PROXIMA_LEITURA } from "@/lib/datas/diasUteis";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import {
  resumirPedido,
  resumirOp,
  JANELAS,
  JANELA_PADRAO,
  type LinhaPedido,
  type LinhaOp,
  type CoberturaPedido,
  type Distribuicao,
  type Recorte,
  type RecorteOp,
  type PontoMes,
  type CoberturaMedida,
} from "@/lib/dw/leadTime";
import { canalDe, type Canal } from "@/lib/dw/comercial";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";

const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");

const decimal = (n: number) =>
  Number.isInteger(n) ? n.toLocaleString("pt-BR") : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

const emDias = (n: number | null | undefined) => {
  if (n === null || n === undefined) return "—";
  return `${decimal(n)} ${Math.abs(n) === 1 ? "dia" : "dias"}`;
};

const emCorridos = (n: number | null | undefined) => {
  if (n === null || n === undefined) return "—";
  return `${decimal(n)} ${Math.abs(n) === 1 ? "dia corrido" : "dias corridos"}`;
};
const emUteis = (n: number | null | undefined) => {
  if (n === null || n === undefined) return "sem dado";
  return `${decimal(n)} ${Math.abs(n) === 1 ? "dia útil" : "dias úteis"}`;
};

const uteisCurto = (n: number | null | undefined) => (n === null || n === undefined ? "sem dado" : emDias(n));
const arredondar = (n: number | null | undefined) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);

const emPercentual = (n: number | null | undefined, casas = 1) =>
  n === null || n === undefined ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: casas })}%`;

const relogio = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesBr = (mes: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  return m ? `${MES_CURTO[Number(m[2]) - 1]}/${m[1].slice(2)}` : mes;
};

const AMOSTRA_MINIMA = 30;

function Cartao({
  titulo,
  valor,
  apoio,
  destaque = false,
}: {
  titulo: string;
  valor: string;
  apoio?: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border px-4 py-3 ${
        destaque
          ? "border-teal-300 bg-teal-50 dark:border-teal-800 dark:bg-teal-950/30"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
      }`}
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">{titulo}</p>
      <p
        className={`mt-0.5 text-xl font-semibold ${
          destaque ? "text-teal-800 dark:text-teal-300" : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {valor}
      </p>
      {apoio && <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{apoio}</p>}
    </div>
  );
}

function Numeros({ d, u, unidade = "faturamentos" }: { d: Distribuicao; u: Distribuicao | null; unidade?: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Cartao titulo="mediana" valor={emCorridos(d.mediana)} apoio={`${emUteis(u?.mediana)} · metade fica abaixo`} destaque />
      <Cartao titulo="p75" valor={emCorridos(d.p75)} apoio={`${emUteis(u?.p75)} · 3 em cada 4 abaixo`} />
      <Cartao
        titulo="média"
        valor={emCorridos(arredondar(d.media))}
        apoio={`${emUteis(arredondar(u?.media))} · puxada pelos extremos`}
      />
      <Cartao
        titulo="mais demorado"
        valor={emCorridos(d.maximo)}
        apoio={`${emUteis(u?.maximo)} · mais rápido: ${emCorridos(d.minimo)} (${emUteis(u?.minimo)})`}
      />
      <Cartao titulo={unidade} valor={d.n ? inteiro(d.n) : "—"} apoio="o tamanho da amostra" />
    </div>
  );
}

function Faixas({ d, u }: { d: Distribuicao; u: Distribuicao | null }) {
  const [regua, setRegua] = useState<"corridos" | "uteis">("corridos");
  const chave = (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={() => setRegua("corridos")} className={botaoMiudo(regua === "corridos")}>
        dias corridos
      </button>
      <button type="button" onClick={() => setRegua("uteis")} className={botaoMiudo(regua === "uteis")}>
        dias úteis
      </button>
      <span className="text-[0.7rem] text-slate-400 dark:text-slate-500">
        {regua === "uteis" ? "segunda a sexta, sem feriados" : "contados no calendário"}
      </span>
    </div>
  );
  if (regua === "uteis") {
    if (!u) {
      return (
        <div>
          {chave}
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sem dado: {UTEIS_NA_PROXIMA_LEITURA}. Este retrato foi gravado antes da conta dos dias úteis existir.
          </p>
        </div>
      );
    }
    return (
      <div>
        {chave}
        <BarrasDasFaixas d={u} />
      </div>
    );
  }
  return (
    <div>
      {chave}
      <BarrasDasFaixas d={d} />
    </div>
  );
}

function BarrasDasFaixas({ d }: { d: Distribuicao }) {
  if (!d.n) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Nenhuma medição nesta janela. A tela não mostra zero porque zero seria uma
        resposta, e aqui não há resposta.
      </p>
    );
  }
  const maior = Math.max(...d.faixas.map((f) => f.n), 1);
  return (
    <div className="space-y-1.5">
      {d.faixas.map((f) => (
        <div key={f.rotulo} className="flex items-center gap-3">
          <span className="w-32 shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">{f.rotulo}</span>
          <div className="h-4 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded bg-teal-500/80 dark:bg-teal-500/60"
              style={{ width: `${(f.n / maior) * 100}%` }}
            />
          </div>
          <span className="w-28 shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {inteiro(f.n)} ({porcento(f.percentual, 0)})
          </span>
        </div>
      ))}
      {d.negativos > 0 && (

        <p className="mt-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800/60 dark:bg-red-500/10 dark:text-red-300">
          <strong>{inteiro(d.negativos)}</strong> medições com lead time NEGATIVO: o
          fim veio antes do começo. Isso é impossível na operação, então é dado
          torto no ERP. Elas continuam contadas acima, para o número não ser
          maquiado, mas o que precisa de conserto é o cadastro.
        </p>
      )}
    </div>
  );
}

function valorDoRecorte(r: { rotulo?: string; usuario?: string; distribuicao: Distribuicao; uteis: Distribuicao | null }, c: string): unknown {
  if (c === "rotulo") return r.rotulo;
  if (c === "usuario") return r.usuario;
  if (c.endsWith("Uteis")) {
    const k = c.slice(0, -"Uteis".length) as keyof Distribuicao;
    return r.uteis ? r.uteis[k] : null;
  }
  return (r.distribuicao as unknown as Record<string, unknown>)[c];
}

function TabelaRecortes({ recortes, coluna }: { recortes: Recorte[]; coluna: string }) {
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={recortes} ordemNatural="do recorte" valorDe={valorDoRecorte}>
        {(o) => (
          <table className="w-full min-w-[22rem] text-sm sm:min-w-[40rem]">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-2 pr-3 font-medium">{coluna}</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="py-2 pr-3 font-medium" title="mediana em dias corridos">mediana corridos</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("medianaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium" title="mediana em dias úteis: segunda a sexta, sem feriados">mediana úteis</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("media")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">média corridos</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("mediaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">média úteis</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-2 pr-3 font-medium">faturamentos</ThOrdenavel>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((r) => (
                <tr key={r.chave} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2 pr-3 text-slate-700 dark:text-slate-200">{r.rotulo}</td>
                  <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {emDias(r.distribuicao.mediana)}
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {uteisCurto(r.uteis?.mediana)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400 max-sm:hidden">
                    {emDias(arredondar(r.distribuicao.media))}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400 max-sm:hidden">
                    {uteisCurto(arredondar(r.uteis?.media))}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                    {inteiro(r.distribuicao.n)}
                    {r.distribuicao.n > 0 && r.distribuicao.n < AMOSTRA_MINIMA && (
                      <span className="ml-1 text-amber-600 dark:text-amber-400">amostra pequena</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Ordenavel>
    </div>
  );
}

function PorMes({ pontos, aviso }: { pontos: PontoMes[]; aviso?: string }) {
  const comDado = pontos.filter((p) => p.n > 0);
  if (!comDado.length) return null;
  const maior = Math.max(...comDado.map((p) => p.mediana ?? 0), 1);
  return (
    <div>
      <div className="flex items-end gap-2 overflow-x-auto pb-1">
        {comDado.map((p) => (
          <div key={p.mes} className="flex min-w-[3.5rem] flex-1 flex-col items-center gap-1">
            <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {p.mediana === null ? "—" : decimal(p.mediana)}
            </span>
            <div className="flex h-24 w-full items-end">
              <div
                className="w-full rounded-t bg-teal-500/70 dark:bg-teal-500/50"
                style={{ height: `${Math.max(4, ((p.mediana ?? 0) / maior) * 100)}%` }}
              />
            </div>
            <span className="text-[0.7rem] text-slate-500 dark:text-slate-400">{mesBr(p.mes)}</span>
            <span
              className="text-[0.7rem] font-medium tabular-nums text-teal-700 dark:text-teal-400"
              title="mediana do mês em dias úteis (segunda a sexta)"
            >
              úteis {p.medianaUteis === null ? "sem dado" : decimal(p.medianaUteis)}
            </span>
            <span className="text-[0.7rem] text-slate-400 dark:text-slate-500">n {inteiro(p.n)}</span>
          </div>
        ))}
      </div>
      {aviso && <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">{aviso}</p>}
    </div>
  );
}

type Resposta =
  | {
      ok: true;
      lidoEm: string;
      daTabela: boolean;
      dias: number;
      validadeMin: number;
      pedido: LinhaPedido[];
      coberturaPedido: CoberturaPedido;
      op: LinhaOp[];
      ms: number;
      cliente?: string | null;
      clientes?: string[];

      aquecidaPeloColetor?: boolean;
    }
  | { ok: false; mensagem: string; oQueFazer?: string; aquecidaPeloColetor?: boolean };

export default function LeadTime() {
  const acesso = useAcessoDaTela("pcp.leadTime", ["admin", "gestor", "pcp"]);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [janela, setJanela] = useState<number>(JANELA_PADRAO);

  const [cliente, setCliente] = useState<string>("");
  const [clientesLista, setClientesLista] = useState<string[]>([]);
  const [mostrarAnalistas, setMostrarAnalistas] = useState(false);

  const [recorteOp, setRecorteOp] = useState<"acabado" | "tudo">("acabado");

  const carregar = useCallback(
    async (dias: number, recarregar = false) => {
      setCarregando(true);
      setFalha(null);
      try {
        const r = await fetch(
          `/api/comercial/lead-time?dias=${dias}${recarregar ? "&recarregar=1" : ""}${cliente ? `&cliente=${encodeURIComponent(cliente)}` : ""}`
        );
        const corpo = (await r.json()) as Resposta;
        if (!r.ok) {
          setFalha(`A rota respondeu ${r.status}.`);
          return;
        }
        setDados(corpo);

        if (corpo.ok && corpo.clientes && corpo.clientes.length > 0) setClientesLista(corpo.clientes);
      } catch (e) {
        setFalha(`Não consegui falar com a rota: ${(e as Error).message}`);
      } finally {
        setCarregando(false);
      }
    },
    [cliente]
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    carregar(janela);
  }, [janela, carregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const pronto = dados?.ok ? dados : null;

  const [canal, setCanal] = useState<"todos" | Canal>("todos");
  const linhasDoCanal = useMemo(() => {
    if (!pronto) return [];
    if (canal === "todos") return pronto.pedido;

    return pronto.pedido.filter((l) => canalDe((l.usuario ?? "").trim()) === canal);
  }, [pronto, canal]);
  const resumoPedido = useMemo(
    () => (pronto ? resumirPedido(linhasDoCanal) : null),
    [pronto, linhasDoCanal]
  );

  const resumoInteiro = useMemo(() => (pronto ? resumirPedido(pronto.pedido) : null), [pronto]);
  const canaisInteiros = resumoInteiro?.porCanal ?? [];
  const resumoOp = useMemo(() => (pronto ? resumirOp(pronto.op) : null), [pronto]);

  if (!acesso.carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é nova e ainda está restrita. Fale com o administrador para liberar o acesso.
      </p>
    );
  }

  const seletorJanela = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-slate-500 dark:text-slate-400">janela:</span>
      {JANELAS.map((d) => (
        <button
          key={d}
          onClick={() => setJanela(d)}
          className={`rounded-md border px-2.5 py-1 text-xs ${
            janela === d
              ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-600 dark:bg-teal-950/40 dark:text-teal-300"
              : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300"
          }`}
        >
          {d} dias
        </button>
      ))}
      <button
        onClick={() => carregar(janela, true)}
        disabled={carregando}
        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-slate-300 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
      >
        {carregando ? "lendo o ERP…" : "recarregar do ERP"}
      </button>
      <div
        className="ml-2 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"
        title="Mede o atendimento a um cliente só: pedidos dele até a primeira nota, e as OPs dele até a revisão final. Fora da rede da empresa só a empresa inteira tem retrato pronto: o detalhe por cliente é calculado de dentro da fábrica."
      >
        cliente:
        <div className="w-56">
          <ComboBox
            opcoes={[{ value: "", label: "a empresa inteira" }, ...clientesLista.map((c) => ({ value: c, label: c }))]}
            valor={cliente}
            onChange={setCliente}
            placeholder="a empresa inteira"
          />
        </div>
      </div>
    </div>
  );

  if (falha) {
    return (
      <div className="space-y-4">
        {seletorJanela}
        <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
          <p className="text-sm font-semibold text-red-800 dark:text-red-300">
            Não foi possível ler o lead time
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{falha}</p>
          <button
            onClick={() => carregar(janela)}
            className="mt-3 rounded-md border border-red-300 px-3 py-1 text-xs text-red-700 dark:border-red-700 dark:text-red-300"
          >
            tentar de novo
          </button>
        </div>
      </div>
    );
  }

  if (dados && !dados.ok) {

    return (
      <div className="space-y-4">
        {seletorJanela}
        <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
          <p className="text-sm font-semibold text-red-800 dark:text-red-300">O ERP não respondeu</p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{dados.mensagem}</p>
          {dados.oQueFazer && (
            <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{dados.oQueFazer}</p>
          )}

          <p className="mt-2 text-sm text-red-700 dark:text-red-300/90">
            {dados.aquecidaPeloColetor === false
              ? "Fora da rede da empresa só a empresa inteira tem retrato pronto, nas três janelas. Volte o cliente para “a empresa inteira”; o detalhe de um cliente é calculado de dentro da fábrica."
              : "Fora da rede da empresa esta tela mostra o último retrato que o coletor trouxe. Não há nenhum guardado para esta janela: o coletor traz na próxima passada."}
          </p>
        </div>
      </div>
    );
  }

  if (!pronto || !resumoPedido || !resumoOp) {
    return (
      <div className="space-y-4">
        {seletorJanela}
        <p className="py-10 text-center text-sm text-slate-400">
          Lendo o ERP. São as consultas mais caras da plataforma, cerca de 6 segundos
          na primeira vez.
        </p>
      </div>
    );
  }

  const c = pronto.coberturaPedido;

  const inteiroDoPeriodo = resumoInteiro ?? resumoPedido;

  const canalDasPessoas: Canal = canal === "distribuidora" ? "distribuidora" : "venda_direta";
  const analistasVd = resumoPedido.porAnalista.filter((a) => a.canal === canalDasPessoas);
  const opSelecionada: { distribuicao: Distribuicao; uteis: Distribuicao | null; cobertura: CoberturaMedida; rotulo: string } =
    recorteOp === "acabado"
      ? (() => {
          const r = resumoOp.porTipoItem.find((t) => t.chave === "acabado");
          return {
            distribuicao: r?.distribuicao ?? resumoOp.geral,
            uteis: r ? r.uteis : resumoOp.geralUteis,
            cobertura: r?.cobertura ?? resumoOp.cobertura,
            rotulo: "produto acabado (item 700)",
          };
        })()
      : { distribuicao: resumoOp.geral, uteis: resumoOp.geralUteis, cobertura: resumoOp.cobertura, rotulo: "toda a fábrica" };

  const semUteis =
    (resumoPedido.n > 0 && resumoPedido.geralUteis === null) || (resumoOp.geral.n > 0 && resumoOp.geralUteis === null);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {seletorJanela}
        <p className="text-xs text-slate-400 dark:text-slate-500">
          Dado lido em {relogio(pronto.lidoEm)} (cache de {pronto.validadeMin} min).
          {pronto.daTabela ? "" : " Lido agora."} Consultas: {inteiro(pronto.ms)} ms.{" "}
          <EstadoDoErp corpo={pronto} />
        </p>
      </div>

      <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
        Todo lead time aparece em <strong>dias corridos</strong> (no calendário) e em <strong>dias úteis</strong>. {DEFINICAO_DIAS_UTEIS} De
        sexta para segunda são 3 dias corridos e 1 útil.
        {semUteis && (
          <span className="mt-1 block text-amber-700 dark:text-amber-400">
            Onde aparece “sem dado”: {UTEIS_NA_PROXIMA_LEITURA}. Este retrato foi gravado antes da conta dos dias úteis existir; os dias
            corridos ao lado continuam valendo.
          </span>
        )}
      </p>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            1. Do pedido ao faturamento
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Do dia em que a analista implantou o pedido no ERP até a{" "}
            <strong>primeira nota fiscal</strong> daquele item. Entrega parcial em
            três notas conta a primeira: a pergunta é quando o pedido começou a
            sair. Últimos {pronto.dias} dias, pela data da nota. Os dias aparecem{" "}
            <strong>corridos</strong> e <strong>úteis</strong> (segunda a sexta, sem feriados).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Canal
          </span>
          {[
            { chave: "todos" as const, rotulo: "os dois" },
            { chave: "venda_direta" as const, rotulo: "venda direta" },
            { chave: "distribuidora" as const, rotulo: "distribuidora" },
          ].map((o) => (
            <button
              key={o.chave}
              onClick={() => setCanal(o.chave)}
              className={`rounded-md border px-2.5 py-1 text-xs ${
                canal === o.chave
                  ? "border-teal-500 bg-teal-50 font-semibold text-teal-800 dark:border-teal-600 dark:bg-teal-500/10 dark:text-teal-300"
                  : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {o.rotulo}
            </button>
          ))}
          <span className="text-xs text-slate-400">
            {canal === "todos"
              ? "os dois juntos: 4 de cada 5 faturamentos são da distribuidora, então o número geral é quase o dela"
              : "recorta os números, as faixas, o mês a mês, o tipo de item e as pessoas desta seção"}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <p className="text-slate-700 dark:text-slate-200">
            <strong>O que entrou nesta conta.</strong> Foram {inteiro(c.linhasNf)} linhas
            de nota no período. Saíram {inteiro(c.semPedidoCliente)} sem número de
            pedido do cliente (amostra, brinde, transferência: não há pedido para
            medir contra), {inteiro(c.canceladas)} de notas canceladas
            {typeof c.naoVenda === "number" && (
              <> e {inteiro(c.naoVenda)} de notas que não são de venda (remessa, bonificação: só a nota de venda é entrega ao cliente)</>
            )}
            . Das que
            restaram, <strong>{inteiro(inteiroDoPeriodo.n)}</strong> acharam o pedido de
            origem e {inteiro(inteiroDoPeriodo.semPedido)} não acharam
            {inteiroDoPeriodo.n + inteiroDoPeriodo.semPedido > 0 && (
              <>
                {" "}
                (casamento de{" "}
                {emPercentual(
                  (inteiroDoPeriodo.n /
                    (inteiroDoPeriodo.n + inteiroDoPeriodo.semPedido)) *
                    100,
                  2
                )}
                )
              </>
            )}
            .
            {canal !== "todos" && (
              <>
                {" "}
                Deste total, <strong>{inteiro(resumoPedido.n)}</strong> são de{" "}
                {canal === "venda_direta" ? "venda direta" : "distribuidora"}, e é
                sobre eles que os números abaixo falam.
              </>
            )}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            A ponte entre nota e pedido usa quatro colunas: cliente, número do
            pedido <em>do cliente</em>, sequência e item. O número interno do
            pedido não serve, porque 8% dele é a string zero.
          </p>
        </div>

        <Numeros d={resumoPedido.geral} u={resumoPedido.geralUteis} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
              A distribuição inteira
            </h3>
            <Faixas d={resumoPedido.geral} u={resumoPedido.geralUteis} />
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Mediana mês a mês
            </h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Cada barra é a mediana do mês em dias corridos, pela data da nota; embaixo, a mesma mediana em dias úteis.
            </p>
            <PorMes pontos={resumoPedido.porMes} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">Por canal</h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Venda direta é o pedido implantado pela equipe de vendas internas. Todo o resto conta como distribuidora.{" "}
              <strong>Esta tabela é sempre dos dois</strong>, mesmo com um canal
              escolhido acima: é a comparação que dá sentido ao filtro.
            </p>
            <TabelaRecortes recortes={canaisInteiros} coluna="canal" />
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Por tipo de item
            </h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              É esta quebra que explica a de cima: o item de revenda já está no estoque, o
              700 é fabricado depois do pedido.
            </p>
            <TabelaRecortes recortes={resumoPedido.porTipoItem} coluna="tipo de item" />
          </div>
        </div>

        <div className="rounded-lg border border-amber-300 bg-amber-50/60 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {canalDasPessoas === "distribuidora"
                ? "Por pessoa da distribuidora"
                : "Por analista da venda direta"}
            </h3>
            <button
              onClick={() => setMostrarAnalistas((v) => !v)}
              className="rounded-md border border-amber-400 px-2.5 py-1 text-xs text-amber-800 dark:border-amber-700 dark:text-amber-300"
            >
              {mostrarAnalistas ? "esconder" : "mostrar"}
            </button>
          </div>
          <p className="mt-2 max-w-3xl text-sm text-amber-900 dark:text-amber-200/90">
            <strong>Esta quebra não compara desempenho.</strong> A diferença entre
            duas analistas pode ser a carteira delas, não o trabalho: quem vende
            item fabricado tem a fábrica no meio do prazo e quem vende item pronto
            no estoque não tem. Por isso o mix de produto aparece na mesma linha, e
            por isso o número de faturamentos aparece também. Antes de tirar
            conclusão de alguém, olhe as três colunas juntas.
          </p>
          {mostrarAnalistas && (
            <div className="mt-4 overflow-x-auto">
              <Ordenavel linhas={analistasVd} ordemNatural="da analista" valorDe={valorDoRecorte}>
                {(o) => (
                  <table className="w-full min-w-[30rem] text-sm sm:min-w-[52rem]">
                    <thead>
                      <tr className="border-b border-amber-300/70 text-left text-xs uppercase tracking-wide text-amber-800 dark:border-amber-800/50 dark:text-amber-300">
                        <ThOrdenavel {...o.cabecalho("usuario", true)} className="py-2 pr-3 font-medium">analista</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="py-2 pr-3 font-medium">mediana corridos</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("medianaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium" title="segunda a sexta, sem feriados">mediana úteis</ThOrdenavel>
                        <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="py-2 pr-3 font-medium">faturamentos</ThOrdenavel>
                        <th className="py-2 pr-3 font-medium">o que ela vende</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.linhas.map((a) => (
                        <tr key={a.usuario} className="border-b border-amber-200/60 dark:border-amber-900/40">
                          <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">{a.usuario}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {emDias(a.distribuicao.mediana)}
                          </td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {uteisCurto(a.uteis?.mediana)}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {inteiro(a.distribuicao.n)}
                            {a.distribuicao.n < AMOSTRA_MINIMA && (
                              <span className="ml-1 text-amber-700 dark:text-amber-400">
                                amostra pequena, mediana sem valor
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-3 text-xs text-slate-600 dark:text-slate-300">
                            {a.mix.map((m) => `${m.rotulo} ${porcento(m.percentual, 0)}`).join(" · ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Ordenavel>
              {analistasVd.length === 0 && (
                <p className="text-sm text-amber-900 dark:text-amber-200">
                  {canalDasPessoas === "distribuidora"
                    ? "Nenhum faturamento da distribuidora nesta janela."
                    : "Nenhum faturamento de venda direta nesta janela."}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            2. Da OP à revisão final
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Do início da ordem de produção até o fim do apontamento na revisora de
            produto (IN-01 e IN-04). Entram as OPs <strong>já concluídas</strong>{" "}
            que começaram nos últimos {pronto.dias} dias.
          </p>
        </div>

        <div className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-3 dark:border-sky-800/60 dark:bg-sky-950/30">
          <p className="text-sm font-semibold text-sky-900 dark:text-sky-200">
            O que esta conta alcança, e o que ela não alcança
          </p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md bg-white/70 px-3 py-2 dark:bg-slate-950/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">toda a fábrica</p>
              <p className="text-sm text-slate-800 dark:text-slate-200">
                <strong>{emPercentual(resumoOp.cobertura.percentualOps)}</strong> das OPs
                {" e "}
                <strong>{emPercentual(resumoOp.cobertura.percentualPecas)}</strong> dos
                peças
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {inteiro(resumoOp.cobertura.opsCobertas)} de{" "}
                {inteiro(resumoOp.cobertura.ops)} OPs ·{" "}
                {inteiro(resumoOp.cobertura.pecasCobertos)} de{" "}
                {inteiro(resumoOp.cobertura.pecas)} pç
              </p>
            </div>
            {(() => {
              const a = resumoOp.porTipoItem.find((t) => t.chave === "acabado");
              if (!a) return null;
              return (
                <div className="rounded-md bg-white/70 px-3 py-2 dark:bg-slate-950/50">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    só produto acabado (item 700)
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200">
                    <strong>{emPercentual(a.cobertura.percentualOps)}</strong> das OPs
                    {" e "}
                    <strong>{emPercentual(a.cobertura.percentualPecas)}</strong> dos
                    peças
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {inteiro(a.cobertura.opsCobertas)} de {inteiro(a.cobertura.ops)} OPs ·{" "}
                    {inteiro(a.cobertura.pecasCobertos)} de {inteiro(a.cobertura.pecas)} pç
                  </p>
                </div>
              );
            })()}
          </div>
          <p className="mt-3 max-w-3xl text-sm text-sky-900 dark:text-sky-200/90">
            A diferença entre os dois números não é dado faltando: produtos intermediários (base, semiacabado) não passam pela inspeção final, então ficam fora da conta. No produto acabado, que é o que o PCP planeja, a medida está completa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">medir:</span>
          {(
            [
              { chave: "acabado" as const, texto: "produto acabado" },
              { chave: "tudo" as const, texto: "toda a fábrica" },
            ]
          ).map((o) => (
            <button
              key={o.chave}
              onClick={() => setRecorteOp(o.chave)}
              className={`rounded-md border px-2.5 py-1 text-xs ${
                recorteOp === o.chave
                  ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-600 dark:bg-teal-950/40 dark:text-teal-300"
                  : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              {o.texto}
            </button>
          ))}
          <span className="text-xs text-slate-400 dark:text-slate-500">
            cobertura desta seleção: {emPercentual(opSelecionada.cobertura.percentualOps)} das
            OPs, {emPercentual(opSelecionada.cobertura.percentualPecas)} das peças
          </span>
        </div>

        <Numeros d={opSelecionada.distribuicao} u={opSelecionada.uteis} unidade="OPs medidas" />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              A distribuição inteira
            </h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              {opSelecionada.rotulo}. Cada OP vale uma observação, independente do
              tamanho dela. As peças entram só na cobertura acima.
            </p>
            <Faixas d={opSelecionada.distribuicao} u={opSelecionada.uteis} />
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Mediana mês a mês
            </h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Pelo mês de início da OP, considerando toda a fábrica. A barra é em dias corridos; embaixo, em dias úteis.
            </p>
            <PorMes
              pontos={resumoOp.porMes}
              aviso="O mês corrente aparece com menos OPs e tende a parecer mais rápido: OP que ainda está rodando não tem lead time, então as demoradas do mês ainda não entraram na conta."
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Cobertura por tipo de item
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            O que a conta enxerga em cada família, e o lead time de quem ela
            enxerga. Linha com cobertura baixa continua aparecendo: sumir com ela
            esconderia o tamanho do que não é medido.
          </p>
          <div className="overflow-x-auto">
            <Ordenavel linhas={resumoOp.porTipoItem} ordemNatural="do tipo de item" valorDe={(r, c) => (c === "rotulo" || c === "mediana" || c === "p90" || c.endsWith("Uteis") ? valorDoRecorte(r, c) : (r.cobertura as unknown as Record<string, unknown>)[c])}>
              {(o) => (
                <table className="w-full min-w-[30rem] text-sm sm:min-w-[52rem]">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-2 pr-3 font-medium">tipo de item</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("ops")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">OPs concluídas</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("percentualOps")} alinhamento="direita" className="py-2 pr-3 font-medium">cobertura por OP</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("percentualPecas")} alinhamento="direita" className="py-2 pr-3 font-medium max-sm:hidden">cobertura por peça</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("mediana")} alinhamento="direita" className="py-2 pr-3 font-medium">mediana corridos</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("medianaUteis")} alinhamento="direita" className="py-2 pr-3 font-medium" title="segunda a sexta, sem feriados">mediana úteis</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((r: RecorteOp) => (
                      <tr key={r.chave} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-2 pr-3 text-slate-700 dark:text-slate-200">{r.rotulo}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300 max-sm:hidden">
                          {inteiro(r.cobertura.ops)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {emPercentual(r.cobertura.percentualOps)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300 max-sm:hidden">
                          {emPercentual(r.cobertura.percentualPecas)}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {emDias(r.distribuicao.mediana)}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                          {uteisCurto(r.uteis?.mediana)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </div>
      </section>

      <ListasLeadTime
        dias={pronto.dias}
        cliente={cliente}
        familia={recorteOp === "acabado" ? "700" : null}
        totalFaturamentos={resumoPedido.n}
        totalOps={opSelecionada.cobertura.ops}
      />

      <LeadTimeCarteira />

      <p className="max-w-3xl text-xs text-slate-400 dark:text-slate-500">
        Fontes, para quem for conferir: o lead time do pedido cruza{" "}
        <code>f_ped_item</code> com <code>f_it_nota_fisc</code> por cliente, pedido
        do cliente, sequência e item. O da OP cruza <code>f_ord_prod</code> com{" "}
        <code>f_split_operac</code> nos centros IN-01 e IN-04. A{" "}
        <code>Data Término</code> da OP não é usada: ela é cópia exata do fim da
        última operação, e é nula em quase toda OP sem apontamento.
      </p>
    </div>
  );
}
