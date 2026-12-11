"use client";

import { useMemo, useState } from "react";
import { Carregando } from "@/components/ui/base";
import { useProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useParametros } from "@/lib/pcp/useParametros";
import {
  useMetasGestao,
  temMeta,
  type MetaTempo,
  type OutraParada,
} from "@/lib/eficiencia/metasGestao";
import { nf } from "@/components/mes/AnaliseProducao";
import { useMedidos } from "@/lib/mes/useMedidos";
import { ROTULO_DO_MODO, type ModoVelocidade } from "@/lib/eficiencia/metaTeorica";

function CampoMeta({
  valor,
  aoMudar,
  medido,
  unidade,
}: {
  valor: number | null;
  aoMudar: (v: number | null) => void;
  medido: number | null;
  unidade: string;
}) {
  return (
    <div>
      <input
        type="number"
        min={0}
        step="0.1"
        value={valor ?? ""}
        placeholder="sem meta"
        onChange={(e) => {
          const v = e.target.value.trim();
          if (v === "") return aoMudar(null);
          const n = Number(v);
          aoMudar(Number.isFinite(n) && n >= 0 ? n : null);
        }}
        className="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
      <span className="ml-1 text-xs text-slate-400">
        {unidade}
        {medido !== null && ` · medido ${nf(medido, 1)}`}
      </span>
    </div>
  );
}

export default function MetasGestao() {
  const { maquinas, carregado: progCarregada } = useProgramacaoAtiva();
  const { configDe, sementeDe, carregado: paramsCarregados } = useParametros();
  const { metaDe, carregado, tabelaExiste, colunas112, erro, salvar } = useMetasGestao();

  const medidos = useMedidos();

  const [rascunhos, setRascunhos] = useState<Record<string, MetaTempo>>({});
  const [salvando, setSalvando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [novaParada, setNovaParada] = useState<Record<string, OutraParada>>({});

  const nomes = useMemo(
    () => [...new Set(maquinas.map((m) => m.descricao))].sort(),
    [maquinas]
  );

  if (!carregado || !progCarregada || !paramsCarregados) {
    return <Carregando />;
  }
  if (!tabelaExiste) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        A tabela das metas ainda não existe. Rode, no SQL Editor do Supabase,{" "}
        <code className="font-mono">54-metas-gestao-a-vista.sql</code>.
      </p>
    );
  }
  if (nomes.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-400">
        Nenhuma programação importada: as máquinas vêm dela.
      </p>
    );
  }

  const rascunhoDe = (nome: string): MetaTempo => rascunhos[nome] ?? metaDe(nome);
  const mudar = (nome: string, parte: Partial<MetaTempo>) =>
    setRascunhos((r) => ({ ...r, [nome]: { ...rascunhoDe(nome), ...parte, maquina: nome } }));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
        <strong>Estas metas são o DESAFIO, não o plano.</strong> O PCP continua
        sequenciando com os tempos medidos (o possível). A Gestão à vista roda a mesma
        sequência com os tempos daqui e mostra quantas peças o dia renderia se as metas
        fossem cumpridas. Campo vazio = sem meta = vale o medido, então dá para começar
        por um campo só. O <strong>medido</strong> ao lado de cada campo vem do MES (76
        dias, só paradas de produção); onde o MES não tem base, é o parâmetro do PCP.
      </div>

      {aviso && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso}
        </p>
      )}

      {nomes.map((nome) => {
        const m = rascunhoDe(nome);
        const centro = maquinas.find((x) => x.descricao === nome)?.centro ?? nome;

        const cfg = configDe(centro, nome) ?? sementeDe(nome);
        const nova = novaParada[nome] ?? { nome: "", minutos: 0 };
        const mudou = JSON.stringify(m) !== JSON.stringify(metaDe(nome));
        return (
          <section
            key={nome}
            className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {nome}
                {temMeta(m) && (
                  <span className="ml-2 rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                    com metas
                  </span>
                )}
              </h3>
              <button
                type="button"
                disabled={!mudou || salvando === nome}
                onClick={async () => {
                  setSalvando(nome);
                  const falha = await salvar(m);
                  setSalvando(null);
                  if (falha) setAviso(falha);
                  else {
                    setAviso(null);
                    setRascunhos((r) => {
                      const resto = { ...r };
                      delete resto[nome];
                      return resto;
                    });
                  }
                }}
                className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
              >
                {salvando === nome ? "salvando…" : mudou ? "Salvar" : "Salvo"}
              </button>
            </div>

            {!colunas112 && (
              <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                A migração <code>112-meta-teorica.sql</code> ainda não rodou: ajuste de prensa,
                quebra de ferramenta e o modo da velocidade não têm onde ser gravados. Os outros campos
                salvam normalmente.
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Velocidade de cada OP:</span>
              {(["maquina", "real", "padrao"] as ModoVelocidade[]).map((modo) => (
                <button
                  key={modo}
                  type="button"
                  disabled={!colunas112}
                  onClick={() => mudar(nome, { modoVelocidade: modo })}
                  title={
                    modo === "maquina"
                      ? "A velocidade única cadastrada acima, para toda OP."
                      : modo === "real"
                        ? "A medida no MES para a família do item (peças ÷ minutos produzindo). Item sem base cai para a única."
                        : "A declarada no cadastro do item (performance padrão do MES). Item sem padrão cai para a única."
                  }
                  className={`rounded-md border px-2 py-1 transition disabled:opacity-40 ${
                    m.modoVelocidade === modo
                      ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                      : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {ROTULO_DO_MODO[modo]}
                </button>
              ))}
              {medidos.carregado && (medidos.familias?.[centro]?.length ?? 0) > 0 && (
                <span className="text-slate-400">
                  {medidos.familias?.[centro]?.length} famílias com velocidade medida ·{" "}
                  {medidos.padroes?.[centro]?.length ?? 0} com padrão declarado
                </span>
              )}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Velocidade a manter rodando
                <div className="mt-1">
                  <CampoMeta
                    valor={m.velocidadeMMin}
                    aoMudar={(v) => mudar(nome, { velocidadeMMin: v })}
                    medido={medidos.medidos?.[centro]?.velocidade ?? cfg.vel}
                    unidade="pç/min"
                  />
                </div>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Início de turno até produzir
                <div className="mt-1">
                  <CampoMeta
                    valor={m.inicioTurnoMin}
                    aoMudar={(v) => mudar(nome, { inicioTurnoMin: v })}
                    medido={cfg.inicioDeDiaMin}
                    unidade="min"
                  />
                </div>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Fim de turno (produção até fechar)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.fimTurnoMin}
                    aoMudar={(v) => mudar(nome, { fimTurnoMin: v })}
                    medido={cfg.fimDeDiaMin}
                    unidade="min"
                  />
                </div>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Setup operacional por OP (mesma ferramenta)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.setupOpMin}
                    aoMudar={(v) => mudar(nome, { setupOpMin: v })}
                    medido={medidos.medidos?.[centro]?.sugestaoMesmaFerramenta ?? cfg.setupMin}
                    unidade="min/OP"
                  />
                </div>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Troca de ferramenta (por OCORRÊNCIA)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.trocaMatrizMin}
                    aoMudar={(v) => mudar(nome, { trocaMatrizMin: v })}
                    medido={medidos.medidos?.[centro]?.trocaDeMatrizMediana ?? cfg.paradaMin}
                    unidade="min/troca"
                  />
                </div>

                <span className="mt-0.5 block text-[11px] text-slate-400">
                  aplicada onde a fila troca de ferramenta: a plataforma conta as
                  trocas da sequência, não uma média por OP
                </span>
              </label>

              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Ajuste de prensa (por OP)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.ajusteAcabamentoOpMin}
                    aoMudar={(v) => mudar(nome, { ajusteAcabamentoOpMin: v })}
                    medido={medidos.medidos?.[centro]?.ajusteAcabamentoPorOp ?? null}
                    unidade="min/OP"
                  />
                </div>
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  soma ao setup em toda OP
                </span>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Falha de alimentação (por OP)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.falhaAlimentacaoOpMin}
                    aoMudar={(v) => mudar(nome, { falhaAlimentacaoOpMin: v })}
                    medido={medidos.medidos?.[centro]?.rompimentoPorOp ?? null}
                    unidade="min/OP"
                  />
                </div>
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  soma ao setup em toda OP
                </span>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Parada TOTAL por OP (teto alternativo)
                <div className="mt-1">
                  <CampoMeta
                    valor={m.paradaTotalOpMin}
                    aoMudar={(v) => mudar(nome, { paradaTotalOpMin: v })}
                    medido={null}
                    unidade="min/OP"
                  />
                </div>
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  preenchido, substitui setup + outras paradas no cálculo
                </span>
              </label>
            </div>

            <div className="mt-3">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Outras paradas principais (min por OP, somam ao setup no desafio)
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {m.outras.map((o, idx) => (
                  <span
                    key={`${o.nome}-${idx}`}
                    className="flex items-center gap-1 rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    {o.nome}: {nf(o.minutos, 1)} min
                    <button
                      type="button"
                      onClick={() =>
                        mudar(nome, { outras: m.outras.filter((_, i) => i !== idx) })
                      }
                      className="text-slate-400 hover:text-red-600"
                      title="tirar esta parada da meta"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={nova.nome}
                  placeholder="motivo (ex.: lubrificação inicial)"
                  onChange={(e) =>
                    setNovaParada((n) => ({ ...n, [nome]: { ...nova, nome: e.target.value } }))
                  }
                  className="w-44 rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={nova.minutos || ""}
                  placeholder="min"
                  onChange={(e) =>
                    setNovaParada((n) => ({
                      ...n,
                      [nome]: { ...nova, minutos: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={!nova.nome.trim() || nova.minutos <= 0}
                  onClick={() => {
                    mudar(nome, { outras: [...m.outras, { nome: nova.nome.trim(), minutos: nova.minutos }] });
                    setNovaParada((n) => ({ ...n, [nome]: { nome: "", minutos: 0 } }));
                  }}
                  className="rounded-md border border-teal-500 px-2 py-1 text-xs text-teal-700 disabled:opacity-40 dark:text-teal-400"
                >
                  acrescentar
                </button>
              </div>
            </div>
          </section>
        );
      })}

      {erro && <p className="text-sm text-red-600 dark:text-red-400">{erro}</p>}
    </div>
  );
}
