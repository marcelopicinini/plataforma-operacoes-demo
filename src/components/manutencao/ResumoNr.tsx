"use client";

import { fraseDasEtapas } from "@/lib/nr/etapas";
import Link from "next/link";
import { useMemo } from "react";
import { familiasNoCronograma, resumoDoCronograma } from "@/lib/nr/cronograma";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { Aviso, Cartao, Carregando, Chip, SemAcesso, SemTabela, Secao, botao, ThOrdenavel } from "@/components/ui/base";
import { dataBr } from "@/lib/formato";
import { useMeuNome } from "@/lib/perfil/useMeuNome";
import { useNr, type NrDaTela } from "@/lib/nr/useNr";
import { BLOCOS, kpis, prazosProximos, propostaVencida, resumoPorEquipamento, rotuloDoValor, seriesDeInvestimento, topRiscos, visaoGeral } from "@/lib/nr/regua";
import { CATEGORIAS } from "@/lib/nr/tipos";
import Ordenavel from "@/components/ui/Ordenavel";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const hojeLocalISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function ResumoNr() {
  const acesso = useAcessoDaTela("manutencao.nrResumo", ["admin"]);
  const nr = useNr();
  const hoje = useMemo(() => hojeLocalISO(), []);
  if (!acesso.carregado || !nr.carregado) return <Carregando oQue="a conformidade NR" />;
  if (!acesso.podeVer) return <SemAcesso deQuem="Conformidade NR · resumo (Manutenção)" />;
  if (nr.faltaMigracao) return <SemTabela migracao="157-conformidade-nr.sql" />;
  return <CorpoDoResumo nr={nr} hoje={hoje} />;
}

export function CorpoDoResumo({ nr, hoje, embutido = false }: { nr: NrDaTela; hoje: string; embutido?: boolean }) {
  const { nome: meuNome } = useMeuNome();
  const k = useMemo(() => kpis(nr.base, hoje), [nr.base, hoje]);

  const cron = useMemo(() => resumoDoCronograma(nr.base.cronograma), [nr.base.cronograma]);
  const familias = useMemo(() => familiasNoCronograma(nr.base.cronograma), [nr.base.cronograma]);
  const riscos = useMemo(() => topRiscos(nr.base.pendencias, 5), [nr.base.pendencias]);
  const prazos = useMemo(() => prazosProximos(nr.base.obrigacoes, hoje, 365), [nr.base.obrigacoes, hoje]);
  const maquinas = useMemo(() => resumoPorEquipamento(nr.base, hoje).filter((r) => r.equipamento.grupo === "maquina_com_apr"), [nr.base, hoje]);
  const series = useMemo(() => seriesDeInvestimento(nr.base.investimentos), [nr.base.investimentos]);
  const aguardando = useMemo(() => nr.base.propostas.filter((p) => p.decisao === "pendente" || p.decisao === "em_negociacao").sort((a, b) => b.valorTotal - a.valorTotal), [nr.base.propostas]);
  const nomeDoEquip = useMemo(() => new Map(nr.base.equipamentos.map((e) => [e.id, e.nome])), [nr.base.equipamentos]);
  const fornecedor = useMemo(() => new Map(nr.base.fornecedores.map((f) => [f.id, f])), [nr.base.fornecedores]);
  const etapasProgramadas = useMemo(() => nr.base.pendencias.filter((p) => p.proximaEtapaEm && p.status !== "concluido" && p.status !== "nao_aplica").sort((a, b) => (a.proximaEtapaEm ?? "").localeCompare(b.proximaEtapaEm ?? "")).slice(0, 10), [nr.base.pendencias]);
  const blocos = useMemo(() => visaoGeral(nr.base), [nr.base]);

  if (nr.base.pendencias.length === 0) return <Aviso tom="atencao" texto="Nenhuma pendência carregada ainda: rode supabase/02-dados-ficticios.sql." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Retrato de <strong>{dataBr(hoje)}</strong>. Os totais seguem as regras do rodapé; nenhum número aqui soma o que não pode ser somado.</p>
        <button
          type="button"
          onClick={async () => {
            const { imprimirResumoNrPDF } = await import("@/lib/nr/imprimirResumo");
            imprimirResumoNrPDF(nr.base, hoje, meuNome ?? null);
          }}
          className={`ml-auto ${botao("firme", "normal")}`}
          title="A folha para a reunião: os mesmos números, com os mesmos rótulos."
        >
          Baixar em PDF
        </button>
        {!embutido && <Link href="/manutencao/nr" className={botao("calmo", "normal")}>ir para a tela de trabalho</Link>}
      </div>

      {!embutido && cron.maquinas > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao titulo="Máquinas no cronograma" valor={cron.maquinas} sufixo={`${cron.comApr} com APR elaborada · ${cron.semApr} sem APR${familias.length ? ` · contando como 1: ${familias.map((f) => `${f.familia} (${f.quantas})`).join(", ")}` : ""}`} />
          <Cartao titulo="Máquinas com orçamento" valor={cron.comOrcamento} sufixo={`${brl(cron.totalOrcado)} a realizar`} tom="bom" />
          <Cartao titulo="Máquinas sem orçamento (cronograma)" valor={cron.semOrcamento} sufixo="das 78 do cronograma, ninguém cotou ainda: é a fila de cotação" tom={cron.semOrcamento ? "ruim" : "bom"} />
          <Cartao titulo="Máquinas adequadas" valor={cron.semInvestimentoARealizar} sufixo={`concluídas · ${brl(cron.totalRealizado)} já investidos`} tom={cron.semInvestimentoARealizar ? "bom" : "neutro"} />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao titulo="Pendências abertas" valor={k.abertos} sufixo={`de ${k.itensRastreaveis} rastreáveis · ${k.concluidos} concluídas (${pct(k.pctConclusao)}) · ${k.emAndamento} em execução`} />
        <Cartao titulo="Risco ALTO aberto" valor={k.riscoAltoAberto} sufixo={`cenários com HRN ≥ 112,5 · maior HRN aberto ${k.maiorHrnAberto ?? "—"}`} tom={k.riscoAltoAberto > 0 ? "ruim" : "bom"} />
        <Cartao titulo="Investimento máquinas" valor={brl(k.carteiraMaquinas.aguardandoValor)} sufixo={`${k.carteiraMaquinas.aguardando} propostas de máquinas e altura aguardando${k.carteiraMaquinas.vencidasAguardando ? ` · ${k.carteiraMaquinas.vencidasAguardando} com validade vencida` : ""}`} tom={k.carteiraMaquinas.vencidasAguardando ? "atencao" : "neutro"} />
        <Cartao titulo="Investimento predial" valor={brl(k.carteiraPredial.valor)} sufixo={`${k.carteiraPredial.itens} itens, valores de ${k.carteiraPredial.competencias.join(", ") || "—"}${k.carteiraPredial.responsabilidadeIndefinida ? " · imóvel alugado: responsabilidade não definida" : ""}`} tom={k.carteiraPredial.responsabilidadeIndefinida ? "atencao" : "neutro"} />

        <Cartao
          titulo="Pendências com preço"
          valor={`${k.orcamento.orcadas} de ${k.orcamento.total}`}
          sufixo={`${k.orcamento.semOrcamento} ainda sem preço nenhum${k.orcamento.faltaPorCategoria.length ? `, a maioria em ${CATEGORIAS.find((c) => c.id === k.orcamento.faltaPorCategoria[0].categoria)?.curto ?? k.orcamento.faltaPorCategoria[0].categoria} (${k.orcamento.faltaPorCategoria[0].quantas})` : ""}`}
          tom={k.orcamento.pct !== null && k.orcamento.pct >= 0.9 ? "bom" : k.orcamento.pct !== null && k.orcamento.pct >= 0.6 ? "atencao" : "ruim"}
        />

        <Cartao titulo="APR mais antiga" valor={k.aprMaisAntigaMeses === null ? "—" : `${k.aprMaisAntigaMeses} meses`} sufixo="APR não tem prazo de validade: reavalia-se quando a máquina, o processo ou o uso mudam" tom="neutro" />
        <Cartao titulo="Prazos legais em 12 meses" valor={k.prazosLegais12m} sufixo="obrigações com data definida em norma" tom={k.prazosLegais12m > 0 ? "atencao" : "bom"} />
        <Cartao titulo="Próximas etapas" valor={k.proximasEtapas} sufixo={`programadas para 30 dias${k.etapasAtrasadas ? ` · ${k.etapasAtrasadas} atrasadas` : ""}`} tom={k.etapasAtrasadas ? "ruim" : "neutro"} />
      </div>

{!embutido && (
        <>
      <Secao titulo="As pendências em três blocos: máquinas, prédio e NRs" explica="Quem executa é diferente em cada bloco. 'Com orçamento' é ter valor próprio ou estar dentro de uma proposta. Proposta formal e estimativa interna ficam em colunas separadas; a mesma obra vista pela NR-35 e pelo prédio conta uma vez.">
        <div className="mt-2 overflow-x-auto">
          <Ordenavel linhas={blocos} ordemNatural="do bloco" valorDe={(b, c) => (c === "bloco" ? BLOCOS.find((x) => x.id === b.bloco)?.rotulo ?? b.bloco : c === "propostas" ? b.propostas.quantidade : (b as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("bloco", true)} maiusculas={false} className="py-1 pr-3 font-medium">Bloco</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("abertas")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Abertas / total</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("riscoAlto")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Risco ALTO</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("comOrcamento")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium text-emerald-700 dark:text-emerald-400">Com orçamento</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("semOrcamento")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium text-rose-700 dark:text-rose-400">Sem orçamento</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("propostas")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Propostas recebidas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("valorPropostaFormal")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Proposta formal</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("valorEstimativaInterna")} alinhamento="direita" maiusculas={false} className="py-1 font-medium">Estimativa 2023</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((b) => {
                    const def = BLOCOS.find((x) => x.id === b.bloco)!;
                    return (
                      <tr key={b.bloco} className="border-b border-slate-100 dark:border-slate-900">
                        <td className="py-1.5 pr-3"><span className="font-medium">{def.rotulo}</span><span className="block text-[11px] text-slate-400">{def.quemExecuta}</span></td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{b.abertas} / {b.total}</td>
                        <td className={`py-1.5 pr-3 text-right tabular-nums ${b.riscoAlto ? "font-semibold text-red-700 dark:text-red-400" : "text-slate-400"}`}>{b.riscoAlto}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{b.comOrcamento}</td>
                        <td className={`py-1.5 pr-3 text-right tabular-nums ${b.semOrcamento ? "font-semibold text-rose-700 dark:text-rose-400" : "text-slate-400"}`}>{b.semOrcamento}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{b.propostas.quantidade ? `${b.propostas.quantidade} · ${brl(b.propostas.valor)}` : "—"}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{b.valorPropostaFormal ? brl(b.valorPropostaFormal) : "—"}</td>
                        <td className="py-1.5 text-right tabular-nums">{b.valorEstimativaInterna ? brl(b.valorEstimativaInterna) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Sem linha de total em reais, de propósito: os blocos não se somam entre si, e proposta de 2026 não se soma com estimativa de 2023.
          {blocos.find((b) => b.espelhosForaDaSoma.length) ? ` Fora da soma do prédio por serem a mesma obra do investimento predial: ${blocos.flatMap((b) => b.espelhosForaDaSoma).join(", ")}.` : ""}
          {blocos.find((b) => b.alternativasForaDaSoma.length) ? ` Alternativas fora da soma: ${blocos.flatMap((b) => b.alternativasForaDaSoma).join(", ")}.` : ""}
        </p>
      </Secao>
        </>
      )}

      {fraseDasEtapas(nr.base.pendencias, nr.base.etapasDasPendencias ?? []) && (
        <Aviso tom="atencao" texto={fraseDasEtapas(nr.base.pendencias, nr.base.etapasDasPendencias ?? [])!.replace(/^DUAS ETAPAS: /, "As duas etapas: ")} />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao titulo="Os cinco maiores riscos abertos" explica="Ordenados pela HRN (grau de risco) dos laudos, do maior para o menor.">
          <div className="mt-2 overflow-x-auto">
            <Ordenavel linhas={riscos} ordemNatural="do maior risco" valorDe={(p, c) => (c === "maquina" ? nomeDoEquip.get(p.equipamentoId ?? "") ?? null : (p as unknown as Record<string, unknown>)[c])}>
              {(o) => (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><ThOrdenavel {...o.cabecalho("codigo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Cenário</ThOrdenavel><ThOrdenavel {...o.cabecalho("maquina", true)} maiusculas={false} className="py-1 pr-3 font-medium">Máquina</ThOrdenavel><ThOrdenavel {...o.cabecalho("hrn")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">HRN</ThOrdenavel><ThOrdenavel {...o.cabecalho("status", true)} maiusculas={false} className="py-1 pr-3 font-medium">Status</ThOrdenavel><ThOrdenavel {...o.cabecalho("prazo")} maiusculas={false} className="py-1 font-medium">Prazo</ThOrdenavel></tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((p) => (
                      <tr key={p.id} className="border-b border-slate-100 dark:border-slate-900">
                        <td className="py-1.5 pr-3"><span className="font-mono text-slate-500">{p.codigo}</span> {p.titulo}</td>
                        <td className="py-1.5 pr-3">{nomeDoEquip.get(p.equipamentoId ?? "") ?? "—"}</td>
                        <td className="py-1.5 pr-3 text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{p.hrn}</td>
                        <td className="py-1.5 pr-3">{p.status.replace("_", " ")}</td>
                        <td className="py-1.5">{p.prazo ? dataBr(p.prazo) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        </Secao>

{!embutido && (
        <>
        <Secao titulo="Decisões na mesa" explica="Propostas aguardando decisão, da maior para a menor. Validade vencida pede revalidação com o fornecedor antes de aprovar; fornecedor sem formalidade pede documento.">
          <div className="mt-2 overflow-x-auto">
            <Ordenavel linhas={aguardando} ordemNatural="da proposta" valorDe={(p, c) => (c === "fornecedor" ? fornecedor.get(p.fornecedorId ?? "")?.nome ?? null : (p as unknown as Record<string, unknown>)[c])}>
              {(o) => (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><ThOrdenavel {...o.cabecalho("codigo", true)} maiusculas={false} className="py-1 pr-3 font-medium">Proposta</ThOrdenavel><ThOrdenavel {...o.cabecalho("fornecedor", true)} maiusculas={false} className="py-1 pr-3 font-medium">Fornecedor</ThOrdenavel><ThOrdenavel {...o.cabecalho("venceEm")} maiusculas={false} className="py-1 pr-3 font-medium">Validade</ThOrdenavel><ThOrdenavel {...o.cabecalho("valorTotal")} alinhamento="direita" maiusculas={false} className="py-1 font-medium">Valor</ThOrdenavel></tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((p) => {
                      const f = fornecedor.get(p.fornecedorId ?? "");
                      return (
                        <tr key={p.id} className="border-b border-slate-100 dark:border-slate-900">
                          <td className="py-1.5 pr-3"><span className="font-mono text-slate-500">{p.codigo}</span> {p.titulo}{p.bloco === "predial" && <Chip rotulo="predial" tom="neutro" />}</td>
                          <td className="py-1.5 pr-3">{f?.nome ?? "—"}{f && !f.formalidadeOk && <Chip rotulo="sem formalidade" tom="ruim" />}</td>
                          <td className="py-1.5 pr-3">{p.venceEm ? dataBr(p.venceEm) : "—"}{propostaVencida(p, hoje) && <Chip rotulo="vencida" tom="ruim" />}</td>
                          <td className="py-1.5 text-right font-medium tabular-nums">{brl(p.valorTotal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-300 font-semibold dark:border-slate-700"><td className="py-1.5 pr-3" colSpan={3}>máquinas e altura ({k.carteiraMaquinas.aguardando} propostas; as prediais não somam aqui)</td><td className="py-1.5 text-right tabular-nums">{brl(k.carteiraMaquinas.aguardandoValor)}</td></tr>
                  </tfoot>
                </table>
              )}
            </Ordenavel>
          </div>
        </Secao>
        </>
      )}
      </div>

      <Secao titulo="Avanço por máquina" explica="As oito máquinas com APR: cenários por classe, documentos faltando, o orçado da proposta e o que já foi concluído.">
        <div className="mt-2 overflow-x-auto">
          <Ordenavel linhas={maquinas} ordemNatural="da máquina" valorDe={(r, c) => (c === "nome" ? r.equipamento.nome : c === "apr" ? r.equipamento.aprEmitidaEm : (r as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><ThOrdenavel {...o.cabecalho("nome", true)} maiusculas={false} className="py-1 pr-3 font-medium">Máquina</ThOrdenavel><ThOrdenavel {...o.cabecalho("apr")} maiusculas={false} className="py-1 pr-3 font-medium">APR</ThOrdenavel><ThOrdenavel {...o.cabecalho("cenarios")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Cenários</ThOrdenavel><ThOrdenavel {...o.cabecalho("alto")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Alto</ThOrdenavel><ThOrdenavel {...o.cabecalho("significativo")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Signif.</ThOrdenavel><ThOrdenavel {...o.cabecalho("atencao")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Atenção</ThOrdenavel><ThOrdenavel {...o.cabecalho("documentosFaltando")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Docs</ThOrdenavel><ThOrdenavel {...o.cabecalho("orcado")} alinhamento="direita" maiusculas={false} className="py-1 pr-3 font-medium">Orçado</ThOrdenavel><ThOrdenavel {...o.cabecalho("pctAvanco")} maiusculas={false} className="py-1 font-medium">Avanço</ThOrdenavel></tr>
                </thead>
                <tbody>
                  {o.linhas.map((r) => (
                    <tr key={r.equipamento.id} className="border-b border-slate-100 dark:border-slate-900">

                      <td className="py-1.5 pr-3 font-medium">{r.equipamento.nome}<span className="block text-[11px] font-normal text-slate-400">{[r.equipamento.patrimonio ? `patrimônio ${r.equipamento.patrimonio}` : null, r.equipamento.setor].filter(Boolean).join(" · ")}</span></td>
                      <td className="py-1.5 pr-3">{dataBr(r.equipamento.aprEmitidaEm)}{r.aprIdadeMeses !== null ? <span className="ml-1 text-slate-400">{r.aprIdadeMeses} pç</span> : null}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.cenarios}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-red-700 dark:text-red-400">{r.alto}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-amber-700 dark:text-amber-400">{r.significativo}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.atencao}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.documentosFaltando}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.orcado === null ? "—" : brl(r.orcado)}</td>
                      <td className="py-1.5">
                        <div className="flex items-center gap-2"><div className="h-1.5 w-24 rounded bg-slate-200 dark:bg-slate-700"><div className="h-1.5 rounded bg-teal-500" style={{ width: `${Math.round((r.pctAvanco ?? 0) * 100)}%` }} /></div><span className="tabular-nums">{pct(r.pctAvanco)}</span></div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2">
{!embutido && (
        <>
        <Secao titulo="Prazos legais nos próximos 12 meses" explica="Obrigações legais com data de vencimento, ordenadas pela mais próxima.">
          {prazos.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Nenhuma obrigação com prazo nos próximos 12 meses.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs">
              {prazos.map((o) => (
                <li key={o.id} className="flex items-start gap-2">
                  <Chip rotulo={`${dataBr(o.prazo)} · ${o.diasRestantes} d`} tom={o.diasRestantes < 90 ? "ruim" : "espera"} />
                  <span><strong>{o.norma}</strong> · {o.descricao} <span className="text-slate-400">({o.dispositivo})</span></span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
        </>
      )}
{!embutido && (
        <>
        <Secao titulo="Próximas etapas programadas" explica="O que a equipe marcou como próximo passo, com data. É a agenda que sai desta tela para a próxima reunião.">
          {etapasProgramadas.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Nenhuma etapa programada ainda: programar na tela de trabalho.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs">
              {etapasProgramadas.map((p) => (
                <li key={p.id} className="flex items-start gap-2">
                  <Chip rotulo={dataBr(p.proximaEtapaEm)} tom={(p.proximaEtapaEm ?? "") < hoje ? "ruim" : "fila"} />
                  <span><span className="font-mono text-slate-500">{p.codigo}</span> {p.proximaEtapa ?? "—"}{p.responsavel ? <span className="text-slate-400"> · {p.responsavel}</span> : null}</span>
                </li>
              ))}
            </ul>
          )}
        </Secao>
        </>
      )}
      </div>

      <Secao titulo="Como ler estes números" explica="As regras que valem para todo total desta tela e do PDF. Errar aqui produz número errado em reunião de diretoria.">
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
          <li>Item marcado &ldquo;não se aplica&rdquo; sai de todos os totais (e exige justificativa registrada).</li>
          <li>Máquinas/altura e predial <strong>nunca</strong> se somam: a mesma obra pode aparecer pela NR-35 e pelo investimento predial.</li>
          <li>Alternativas ficam fora da soma: {k.carteiraPredial.alternativasForaDaSoma.join("; ") || "nenhuma"}.</li>
          <li>Proposta formal e estimativa interna não se somam sem rótulo; o rótulo acompanha cada valor.</li>
          <li>
            A carteira de propostas não é o custo da conformidade: de <strong>{k.orcamento.total}</strong> pendências rastreáveis,{" "}
            <strong>{k.orcamento.orcadas}</strong> têm preço ({k.orcamento.porProposta} por estarem numa proposta e {k.orcamento.comValorProprio} com valor próprio; há sobreposição)
            e <strong>{k.orcamento.semOrcamento}</strong> não têm nenhum.
          </li>
          <li>Por categoria (abertas/total): {CATEGORIAS.map((c) => `${c.curto} ${k.porCategoria.find((x) => x.categoria === c.id)?.abertos ?? 0}/${k.porCategoria.find((x) => x.categoria === c.id)?.total ?? 0}`).join(" · ")}.</li>
        </ul>
        <p className="mt-2 text-[11px] text-slate-400">Valores prediais: {nr.base.pendencias.filter((p) => p.categoria === "predio_investimento" && p.valorEstimado !== null).map((p) => `${p.codigo} ${rotuloDoValor(p)}`).join(" · ")}.</p>
      </Secao>
    </div>
  );
}
