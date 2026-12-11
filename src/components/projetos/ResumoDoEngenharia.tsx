"use client";

import { useEntreguesHoje } from "@/lib/projetos/useEntreguesHoje";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CaixaDeCabecalho, botaoMiudo } from "@/components/ui/base";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { usePermissoes } from "@/lib/perfil/usePermissoes";
import { recursoIdPorCaminho } from "@/lib/perfil/catalogo";
import { useFilaDaProgramacao } from "@/lib/projetos/useFilaDaProgramacao";
import { useCapacidade } from "@/lib/projetos/useCapacidade";
import { dividirEmDias } from "@/lib/projetos/diasDaFila";
import { hojeLocal, situacaoDoPrazo } from "@/lib/projetos/fila";
import { ESTADOS, ehDemandaInterna, type Estado } from "@/lib/projetos/tipos";
import {
  DIAS_PARA_COBRAR,
  DIAS_PARA_DECIDIR,
  faixaComOCliente,
  mesDe,
  resumoDoAno,
  type ResumoDoAno,
} from "@/lib/projetos/cabecalhoDoEngenharia";
import { resumoDasRespostas, type ResumoDasRespostas } from "@/lib/projetos/respostaDoCliente";
import {
  JANELAS_DA_MEDIA,
  JANELA_PADRAO,
  janelaDe,
  mediasDoEngenharia,
  serieDoEngenharia,
  type JanelaDaMedia,
  type MediasDoEngenharia,
} from "@/lib/projetos/mediasDoEngenharia";
import { lerCabecalhoDoEngenharia, type LidoNoCabecalho } from "@/lib/projetos/lerCabecalhoDoEngenharia";
import { enderecoDoAguardandoRetorno, veOCabecalhoDoEngenharia } from "@/lib/projetos/inicioDoEngenharia";
import type { DiaES } from "@/lib/dw/producao";

type Tom = "ruim" | "atencao" | "bom" | "trabalho";

const fmt = (n: number) => n.toLocaleString("pt-BR");
const umaCasa = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const plural = (n: number, um: string, varios: string) => `${fmt(n)} ${n === 1 ? um : varios}`;

function corDoTom(tom: Tom | undefined, zero: boolean): string {
  if (zero) return "text-slate-400 dark:text-slate-500";
  if (tom === "ruim") return "text-rose-700 dark:text-rose-400";
  if (tom === "atencao") return "text-amber-700 dark:text-amber-400";
  if (tom === "bom") return "text-emerald-700 dark:text-emerald-400";
  if (tom === "trabalho") return "text-teal-700 dark:text-teal-400";
  return "text-slate-900 dark:text-slate-100";
}

function Miolo({ titulo, valor, sufixo, cor }: { titulo: ReactNode; valor: string; sufixo: ReactNode; cor: string }) {
  return (
    <>
      <div className="truncate text-[0.7rem] leading-4 text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className="flex min-w-0 items-baseline gap-1.5">
        <span className={`shrink-0 text-xl leading-7 font-bold tabular-nums ${cor}`}>{valor}</span>
        <span className="min-w-0 truncate text-[0.7rem] leading-4 text-slate-400">{sufixo}</span>
      </div>
    </>
  );
}

function Numero({
  titulo,
  valor,
  sufixo,
  explica,
  tom,
  href,
  podeAbrir,
}: {
  titulo: string;
  valor: string | number;
  sufixo: ReactNode;
  explica: string;
  tom?: Tom;
  href: string;
  podeAbrir: (href: string) => boolean;
}) {
  const texto = typeof valor === "number" ? fmt(valor) : valor;
  const miolo = <Miolo titulo={titulo} valor={texto} sufixo={sufixo} cor={corDoTom(tom, valor === 0)} />;
  const title = `${titulo}: ${texto}. ${explica}`;
  if (!podeAbrir(href)) return <div className="min-w-0 px-1.5 py-1" title={title}>{miolo}</div>;
  return (
    <Link href={href} title={title} className="block min-w-0 rounded-md px-1.5 py-1 transition hover:bg-slate-50 dark:hover:bg-slate-900">
      {miolo}
    </Link>
  );
}

function Titulo({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <h2 className="truncate px-2 text-[0.7rem] leading-5 font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400" title={title}>
      {children}
    </h2>
  );
}

export default function ResumoDoEngenharia() {
  const { carregado, podeVer } = usePermissoes();
  if (!carregado || !veOCabecalhoDoEngenharia(podeVer)) return null;
  return <Cabecalho podeVer={podeVer} />;
}

export interface DadosDoQuadro {
  hoje: string;
  fila: { naFila: number; desenvolvendo: number; atrasadas: number; venceHoje: number; urgentes: number };
  dia: { data: string; feitas: number; cabem: number };

  prontas: number;
  comCliente: number;
  cobrar: number;
  decidir: number;
  ano: ResumoDoAno;
  resposta: ResumoDasRespostas;
  solicitacoesAbertas: number | null;
  serie: DiaES[];
  medias: MediasDoEngenharia;
  erro: string | null;
}

function Cabecalho({ podeVer }: { podeVer: (recurso: string) => boolean }) {
  const hoje = hojeLocal();

  const entreguesHoje = useEntreguesHoje();
  const inicioDoAno = `${hoje.slice(0, 4)}-01-01`;
  const prog = useFilaDaProgramacao();
  const cap = useCapacidade();
  const [lido, setLido] = useState<LidoNoCabecalho | null>(null);
  const [janela, setJanela] = useState<JanelaDaMedia>(JANELA_PADRAO);

  useEffect(() => {
    let vivo = true;
    void lerCabecalhoDoEngenharia(criarClienteNavegador(), hoje).then((r) => {
      if (vivo) setLido(r);
    });
    return () => {
      vivo = false;
    };
  }, [hoje]);

  const podeAbrir = (href: string) => {
    const recurso = recursoIdPorCaminho(href.split("?")[0]);
    return recurso === "" || podeVer(recurso);
  };

  const fila = useMemo(() => {
    const aberto = (e: Estado) => ESTADOS[e].aberto;
    const etapa = (e: Estado) => prog.fila.filter((f) => f.estado === e);
    const dev = etapa("desenvolvendo");
    const prazo = (s: string) => dev.filter((f) => situacaoDoPrazo(f, hoje, aberto) === s).length;
    return {
      naFila: etapa("aguardando").length,
      desenvolvendo: dev.length,
      atrasadas: prazo("atrasada"),
      venceHoje: prazo("hoje"),
      urgentes: dev.filter((f) => f.urgente).length,
    };
  }, [prog.fila, hoje]);

  const dia = useMemo(() => {
    const emDias = dividirEmDias(prog.fila, cap.capacidade, cap.cortes, { de: hoje, feriados: prog.feriados, entreguesHoje });
    const d = emDias.dias[0];
    if (d) return { data: d.data, feitas: d.fichas.length, cabem: d.capacidade };
    return { data: hoje, feitas: 0, cabem: cap.capacidade.excecoes.get(hoje) ?? cap.capacidade.padrao };
  }, [prog.fila, prog.feriados, cap.capacidade, cap.cortes, hoje, entreguesHoje]);

  const n = useMemo(() => {
    if (!lido) return null;
    const comCliente = lido.fichas.filter((f) => f.estado === "aguardando_retorno");
    const faixa = (x: string) => comCliente.filter((f) => faixaComOCliente(f, hoje) === x).length;
    return {
      prontas: lido.fichas.filter((f) => f.estado === "aguardando_envio").length,
      comCliente: comCliente.length,
      cobrar: faixa("cobrar"),
      decidir: faixa("decidir"),
      ano: resumoDoAno(lido.fichas, hoje),
      resposta: resumoDasRespostas(lido.fichas.filter((f) => !ehDemandaInterna(f) && (f.enviada_em ?? "").slice(0, 10) >= inicioDoAno && (f.enviada_em ?? "").slice(0, 10) <= hoje)),
    };
  }, [lido, hoje, inicioDoAno]);

  const ritmo = useMemo(() => {
    if (!lido) return null;
    const serie = serieDoEngenharia(lido.fichas, lido.repeticoes, janelaDe(hoje, janela));
    return { serie, m: mediasDoEngenharia(serie) };
  }, [lido, hoje, janela]);

  if (!prog.carregado || !cap.carregado || !n || !ritmo) {
    return <div className="mb-6 h-56 animate-pulse rounded-lg bg-slate-100 xl:h-48 dark:bg-slate-900" aria-label="carregando o cabeçalho" />;
  }

  return (
    <QuadroDoEngenharia
      dados={{
        hoje,
        fila,
        dia,
        prontas: n.prontas + prog.reps.prontas.length,
        comCliente: n.comCliente,
        cobrar: n.cobrar,
        decidir: n.decidir,
        ano: n.ano,
        resposta: n.resposta,
        solicitacoesAbertas: lido?.solicitacoesAbertas ?? null,
        serie: ritmo.serie,
        medias: ritmo.m,
        erro: lido?.erro ?? null,
      }}
      janela={janela}
      aoMudarJanela={setJanela}
      podeAbrir={podeAbrir}
    />
  );
}

export function QuadroDoEngenharia({
  dados: d,
  janela,
  aoMudarJanela,
  podeAbrir,
}: {
  dados: DadosDoQuadro;
  janela: JanelaDaMedia;
  aoMudarJanela: (j: JanelaDaMedia) => void;
  podeAbrir: (href: string) => boolean;
}) {
  const { hoje, fila, dia, prontas } = d;
  const ano = hoje.slice(0, 4);
  const inicioDoAno = `${ano}-01-01`;
  const mes = mesDe(hoje);
  const partesDev = [
    fila.atrasadas ? plural(fila.atrasadas, "atrasada", "atrasadas") : null,
    fila.venceHoje ? `${fmt(fila.venceHoje)} ${fila.venceHoje === 1 ? "vence" : "vencem"} hoje` : null,
    fila.urgentes ? plural(fila.urgentes, "urgente", "urgentes") : null,
  ].filter(Boolean);
  const r = d.resposta;
  const tomDaResposta: Tom | undefined =
    r.taxaDeResposta === null ? undefined : r.taxaDeResposta < 0.5 ? "ruim" : r.taxaDeResposta < 0.8 ? "atencao" : "bom";
  const diaEhHoje = dia.data === hoje;
  const m = d.medias;
  const t = m.tendencia;
  const ate = `${inicioDoAno}&enviada_ate=${hoje}&internas=0`;
  const comoAMedia = `Média dos ${fmt(m.diasComAtividade)} dias com movimento nos últimos ${janela} (até ontem); dia sem nada dos dois lados é fim de semana ou feriado e não entra.`;
  const tendencia = Math.abs(t) < 0.05 ? "por dia: a fila está estável" : t > 0 ? "por dia: a fila da engenharia cresce" : "por dia: a fila da engenharia diminui";
  const tendenciaCurta = Math.abs(t) < 0.05 ? "fila estável" : t > 0 ? "a fila cresce" : "a fila diminui";
  const devTexto = partesDev.length ? partesDev.join(" · ") : "na bancada da engenharia";

  return (
    <div className="mb-6 space-y-2 print:hidden">
      {d.erro && <p className="text-xs text-amber-700 dark:text-amber-400">Parte do cabeçalho não carregou: {d.erro}</p>}

      <CaixaDeCabecalho className="px-1 py-1">
        <Titulo>O caminho da peça piloto hoje</Titulo>
        <div className="grid grid-cols-2 sm:flex sm:items-center">
          <Etapa>
            <Numero titulo="Na fila" valor={fila.naFila} sufixo="esperando a peça piloto" explica="Esperando a peça piloto chegar à engenharia." href="/desenvolvimento/programacao-eng?etapa=aguardando" podeAbrir={podeAbrir} />
          </Etapa>
          <Seta />
          <Etapa>
            <Numero
              titulo="Em desenvolvimento"
              valor={fila.desenvolvendo}
              sufixo={devTexto}
              explica={partesDev.length ? `Na bancada da engenharia: ${devTexto}.` : "Na bancada da engenharia."}
              tom={fila.atrasadas ? "ruim" : "trabalho"}
              href="/desenvolvimento/programacao-eng?etapa=desenvolvendo"
              podeAbrir={podeAbrir}
            />
          </Etapa>
          <Seta />
          <Etapa>
            <Numero titulo="Pronta para enviar" valor={prontas} sufixo="ainda não saíram" explica="Liberadas pela engenharia, ainda não saíram ao cliente." tom={prontas ? "atencao" : undefined} href="/desenvolvimento/validacao" podeAbrir={podeAbrir} />
          </Etapa>
          <Seta />
          <Etapa>
            <Numero
              titulo="Com o cliente"
              valor={d.comCliente}
              sufixo={`${fmt(d.decidir)} há ${DIAS_PARA_DECIDIR}+ dias`}
              explica={`Todas as peças piloto com o cliente, o passado também; ${fmt(d.decidir)} há ${DIAS_PARA_DECIDIR} dias ou mais.`}
              tom={d.decidir ? "ruim" : undefined}
              href={enderecoDoAguardandoRetorno({ todas: true })}
              podeAbrir={podeAbrir}
            />
          </Etapa>
        </div>
      </CaixaDeCabecalho>

      <div className="grid gap-2 xl:grid-cols-[4fr_5fr]">
        <CaixaDeCabecalho className="px-1 py-1">
          <Titulo>Precisa de alguém</Titulo>
          <div className="grid grid-cols-2 sm:grid-cols-4">
            <Numero
              titulo="Cobrar o cliente"
              valor={d.cobrar}
              sufixo={`${DIAS_PARA_COBRAR} a ${DIAS_PARA_DECIDIR - 1} dias`}
              explica={`Com o cliente há ${DIAS_PARA_COBRAR} a ${DIAS_PARA_DECIDIR - 1} dias.`}
              tom={d.cobrar ? "atencao" : undefined}
              href={enderecoDoAguardandoRetorno({ faixa: "cobrar" })}
              podeAbrir={podeAbrir}
            />
            <Numero
              titulo="Decidir: cancelar?"
              valor={d.decidir}
              sufixo={`${DIAS_PARA_DECIDIR}+ dias`}
              explica={`Há ${DIAS_PARA_DECIDIR} dias ou mais com o cliente; o maior motivo de cancelamento é sem retorno.`}
              tom={d.decidir ? "ruim" : undefined}
              href={enderecoDoAguardandoRetorno({ faixa: "decidir" })}
              podeAbrir={podeAbrir}
            />
            <Numero titulo="Enviar hoje" valor={prontas} sufixo="falta o ok" explica="Prontas, esperando o ok do comercial." tom={prontas ? "atencao" : undefined} href="/desenvolvimento/validacao" podeAbrir={podeAbrir} />
            {d.solicitacoesAbertas !== null && (
              <Numero
                titulo="Solicitações"
                valor={d.solicitacoesAbertas}
                sufixo="a atender"
                explica="A atender: pedidos de representante e de nova versão."
                tom={d.solicitacoesAbertas ? "atencao" : undefined}
                href="/desenvolvimento/solicitacoes"
                podeAbrir={podeAbrir}
              />
            )}
          </div>
        </CaixaDeCabecalho>

        <CaixaDeCabecalho className="px-1 py-1">
          <Titulo>{ano} até agora</Titulo>
          <div className="grid grid-cols-2 sm:grid-cols-5">
            <Numero
              titulo="Fichas que entraram"
              valor={d.ano.entraram}
              sufixo={`${fmt(d.ano.entraramNoMes)} no mês`}
              explica={`Sem a demanda interna; ${fmt(d.ano.entraramNoMes)} neste mês.`}
              href={`/desenvolvimento/historico?de=${inicioDoAno}&ate=${hoje}&internas=0`}
              podeAbrir={podeAbrir}
            />
            <Numero
              titulo="Resposta do cliente"
              valor={pct(r.taxaDeResposta)}
              sufixo={
                <span className={r.semResposta ? corDoTom(tomDaResposta === "bom" ? undefined : tomDaResposta, false) : undefined}>
                  {pct(r.taxaSemResposta)} sem resposta
                </span>
              }
              explica={`${fmt(r.respondidas)} de ${fmt(r.enviadas)} enviadas em ${ano} foram respondidas, ${pct(r.taxaSemResposta)} sem resposta. Respondidas são aprovadas e reprovadas; sem resposta são as ${fmt(r.esperando)} ainda com o cliente e as ${fmt(r.canceladasSemRetorno)} canceladas por falta de retorno; ${fmt(r.canceladas)} foram canceladas por outro motivo e ficam fora das duas.`}
              tom={tomDaResposta}
              href={`/desenvolvimento/historico?enviada_de=${ate}`}
              podeAbrir={podeAbrir}
            />
            <Numero
              titulo="Aprovação do cliente"
              valor={pct(r.aprovacaoDasRespondidas)}
              sufixo={`${fmt(r.aprovadas)} de ${fmt(r.respondidas)}`}
              explica={`Das respondidas: ${fmt(r.aprovadas)} aprovadas e ${fmt(r.reprovadas)} reprovadas.`}
              tom={r.aprovacaoDasRespondidas !== null && r.aprovacaoDasRespondidas >= 0.5 ? "bom" : undefined}
              href={`/desenvolvimento/historico?estado=aprovado&enviada_de=${ate}`}
              podeAbrir={podeAbrir}
            />
            <Numero
              titulo="Enviadas no mês"
              valor={d.ano.enviadasNoMes}
              sufixo="ao cliente"
              explica="Peças piloto que saíram ao cliente neste mês, sem a demanda interna."
              href={`/desenvolvimento/historico?enviada_de=${mes.de}&enviada_ate=${mes.ate}&internas=0`}
              podeAbrir={podeAbrir}
            />
            <Numero
              titulo={diaEhHoje ? "Capacidade de hoje" : `Capacidade de ${dia.data.slice(8, 10)}/${dia.data.slice(5, 7)}`}
              valor={`${fmt(dia.feitas)} de ${fmt(dia.cabem)}`}
              sufixo={diaEhHoje ? "" : "próximo dia útil"}
              explica={diaEhHoje ? "Variantes programadas para hoje contra a capacidade do dia." : "Hoje não é dia útil; o próximo dia da fila."}
              tom={dia.cabem > 0 && dia.feitas >= dia.cabem ? "atencao" : undefined}
              href="/desenvolvimento/programacao-eng"
              podeAbrir={podeAbrir}
            />
          </div>
        </CaixaDeCabecalho>
      </div>

      <CaixaDeCabecalho className="px-1 py-1">
        <div className="flex min-w-0 items-center justify-between gap-2 pr-2">
          <Titulo title={comoAMedia}>
            Ritmo da engenharia
            <span className="font-normal tracking-normal normal-case"> · média dos {fmt(m.diasComAtividade)} dias com movimento, até ontem</span>
          </Titulo>
          <div className="flex shrink-0 items-center gap-1" role="group" aria-label="janela da média">
            {JANELAS_DA_MEDIA.map((j) => (
              <button key={j} type="button" className={botaoMiudo(janela === j)} onClick={() => aoMudarJanela(j)} aria-pressed={janela === j}>
                {j} dias
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 items-center sm:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)]">
          <Estatica
            titulo={<><Ponto classe="bg-teal-600" /> Solicitações por dia</>}
            valor={umaCasa(m.solicitacoesPorDia)}
            sufixo={`${fmt(m.solicitacoes)} fichas e repetições`}
            title={`Solicitações por dia: ${umaCasa(m.solicitacoesPorDia)}. ${fmt(m.solicitacoes)} fichas e repetições na janela. ${comoAMedia}`}
          />
          <Estatica
            titulo={<><Ponto classe="bg-slate-500" /> Desenvolvimentos por dia</>}
            valor={umaCasa(m.desenvolvimentosPorDia)}
            sufixo={`${fmt(m.desenvolvimentos)} variantes terminadas`}
            title={`Desenvolvimentos por dia: ${umaCasa(m.desenvolvimentosPorDia)}. ${fmt(m.desenvolvimentos)} variantes terminadas na engenharia na janela. ${comoAMedia}`}
          />
          <Estatica
            titulo="Tendência"
            valor={`${t > 0.05 ? "+" : ""}${umaCasa(Math.abs(t) < 0.05 ? 0 : t)}`}
            sufixo={tendenciaCurta}
            title={`Tendência: solicitações menos desenvolvimentos ${tendencia}.`}
            cor={t > 0.05 ? "text-amber-700 dark:text-amber-400" : t < -0.05 ? "text-emerald-700 dark:text-emerald-400" : undefined}
          />
          <div className="px-2 py-1" title={comoAMedia}>
            <Faisca serie={d.serie} />
          </div>
        </div>
      </CaixaDeCabecalho>
    </div>
  );
}

function Etapa({ children }: { children: ReactNode }) {
  return <div className="min-w-0 sm:flex-1">{children}</div>;
}

function Seta() {
  return (
    <span aria-hidden className="hidden shrink-0 px-0.5 text-slate-300 sm:block dark:text-slate-600">
      ›
    </span>
  );
}

function Ponto({ classe }: { classe: string }) {
  return <span className={`mr-1 inline-block h-2 w-2 rounded-full align-middle ${classe}`} aria-hidden />;
}

function Estatica({ titulo, valor, sufixo, cor, title }: { titulo: ReactNode; valor: string; sufixo: string; cor?: string; title: string }) {
  return (
    <div className="min-w-0 px-1.5 py-1" title={title}>
      <Miolo titulo={titulo} valor={valor} sufixo={sufixo} cor={cor ?? "text-slate-900 dark:text-slate-100"} />
    </div>
  );
}

function Faisca({ serie }: { serie: DiaES[] }) {
  const dias = serie.filter((d) => d.entrou > 0 || d.saiu > 0);
  if (dias.length < 2) return <p className="text-xs text-slate-400">poucos dias com movimento para desenhar</p>;
  const L = 300;
  const A = 32;
  const maior = Math.max(1, ...dias.map((d) => Math.max(d.entrou, d.saiu)));
  const x = (i: number) => (i / (dias.length - 1)) * (L - 4) + 2;
  const y = (v: number) => A - 2 - (v / maior) * (A - 6);
  const linha = (campo: "entrou" | "saiu") => dias.map((d, i) => `${x(i).toFixed(1)},${y(d[campo]).toFixed(1)}`).join(" ");
  const largura = (L - 4) / dias.length;
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="h-8 w-full" preserveAspectRatio="none" role="img" aria-label="solicitações e desenvolvimentos por dia">
      <polyline points={linha("saiu")} fill="none" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <polyline points={linha("entrou")} fill="none" className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {dias.map((d, i) => (
        <rect key={d.dia} x={x(i) - largura / 2} y={0} width={largura} height={A} fill="transparent">
          <title>{`${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}: ${d.entrou} solicitações · ${d.saiu} desenvolvimentos`}</title>
        </rect>
      ))}
    </svg>
  );
}
