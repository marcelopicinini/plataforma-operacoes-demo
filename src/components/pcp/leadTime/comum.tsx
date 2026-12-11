"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { buscarJson, type Buscado } from "@/lib/buscar";
import { useAcessoDaTela, type AcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import EstadoDoErp from "@/components/ui/EstadoDoErp";
import ComboBox from "@/components/ui/ComboBox";
import { Aviso, Carregando, INPUT, botao, botaoMiudo } from "@/components/ui/base";
import type { RespostaDaProducao, RespostaDoCliente, RespostaSemRetrato } from "@/lib/leadTime/contrato";
import { mesesAte } from "@/lib/leadTime/tela";
import { completarComNacionais, FERIADOS_SEMENTE, type Feriado } from "@/lib/datas/feriados";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { faltaTabela } from "@/lib/supabase/erros";
import { TABELA_DOS_DESCONSIDERADOS, type ClienteDesconsiderado } from "@/lib/leadTime/desconsiderados";

export function useAcessoAoLeadTime(): AcessoDaTela {
  const pcp = useAcessoDaTela("pcp.leadTime", ["admin", "gestor", "pcp"]);
  const comercial = useAcessoDaTela("comercial.leadTime", ["admin", "gestor", "pcp"]);
  return {
    carregado: pcp.carregado && comercial.carregado,
    podeVer: pcp.podeVer || comercial.podeVer,
    podeEditar: pcp.podeEditar || comercial.podeEditar,
  };
}

export function usePodeEditarReguaDoCliente(): boolean {
  const entregas = useAcessoDaTela("comercial.entregas", ["admin"]);
  const pedidos = useAcessoDaTela("pcp.pedidosComercial", ["admin"]);
  return entregas.podeEditar || pedidos.podeEditar;
}

export interface OpcoesDaProducaoNaTela {
  dataPcp: "primeira" | "ultima";
  loteParcial: boolean;
  pequenas: boolean;
  aprovadaPor: "ti" | "refugo_operacao" | "estoque" | "produzida";
  paradas: boolean;
}
export const PRODUCAO_PADRAO: OpcoesDaProducaoNaTela = { dataPcp: "primeira", loteParcial: true, pequenas: true, aprovadaPor: "ti", paradas: false };

export interface OpcoesDoClienteNaTela {
  data: "atual" | "original" | "prazo_cliente";
  nota: "primeira" | "ultima";
  maximo: boolean;
  paradas: boolean;

  estoque: boolean;
}
export const CLIENTE_PADRAO: OpcoesDoClienteNaTela = { data: "atual", nota: "ultima", maximo: true, paradas: false, estoque: true };

type Extra = Record<string, string | number | null | undefined>;

function montar(base: string, pares: [string, string | number | null | undefined][]): string {
  const q = pares.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return q.length ? `${base}?${q.join("&")}` : base;
}

export function urlDaProducao(o: OpcoesDaProducaoNaTela, extra: Extra = {}): string {
  return montar("/api/pcp/lead-time/producao", [
    ["dataPcp", o.dataPcp !== PRODUCAO_PADRAO.dataPcp ? o.dataPcp : null],
    ["meia", o.loteParcial !== PRODUCAO_PADRAO.loteParcial ? (o.loteParcial ? 1 : 0) : null],
    ["pequenas", o.pequenas !== PRODUCAO_PADRAO.pequenas ? (o.pequenas ? 1 : 0) : null],
    ["aprovadaPor", o.aprovadaPor !== PRODUCAO_PADRAO.aprovadaPor ? o.aprovadaPor : null],
    ["paradas", o.paradas ? 1 : null],
    ...Object.entries(extra),
  ]);
}

export function urlDoCliente(o: OpcoesDoClienteNaTela, extra: Extra = {}): string {
  return montar("/api/pcp/lead-time/cliente", [
    ["data", o.data !== CLIENTE_PADRAO.data ? o.data : null],
    ["nota", o.nota !== CLIENTE_PADRAO.nota ? o.nota : null],
    ["maximo", o.maximo !== CLIENTE_PADRAO.maximo ? (o.maximo ? 1 : 0) : null],
    ["paradas", o.paradas ? 1 : null],
    ["estoque", o.estoque === false ? 0 : null],
    ...Object.entries(extra),
  ]);
}

const memoria = new Map<string, Promise<Buscado<unknown>>>();

export function esquecer(prefixo: string): void {
  for (const k of [...memoria.keys()]) if (k.startsWith(prefixo)) memoria.delete(k);
}

export function buscarComMemoria<T>(url: string): Promise<Buscado<T>> {
  let p = memoria.get(url) as Promise<Buscado<T>> | undefined;
  if (!p) {
    p = buscarJson<T>(url);
    memoria.set(url, p as Promise<Buscado<unknown>>);

    p.then((r) => {
      if (!r.ok) memoria.delete(url);
    });
  }
  return p;
}

export function useRota<T>(url: string | null) {
  const [lido, setLido] = useState<{ url: string; r: Buscado<T> } | null>(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!url) return;
    let vivo = true;
    buscarComMemoria<T>(url).then((r) => {
      if (vivo) setLido({ url, r });
    });
    return () => {
      vivo = false;
    };
  }, [url, versao]);
  const recarregar = useCallback(() => {
    if (url) memoria.delete(url);
    setVersao((v) => v + 1);
  }, [url]);
  const r = lido && lido.url === url ? lido.r : null;
  return { r, carregando: !!url && !r, recarregar };
}

export interface CalendarioNaTela {
  carregado: boolean;

  feriados: (Feriado & { id?: string })[];
  fonte: "tabela" | "constantes";
  aviso: string | null;
  recarregar: () => void;
}

export function useCalendario(): CalendarioNaTela {
  const [estado, setEstado] = useState<Omit<CalendarioNaTela, "recarregar">>({ carregado: false, feriados: completarComNacionais(FERIADOS_SEMENTE), fonte: "constantes", aviso: null });
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let vivo = true;
    criarClienteNavegador()
      .from("calendario_feriado")
      .select("id, dia, nome, origem")
      .order("dia")
      .limit(5000)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (!error && data && data.length === 0) {
          setEstado({ carregado: true, feriados: completarComNacionais(FERIADOS_SEMENTE), fonte: "constantes", aviso: "O calendário de feriados veio vazio (a tabela existe, mas nenhuma linha é visível para você): as contas usam a lista escrita no código." });
          return;
        }
        if (error || !data) {
          setEstado({
            carregado: true,
            feriados: completarComNacionais(FERIADOS_SEMENTE),
            fonte: "constantes",
            aviso: faltaTabela(error?.code)
              ? "O calendário de feriados ainda não existe no banco (migração 205): as contas usam a lista da planilha do indicador oficial e os feriados nacionais escritos no código."
              : `Não consegui ler o calendário (${error?.message ?? "sem resposta"}): as contas usam a lista escrita no código.`,
          });
          return;
        }

        const daTabela: (Feriado & { id?: string })[] = (data as (Feriado & { id: string })[]).map((f) => ({ ...f, dia: String(f.dia).slice(0, 10) }));
        setEstado({ carregado: true, feriados: completarComNacionais(daTabela), fonte: "tabela", aviso: null });
      });
    return () => {
      vivo = false;
    };
  }, [versao]);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return { ...estado, recarregar };
}

export interface DesconsideradosNaTela {
  carregado: boolean;
  clientes: ClienteDesconsiderado[];

  semTabela: boolean;
  aviso: string | null;

  podeEditar: boolean;

  recarregar: () => void;
}

export function useClientesDesconsiderados(podeEditar: boolean): DesconsideradosNaTela {
  const [estado, setEstado] = useState<Omit<DesconsideradosNaTela, "recarregar" | "podeEditar">>({ carregado: false, clientes: [], semTabela: false, aviso: null });
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let vivo = true;
    criarClienteNavegador()
      .from(TABELA_DOS_DESCONSIDERADOS)
      .select("id, cliente, motivo, criado_por, criado_em")
      .order("cliente")
      .limit(2000)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) {
          setEstado({
            carregado: true,
            clientes: [],
            semTabela: faltaTabela(error.code),
            aviso: faltaTabela(error.code) ? null : `Não consegui ler os clientes desconsiderados (${error.message}).`,
          });
          return;
        }
        setEstado({ carregado: true, clientes: (data ?? []) as ClienteDesconsiderado[], semTabela: false, aviso: null });
      });
    return () => {
      vivo = false;
    };
  }, [versao]);
  const recarregar = useCallback(() => {
    esquecer("/api/pcp/lead-time/cliente");
    setVersao((v) => v + 1);
  }, []);
  return { ...estado, podeEditar, recarregar };
}

export type CorpoDaProducao = RespostaDaProducao | RespostaSemRetrato;
export type CorpoDoCliente = RespostaDoCliente;

export const pct = (n: number | null | undefined, vazio = "sem base") =>
  n === null || n === undefined || !Number.isFinite(n) ? vazio : `${n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export const int = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? "sem dado" : Math.round(n).toLocaleString("pt-BR"));

export const dec = (n: number | null | undefined, casas = 1) =>
  n === null || n === undefined || !Number.isFinite(n) ? "sem dado" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas });

export const pecas = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? "sem dado" : `${dec(n)} pç`);

export const dataCurta = (iso: string | null | undefined, vazio = "") => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : vazio;
};

export const horaBr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "sem leitura";

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const mesBr = (m: string | null | undefined) => {
  const x = /^(\d{4})[-.](\d{2})/.exec(m ?? "");
  return x ? `${MES[Number(x[2]) - 1]}/${x[1].slice(2)}` : m ?? "";
};

export const percentualDe = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);

export const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function Indicador({
  titulo,
  valor,
  base,
  significa,
  tom = "neutro",
}: {
  titulo: string;
  valor: string;
  base?: ReactNode;
  significa: ReactNode;
  tom?: "neutro" | "bom" | "atencao" | "ruim";
}) {
  const cor =
    tom === "bom" ? "text-emerald-700 dark:text-emerald-400" : tom === "atencao" ? "text-amber-700 dark:text-amber-400" : tom === "ruim" ? "text-rose-700 dark:text-rose-400" : "text-slate-900 dark:text-slate-100";
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-800">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className={`mt-0.5 text-2xl font-bold tabular-nums ${cor}`}>{valor}</div>
      {base && <div className="text-[11px] text-slate-500 dark:text-slate-400">{base}</div>}
      <p className="mt-1 text-[11px] leading-snug text-slate-400 dark:text-slate-500">{significa}</p>
    </div>
  );
}

export function tomDoPercentual(n: number | null | undefined): "neutro" | "bom" | "atencao" | "ruim" {
  if (n === null || n === undefined) return "neutro";
  if (n >= 95) return "bom";
  if (n >= 85) return "atencao";
  return "ruim";
}

export function IdadeDoRetrato({ rotulo, lidoEm, corpo, recarregar }: { rotulo: string; lidoEm: string | null | undefined; corpo: unknown; recarregar?: () => void }) {
  return (
    <span className="text-xs text-slate-400">
      {rotulo}: lido do ERP em {horaBr(lidoEm)}. <EstadoDoErp corpo={corpo} recarregar={recarregar} />
    </span>
  );
}

export function SemRetrato({ titulo, mensagem, oQueFazer, corpo, recarregar }: { titulo: string; mensagem: string; oQueFazer?: string; corpo?: unknown; recarregar?: () => void }) {
  return (
    <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-200">
      <p className="font-semibold">{titulo}</p>
      <p>{mensagem}</p>
      {oQueFazer && <p className="text-xs">{oQueFazer}</p>}
      {corpo !== undefined && <EstadoDoErp corpo={corpo} recarregar={recarregar} />}
      {recarregar && (
        <button type="button" onClick={recarregar} className={botao("atencao", "pequeno")}>
          ler de novo
        </button>
      )}
    </div>
  );
}

export function EstadoDaLeitura({ leitura, oQue, titulo }: { leitura: { r: Buscado<unknown> | null; carregando: boolean; recarregar: () => void }; oQue: string; titulo: string }) {
  if (leitura.carregando || !leitura.r) return <Carregando oQue={oQue} />;
  if (!leitura.r.ok) return <SemRetrato titulo={titulo} mensagem={`Não consegui ler: ${leitura.r.mensagem}`} recarregar={leitura.recarregar} />;
  const d = leitura.r.dados as { ok?: boolean; mensagem?: string; oQueFazer?: string };
  if (d && d.ok === false) return <SemRetrato titulo={titulo} mensagem={d.mensagem ?? "A rota não tem o retrato do ERP ainda."} oQueFazer={d.oQueFazer} corpo={d} recarregar={leitura.recarregar} />;
  return null;
}

export function AvisosDoDado({ avisos }: { avisos: (string | null | undefined | false)[] }) {
  const lista = avisos.filter((a): a is string => typeof a === "string" && a.trim().length > 0);
  if (!lista.length) return null;
  return (
    <div className="space-y-1">
      {lista.map((a) => (
        <Aviso key={a} tom="atencao" texto={a} />
      ))}
    </div>
  );
}

export function avisoDasFalhas(falhas: readonly string[] | undefined, onde: string): string | null {
  if (!falhas || !falhas.length) return null;
  return `Na última coleta, ${falhas.length === 1 ? "uma consulta extra falhou" : `${falhas.length} consultas extras falharam`} (${falhas.join("; ")}): os campos que vêm dela aparecem como "sem dado" ${onde}, e o número que depende deles diz isso.`;
}

export function MaisLinhas({ mostrando, total, mais }: { mostrando: number; total: number; mais?: () => void }) {
  if (total <= 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-xs text-slate-500 dark:text-slate-400">
      <span>
        mostrando {int(Math.min(mostrando, total))} de {int(total)}
      </span>
      {mais && mostrando < total && (
        <button type="button" onClick={mais} className={botao("calmo", "pequeno")}>
          mostrar mais {int(Math.min(500, total - mostrando))}
        </button>
      )}
    </div>
  );
}

export function Escolha<T extends string>({ valor, opcoes, mudar, rotulo }: { valor: T; opcoes: { id: T; rotulo: string; title?: string }[]; mudar: (v: T) => void; rotulo?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {rotulo && <span className="text-xs text-slate-500 dark:text-slate-400">{rotulo}</span>}
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          title={o.title}
          onClick={() => mudar(o.id)}
          className={botaoMiudo(o.id === valor)}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

export interface PeriodoDoLeadTime {
  de: string;
  ate: string;
  por: "pedido" | "comprometida";
}
export const SEM_PERIODO: PeriodoDoLeadTime = { de: "", ate: "", por: "pedido" };

export const temPeriodo = (p: PeriodoDoLeadTime) => !!(p.de || p.ate);

const dataIso = (v: string | null | undefined) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") ? (v as string) : "");

export function periodoValido(v: { de?: string | null; ate?: string | null; periodo?: string | null } | undefined): PeriodoDoLeadTime {
  const de = dataIso(v?.de);
  const ate = dataIso(v?.ate);
  return { de, ate, por: (de || ate) && v?.periodo === "comprometida" ? "comprometida" : "pedido" };
}

export const extraDoPeriodo = (p: PeriodoDoLeadTime): Extra =>
  temPeriodo(p) ? { de: p.de || null, ate: p.ate || null, periodo: p.por === "pedido" ? null : p.por } : {};

export type EscopoDoLeadTime = "producao" | "tudo";
export const ESCOPO_PADRAO: EscopoDoLeadTime = "producao";

export const escopoValido = (v: string | null | undefined): EscopoDoLeadTime => (v === "tudo" ? "tudo" : "producao");

export const familiasDoEscopo = (e: EscopoDoLeadTime): ("700" | "711")[] => (e === "producao" ? ["700"] : ["700", "711"]);

export const rotuloDoEscopo = (e: EscopoDoLeadTime) => (e === "producao" ? "só produção (item 700)" : "produção e distribuição (itens 700 e 711)");

export const extraDoCliente = (p: PeriodoDoLeadTime, e: EscopoDoLeadTime): Extra => ({ familia: e === "producao" ? "700" : null, ...extraDoPeriodo(p) });

export const mesNoPeriodo = (mes: string, p: PeriodoDoLeadTime) => (!p.de || mes >= p.de.slice(0, 7)) && (!p.ate || mes <= p.ate.slice(0, 7));

export const trechoDoPeriodo = (p: PeriodoDoLeadTime) =>
  p.de && p.ate ? `de ${dataCurta(p.de)} a ${dataCurta(p.ate)}` : p.de ? `a partir de ${dataCurta(p.de)}` : `até ${dataCurta(p.ate)}`;

const ultimoDia = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, "0")}`;
};

function atalhosDoPeriodo(hoje: string): { rotulo: string; de: string; ate: string }[] {
  const [anterior, corrente] = mesesAte(hoje, 2);
  const tres = mesesAte(hoje, 3)[0];
  if (!corrente) return [];
  return [
    { rotulo: "este mês", de: `${corrente}-01`, ate: hoje },
    { rotulo: "mês passado", de: `${anterior}-01`, ate: ultimoDia(anterior) },
    { rotulo: "últimos 3 meses", de: `${tres}-01`, ate: hoje },
  ];
}

export function BarraDoPeriodo({
  periodo,
  mudar,
  hoje,
  escopo,
  mudarEscopo,
  escopoVale = true,
}: {
  periodo: PeriodoDoLeadTime;
  mudar: (p: PeriodoDoLeadTime) => void;
  hoje: string;
  escopo: EscopoDoLeadTime;
  mudarEscopo: (e: EscopoDoLeadTime) => void;

  escopoVale?: boolean;
}) {
  const meses = [...mesesAte(hoje, 13)].reverse();
  const mesInteiro = meses.find((m) => periodo.de === `${m}-01` && periodo.ate === ultimoDia(m)) ?? "";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-slate-50 px-3 py-2 dark:bg-slate-900/50">
      {escopoVale ? (
        <Escolha
          rotulo="Itens"
          valor={escopo}
          mudar={mudarEscopo}
          opcoes={[
            { id: "producao", rotulo: "só produção (700)", title: "Só os itens fabricados (700). O 711 sai de todas as contas do lado do cliente." },
            { id: "tudo", rotulo: "produção + revenda", title: "Os itens fabricados e os de revenda, cada família com o próprio número." },
          ]}
        />
      ) : (
        <span className="text-xs text-slate-500 dark:text-slate-400" title="A escolha dos itens vale para as sub-abas do cliente; volta a valer ao sair daqui.">
          Itens: as OPs são sempre produção (700)
        </span>
      )}
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Período</span>
      <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
        de
        <input type="date" value={periodo.de} max={periodo.ate || undefined} onChange={(e) => mudar({ ...periodo, de: e.target.value })} className={`${INPUT} w-auto`} />
      </label>
      <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
        até
        <input type="date" value={periodo.ate} min={periodo.de || undefined} onChange={(e) => mudar({ ...periodo, ate: e.target.value })} className={`${INPUT} w-auto`} />
      </label>
      <Escolha
        rotulo="pela data"
        valor={periodo.por}
        mudar={(por) => mudar({ ...periodo, por })}
        opcoes={[
          { id: "pedido", rotulo: "do pedido", title: "Quando entrou: o item de pedido pela implantação no ERP, a OP pela emissão." },
          { id: "comprometida", rotulo: "comprometida", title: "A data contra a qual cada um é julgado: o item pela data comprometida (a dos Ajustes das réguas), a OP pela data do PCP." },
        ]}
      />
      <div className="flex flex-wrap items-center gap-1">
        {atalhosDoPeriodo(hoje).map((a) => (
          <button key={a.rotulo} type="button" className={botaoMiudo(periodo.de === a.de && periodo.ate === a.ate)} onClick={() => mudar({ ...periodo, de: a.de, ate: a.ate })}>
            {a.rotulo}
          </button>
        ))}
        <div className="w-36">
          <ComboBox
            opcoes={[{ value: "", label: "um mês…" }, ...meses.map((m) => ({ value: m, label: mesBr(m) }))]}
            valor={mesInteiro}
            onChange={(m) => {
              if (m) mudar({ ...periodo, de: `${m}-01`, ate: ultimoDia(m) });
            }}
          />
        </div>
        {temPeriodo(periodo) && (
          <button type="button" className={botaoMiudo(false)} onClick={() => mudar(SEM_PERIODO)}>
            limpar (12 meses)
          </button>
        )}
      </div>
      <span className="w-full text-[11px] text-slate-400">
        {temPeriodo(periodo)
          ? "Vale para todas as sub-abas: o que tem a data fora do período sai de todas as contas. Na OP, a data do pedido é a emissão e a comprometida é a data do PCP."
          : "Sem período: os 12 meses do retrato do ERP (as OPs, 400 dias). O padrão é a data do pedido."}
      </span>
    </div>
  );
}

export function LegendaDoPeriodo({
  periodo,
  lado,
  escopo = ESCOPO_PADRAO,
  dataPcp = "primeira",
  semPeriodo,
}: {
  periodo: PeriodoDoLeadTime;
  lado: "cliente" | "producao" | "ambos";
  escopo?: EscopoDoLeadTime;
  dataPcp?: OpcoesDaProducaoNaTela["dataPcp"];
  semPeriodo?: string;
}) {
  const doCliente = periodo.por === "pedido" ? "os itens com a data do pedido (implantação)" : "os itens com a data comprometida";
  const daProducao = periodo.por === "pedido" ? "as OPs com a emissão" : `as OPs com a ${dataPcp === "primeira" ? "primeira" : "última"} data do PCP`;
  const quem = lado === "cliente" ? doCliente : lado === "producao" ? daProducao : `${doCliente} e ${daProducao}`;
  const itens = lado === "producao" ? "OPs de produto acabado (a OP é sempre produção)" : lado === "ambos" ? `${rotuloDoEscopo(escopo)} do lado do cliente; OPs de produto acabado do lado da produção` : rotuloDoEscopo(escopo);
  return (
    <p className="text-xs text-slate-600 dark:text-slate-300">
      <span className="font-medium">Período:</span>{" "}
      {temPeriodo(periodo) ? `${quem} ${trechoDoPeriodo(periodo)}.` : semPeriodo ?? "sem filtro de data, os 12 meses do retrato do ERP."}{" "}
      <span className="font-medium">Itens:</span> {itens}.
    </p>
  );
}

export function SemDado({ porque }: { porque?: string }) {
  return (
    <span className="text-slate-300 dark:text-slate-600" title={porque}>
      sem dado
    </span>
  );
}
