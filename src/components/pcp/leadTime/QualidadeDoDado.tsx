"use client";

import type { ReactNode } from "react";
import { Secao, ThOrdenavel, botao } from "@/components/ui/base";
import Ordenavel from "@/components/ui/Ordenavel";
import type { FamiliaNaResposta, RespostaDaProducao, RespostaDoCliente } from "@/lib/leadTime/contrato";
import type { SondaDoCliente } from "@/lib/dw/cumprimento";
import { somarContagens } from "@/lib/leadTime/tela";
import {
  AvisosDoDado,
  EstadoDaLeitura,
  IdadeDoRetrato,
  LegendaDoPeriodo,
  avisoDasFalhas,
  dataCurta,
  extraDoCliente,
  extraDoPeriodo,
  int,
  pct,
  percentualDe,
  rotuloDoEscopo,
  temPeriodo,
  urlDaProducao,
  urlDoCliente,
  useRota,
  type CorpoDaProducao,
} from "./comum";
import type { AbaDoLeadTime, PropsDaSubAba } from "./AbaLeadTime";

interface Contador {
  id: string;
  rotulo: string;
  quantos: number | null;
  deQuantos: number | null;
  muda: ReactNode;
  ver?: { aba: AbaDoLeadTime; filtro: Record<string, string> };
}

function TabelaDeContadores({ titulo, linhas, navegar }: { titulo: string; linhas: Contador[]; navegar: PropsDaSubAba["navegar"] }) {
  const dados = linhas.map((l) => ({ ...l, pct: l.quantos !== null && l.deQuantos ? percentualDe(l.quantos, l.deQuantos) : null }));
  return (
    <div className="overflow-x-auto">
      <Ordenavel linhas={dados} ordemNatural="da régua">
        {(o) => (
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <ThOrdenavel {...o.cabecalho("rotulo", true)} className="py-1.5 pr-2">{titulo}</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("quantos")} alinhamento="direita" className="py-1.5 pr-2">Quantos</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("deQuantos")} alinhamento="direita" className="py-1.5 pr-2">De quantos</ThOrdenavel>
                <ThOrdenavel {...o.cabecalho("pct")} alinhamento="direita" className="py-1.5 pr-2">%</ThOrdenavel>
                <th className="py-1.5 pr-2 text-left uppercase">O que isso muda no número</th>
                <th className="py-1.5 text-left uppercase">Lista</th>
              </tr>
            </thead>
            <tbody>
              {o.linhas.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800/60">
                  <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-100">{l.rotulo}</td>
                  <td className={`py-1.5 pr-2 text-right font-semibold tabular-nums ${l.quantos ? "text-amber-700 dark:text-amber-400" : "text-slate-500"}`}>{l.quantos === null ? "sem dado" : int(l.quantos)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums text-slate-500">{l.deQuantos === null ? "" : int(l.deQuantos)}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{pct(l.pct, "")}</td>
                  <td className="py-1.5 pr-2 text-xs text-slate-600 dark:text-slate-300">{l.muda}</td>
                  <td className="py-1.5">
                    {l.ver && (l.quantos ?? 0) > 0 && (
                      <button type="button" className={botao("calmo", "pequeno")} onClick={() => l.ver && navegar(l.ver.aba, l.ver.filtro)}>
                        ver
                      </button>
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

function Criterio({ ok, texto }: { ok: boolean | null; texto: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className={ok === null ? "text-slate-400" : ok ? "text-emerald-600" : "text-rose-600"}>{ok === null ? "?" : ok ? "✓" : "✗"}</span>
      <span>{texto}</span>
    </li>
  );
}

function SondaDaFamilia({ f }: { f: Extract<FamiliaNaResposta, { ok: true }> }) {
  const s: SondaDoCliente = f.sonda;
  const o = s.origem;
  const comOrigem = s.itensFaturados - o.nula;
  const p = (a: number, b: number) => percentualDe(a, b);
  const igual = p(o.igualEntrega, comOrigem);
  const depois = p(o.depoisDaEntrega, comOrigem);
  const implant = p(o.igualImplantacao, comOrigem);
  const pzEntrega = p(o.noPrazoPelaEntrega, o.comAsDuas);
  const pzOrigem = p(o.noPrazoPelaOrigem, o.comAsDuas);
  const q = s.quantidade;
  const passa = [igual !== null && igual >= 40, depois !== null && depois < 5, implant !== null && implant < 10, pzEntrega !== null && pzOrigem !== null && pzOrigem < pzEntrega];
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-200">
      <p className="text-sm font-semibold">
        Item {f.familia} <span className="text-xs font-normal text-slate-400">· sonda contada sobre {int(s.itensFaturados)} itens faturados, até {dataCurta(f.hojeDaLeitura)}</span>
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <p className="font-semibold">A Data Entrada Origem é a data ORIGINAL da promessa?</p>
          <p className="text-slate-500 dark:text-slate-400">
            {int(comOrigem)} com a data ({int(o.nula)} vazias). Igual à entrega {int(o.igualEntrega)}, antes {int(o.antesDaEntrega)}, depois {int(o.depoisDaEntrega)}; igual à implantação {int(o.igualImplantacao)}, antes dela {int(o.antesDaImplantacao)}.
            Diferenças mais comuns (entrega menos origem): {o.diferencas.length ? o.diferencas.slice(0, 6).map(([d, n]) => `${d > 0 ? "+" : ""}${d} d: ${int(n)}`).join("; ") : "nenhuma"}.
          </p>
          <ul className="mt-1 space-y-0.5">
            <Criterio ok={igual === null ? null : passa[0]} texto={<>igual à entrega quando ninguém renegociou: {pct(igual)} (espera-se a maioria)</>} />
            <Criterio ok={depois === null ? null : passa[1]} texto={<>quase nunca DEPOIS da entrega: {pct(depois)} (abaixo de 5%)</>} />
            <Criterio ok={implant === null ? null : passa[2]} texto={<>raramente igual à implantação: {pct(implant)} (abaixo de 10%; se for alto, é a data de entrada, não a de entrega)</>} />
            <Criterio ok={pzEntrega === null || pzOrigem === null ? null : passa[3]} texto={<>no prazo pela origem {pct(pzOrigem)} contra {pct(pzEntrega)} pela entrega atual (a original tem de ser mais difícil), em {int(o.comAsDuas)} itens com as duas</>} />
          </ul>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            {passa.every(Boolean)
              ? "Os quatro critérios passam: a coluna se comporta como data original. Vale confirmar com o ERP antes de trocar a régua (Ajustes das réguas, data comprometida)."
              : "Nem todos os critérios passam: ainda não dá para usar a coluna como data original."}
          </p>
        </div>
        <div>
          <p className="font-semibold">Alguma coluna guarda a quantidade ORIGINAL?</p>
          <ul className="space-y-0.5 text-slate-500 dark:text-slate-400">
            <li>Itens TOTAL com a pedida igual à atendida: {int(q.pedidaIgualAtendida)} de {int(q.totais)} ({pct(percentualDe(q.pedidaIgualAtendida, q.totais))}): quanto mais alto, mais o ERP ajusta a pedida ao fechar.</li>
            <li>Atendida acima da pedida: {int(q.atendidaAcimaDaPedida)}; atendida negativa: {int(q.atendidaNegativa)}.</li>
            <li>
              Com valor e preço: {int(q.comValor)}; valor ÷ preço igual à pedida {int(q.valorBateComPedida)}, diferente {int(q.valorDifereDaPedida)} ({pct(percentualDe(q.valorDifereDaPedida, q.comValor))}): se alto, o valor guarda outra quantidade, candidata a original.
            </li>
            <li>Soma das notas igual à atendida: {int(q.faturadoIgualAtendida)}.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function QualidadeDoDado({ producao, cliente, navegar, periodo, escopo }: PropsDaSubAba) {
  const extra = extraDoPeriodo(periodo);
  const cli = useRota<RespostaDoCliente>(urlDoCliente(cliente, extraDoCliente(periodo, escopo)));
  const prod = useRota<CorpoDaProducao>(urlDaProducao(producao, extra));
  const c = cli.r?.ok ? cli.r.dados : null;
  const p = prod.r?.ok && prod.r.dados.ok ? (prod.r.dados as RespostaDaProducao) : null;
  const comPeriodo = temPeriodo(periodo);

  return (
    <div className="space-y-4">
      <LegendaDoPeriodo periodo={periodo} lado="ambos" escopo={escopo} dataPcp={producao.dataPcp} />
      <Secao titulo="Do lado do cliente (item de pedido)" explica="O que faz o no prazo, o completo e o OTIF ao cliente valerem menos do que parecem.">
        {!c ? (
          <EstadoDaLeitura leitura={cli} oQue="a régua do cliente" titulo="Qualidade do dado do cliente" />
        ) : (
          <ClienteQualidade c={c} navegar={navegar} recarregar={cli.recarregar} comPeriodo={comPeriodo} itens={rotuloDoEscopo(escopo)} />
        )}
      </Secao>
      <Secao titulo="Do lado da produção (OP)" explica="O que faz a eficácia da OP, na réplica e na corrigida, valer menos do que parece.">
        <EstadoDaLeitura leitura={prod} oQue="a régua da produção" titulo="Qualidade do dado da produção" />
        {p && <ProducaoQualidade p={p} navegar={navegar} recarregar={prod.recarregar} comPeriodo={comPeriodo} />}
      </Secao>
    </div>
  );
}

const DA_COLETA = " Da coleta inteira: não segue o período.";

function ClienteQualidade({ c, navegar, recarregar, comPeriodo, itens }: { c: RespostaDoCliente; navegar: PropsDaSubAba["navegar"]; recarregar: () => void; comPeriodo: boolean; itens: string }) {
  const q = c.qualidade;
  const t = somarContagens([c.totais["700"]?.contagem, c.totais["711"]?.contagem].filter((x): x is NonNullable<typeof x> => !!x));
  const julgados700 = q.item700ComElo + q.item700SemElo;
  const okFamilias = c.familias.filter((f): f is Extract<FamiliaNaResposta, { ok: true }> => f.ok);
  const descartes = okFamilias.reduce((s, f) => ({ d: s.d + f.descartes.datasImpossiveis, n: s.n + f.descartes.notasSemData, i: s.i + f.descartes.notasSemItem }), { d: 0, n: 0, i: 0 });
  const linhas: Contador[] = [
    { id: "semData", rotulo: "Itens sem data de entrega", quantos: q.semData, deQuantos: q.itens, muda: "Ficam fora do no prazo (não há contra o que julgar). Se forem atrasos, o percentual sai melhor do que é.", ver: { aba: "pedidos", filtro: { estado: "sem_data" } } },
    { id: "naoUtil", rotulo: "Entrega em sábado, domingo ou feriado", quantos: q.entregaEmDiaNaoUtil, deQuantos: q.itens, muda: "A folga do cliente conta do próximo dia útil. Muitas assim indicam data digitada sem olhar o calendário." },
    { id: "pedida", rotulo: "Pedida igualada à atendida (TOTAL)", quantos: q.pedidaIgualAtendida, deQuantos: q.itens, muda: "O completo contra a pedida do ERP dá certo por construção: nesses itens o IF e o OTIF não medem a quantidade de verdade.", ver: { aba: "pedidos", filtro: { estado: "pedida_ajustada" } } },
    { id: "negativa", rotulo: "Atendida negativa", quantos: q.atendidaNegativa, deQuantos: q.itens, muda: "Devolução ou estorno lançado no item: o completo dele não diz nada." },
    { id: "variasNotas", rotulo: "Itens com mais de uma nota", quantos: q.comMaisDeUmaNota, deQuantos: q.itens, muda: "Pela primeira nota o item começou no prazo; pela última, terminou. A escolha (Ajustes das réguas) muda o no prazo destes." },
    { id: "remessa", rotulo: "Notas que não são de venda (remessa, amostra, bonificação)", quantos: q.notasQueNaoSaoVenda, deQuantos: null, muda: "Fora da conta: só a nota de venda (CFOP 51xx, 61xx ou 71xx) conta como entrega. Contada, a remessa adiantaria a primeira nota e o lead time, e completaria item que não saiu." },
    { id: "itensRemessa", rotulo: "Itens só com nota que não é de venda", quantos: t.remessa, deQuantos: t.itens, muda: "Pedido de amostra ou remessa, não entrega: fica fora do no prazo, do completo e do lead time, como o cancelado.", ver: { aba: "pedidos", filtro: { estado: "remessa" } } },
    { id: "semNatureza", rotulo: "Notas sem natureza da operação", quantos: q.notasSemNatureza, deQuantos: null, muda: "Sem a natureza não dá para saber se é venda: a nota fica na conta. Muitas assim pedem uma coleta nova do ERP." },
    { id: "semNota", rotulo: "Saídos sem nota casada", quantos: t.semNota, deQuantos: t.itens, muda: "O ERP dá como saído e nenhuma nota casou: ficam fora da conta, nem acerto nem atraso.", ver: { aba: "pedidos", filtro: { estado: "sem_nota" } } },
    { id: "semElo", rotulo: "Item 700 julgado sem elo com OP", quantos: q.item700SemElo, deQuantos: julgados700, muda: `Sem elo, não há veredito de quem ficou com o tempo (indústria ou faturamento). Cobertura do elo: ${pct(percentualDe(q.item700ComElo, julgados700))}.`, ver: { aba: "pedidos", filtro: { familia: "700", estado: "sem_elo" } } },
    { id: "origem", rotulo: "Data Entrada Origem diferente da entrega", quantos: q.origemDiferenteDaEntrega, deQuantos: q.itens, muda: "Se a Entrada Origem for a data original, estes tiveram a data mexida: o no prazo contra a atual esconde o adiamento.", ver: { aba: "pedidos", filtro: { estado: "data_empurrada" } } },
    { id: "vencidos", rotulo: "Vencidos ainda em aberto", quantos: t.emAbertoVencidos, deQuantos: t.julgados, muda: "Contam como atrasados no mês em que venceram (as telas antigas os deixavam fora, e o percentual saía melhor).", ver: { aba: "pedidos", filtro: { estado: "em_aberto_vencidos" } } },
    { id: "descData", rotulo: "Datas com ano impossível (descartadas)", quantos: descartes.d, deQuantos: null, muda: `Viram item sem data, fora da conta.${comPeriodo ? DA_COLETA : ""}` },
    { id: "descNota", rotulo: "Notas sem data ou sem item (descartadas)", quantos: descartes.n + descartes.i, deQuantos: null, muda: `Nota que não achou o item não entra no faturado de ninguém.${comPeriodo ? DA_COLETA : ""}` },
  ];
  const falhas = okFamilias.flatMap((f) => f.falhas.map((x) => `${f.familia}: ${x}`));
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-0.5">
        {c.familias.map((f) => (
          <IdadeDoRetrato key={f.familia} rotulo={`Itens ${f.familia}`} lidoEm={f.ok ? f.lidoEm : null} corpo={f} recarregar={recarregar} />
        ))}
      </div>
      <AvisosDoDado
        avisos={[
          c.cadastro.aviso,
          c.calendario.aviso,
          ...c.elos.avisos,
          avisoDasFalhas(falhas, "nos itens"),
          ...c.familias.map((f) => (f.ok ? null : `Item ${f.familia}: ${f.mensagem}`)),
        ]}
      />
      <TabelaDeContadores titulo={`Contador (${comPeriodo ? "no período" : "12 meses"}, ${itens})`} linhas={linhas} navegar={navegar} />
      <p className="text-[11px] text-slate-400">
        Elos por fonte: {int(q.elosPorFonte.pedido_op)} confirmados (pedido × OP), {int(q.elosPorFonte.expedicao)} da Expedição, {int(q.elosPorFonte.automatico)} automáticos do Rastrear.{" "}
        {int(c.elos.opsDaProducao)} OPs do retrato da produção {c.elos.producaoLidaEm ? `(lido em ${dataCurta(c.elos.producaoLidaEm.slice(0, 10))})` : "(sem retrato da produção ainda)"}.
      </p>
      <h3 className="pt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">O que a primeira coleta respondeu{comPeriodo ? " (a coleta inteira, fora do período)" : ""}</h3>
      {okFamilias.length === 0 ? <p className="text-sm text-slate-400">A sonda vem dentro do retrato: aparece com a primeira coleta.</p> : okFamilias.map((f) => <SondaDaFamilia key={f.familia} f={f} />)}
    </div>
  );
}

function ProducaoQualidade({ p, navegar, recarregar, comPeriodo }: { p: RespostaDaProducao; navegar: PropsDaSubAba["navegar"]; recarregar: () => void; comPeriodo: boolean }) {
  const q = p.qualidade;
  const r = p.renegociacao;
  const fr = p.replica.foraDaReplica;
  const todas = (regua: string) => ({ aba: "ops" as const, filtro: { mes: "", regua } });
  const linhas: Contador[] = [
    { id: "semDataPcp", rotulo: "Terminadas sem data do PCP", quantos: q.terminadasSemDataPcp, deQuantos: q.terminadas, muda: "Na réplica levam 0,5 (ou 0) automático, como a planilha faz com a célula vazia; na corrigida ficam fora do no prazo.", ver: todas("sem_data") },
    { id: "semFim", rotulo: "Terminadas sem fim real", quantos: q.terminadasSemFim, deQuantos: q.terminadas, muda: "Sem a última entrada no estoque não dá para julgar o prazo: ficam fora das duas réguas.", ver: todas("sem_replica") },
    { id: "semTi", rotulo: "Sem a emissão da ti_ord-prod", quantos: q.semEmissaoDaTi, deQuantos: q.ops, muda: "Vale a Data Início, que costuma ser o dia útil seguinte: o mês e o lead time podem andar um dia.", ver: todas("sem_emissao_ti") },
    { id: "fimAntes", rotulo: "Fim antes da emissão", quantos: q.fimAntesDaEmissao, deQuantos: q.terminadas, muda: "Data trocada ou OP reaproveitada: o lead time sai negativo e puxa a média para baixo.", ver: todas("fim_antes") },
    { id: "acima", rotulo: "Aprovada acima de 1,5 × a ordem", quantos: q.aprovadaAcimaDaOrdem, deQuantos: q.ops, muda: "Quantidade suspeita (OP repetida, unidade): passa na quantidade sem merecer.", ver: todas("aprovada_acima") },
    { id: "trocada", rotulo: "Data do PCP trocada (primeira ≠ última)", quantos: r.opsComDataTrocada, deQuantos: q.terminadas, muda: `${int(r.paraFrente)} para frente (${int(r.diasSomadosParaFrente)} dias somados), ${int(r.paraTras)} para trás. Na réplica vale a última: quem foi empurrado e cumpriu a nova data conta como no prazo.`, ver: todas("renegociadas") },
    { id: "empurradas", rotulo: "Empurradas até o dia do fim", quantos: r.empurradasAteOFim, deQuantos: q.terminadas, muda: "A última data foi movida exatamente para o dia em que a OP terminou: atraso que virou no prazo na réplica.", ver: todas("empurradas") },
    { id: "atrasadas", rotulo: "Atrasadas pela última data", quantos: q.atrasadasPelaUltima, deQuantos: q.terminadas, muda: "O atraso que sobra mesmo contra a data reescrita.", ver: todas("atrasada_replica") },
    { id: "meia", rotulo: "Lote parcial", quantos: q.loteParcial, deQuantos: q.ops, muda: "O relatório oficial deixa quase todo lote parcial de fora; a plataforma a julga (e tem chave para tirar)." },
    { id: "pequenas", rotulo: "OPs abaixo de 50 pç", quantos: q.pequenas, deQuantos: q.ops, muda: "Na réplica, até 21 pç exige 100% da OP (o degrau); a corrigida tira o degrau." },
    { id: "abertas", rotulo: "Abertas (fora da réplica)", quantos: fr.abertas, deQuantos: q.ops, muda: "A planilha também não as tem; o mês só fecha na corrigida quando nenhuma OP dele está aberta." },
    { id: "foraSemFim", rotulo: "Fora da réplica por falta de fim ou de emissão", quantos: fr.semFim + fr.semEmissao, deQuantos: q.terminadas, muda: "Terminadas que a réplica não consegue julgar." },
  ];
  const fp = r.fonteDaPrimeira;
  const fu = r.fonteDaUltima;
  const s = p.sonda;
  return (
    <div className="space-y-3">
      <IdadeDoRetrato rotulo="OPs de produto acabado" lidoEm={p.lidoEm} corpo={p} recarregar={recarregar} />
      <AvisosDoDado avisos={[p.calendario.aviso, avisoDasFalhas(p.falhas, "nas OPs"), p.fotos.erro ? `As fotos do TXT não foram lidas: ${p.fotos.erro}` : null]} />
      <TabelaDeContadores titulo={`Contador (${int(q.ops)} OPs de produto acabado, ${comPeriodo ? "no período" : `${p.janelaDias} dias`})`} linhas={linhas} navegar={navegar} />
      <p className="text-[11px] text-slate-400">
        De onde veio a data do PCP nas terminadas. Primeira: {int(fp.renegociacao)} da renegociação do ERP, {int(fp.txt)} do TXT, {int(fp.prazo_erp)} do prazo, {int(fp.nenhuma)} de nenhuma. Última: {int(fu.txt)} do TXT,{" "}
        {int(fu.renegociacao)} da renegociação, {int(fu.prazo_erp)} do prazo, {int(fu.nenhuma)} de nenhuma. Fotos do TXT: {int(p.fotos.quantas)} desde {dataCurta(p.fotos.desde, "sem foto")}, {int(p.fotos.opsComData)} OPs com data por elas.
        Calendário: {p.calendario.fonte === "tabela" ? "o da plataforma" : "a lista escrita no código"} ({int(p.calendario.feriadosDaPlanilha)} dias da planilha na réplica, {int(p.calendario.feriadosNoCompleto)} no completo; a aba Feriados da planilha cobre até{" "}
        {dataCurta(p.calendario.planilhaCobreAte)}).
      </p>
      <h3 className="pt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">O que a primeira coleta respondeu{comPeriodo ? " (a coleta inteira, fora do período)" : ""}</h3>
      {!s ? (
        <p className="text-sm text-slate-400">A sonda vem dentro do retrato da produção: aparece com a primeira coleta.</p>
      ) : (
        <div className="grid gap-3 text-xs text-slate-700 lg:grid-cols-2 dark:text-slate-200">
          <div className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-semibold">A aprovada é a produzida menos a refugada?</p>
            <p className="text-slate-500 dark:text-slate-400">
              {int(s.aprovada.comTi)} OPs com a ti_ord-prod. Produzida da ti igual à da f_ord_prod: {int(s.aprovada.produzidaTiIgualOrdProd)}; refugada da ti igual ao refugo das operações: {int(s.aprovada.refugadaTiIgualRefugoOperacao)}.
              Produzida − refugada (ti) igual à aprovada pelo estoque: {int(s.aprovada.tiMenosRefugadaIgualEstoque)} ({pct(percentualDe(s.aprovada.tiMenosRefugadaIgualEstoque, s.aprovada.comTi))}); produzida − refugo das operações igual: {int(s.aprovada.ordProdMenosRefugoIgualEstoque)} (
              {pct(percentualDe(s.aprovada.ordProdMenosRefugoIgualEstoque, s.aprovada.comTi))}). A Reconciliação, com a planilha do mês, diz qual bate com a Qtd. Prod Ap.
            </p>
          </div>
          <div className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-semibold">A Dt. Real é a última entrada no estoque?</p>
            <p className="text-slate-500 dark:text-slate-400">
              Em {int(s.fim.comUltimaEntrada)} OPs com a última entrada, ela é igual à Data Término {int(s.fim.igualTerminoOrdProd)} vezes, ao último movimento da ti {int(s.fim.igualUltimoMovimentoTi)}, à alteração da ti {int(s.fim.igualAlteradaEmTi)} e ao fim da última operação{" "}
              {int(s.fim.igualFimOperacao)}.
            </p>
          </div>
          <div className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-semibold">A f_rs_renegoc_op é a renegociação do PCP?</p>
            <p className="text-slate-500 dark:text-slate-400">
              {s.renegociacao.lida
                ? `${int(s.renegociacao.linhas)} linhas, ${int(s.renegociacao.opsComRenegociacao)} OPs com ao menos uma (${s.renegociacao.distribuicao.slice(0, 5).map(([n, o]) => `${n}×: ${int(o)}`).join("; ")}). A última data nova é o prazo atual em ${int(s.renegociacao.ultimaNovaIgualPrazo)} de ${int(s.renegociacao.comPrazoEComRenegociacao)} (${pct(percentualDe(s.renegociacao.ultimaNovaIgualPrazo, s.renegociacao.comPrazoEComRenegociacao))}).`
                : "A consulta não foi lida na coleta: a primeira data do PCP vem só do TXT (desde que as fotos existem) ou do prazo."}
            </p>
          </div>
          <div className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-semibold">A emissão é um dia antes do início? E o elo pelo lote cabe na coleta?</p>
            <p className="text-slate-500 dark:text-slate-400">
              Início menos emissão, os mais comuns: {s.emissaoMenosInicio.length ? s.emissaoMenosInicio.slice(0, 5).map(([d, n]) => `${d} d: ${int(n)}`).join("; ") : "sem dado"}.{" "}
              {s.lote
                ? s.lote.erro
                  ? `O elo pelo lote falhou: ${s.lote.erro}.`
                  : `Lote: ${int(s.lote.lotesComSaida)} de ${int(s.lote.lotes)} lotes com saída; ${int(s.lote.documentosQueSaoNota)} de ${int(s.lote.documentos)} documentos são nota; tempos ${s.lote.ms.map((m) => `${(m / 1000).toFixed(1)} s`).join(", ")}.`
                : "O elo pelo lote não rodou nesta coleta."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
