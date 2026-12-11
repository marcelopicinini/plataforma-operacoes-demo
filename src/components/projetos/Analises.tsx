"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { hojeLocal } from "@/lib/projetos/fila";
import { Botao, BotaoRotulos } from "@/components/mes/AnaliseProducao";
import {
  aplicarFiltro,
  filtroAtivo,
  opcoesDoFiltro,
  FILTRO_VAZIO,
  PERIODOS,
  type FiltroProjetos,
  curvaAbc,
  evolucaoMensal,
  motivosDeNaoAprovacao,
  panorama,
  porCampo,
  porCliente,
  porEstado,
  resumoAbc,
} from "@/lib/projetos/analises";
import {
  acertoDePrimeira,
  acertoGeral,
  familias,
  resumirTempo,
  tempoDasFamilias,
  tempoPorCampo,
} from "@/lib/projetos/desenvolvimento";
import { ESTADOS, ehDemandaInterna, segmentoDoCanal } from "@/lib/projetos/tipos";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const num = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR"));
const dias = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")} d`);

const MINIMO = 10;

export default function Analises() {
  const acesso = useAcessoDaTela("projetos.analises", ["admin"]);

  const {
    todasAsFichas: todasLidas,
    feriados,
    carregado,
    tabelasExistem,
    erro,
  } = useProjetos("analises");

  const todas = useMemo(() => todasLidas.filter((f) => !ehDemandaInterna(f)), [todasLidas]);
  const [filtro, setFiltro] = useState<FiltroProjetos>(FILTRO_VAZIO);
  const [rotulos, setRotulos] = useState(true);

  const hoje = hojeLocal();

  const opcoes = useMemo(() => opcoesDoFiltro(todas), [todas]);
  const fichas = useMemo(() => aplicarFiltro(todas, filtro, hoje), [todas, filtro, hoje]);
  const ativos = filtroAtivo(filtro);

  const p = useMemo(() => panorama(fichas, feriados, hoje), [fichas, feriados, hoje]);
  const clientes = useMemo(() => porCliente(fichas, feriados), [fichas, feriados]);
  const abc = useMemo(() => curvaAbc(clientes), [clientes]);
  const resumo = useMemo(() => resumoAbc(abc), [abc]);
  const estados = useMemo(() => porEstado(fichas), [fichas]);
  const motivos = useMemo(() => motivosDeNaoAprovacao(fichas), [fichas]);
  const representantes = useMemo(() => porCampo(fichas, "representante"), [fichas]);
  const marcas = useMemo(() => porCampo(fichas, "marca"), [fichas]);

  const canais = useMemo(() => {
    const conta = new Map<string, number>();
    for (const f of fichas) {
      if (!f.canal_venda) continue;
      const s = segmentoDoCanal(f.canal_venda);
      conta.set(s, (conta.get(s) ?? 0) + 1);
    }
    return [...conta.entries()]
      .map(([valor, quantas]) => ({ valor, quantas }))
      .sort((a, b) => b.quantas - a.quantas);
  }, [fichas]);
  const tipos = useMemo(() => porCampo(fichas, "motivo"), [fichas]);
  const meses = useMemo(() => evolucaoMensal(fichas, feriados), [fichas, feriados]);
  const doHistorico = useMemo(() => fichas.filter((f) => f.origem === "planilha").length, [fichas]);

  const fams = useMemo(() => familias(todas, fichas), [todas, fichas]);
  const acertoDoSetor = useMemo(() => acertoGeral(fams), [fams]);
  const acertoPorCliente = useMemo(() => acertoDePrimeira(fams, "cliente"), [fams]);
  const acertoPorRep = useMemo(() => acertoDePrimeira(fams, "representante"), [fams]);
  const tempo = useMemo(() => tempoDasFamilias(fams, hoje), [fams, hoje]);
  const tempoDoSetor = useMemo(() => resumirTempo("geral", tempo.linhas), [tempo]);
  const tempoPorCliente = useMemo(() => tempoPorCampo(tempo.linhas, "cliente"), [tempo]);

  const leitura = useMemo(() => ({ quando: new Date(), quantas: todas.length }), [todas]);
  const carimbo = `${leitura.quantas.toLocaleString("pt-BR")} fichas lidas em ${leitura.quando.toLocaleString("pt-BR")}`;

  const acertoFora = useMemo(
    () => ({
      truncados: fams.filter((f) => f.julgada && !f.integra).length,
      semVeredito: fams.filter((f) => !f.julgada && !f.aberta).length,
      abertos: fams.filter((f) => f.aberta).length,
    }),
    [fams]
  );

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        As análises do Engenharia de Variantes são da gestão do setor.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Rode <code className="font-mono">63-engenharia-de-variantes.sql</code> no SQL Editor do
        Supabase.
      </p>
    );
  }

  if (erro) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm dark:border-amber-700/50 dark:bg-amber-500/10">
        <p className="font-medium text-amber-900 dark:text-amber-200">
          Não consegui ler as fichas para analisar.
        </p>
        <p className="mt-2 text-amber-800 dark:text-amber-300">{erro}</p>
        <p className="mt-2 text-amber-800/80 dark:text-amber-300/80">
          Os números desta aba dependem do histórico inteiro. Enquanto a leitura não completa, ela
          não mostra conta nenhuma — meia leitura daria gráfico com cara de certo.
        </p>
      </div>
    );
  }

  if (todas.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-950">
        <p className="font-medium text-slate-800 dark:text-slate-200">
          Ainda não há ficha nenhuma para analisar.
        </p>
        <p className="mt-2 text-slate-500 dark:text-slate-400">
          Estas análises dependem de histórico. Para elas nascerem cheias, importe as fichas da
          planilha:{" "}
          <code className="font-mono text-xs">npx tsx scripts/projetos-importar-historico.ts</code>{" "}
          (sem mais nada ele só simula; com <code className="font-mono text-xs">--gravar</code> no
          fim, grava).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Entrada nos últimos</span>
          {PERIODOS.map((x) => (
            <Botao
              key={x.rotulo}
              ativo={filtro.dias === x.dias}
              onClick={() => setFiltro({ ...filtro, dias: x.dias })}
            >
              {x.rotulo}
            </Botao>
          ))}
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <BotaoRotulos ativo={rotulos} onClick={() => setRotulos(!rotulos)} />
            {ativos > 0 && (
              <button
                type="button"
                onClick={() => setFiltro(FILTRO_VAZIO())}
                className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-500 transition hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400"
              >
                limpar {ativos} filtro{ativos === 1 ? "" : "s"}
              </button>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Situação</span>
          {opcoes.estados.map((e) => (
            <Botao
              key={e.valor}
              ativo={filtro.estados.has(e.valor)}
              onClick={() => {
                const s = new Set(filtro.estados);
                if (s.has(e.valor)) s.delete(e.valor);
                else s.add(e.valor);
                setFiltro({ ...filtro, estados: s });
              }}
            >
              {ESTADOS[e.valor as keyof typeof ESTADOS]?.rotulo ?? e.valor}{" "}
              <span className="text-slate-400">{e.quantas}</span>
            </Botao>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Selecao
            rotulo="Cliente"
            valor={filtro.cliente}
            opcoes={opcoes.clientes}
            aoTrocar={(v) => setFiltro({ ...filtro, cliente: v })}
          />
          <Selecao
            rotulo="Representante"
            valor={filtro.representante}
            opcoes={opcoes.representantes}
            aoTrocar={(v) => setFiltro({ ...filtro, representante: v })}
          />
          <Selecao
            rotulo="Marca"
            valor={filtro.marca}
            opcoes={opcoes.marcas}
            aoTrocar={(v) => setFiltro({ ...filtro, marca: v })}
          />
          <Selecao
            rotulo="Segmento"
            valor={filtro.segmento}
            opcoes={opcoes.segmentos}
            aoTrocar={(v) => setFiltro({ ...filtro, segmento: v })}
          />
          <Selecao
            rotulo="Motivo"
            valor={filtro.motivo}
            opcoes={opcoes.motivos}
            aoTrocar={(v) => setFiltro({ ...filtro, motivo: v })}
          />
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {fichas.length.toLocaleString("pt-BR")} de {todas.length.toLocaleString("pt-BR")} fichas
          {fichas.length === 0 && " · nenhuma ficha neste recorte, afrouxe o filtro"}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Cartao titulo="Fichas" valor={num(p.total)} />
        <Cartao titulo="Abertas" valor={num(p.abertas)} />
        <Cartao titulo="Ciclo (dias úteis)" valor={num(p.cicloMediano)} nota="mediana, entrada até a peça piloto sair" />
        <Cartao titulo="No prazo" valor={pct(p.noPrazo)} nota="entregas dentro da data prometida" />
        <Cartao titulo="Aprovação" valor={pct(p.taxaAprovacao)} nota="sobre as fichas fechadas" />
        <Cartao
          titulo="Esperando resposta"
          valor={num(p.esperandoResposta)}
          nota="peça piloto com o cliente"
          tom={p.esperandoResposta > 0 ? "atencao" : "neutro"}
        />
      </div>

      {doHistorico > 0 && (
        <p className="text-xs text-slate-400">
          {doHistorico.toLocaleString("pt-BR")} destas fichas vieram da planilha antiga
          (importadas). O resto nasceu na plataforma.
        </p>
      )}

      <Secao titulo="Curva ABC de clientes" explica="por CARGA de desenvolvimento, não por faturamento: o cliente que mais pede não é necessariamente o que mais compra">
        <div className="mb-3 flex flex-wrap gap-4 text-sm">
          {resumo.map((r) => (
            <span key={r.faixa} className="text-slate-600 dark:text-slate-300">
              <strong>{r.faixa}</strong>: {r.clientes} cliente{r.clientes === 1 ? "" : "s"} ·{" "}
              {r.fichas} fichas · {pct(r.fatia)}
            </span>
          ))}
        </div>
        <Barras
          rotulos={rotulos}
          dados={abc.slice(0, 15).map((l) => ({
            rotulo: `${l.faixa} · ${l.cliente}`,
            valor: l.total,
            nota: `${pct(l.taxaAprovacao)} aprovação · ciclo ${num(l.cicloMediano)}d`,
          }))}
        />
      </Secao>

      <Secao titulo="Lead time por cliente" explica="mediana de dias úteis da entrada até a peça piloto sair; só clientes com peça piloto enviada">
        <Barras
          rotulos={rotulos}
          dados={clientes
            .filter((c) => c.cicloMediano !== null)
            .sort((a, b) => (b.cicloMediano ?? 0) - (a.cicloMediano ?? 0))
            .slice(0, 15)
            .map((c) => ({
              rotulo: c.cliente,
              valor: c.cicloMediano ?? 0,
              nota: `${c.total} fichas`,
            }))}
          unidade="d"
        />
      </Secao>

      <div className="grid gap-6 lg:grid-cols-2">
        <Secao titulo="Situação das fichas" explica="onde tudo está agora">
          <Barras rotulos={rotulos} dados={estados.map((e) => ({ rotulo: e.rotulo, valor: e.quantas, nota: pct(e.fatia) }))} />
        </Secao>

        <Secao
          titulo="Motivos de não aprovação"
          explica="reprovadas, canceladas e as que a engenharia não liberou"
        >
          <Barras rotulos={rotulos} dados={motivos.slice(0, 10).map((m) => ({ rotulo: m.motivo, valor: m.quantas }))} />
        </Secao>

        <Secao titulo="Taxa de aprovação por cliente" explica="sobre as fichas FECHADAS de cada um; quem tem menos de 5 fechadas fica fora, porque 1 de 1 não é 100%">
          <Barras
            rotulos={rotulos}
            dados={clientes
              .filter((c) => c.fechadas >= 5 && c.taxaAprovacao !== null)
              .sort((a, b) => (b.taxaAprovacao ?? 0) - (a.taxaAprovacao ?? 0))
              .slice(0, 15)
              .map((c) => ({
                rotulo: c.cliente,
                valor: Math.round((c.taxaAprovacao ?? 0) * 100),
                nota: `${c.aprovadas} de ${c.fechadas}`,
              }))}
            unidade="%"
          />
        </Secao>

        <Secao
          titulo="Taxa de aprovação sobre o TOTAL pedido"
          explica="aprovadas sobre tudo que o cliente pediu, inclusive o que nunca voltou; mínimo de 10 fichas"
        >
          <Barras
            rotulos={rotulos}
            dados={clientes
              .filter((c) => c.total >= 10 && c.taxaSobreTotal !== null)
              .sort((a, b) => (b.taxaSobreTotal ?? 0) - (a.taxaSobreTotal ?? 0))
              .slice(0, 15)
              .map((c) => ({
                rotulo: c.cliente,
                valor: Math.round((c.taxaSobreTotal ?? 0) * 100),
                nota: `${c.aprovadas} de ${c.total} pedidas`,
              }))}
            unidade="%"
          />
        </Secao>

        <Secao titulo="Desenvolvimento x Redesenvolvimento" explica="o motivo declarado de cada ficha">
          <Barras rotulos={rotulos} dados={tipos.map((t) => ({ rotulo: t.valor, valor: t.quantas }))} />
        </Secao>

        <Secao titulo="Volume por representante">
          <Barras rotulos={rotulos} dados={representantes.slice(0, 12).map((r) => ({ rotulo: r.valor, valor: r.quantas }))} />
        </Secao>

        <Secao titulo="Volume por marca">
          <Barras rotulos={rotulos} dados={marcas.slice(0, 12).map((m) => ({ rotulo: m.valor, valor: m.quantas }))} />
        </Secao>
      </div>

      <Secao
        titulo="Acerto de primeira"
        explica="de cada 100 desenvolvimentos que o cliente chegou a julgar, quantos ele aprovou já na versão 1; do pior para o melhor"
      >
        <Regra>
          <strong>A regra, escrita.</strong> Um desenvolvimento é a ficha com a sua
          sequência, e as versões dentro dela são as tentativas: quando o cliente pede
          para refazer, nasce a versão seguinte com o mesmo número. Acertou de primeira
          quem o cliente aprovou na versão 1.{" "}
          <strong>Entram na conta</strong> os desenvolvimentos que o cliente julgou, ou
          seja, aprovou alguma versão ou reprovou sem que ninguém refizesse.{" "}
          <strong>Ficam de fora</strong> os cancelados sem resposta, porque cliente que
          sumiu não é variante errada, e os que ainda estão com o cliente, porque ainda não se
          sabe.
        </Regra>

        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Cartao
            titulo="Acerto de primeira"
            valor={pct(acertoDoSetor.taxa)}
            nota={`${num(acertoDoSetor.dePrimeira)} de ${num(acertoDoSetor.julgadas)} julgados`}
          />
          <Cartao titulo="Julgados" valor={num(acertoDoSetor.julgadas)} nota="o denominador" />
          <Cartao
            titulo="Refeitos"
            valor={num(acertoDoSetor.refeitas)}
            nota="aprovados, mas só depois de refazer"
            tom={acertoDoSetor.refeitas > 0 ? "atencao" : "neutro"}
          />
          <Cartao
            titulo="Perdidos"
            valor={num(acertoDoSetor.perdidas)}
            nota="reprovados e nunca aprovados"
            tom={acertoDoSetor.perdidas > 0 ? "atencao" : "neutro"}
          />
        </div>

        <h4 className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          Por cliente
        </h4>
        <Tabela
          vazio={`nenhum cliente com ${MINIMO} desenvolvimentos julgados neste recorte`}
          colunas={["cliente", "julgados", "de 1ª", "refeitos", "perdidos", "acerto"]}
          linhas={acertoPorCliente
            .filter((l) => l.julgadas >= MINIMO)
            .sort((a, b) => (a.taxa ?? 1) - (b.taxa ?? 1))
            .map((l) => ({
              chave: l.rotulo,
              celulas: [
                l.rotulo,
                num(l.julgadas),
                num(l.dePrimeira),
                num(l.refeitas),
                num(l.perdidas),
              ],
              barra: l.taxa,
              rotuloDaBarra: pct(l.taxa),
            }))}
        />

        <h4 className="mt-5 mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          Por representante
        </h4>
        <Barras
          rotulos={rotulos}
          unidade="%"
          dados={acertoPorRep
            .filter((l) => l.julgadas >= MINIMO && l.taxa !== null)
            .sort((a, b) => (a.taxa ?? 0) - (b.taxa ?? 0))
            .map((l) => ({
              rotulo: l.rotulo,
              valor: Math.round((l.taxa ?? 0) * 100),
              nota: `${l.dePrimeira} de ${l.julgadas}`,
            }))}
        />

        <Rodape>
          Fora da conta neste recorte: {num(acertoFora.abertos)} desenvolvimentos ainda em
          aberto, {num(acertoFora.semVeredito)} encerrados sem o cliente julgar a variante e{" "}
          {num(acertoFora.truncados)} cuja versão 1 não veio na importação da planilha
          antiga, que por isso não dizem se houve refação.{" "}
          <strong>Não há acerto por projetista</strong>, e isso foi medido: a coluna de
          responsável da engenharia está preenchida em 1 das {num(todas.length)} fichas, e
          o registro de quem fez a variante só passou a existir agora, na plataforma. Uma coluna
          por projetista hoje seria uma coluna vazia com cara de indicador.
          <br />
          {carimbo}.
        </Rodape>
      </Secao>

      <Secao
        titulo="Tempo de desenvolvimento, do pedido à aprovação"
        explica="dias de calendário do primeiro pedido até o cliente aprovar, somando as refações; do mais demorado para o mais rápido"
      >
        <Regra>
          <strong>A regra, escrita.</strong> O relógio começa na entrada do{" "}
          <em>primeiro</em> pedido do desenvolvimento e para no dia em que o cliente
          aprovou, mesmo que tenha havido refação no meio.{" "}
          <strong>Dias de calendário</strong>, não dias úteis: o &quot;lead time por
          cliente&quot; desta mesma tela mede a capacidade da engenharia e por isso se
          conta em dia de trabalho, mas a espera de um cliente corre no fim de semana
          também, e é ele quem vai ler esta tabela. Os dois números são diferentes de
          propósito.{" "}
          <strong>&quot;Na engenharia&quot;</strong> é a soma dos dias de cada tentativa
          até a peça piloto sair; <strong>&quot;fora&quot;</strong> é todo o resto, que junta a
          peça piloto parada com o cliente e o intervalo até a refação começar. Chama-se
          &quot;fora da engenharia&quot; e não &quot;com o cliente&quot; porque só a
          primeira parte é dele.
        </Regra>

        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Cartao
            titulo="Pedido até aprovação"
            valor={dias(tempoDoSetor.medianaTotal)}
            nota={`mediana de ${num(tempoDoSetor.medidos)} desenvolvimentos aprovados`}
          />
          <Cartao
            titulo="9 de cada 10 em até"
            valor={dias(tempoDoSetor.p90Total)}
            nota="é este o prazo que dá para prometer"
          />
          <Cartao titulo="Na engenharia" valor={dias(tempoDoSetor.medianaNoEng)} nota="mediana" />
          <Cartao
            titulo="Fora da engenharia"
            valor={pct(tempoDoSetor.fatiaForaDoEng)}
            nota="do relógio, num desenvolvimento típico"
          />
        </div>

        <Tabela
          tom="atencao"
          vazio={`nenhum cliente com ${MINIMO} desenvolvimentos aprovados neste recorte`}
          colunas={["cliente", "aprovados", "mediana", "9 em 10", "na engenharia", "fora", "fatia fora"]}
          linhas={tempoPorCliente
            .filter((l) => l.medidos >= MINIMO)
            .sort((a, b) => (b.medianaTotal ?? 0) - (a.medianaTotal ?? 0))
            .map((l) => ({
              chave: l.rotulo,
              celulas: [
                l.rotulo,
                num(l.medidos),
                dias(l.medianaTotal),
                dias(l.p90Total),
                dias(l.medianaNoEng),
                dias(l.medianaForaDoEng),
              ],
              barra: l.fatiaForaDoEng,
              rotuloDaBarra: pct(l.fatiaForaDoEng),
            }))}
        />

        <Rodape>
          ⚠️ <strong>As três medianas não somam</strong>: a mediana do total não é a do
          engenharia mais a de fora dele, porque cada coluna é a mediana da sua própria
          lista. A <strong>fatia</strong> é calculada desenvolvimento por desenvolvimento e
          só depois medianizada, então é ela que responde &quot;num caso típico deste
          cliente, que parte da espera não foi nossa?&quot;.
          <br />
          Fora da conta: {num(tempo.fora.semVersao1)} desenvolvimentos cuja versão 1 não
          veio na importação, {num(tempo.fora.dataImpossivel)} com retorno anterior à
          entrada e {num(tempo.fora.dataNoFuturo)} com data de retorno no futuro, que é erro
          de digitação do ano e não espera. Em {num(tempo.semDecomposicao)} deles as
          tentativas se sobrepõem no tempo, então o total vale mas a separação entre
          engenharia e fora dele fica em branco em vez de inventada.
          <br />
          {carimbo}.
        </Rodape>
      </Secao>

      {canais.length > 0 && (
        <Secao titulo="Segmento" explica="o canal de venda do ERP traduzido para os nomes da programação">
          <Barras rotulos={rotulos} dados={canais.map((c) => ({ rotulo: c.valor, valor: c.quantas }))} />
        </Secao>
      )}

      <Secao
        titulo="Evolução mensal"
        explica="contada pelo mês de ENTRADA: com retorno de mediana 4 dias e cauda de 175, o veredito de uma ficha de janeiro chega em julho, então os meses recentes têm veredito incompleto por natureza"
      >
        <div className="overflow-x-auto">
          <Ordenavel linhas={meses.slice(-24)} ordemNatural="do mês" valorDe={(m, c) => (c === "volume" ? m.entradas : (m as unknown as Record<string, unknown>)[c])}>
            {(o) => (
              <table className="w-full text-sm [&_td]:px-2 [&_td]:py-1 [&_th]:px-2">
                <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <ThOrdenavel {...o.cabecalho("mes")} maiusculas={false} className="py-1 font-normal">mês</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("entradas")} maiusculas={false} className="py-1 font-normal">entradas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("aprovadas")} maiusculas={false} className="py-1 font-normal">aprovadas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("canceladas")} maiusculas={false} className="py-1 font-normal">canceladas</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("cicloMediano")} maiusculas={false} className="py-1 font-normal">ciclo mediano</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("volume")} maiusculas={false} className="py-1 font-normal">volume</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const pico = Math.max(1, ...meses.map((m) => m.entradas));
                    return o.linhas.map((m) => (
                      <tr key={m.mes} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="tabular-nums text-slate-600 dark:text-slate-300">{m.mes}</td>
                        <td className="tabular-nums font-medium">{m.entradas}</td>
                        <td className="tabular-nums text-teal-700 dark:text-teal-400">{m.aprovadas}</td>
                        <td className="tabular-nums text-slate-500">{m.canceladas}</td>
                        <td className="tabular-nums text-slate-500">{num(m.cicloMediano)}</td>
                        <td>
                          <span
                            className="block h-2 rounded bg-teal-500/70"
                            style={{ width: `${Math.max(2, (m.entradas / pico) * 100)}%` }}
                          />
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </div>
      </Secao>
    </div>
  );
}

function Cartao({
  titulo,
  valor,
  nota,
  tom = "neutro",
}: {
  titulo: string;
  valor: string;
  nota?: string;
  tom?: "neutro" | "atencao";
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-xs text-slate-500 dark:text-slate-400">{titulo}</div>
      <div
        className={`mt-0.5 text-xl font-bold tabular-nums ${
          tom === "atencao"
            ? "text-amber-700 dark:text-amber-400"
            : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {valor}
      </div>
      {nota && <div className="text-[11px] text-slate-400">{nota}</div>}
    </div>
  );
}

function Secao({
  titulo,
  explica,
  children,
}: {
  titulo: string;
  explica?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{titulo}</h3>
      {explica && <p className="mt-0.5 mb-3 text-xs text-slate-400">{explica}</p>}
      {children}
    </section>
  );
}

function Regra({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
      {children}
    </div>
  );
}

function Rodape({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{children}</p>;
}

function Tabela({
  colunas,
  linhas,
  vazio,
  tom = "bom",
}: {

  colunas: string[];
  linhas: { chave: string; celulas: string[]; barra: number | null; rotuloDaBarra: string }[];
  vazio: string;
  tom?: "bom" | "atencao";
}) {
  if (linhas.length === 0) return <p className="text-sm text-slate-400">{vazio}</p>;
  const cor = tom === "atencao" ? "bg-amber-500/70" : "bg-teal-500/70";
  return (
    <div className="overflow-x-auto">

      <Ordenavel
        linhas={linhas}
        ordemNatural="da análise"
        valorDe={(l, c) => {
          const i = Number(c);
          if (i === colunas.length - 1) return l.barra;
          const s = l.celulas[i] ?? "";
          const n = /^[-+]?[\d.]+(,\d+)?\s*(%|d|m|h)?$/.test(s.trim()) ? Number(s.trim().replace(/[^\d,-]/g, "").replace(",", ".")) : NaN;
          return Number.isFinite(n) ? n : s;
        }}
      >
        {(o) => (
          <table className="w-full text-sm [&_td]:px-2 [&_td]:py-1 [&_th]:px-2">
            <thead className="text-xs text-slate-500 dark:text-slate-400">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {colunas.map((c, i) => (
                  <ThOrdenavel
                    key={c}
                    {...o.cabecalho(String(i), i === 0)}
                    maiusculas={false}
                    alinhamento={i === 0 ? "esquerda" : "direita"}
                    className="py-1 font-normal"
                  >
                    {c}
                  </ThOrdenavel>
                ))}
              </tr>
            </thead>
            <tbody>
          {o.linhas.map((l) => (
            <tr key={l.chave} className="border-b border-slate-100 dark:border-slate-800/60">
              {l.celulas.map((c, i) => (
                <td
                  key={colunas[i]}
                  className={
                    i === 0
                      ? "whitespace-nowrap text-slate-600 dark:text-slate-300"
                      : "text-right tabular-nums text-slate-700 dark:text-slate-200"
                  }
                >
                  {c}
                </td>
              ))}
              <td>
                <span className="flex items-center justify-end gap-2">
                  <span className="hidden h-2 w-24 rounded bg-slate-100 sm:block dark:bg-slate-800">
                    {l.barra !== null && (
                      <span
                        className={`block h-2 rounded ${cor}`}
                        style={{ width: `${Math.max(2, Math.min(100, l.barra * 100))}%` }}
                      />
                    )}
                  </span>
                  <span className="w-10 shrink-0 text-right font-medium tabular-nums">
                    {l.rotuloDaBarra}
                  </span>
                </span>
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

function Selecao({
  rotulo,
  valor,
  opcoes,
  aoTrocar,
}: {
  rotulo: string;
  valor: string | null;
  opcoes: { valor: string; quantas: number }[];
  aoTrocar: (v: string | null) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{rotulo}</span>
      <ComboBox
        opcoes={[{ value: "", label: `todos (${opcoes.length})` }, ...opcoes.map((o) => ({ value: o.valor, label: `${o.valor} (${o.quantas})` }))]}
        valor={valor ?? ""}
        onChange={(v) => aoTrocar(v === "" ? null : v)}
      />
    </label>
  );
}

function Barras({
  dados,
  unidade = "",
  rotulos = true,
}: {
  dados: { rotulo: string; valor: number; nota?: string }[];
  unidade?: string;
  rotulos?: boolean;
}) {
  if (dados.length === 0) {
    return <p className="text-sm text-slate-400">sem dado suficiente para esta análise</p>;
  }
  const pico = Math.max(1, ...dados.map((d) => d.valor));
  const soma = dados.reduce((s, d) => s + d.valor, 0);
  return (
    <ul className="space-y-1.5">
      {dados.map((d) => {
        const largura = Math.max(1.5, (d.valor / pico) * 100);

        const dentro = largura > 22;
        return (
          <li key={d.rotulo} className="flex items-center gap-2 text-sm">
            <span
              className="w-44 shrink-0 truncate text-slate-600 dark:text-slate-300"
              title={d.rotulo}
            >
              {d.rotulo}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="flex h-4 items-center justify-end rounded bg-teal-500/70"
                style={{ width: `${largura}%` }}
              >
                {rotulos && dentro && (
                  <span className="pr-1.5 text-[10px] font-semibold tabular-nums text-white">
                    {d.valor.toLocaleString("pt-BR")}
                    {unidade}
                  </span>
                )}
              </span>
            </span>
            <span className="w-16 shrink-0 text-right tabular-nums font-medium text-slate-700 dark:text-slate-200">
              {rotulos && !dentro ? `${d.valor.toLocaleString("pt-BR")}${unidade}` : ""}
              {!rotulos && `${d.valor.toLocaleString("pt-BR")}${unidade}`}
              {rotulos && dentro && unidade === "" && soma > 0 && (
                <span className="text-xs font-normal text-slate-400">
                  {Math.round((d.valor / soma) * 100)}%
                </span>
              )}
            </span>
            {d.nota && (
              <span className="hidden w-40 shrink-0 text-right text-xs text-slate-400 sm:block">{d.nota}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
