"use client";

import EstadoDoErp from "@/components/ui/EstadoDoErp";

import { Carregando } from "@/components/ui/base";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { buscarJson } from "@/lib/buscar";
import {
  duracaoEmTexto,
  etapaDeAgora,
  previsaoDaLinha,
  type EtapaGargalo,
  type LinhaRastreada,
} from "@/lib/pcp/rastrear";
import { saldoPorDepositoEmTexto } from "@/lib/dw/producao";

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

const contaPorDeposito = (s: Record<string, number> | null | undefined) =>
  saldoPorDepositoEmTexto(s, fmt);

function diaCurto(iso: string | null): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}`;
}

function quando(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Resposta = {
  ok: boolean;
  mensagem?: string;
  oQueFazer?: string;
  busca: string;
  linhas: LinhaRastreada[];
  truncado: boolean;
  achadas: number;
  clientes: { cliente: string; pedidos: number; linhas: number; pecas: number; vencidas: number }[];
  resumo: {
    pedidos: number; itens: number; pecas: number;
    vencidas: number; rastreaveis: number; semProgramacao: boolean;

    comSaldo?: boolean;
  };
  janela: { diasAtras: number; diasAdiante: number };
  importadoEm: string | null;
  lidoEm: string;
  validadeMin: number;
};

const VINCULO: Record<
  LinhaRastreada["vinculo"],
  { rotulo: string; classe: string; explica: string }
> = {
  confirmada: {
    rotulo: "confirmado",
    classe: "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300",
    explica: "alguém da expedição confirmou esta OP para este pedido. Não é palpite.",
  },
  automatica: {
    rotulo: "vínculo automático",
    classe: "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300",
    explica:
      "a mesma conta da Carteira e das Entregas pendentes: no mesmo item, o pedido que entrou primeiro fica com a OP que termina primeiro. Vincular à mão na Carteira substitui.",
  },
  alta: {
    rotulo: "vínculo forte",
    classe: "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300",
    explica:
      "uma única OP aberta do mesmo item, com quantidade compatível com o pedido. É inferência, não o ERP.",
  },
  ambigua: {
    rotulo: "vínculo ambíguo",
    classe: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    explica:
      "mais de uma OP do item cabe no tamanho do pedido. Escolher uma seria inventar a data.",
  },
  fraca: {
    rotulo: "vínculo fraco",
    classe: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    explica:
      "há OP do item, mas nenhuma com quantidade compatível. Pode ser outra encomenda do mesmo material.",
  },
  nenhuma: {
    rotulo: "sem OP aberta",
    classe: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300",
    explica: "item fabricado sem nenhuma OP aberta no ERP. Ou não foi liberado, ou já foi feito.",
  },
  estoque: {
    rotulo: "de estoque",
    classe: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    explica:
      "item de prateleira (711). Não tem OP por definição: sai do saldo, não da produção.",
  },
};

function Caminho({
  etapas,
  gargalo,
  agora,
}: {
  etapas: EtapaGargalo[];
  gargalo: EtapaGargalo | null;
  agora: Date;
}) {
  const atual = etapaDeAgora(etapas, agora);
  return (
    <div className="space-y-1">
      {etapas.map((e) => {
        const ehGargalo = gargalo?.seq === e.seq;
        const ehAtual = atual?.etapa.seq === e.seq;
        const largura = e.fatia === null ? 0 : Math.max(2, Math.round(e.fatia * 100));
        return (
          <div key={e.seq} className="flex items-center gap-2 text-xs">
            <span className="w-8 shrink-0 text-right font-mono text-slate-400">{e.seq}</span>
            <span
              className={`w-40 shrink-0 truncate ${
                ehGargalo
                  ? "font-semibold text-rose-700 dark:text-rose-400"
                  : "text-slate-700 dark:text-slate-200"
              }`}
              title={`${e.maquina} (${e.centro})`}
            >
              {e.maquina}
              {ehAtual && (
                <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] font-medium text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                  {atual?.jaComecou ? "agora" : "próxima"}
                </span>
              )}
            </span>
            <span className="hidden h-2 min-w-[80px] flex-1 rounded bg-slate-100 sm:block dark:bg-slate-800">
              <span
                className={`block h-2 rounded ${
                  e.motivo === "fila"
                    ? "bg-amber-400 dark:bg-amber-500"
                    : "bg-teal-400 dark:bg-teal-500"
                }`}
                style={{ width: `${largura}%` }}
              />
            </span>
            <span className="w-28 shrink-0 text-right tabular-nums text-slate-500 dark:text-slate-400">
              {e.consumoMin === null ? "sem data" : duracaoEmTexto(e.consumoMin)}
            </span>
            <span className="w-36 shrink-0 text-right text-slate-400">
              {e.esperaMin === null || e.processoMin === null ? (
                "—"
              ) : (
                <>
                  fila {duracaoEmTexto(e.esperaMin)} · roda {duracaoEmTexto(e.processoMin)}
                </>
              )}
            </span>
            {e.sobreposta && (
              <span
                className="shrink-0 text-rose-600 dark:text-rose-400"
                title="o cronograma do ERP manda esta etapa começar antes de a anterior terminar. A fábrica não faz isso."
              >
                ⚠️
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ItemDoPedido({
  l,
  agora,
  comSaldo,
}: {
  l: LinhaRastreada;
  agora: Date;

  comSaldo: boolean;
}) {
  const v = VINCULO[l.vinculo];
  const rastreada = Boolean(l.op) && l.estado !== "sem-op";

  return (
    <div className="border-t border-slate-100 px-4 py-3 first:border-0 dark:border-slate-800/60">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {l.descricao || l.item}
        </span>
        <span className="font-mono text-xs text-slate-400">{l.item}</span>
        <span className="tabular-nums text-sm text-slate-700 dark:text-slate-200">
          {fmt(l.qtde)} pç
        </span>
        {l.atendida > 0 && (
          <span className="text-xs text-slate-400">
            já saíram {fmt(l.atendida)} de {fmt(l.pedida)} pç
          </span>
        )}
        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${v.classe}`} title={v.explica}>
          {v.rotulo}
        </span>
        {l.op && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">OP {l.op}</span>
        )}
      </div>

      {rastreada && l.qtdOrdem !== null && l.qtdOrdem > 0 && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Apontado no ERP: <strong>{fmt(l.produzida ?? 0)}</strong> de {fmt(l.qtdOrdem)} pç da OP
          <span className="text-slate-400"> (isto é apontamento de chão de fábrica, não previsão)</span>

          {l.pronta && (
            <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
              já produziu o que este pedido pede
            </span>
          )}
        </p>
      )}

      {l.estado === "produzindo" && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Fim da produção:{" "}
              <strong className="text-slate-800 dark:text-slate-100">{quando(l.fimProducao)}</strong>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Com a revisão final:{" "}
              <strong className="text-slate-800 dark:text-slate-100">
                {quando(l.fimComRevisao)}
              </strong>
            </span>
            <span className="text-slate-400">promessa na OP: {l.entregaDaOp || "sem data"}</span>
          </div>

          {l.gargalo ? (
            <div className="rounded border border-rose-200 bg-rose-50/60 px-3 py-2 dark:border-rose-900/50 dark:bg-rose-500/5">
              <p className="text-xs text-rose-900 dark:text-rose-200">
                <strong className="uppercase tracking-wide">Gargalo:</strong>{" "}
                <strong>{l.gargalo.maquina}</strong> segura{" "}
                <strong>{duracaoEmTexto(l.gargalo.consumoMin)}</strong>
                {l.gargalo.fatia !== null && (
                  <> ({Math.round(l.gargalo.fatia * 100)}% do prazo desta OP)</>
                )}
                {l.gargalo.motivo === "fila" ? (
                  <>
                    , e <strong>{duracaoEmTexto(l.gargalo.esperaMin)}</strong> disso é fila. O
                    material fica parado esperando a máquina liberar, então reordenar a fila dela
                    antecipa este pedido.
                  </>
                ) : (
                  <>
                    , e a maior parte é a própria operação rodando. Reordenar a fila desta máquina
                    não antecipa este pedido.
                  </>
                )}
              </p>
              {l.empate && (
                <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
                  ⚠️ Há mais de uma etapa empatada no topo. Destravar só esta não muda a data.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              O motor não conseguiu datar nenhuma etapa desta OP, então não há gargalo a apontar.
            </p>
          )}

          <Caminho etapas={l.etapas} gargalo={l.gargalo} agora={agora} />

          {l.temSobreposicao && (
            <p className="text-xs text-rose-600 dark:text-rose-400">
              ⚠️ O cronograma do ERP se contradiz nesta OP: alguma etapa começa antes de a
              anterior terminar. A data acima já respeita a precedência, mas a programação
              original não.
            </p>
          )}
        </div>
      )}

      {l.estado === "so-revisao" && (
        <p className="mt-2 rounded border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/50 dark:bg-amber-500/5 dark:text-amber-200">
          <strong>Material pronto, só falta revisar.</strong> Nenhuma máquina de produção sobrou no
          roteiro desta OP. Ela está na fila de{" "}
          {l.revisoras.length ? l.revisoras.join(", ") : "uma revisora"}, e as três revisoras rodam
          em paralelo, por isso não há data de fila aqui.
        </p>
      )}

      {l.estado === "fora-da-programacao" && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          A OP {l.op} existe no ERP mas não está na programação importada. Ou ela ainda não foi
          sequenciada, ou a importação é anterior à liberação dela.
        </p>
      )}

      {l.estado === "sem-op" && (
        <div className="mt-2 space-y-1.5 text-xs">
          <p className="text-slate-600 dark:text-slate-300">{v.explica}</p>

          {l.vinculo === "estoque" &&
            (l.estoquePro === null && !comSaldo ? (

              <p className="text-slate-500 dark:text-slate-400">
                O saldo de estoque não foi lido agora, então não dá para dizer se sai hoje.
              </p>
            ) : l.pronta ? (
              <p className="rounded border border-teal-200 bg-teal-50/60 px-3 py-2 text-teal-900 dark:border-teal-800/50 dark:bg-teal-500/5 dark:text-teal-200">

                <strong>Sai do estoque.</strong> Há {fmt(l.estoquePro ?? 0)} pç do item
                disponíveis para os {fmt(l.qtde)} pç deste pedido
                {contaPorDeposito(l.estoquePorDeposito) &&
                  ` (${contaPorDeposito(l.estoquePorDeposito)})`}
                .{" "}
                <span className="text-teal-800/80 dark:text-teal-300/80">
                  O saldo é do item, não deste pedido: ele pode servir a mais de uma entrega.
                  {l.estoquePorDeposito?.DST ? " Parte dele está no DST, o depósito da distribuidora." : ""}
                </span>
              </p>
            ) : (

              <p className="rounded border border-amber-200 bg-amber-50/60 px-3 py-2 text-amber-900 dark:border-amber-800/50 dark:bg-amber-500/5 dark:text-amber-200">
                <strong>
                  {(l.estoquePro ?? 0) > 0
                    ? "Sai só em parte do estoque."
                    : "Não há saldo para vender."}
                </strong>{" "}
                Nos depósitos de venda (PRO, FAB e DST) há {fmt(l.estoquePro ?? 0)} pç contra{" "}
                {fmt(l.qtde)} pç pedidos
                {contaPorDeposito(l.estoquePorDeposito) &&
                  ` (${contaPorDeposito(l.estoquePorDeposito)})`}
                .{" "}
                <span className="text-amber-800/80 dark:text-amber-300/80">
                  Esta conta <strong>não olha</strong> o que está em CQ/CQV/CQL/CQD (esperando a
                  qualidade liberar), em FE2/FE1/FE3 (fora de especificação) nem em EXP/DOC (expedição).
                </span>
              </p>
            ))}

          {l.convergem && l.previsaoDasCandidatas[0]?.soRevisao && (
            <p className="rounded border border-teal-200 bg-teal-50/60 px-3 py-2 text-teal-900 dark:border-teal-800/50 dark:bg-teal-500/5 dark:text-teal-200">
              Não dá para dizer qual das OPs é a deste pedido, mas{" "}
              <strong>todas as candidatas já estão prontas e só esperam revisão</strong>. A
              resposta não depende de acertar qual é.
            </p>
          )}
          {l.convergem && l.previsaoDasCandidatas[0]?.fim && (
            <p className="rounded border border-teal-200 bg-teal-50/60 px-3 py-2 text-teal-900 dark:border-teal-800/50 dark:bg-teal-500/5 dark:text-teal-200">
              Não dá para dizer qual das OPs é a deste pedido, mas{" "}
              <strong>todas terminam em {quando(l.previsaoDasCandidatas[0].fim)}</strong>. A
              resposta não depende de acertar qual é.
            </p>
          )}
          {!l.convergem && l.janelaPrevista && (
            <p className="rounded border border-amber-200 bg-amber-50/60 px-3 py-2 text-amber-900 dark:border-amber-800/50 dark:bg-amber-500/5 dark:text-amber-200">
              As candidatas terminam em datas diferentes, então o que dá para dizer é uma janela:
              entre <strong>{diaCurto(l.janelaPrevista.de)}</strong> e{" "}
              <strong>{diaCurto(l.janelaPrevista.ate)}</strong>, conforme qual OP for a deste
              pedido.
            </p>
          )}

          {l.candidatas.length > 0 && (
            <p className="text-slate-500 dark:text-slate-400">
              {l.candidatas.length === 1 ? "Candidata: " : "Candidatas: "}
              {l.candidatas.map((c) => {
                const p = l.previsaoDasCandidatas.find((x) => x.op === c.op);
                return (
                  <span key={c.op} className="mr-3 font-mono">
                    {c.op}
                    <span className="text-slate-400">
                      {" "}
                      ({fmt(c.qtdOrdem)} pç
                      {p?.soRevisao
                        ? ", só falta revisar"
                        : p?.fim
                          ? `, ${quando(p.fim)}`
                          : ", fora da programação"}
                      )
                    </span>
                  </span>
                );
              })}
            </p>
          )}
          {l.candidatas.length > 0 && !l.convergem && !l.janelaPrevista && (
            <p className="text-slate-400">
              Nenhuma data única é mostrada de propósito: escolher uma candidata seria inventá-la.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Rastrear() {
  const acesso = useAcessoDaTela("pcp.rastrear", ["admin"]);
  const [texto, setTexto] = useState("");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [agora, setAgora] = useState(() => new Date());
  const ultimaBusca = useRef("");

  const buscar = useCallback(async (q: string, recalcular = false) => {
    ultimaBusca.current = q;
    setCarregando(true);
    setErro(null);
    const url = `/api/pcp/rastrear?busca=${encodeURIComponent(q)}${recalcular ? "&recalcular=1" : ""}`;
    const r = await buscarJson<Resposta>(url);

    if (ultimaBusca.current !== q) return;
    setCarregando(false);
    setAgora(new Date());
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

  /* eslint-disable react-hooks/set-state-in-effect */
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    buscar("");
  }, [buscar]);

  useEffect(() => {
    const t = setTimeout(() => buscar(texto.trim()), 350);
    return () => clearTimeout(t);
  }, [texto, buscar]);

  const pedidos = useMemo(() => {
    if (!dados) return [];
    const mapa = new Map<string, { pedido: string; cliente: string; entrega: string; linhas: LinhaRastreada[] }>();
    for (const l of dados.linhas) {
      const chave = `${l.pedido}|${l.cliente}`;
      const a = mapa.get(chave) ?? { pedido: l.pedido, cliente: l.cliente, entrega: l.entrega, linhas: [] };
      if (l.entrega < a.entrega) a.entrega = l.entrega;
      a.linhas.push(l);
      mapa.set(chave, a);
    }
    return [...mapa.values()].sort((a, b) => (a.entrega < b.entrega ? -1 : a.entrega > b.entrega ? 1 : 0));
  }, [dados]);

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

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="cliente ou número do pedido (busca por trecho)"
          className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        {texto && (
          <button
            onClick={() => setTexto("")}
            className="text-xs text-slate-500 underline hover:text-slate-700 dark:hover:text-slate-300"
          >
            limpar
          </button>
        )}
        <button
          onClick={() => buscar(texto.trim(), true)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          title="ignora o dado guardado e vai buscar tudo de novo no ERP"
        >
          recarregar do ERP
        </button>
        {carregando && <span className="text-xs text-slate-400">buscando…</span>}
      </div>

      {erro && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-5 py-4 dark:border-red-800/60 dark:bg-red-500/10">
          <p className="text-sm font-semibold text-red-800 dark:text-red-300">
            Não consegui montar a resposta
          </p>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300/90">{erro}</p>
          <p className="mt-2 text-xs text-red-700/80 dark:text-red-300/70">
            Nenhum número é mostrado sem fonte. Prefiro dizer que falhou a mostrar uma lista
            incompleta que pareceria completa.
          </p>
        </div>
      )}

      {dados?.ok && (
        <p className="rounded-lg border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs text-teal-800 dark:border-teal-700/50 dark:bg-teal-500/10 dark:text-teal-300">
          Estoque disponível para venda = <strong>PRO + FAB + DST</strong>.{" "}
          <span className="text-teal-700/80 dark:text-teal-400/80">
            O que a conta ainda <strong>não</strong> olha: CQ/CQV/CQL/CQD (esperando a qualidade),
            FE2/FE1/FE3 (fora de especificação), EXP/DOC (expedição) e os depósitos que não
            são produto para vender (MAP, ALM, QUI, MST, SEG, RDB, REV).
          </span>
        </p>
      )}

      {dados?.resumo.semProgramacao && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
          Não há programação importada. Sem ela existe o pedido, mas não existe o roteiro: dá para
          dizer o que foi pedido e o que já saiu, nunca por onde o material ainda passa.
        </p>
      )}

      {dados && !dados.busca && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {fmt(dados.resumo.itens)} linhas de pedido em aberto, {fmt(dados.resumo.pedidos)}{" "}
            pedidos, {fmt(dados.resumo.pecas)} pç a embarcar.{" "}
            {dados.resumo.vencidas > 0 && (
              <strong className="text-rose-700 dark:text-rose-400">
                {dados.resumo.vencidas} já passaram da data e continuam abertas.
              </strong>
            )}
          </p>
          <p className="text-xs text-slate-400">
            Escolha um cliente, ou digite o número do pedido na busca acima.
          </p>
          <div className="flex flex-wrap gap-2">
            {dados.clientes.slice(0, 40).map((c) => (
              <button
                key={c.cliente}
                onClick={() => setTexto(c.cliente)}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-600 dark:hover:text-teal-400"
              >
                {c.cliente}
                <span className="ml-1 text-slate-400">
                  {c.pedidos} ped · {fmt(c.pecas)} pç
                </span>
                {c.vencidas > 0 && (
                  <span className="ml-1 text-rose-600 dark:text-rose-400">
                    · {c.vencidas} venc
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {dados && dados.busca && !carregando && pedidos.length === 0 && (
        <p className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhum pedido em aberto com &ldquo;{dados.busca}&rdquo; na janela de{" "}
          {dados.janela.diasAtras} dias atrás até {dados.janela.diasAdiante} dias à frente. Pedido
          já embarcado por inteiro, cancelado, ou com entrega fora dessa janela não aparece aqui.
        </p>
      )}

      {dados && dados.busca && pedidos.length > 0 && (
        <>
          <p className="text-xs text-slate-400">
            {dados.achadas} linha{dados.achadas === 1 ? "" : "s"} em {pedidos.length} pedido
            {pedidos.length === 1 ? "" : "s"}
            {dados.truncado && ` (mostrando as primeiras ${dados.linhas.length}, refine a busca)`}
          </p>

          <div className="space-y-4">
            {pedidos.map((p) => {

              const partes = p.linhas.map(previsaoDaLinha);
              const semResposta = partes.filter((x) => x.tipo === "sem").length;
              const comJanela = partes.filter((x) => x.tipo === "janela").length;
              const datas = partes.map((x) => x.iso).filter(Boolean).sort() as string[];
              const maisTarde = datas.length ? datas[datas.length - 1] : null;
              const vencido = p.linhas.some((l) => l.vencida);
              return (
                <div
                  key={`${p.pedido}|${p.cliente}`}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {p.cliente || "cliente não informado"}
                    </span>
                    <span className="font-mono text-sm text-slate-600 dark:text-slate-300">
                      pedido {p.pedido || "sem número"}
                    </span>
                    <span
                      className={`text-sm ${
                        vencido
                          ? "font-medium text-rose-700 dark:text-rose-400"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      entrega {diaCurto(p.entrega)}
                      {vencido && " (vencida)"}
                    </span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      {fmt(p.linhas.reduce((s, l) => s + l.qtde, 0))} pç em {p.linhas.length} item
                      {p.linhas.length === 1 ? "" : "s"}
                    </span>
                    <span className="ml-auto text-xs">
                      {semResposta > 0 ? (
                        <span className="text-amber-700 dark:text-amber-400">
                          {semResposta} de {p.linhas.length}{" "}
                          {semResposta === 1 ? "item sem resposta" : "itens sem resposta"}, então o
                          pedido inteiro não tem data
                        </span>
                      ) : maisTarde ? (
                        <span className="text-slate-600 dark:text-slate-300">
                          {comJanela > 0 ? "o pedido inteiro sai até " : "previsão do pedido inteiro: "}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {quando(maisTarde)}
                          </strong>
                        </span>
                      ) : (
                        <span className="text-teal-700 dark:text-teal-400">
                          todos os itens já estão prontos
                        </span>
                      )}
                    </span>
                  </div>
                  {p.linhas.map((l) => (
                    <ItemDoPedido
                      key={`${l.item}|${l.entrega}`}
                      l={l}
                      agora={agora}

                      comSaldo={dados.resumo.comSaldo !== false}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}

      {dados && (
        <div className="space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-400 dark:border-slate-800">
          <p>
            Pedidos e OPs lidos no ERP em{" "}
            {new Date(dados.lidoEm).toLocaleString("pt-BR")} (guardado por {dados.validadeMin} min;
            a base do ERP carrega de hora em hora). Roteiro calculado sobre a programação importada
            {dados.importadoEm ? ` em ${new Date(dados.importadoEm).toLocaleString("pt-BR")}` : ""}.{" "}
            <EstadoDoErp corpo={dados} />
          </p>
          <p>
            A posição na fábrica é o <strong>cronograma</strong> calculado sobre a fila do ERP,
            não apontamento de chão de fábrica. O que é apontamento de verdade está escrito como
            tal em cada item.
          </p>
          <p>
            O vínculo entre pedido e OP <strong>não existe no ERP</strong> e é inferido por item
            e quantidade. Cada linha mostra a força do vínculo, e onde ele é fraco a tela não mostra
            data.
          </p>
        </div>
      )}
    </div>
  );
}
