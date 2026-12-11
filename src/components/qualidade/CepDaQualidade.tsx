"use client";

import { useMemo, useState } from "react";
import { useTiposTeste } from "@/lib/qualidade/useTiposTeste";
import {
  CEP,
  REGRAS,
  caracteristicasCep,
  formatarChance,
  formatarIndice,
  oQueEstaDerivando,
  temAlarmeAtivo,
  type Caracteristica,
  type EnsaioParaCep,
} from "@/lib/qualidade/capacidade";
import { rotuloSlot } from "@/lib/qualidade/comparacao";
import { dataBr } from "@/lib/formato";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { Cartao, Chip, ThOrdenavel, Vazio, botaoMiudo } from "@/components/ui/base";
import GraficoDeControle from "@/components/qualidade/GraficoDeControle";
import LaudoNaJanela from "@/components/qualidade/LaudoNaJanela";

type Filtro = "alarme" | "incapaz" | "derivando" | "todas";
const POR_PAGINA = 60;

const nomeDoEnsaio = (c: Pick<Caracteristica, "teste" | "slot">) => `${c.teste}${c.slot ? rotuloSlot(c.slot) : ""}`;

export function ChipDoCpk({ c }: { c: Pick<Caracteristica, "indices"> }) {
  const ix = c.indices;
  if (ix.semIndice !== null) return <span className="text-xs text-slate-400" title={`Sem índice: ${ix.semIndice}.`}>—</span>;
  const tom = ix.leitura === "capaz" ? "bom" : ix.leitura === "no-limite" ? "espera" : "ruim";
  const faixa = ix.leitura === "capaz" ? "capaz" : ix.leitura === "no-limite" ? "no limite" : "incapaz";
  const titulo =
    `Cpk ${formatarIndice(ix.cpk)} (${faixa}) · Ppk ${formatarIndice(ix.ppk)} · ${ix.n} laudos` +
    (ix.amostraCurta ? `. Amostra curta: menos de ${CEP.amostraMinima} laudos, o índice ainda oscila muito.` : "");
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Chip rotulo={formatarIndice(ix.cpk)} tom={tom} title={titulo} />
      {ix.amostraCurta && <span className="text-[10px] text-slate-400" title={titulo}>curta</span>}
    </span>
  );
}

export default function CepDaQualidade({ ensaios }: { ensaios: readonly EnsaioParaCep[] }) {
  const { escalaDe, carregado } = useTiposTeste();
  const [filtro, setFiltro] = useState<Filtro>("alarme");
  const [familia, setFamilia] = useState("");
  const [esconderCurta, setEsconderCurta] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [quantas, setQuantas] = useState(POR_PAGINA);
  const [laudo, setLaudo] = useState<{ id: string; rotulo: string } | null>(null);

  const resultado = useMemo(() => (carregado ? caracteristicasCep(ensaios, escalaDe) : null), [ensaios, escalaDe, carregado]);
  const comIndice = useMemo(() => (resultado ? resultado.caracteristicas.filter((c) => c.indices.semIndice === null) : []), [resultado]);
  const derivando = useMemo(() => (resultado ? oQueEstaDerivando(resultado.caracteristicas) : []), [resultado]);
  const familias = useMemo(() => [...new Set(comIndice.map((c) => c.familia))].sort((a, b) => a.localeCompare(b, "pt-BR")), [comIndice]);

  const contagem = {
    alarme: derivando.filter(temAlarmeAtivo).length,
    incapaz: derivando.filter((c) => !temAlarmeAtivo(c)).length,
    derivando: derivando.length,
    todas: comIndice.length,
  };

  const linhas = useMemo(() => {
    const base =
      filtro === "alarme"
        ? derivando.filter(temAlarmeAtivo)
        : filtro === "incapaz"
          ? derivando.filter((c) => !temAlarmeAtivo(c))
          : filtro === "derivando"
            ? derivando
            : oQueEstaDerivando(comIndice).concat(comIndice.filter((c) => !c.derivando));
    return base.filter((c) => (!familia || c.familia === familia) && (!esconderCurta || !c.indices.amostraCurta));
  }, [filtro, derivando, comIndice, familia, esconderCurta]);

  if (!resultado) return <p className="py-6 text-center text-sm text-slate-400">Lendo o catálogo de ensaios…</p>;

  const conta = (f: (c: Caracteristica) => boolean) => comIndice.filter(f).length;
  const botoes: [Filtro, string][] = [
    ["alarme", `com alarme de tendência (${contagem.alarme})`],
    ["incapaz", `incapaz, Cpk abaixo de 1 (${contagem.incapaz})`],
    ["derivando", `os dois (${contagem.derivando})`],
    ["todas", `todas as características (${contagem.todas})`],
  ];

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
        Cada linha é uma família × ensaio × sub-medida, com os {CEP.janela} laudos mais recentes. O <strong>Cpk</strong> diz se
        o processo cabe na especificação (≥ 1,33 capaz, 1,00 a 1,33 no limite, abaixo de 1,00 incapaz). O{" "}
        <strong>alarme de tendência</strong> diz que o processo está mudando na direção do limite, antes de o lote reprovar.
        A chance de reprovar é a do próximo laudo, com o processo onde ele está nos últimos {CEP.recentes}.
      </p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Cartao titulo="Com índice" valor={comIndice.length} sufixo={`${conta((c) => !c.indices.amostraCurta)} com ${CEP.amostraMinima}+ laudos`} />
        <Cartao titulo="Capaz (≥ 1,33)" valor={conta((c) => c.indices.leitura === "capaz")} tom="bom" />
        <Cartao titulo="No limite" valor={conta((c) => c.indices.leitura === "no-limite")} tom="atencao" />
        <Cartao titulo="Incapaz (< 1,00)" valor={conta((c) => c.indices.leitura === "incapaz")} tom="ruim" />
        <Cartao titulo="Alarme agora" valor={contagem.alarme} tom={contagem.alarme ? "atencao" : "neutro"} sufixo="mudando rumo ao limite" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {botoes.map(([f, rotulo]) => (
          <button
            key={f}
            type="button"
            onClick={() => {
              setFiltro(f);
              setQuantas(POR_PAGINA);
            }}
            className={botaoMiudo(filtro === f)}
          >
            {rotulo}
          </button>
        ))}
        <button type="button" onClick={() => setEsconderCurta((v) => !v)} className={botaoMiudo(esconderCurta)} title={`Esconde quem tem menos de ${CEP.amostraMinima} laudos na janela`}>
          só com {CEP.amostraMinima}+ laudos
        </button>
        <div className="w-full sm:w-64">
          <ComboBox
            opcoes={[{ value: "", label: "Todas as famílias" }, ...familias.map((f) => ({ value: f, label: f }))]}
            valor={familia}
            onChange={(f) => {
              setFamilia(f);
              setQuantas(POR_PAGINA);
            }}
            placeholder="Filtrar família…"
          />
        </div>
      </div>

      {filtro === "incapaz" && (
        <p className="max-w-3xl text-xs text-amber-700 dark:text-amber-400">
          Incapaz sem alarme quase sempre é processo que JÁ não cabe na especificação há tempo, e não uma mudança de agora:
          a especificação pode estar irreal, ou a família junta produtos de espessuras diferentes debaixo do mesmo limite.
          Confira na Estatística da família, acima, antes de mexer no processo.
        </p>
      )}

      {linhas.length === 0 ? (
        <Vazio
          titulo={filtro === "alarme" ? "Nenhum alarme de tendência agora." : "Nada neste filtro."}
          comoResolver={filtro === "alarme" ? "Nenhuma família está mudando na direção do limite nos últimos laudos." : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <Ordenavel
            linhas={linhas}
            ordemNatural="da maior chance de reprovar o próximo laudo"
            valorDe={(c, col) =>
              col === "ensaio"
                ? nomeDoEnsaio(c)
                : col === "cpk"
                  ? c.indices.cpk
                  : col === "ppk"
                    ? c.indices.ppk
                    : col === "n"
                      ? c.indices.n
                      : col === "alarmes"
                        ? c.alarmes.filter((a) => a.ativo && a.rumoAoLimite).length
                        : (c as unknown as Record<string, unknown>)[col]
            }
          >
            {(o) => (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <ThOrdenavel {...o.cabecalho("familia", true)} className="px-2 py-1.5">Família</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ensaio", true)} className="px-2 py-1.5">Ensaio</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("especificacao", true)} className="px-2 py-1.5">Especificação</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("n")} alinhamento="direita" className="px-2 py-1.5">Laudos</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("cpk")} alinhamento="direita" className="px-2 py-1.5">Cpk</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ppk")} alinhamento="direita" className="px-2 py-1.5">Ppk</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("alarmes")} className="px-2 py-1.5">Alarme</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("chanceDeReprovar")} alinhamento="direita" className="px-2 py-1.5">Chance de reprovar</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("ultimaMedicao")} className="px-2 py-1.5">Último laudo</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.slice(0, quantas).map((c) => (
                    <LinhaDaCaracteristica
                      key={c.chave}
                      c={c}
                      aberta={aberta === c.chave}
                      alternar={() => setAberta(aberta === c.chave ? null : c.chave)}
                      abrirLaudo={(id, rotulo) => setLaudo({ id, rotulo })}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
          {linhas.length > quantas && (
            <div className="border-t border-slate-100 p-2 text-center dark:border-slate-800">
              <button type="button" onClick={() => setQuantas((q) => q + POR_PAGINA)} className={botaoMiudo(false)}>
                mostrar mais {Math.min(POR_PAGINA, linhas.length - quantas)} de {linhas.length - quantas}
              </button>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-slate-400">
        Clique na linha para ver o gráfico de controle. Entram só ensaios medidos em número com limite que o laudo lê
        (grau, nota e especificação ilegível ficam fora), a partir de {CEP.pisoParaCalcular} laudos; família sem laudo do
        ensaio há mais de {CEP.diasParado} dias sai da lista. σ de curto prazo (Cp, Cpk) = amplitude móvel média ÷ 1,128,
        entre laudos seguidos; σ global (Pp, Ppk) = desvio padrão do período. Os alarmes:{" "}
        {Object.values(REGRAS).map((r) => r.nome).join("; ")}.
      </p>

      {laudo && <LaudoNaJanela id={laudo.id} rotulo={laudo.rotulo} aoFechar={() => setLaudo(null)} />}
    </div>
  );
}

function LinhaDaCaracteristica({
  c,
  aberta,
  alternar,
  abrirLaudo,
}: {
  c: Caracteristica;
  aberta: boolean;
  alternar: () => void;
  abrirLaudo: (id: string, rotulo: string) => void;
}) {
  const alarmes = c.alarmes.filter((a) => a.ativo && a.rumoAoLimite);
  return (
    <>
      <tr
        onClick={alternar}
        className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60"
        title="Clique para ver o gráfico de controle"
      >
        <td className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300">{c.familia}</td>
        <td className="px-2 py-1.5 font-medium text-slate-800 dark:text-slate-100">
          {aberta ? "▾ " : "▸ "}
          {nomeDoEnsaio(c)}
        </td>
        <td className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300">{c.especificacao}</td>
        <td className="px-2 py-1.5 text-right tabular-nums text-xs">
          {c.indices.n}
          {c.reprovadasNaJanela > 0 && <span className="text-red-600 dark:text-red-400" title="Reprovados entre estes laudos"> · {c.reprovadasNaJanela} rep.</span>}
        </td>
        <td className="px-2 py-1.5 text-right"><ChipDoCpk c={c} /></td>
        <td className="px-2 py-1.5 text-right tabular-nums text-xs text-slate-600 dark:text-slate-300">{formatarIndice(c.indices.ppk)}</td>
        <td className="px-2 py-1.5">
          <div className="flex flex-wrap gap-1">
            {alarmes.map((a) => (
              <Chip key={`${a.regra}-${a.lado}`} rotulo={REGRAS[a.regra].nome} tom="espera" title={REGRAS[a.regra].frase} />
            ))}
          </div>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-100">{formatarChance(c.chanceDeReprovar)}</td>
        <td className="px-2 py-1.5 whitespace-nowrap text-xs">{dataBr(c.ultimaMedicao)}</td>
      </tr>
      {aberta && (
        <tr className="border-t border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40">
          <td colSpan={9} className="px-3 py-3">
            <GraficoDeControle caracteristica={c} abrirLaudo={abrirLaudo} />
          </td>
        </tr>
      )}
    </>
  );
}
