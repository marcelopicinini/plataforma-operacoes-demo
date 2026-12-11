"use client";

import { useMemo, useState } from "react";
import Ordenavel from "@/components/ui/Ordenavel";
import ComboBox from "@/components/ui/ComboBox";
import { Aviso, Cartao, Chip, INPUT, Secao, ThOrdenavel, botaoMiudo } from "@/components/ui/base";
import { dataBr } from "@/lib/formato";
import { classificarAcao, planoDeAcao, type EtapaDaPendencia } from "@/lib/nr/etapas";
import { propostaVencida } from "@/lib/nr/regua";
import { STATUS_PENDENCIA, type StatusPendencia } from "@/lib/nr/tipos";
import type { NrDaTela } from "@/lib/nr/useNr";
import PainelDaPendencia from "./PainelDaPendencia";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function numeroDigitado(t: string): number | null | undefined {
  const limpo = t.replace(/R\$|\s/g, "");
  if (limpo === "") return null;
  const n = Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(limpo) ? limpo.replace(/\./g, "") : limpo);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
const OPCOES_DE_STATUS = STATUS_PENDENCIA.map((s) => ({ value: s.id, label: s.rotulo }));
const FAIXAS = [
  { id: "todas", rotulo: "todas" },
  { id: "alto", rotulo: "HRN alto (≥ 112,5)" },
  { id: "significativo", rotulo: "a partir de 80" },
] as const;

const REFERENCIAS_ELETRICAS = [
  "chave de corda com cabo de aço e fixação: cerca de R$ 800 de material (valor ilustrativo)",
  "botão de emergência: cerca de R$ 80 de material; kit básico com serviço: cerca de R$ 850 (valor ilustrativo)",
  "porta monitorada (sensor + atuador de segurança): cerca de R$ 2 mil por porta, com serviço (valor ilustrativo)",
  "adequação elétrica completa por máquina: de R$ 25 mil a R$ 60 mil, conforme o porte (valor ilustrativo)",
];

export default function PlanoDeAcaoNr({ nr, hoje, podeEditar }: { nr: NrDaTela; hoje: string; podeEditar: boolean }) {
  const { base } = nr;
  const [faixa, setFaixa] = useState<(typeof FAIXAS)[number]["id"]>("todas");
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [chamandoDe, setChamandoDe] = useState<string | null>(null);
  const [obsDoChamado, setObsDoChamado] = useState("");
  const [enviandoChamado, setEnviandoChamado] = useState(false);

  const nomeDaMaquina = useMemo(() => {
    const m = new Map(base.equipamentos.map((e) => [e.id, e.nome]));
    return (id: string | null) => (id ? m.get(id) ?? "(máquina)" : "(sem máquina)");
  }, [base.equipamentos]);
  const plano = useMemo(() => planoDeAcao(base.pendencias, base.etapasDasPendencias ?? [], nomeDaMaquina), [base.pendencias, base.etapasDasPendencias, nomeDaMaquina]);

  const fisicas = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return plano.fisicas
      .filter((l) => (faixa === "alto" ? (l.pendencia.hrn ?? 0) >= 112.5 : faixa === "significativo" ? (l.pendencia.hrn ?? 0) >= 80 : true))
      .filter((l) => !b || [l.pendencia.codigo, l.maquina, l.etapa.oQue, l.etapa.responsavel ?? "", l.pendencia.titulo].some((x) => x.toLowerCase().includes(b)))
      .map((l) => ({
        ...l,
        codigo: l.pendencia.codigo,
        hrn: l.pendencia.hrn,
        oQue: l.etapa.oQue,
        horas: l.etapa.horas,
        material: l.etapa.material,
        status: l.etapa.status,
        responsavel: l.etapa.responsavel,
        prazo: l.etapa.prazo,
        barreira: classificarAcao(l.etapa.oQue).barreira,

        chamado: /chamado aberto para a manutenção/i.test(l.etapa.observacao ?? "") ? 1 : 0,
      }));
  }, [plano.fisicas, faixa, busca]);
  const somaDe = (ls: typeof fisicas) => ({ n: ls.length, valor: ls.reduce((s, l) => s + (l.valor ?? 0), 0), horas: ls.reduce((s, l) => s + (l.horas ?? 0), 0) });
  const total = somaDe(fisicas);
  const emExecucao = plano.fisicas.filter((l) => l.etapa.status === "em_execucao").length;
  const pendenciaAberta = aberta ? base.pendencias.find((p) => p.id === aberta) : undefined;

  if (base.etapasDisponivel === false) {
    return (
      <Aviso
        tom="atencao"
        texto="O plano de ação precisa da migração 248 (as duas etapas: física e elétrica). Rode supabase/248-nr-etapas-fisica-e-eletrica.sql no Supabase e recarregue a tela."
      />
    );
  }

  async function abrirChamado(e: EtapaDaPendencia) {
    setEnviandoChamado(true);
    setMsg(null);
    try {
      const r = await fetch("/api/manutencao/nr-chamado", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ etapaId: e.id, observacao: obsDoChamado }) });
      const j = (await r.json().catch(() => ({}))) as { erro?: string; local?: string; urgencia?: string };
      if (!r.ok) {
        setMsg(j.erro ?? `Não consegui abrir o chamado (HTTP ${r.status}).`);
        return;
      }
      setChamandoDe(null);
      setAviso(`Chamado aberto para a manutenção: ${j.local ?? "máquina"}, urgência ${j.urgencia ?? "?"}. Já está na fila deles, com tudo desta etapa.`);
      await nr.recarregar();
    } finally {
      setEnviandoChamado(false);
    }
  }

  async function mudar(e: EtapaDaPendencia, mudanca: Parameters<NrDaTela["salvarEtapa"]>[1]) {
    const m = { ...mudanca };
    if (m.status === "concluido" && !e.concluidaEm) m.concluidaEm = hoje;
    setMsg(await nr.salvarEtapa(e, m));
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border-l-4 border-teal-500 bg-teal-50 px-4 py-3 text-sm text-slate-700 dark:bg-teal-500/10 dark:text-slate-200">
        <strong>Como usar.</strong> Cada pendência de máquina tem duas etapas. A <strong>1ª, física</strong> (proteção fixa, anti-dedos, retenção, guarda-corpo,
        grade, placa) anda sozinha: é a lista de baixo, do maior risco para o menor, para programar com a manutenção e a serralheria. A <strong>2ª, elétrica</strong>{" "}
        (emergência, chave de corda, porta monitorada, painel) espera a adequação elétrica da máquina e fica registrada por máquina. Com a física feita o risco
        baixa, mas a pendência só fecha quando as duas fecharem.
      </div>
      {msg && <Aviso tom="ruim" texto={msg} />}
      {aviso && <Aviso tom="ok" texto={aviso} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Cartao titulo="Proteções que podemos adiantar" valor={plano.fisicas.length} sufixo={`Valor previsto ${brl(plano.fisicas.reduce((s, l) => s + (l.valor ?? 0), 0))}`} tom={plano.fisicas.length ? "atencao" : "bom"} />
        <Cartao titulo="Física em execução" valor={emExecucao} />
        <Cartao titulo="Física concluída" valor={plano.fisicasConcluidas} tom={plano.fisicasConcluidas ? "bom" : "neutro"} />
        <Cartao titulo="Elétrica aguardando" valor={plano.eletricas.reduce((s, g) => s + g.pendencias.length, 0)} sufixo={`em ${plano.eletricas.length} máquinas`} />
        <Cartao titulo="Prontas para fechar" valor={plano.prontasParaFechar.length} sufixo="as duas etapas feitas" tom={plano.prontasParaFechar.length ? "atencao" : "neutro"} />
      </div>

      <Secao
        titulo="1ª etapa: a parte física, que dá para tocar já"
        explica={`Do maior HRN para o menor; no mesmo HRN, a barreira física vem antes da placa. O valor é só o MATERIAL, numa premissa por tipo de medida; as horas são da equipe interna e não entram como custo. Corrija as horas, o material ou ponha o valor da cotação na etapa (clique na linha).`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          {FAIXAS.map((f) => (
            <button key={f.id} type="button" className={botaoMiudo(faixa === f.id)} onClick={() => setFaixa(f.id)}>
              {f.rotulo}
            </button>
          ))}
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="buscar máquina, código, o que fazer, responsável…" className={`${INPUT} max-w-xs`} />
          <span className="text-slate-500">
            {total.n} etapas · {total.horas.toLocaleString("pt-BR")} h da equipe interna · {brl(total.valor)} de material
          </span>
        </div>
        {fisicas.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma etapa física aberta neste filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <Ordenavel linhas={fisicas} ordemNatural="do maior risco">
              {(o) => (
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500">
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("hrn")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">HRN</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("maquina", true)} maiusculas={false} className="px-2 py-1.5 font-normal">máquina</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("oQue", true)} maiusculas={false} className="px-2 py-1.5 font-normal">o que fazer</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("horas")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">horas</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("valor")} alinhamento="direita" maiusculas={false} className="px-2 py-1.5 font-normal">R$</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("status", true)} maiusculas={false} className="px-2 py-1.5 font-normal">status</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("responsavel", true)} maiusculas={false} className="px-2 py-1.5 font-normal">responsável</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("prazo", true)} maiusculas={false} className="px-2 py-1.5 font-normal">prazo</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("chamado")} maiusculas={false} className="px-2 py-1.5 font-normal">manutenção</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((l) => {
                      const vencido = !!l.prazo && l.prazo < hoje;
                      const parar = (e: { stopPropagation: () => void }) => e.stopPropagation();
                      return (
                        <tr
                          key={l.etapa.id}
                          onClick={() => setAberta(l.pendencia.id)}
                          className={`cursor-pointer border-b border-slate-100 align-top hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-900/40 ${(l.hrn ?? 0) >= 112.5 ? "bg-red-50/40 dark:bg-red-500/5" : ""}`}
                        >
                          <td className="whitespace-nowrap px-2 py-1.5 text-right">
                            <span className={`font-semibold tabular-nums ${(l.hrn ?? 0) >= 112.5 ? "text-red-700 dark:text-red-400" : (l.hrn ?? 0) >= 80 ? "text-amber-700 dark:text-amber-400" : "text-slate-700 dark:text-slate-300"}`}>{l.hrn ?? "—"}</span>
                            <span className="block font-mono text-[10px] text-slate-400">{l.codigo}</span>
                          </td>
                          <td className="px-2 py-1.5 text-slate-800 dark:text-slate-200">{l.maquina}</td>
                          <td className="min-w-[18rem] max-w-[28rem] px-2 py-1.5">
                            <span className="line-clamp-3 text-slate-700 dark:text-slate-200" title={l.oQue}>{l.oQue}</span>
                            <span className="mt-0.5 flex flex-wrap gap-1">
                              {!l.barreira && <Chip rotulo="só aviso" tom="neutro" title="Placa ou laudo: avisa, não tira a mão do perigo." />}
                              {l.eletricaAberta && <Chip rotulo="a elétrica vem depois" tom="espera" title="A 2ª etapa desta pendência espera a adequação elétrica: com a física feita o risco baixa, mas a pendência continua aberta." />}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300" onClick={parar}>
                            {podeEditar ? (
                              <input
                                inputMode="decimal"
                                defaultValue={l.horas ?? ""}
                                key={`h${l.etapa.id}${l.horas ?? ""}`}
                                onBlur={(e) => {
                                  const v = numeroDigitado(e.target.value);
                                  if (v !== undefined && v !== (l.horas ?? null)) void mudar(l.etapa, { horas: v });
                                }}
                                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                                title="Horas da equipe interna: carga de trabalho, não entram no valor."
                                className="w-14 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-right text-xs dark:border-slate-700"
                              />
                            ) : (
                              (l.horas ?? "")
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-slate-800 dark:text-slate-200" onClick={parar}>
                            {podeEditar ? (
                              <input
                                inputMode="decimal"
                                defaultValue={l.valor === null ? "" : Math.round(l.valor).toLocaleString("pt-BR")}
                                key={`v${l.etapa.id}${l.valor ?? ""}`}
                                onBlur={(e) => {
                                  const v = numeroDigitado(e.target.value);
                                  if (v === undefined || v === (l.valor === null ? null : Math.round(l.valor))) return;
                                  void mudar(l.etapa, { valor: v });
                                }}
                                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                                title="Digite o valor da cotação ou o valor fechado: ele vale no lugar da estimativa."
                                className="w-20 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-right text-xs dark:border-slate-700"
                              />
                            ) : l.valor === null ? (
                              ""
                            ) : (
                              brl(l.valor)
                            )}
                            <span className="block text-[10px] text-slate-400">
                              {l.etapa.valor !== null ? (
                                <>
                                  valor informado
                                  {podeEditar && (l.etapa.horas !== null || l.etapa.material !== null) && (
                                    <button type="button" onClick={() => void mudar(l.etapa, { valor: null })} className="ml-1 underline decoration-dotted hover:text-slate-600" title="Apaga o valor digitado e volta à estimativa (horas × R$ 80 + metal).">
                                      voltar à estimativa
                                    </button>
                                  )}
                                </>
                              ) : (
                                "estimativa"
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-1.5" onClick={parar}>
                            {podeEditar ? (
                              <div className="w-32">
                                <ComboBox compacto opcoes={OPCOES_DE_STATUS} valor={l.status} onChange={(v) => v !== l.status && void mudar(l.etapa, { status: v as StatusPendencia })} />
                              </div>
                            ) : (
                              STATUS_PENDENCIA.find((s) => s.id === l.status)?.rotulo
                            )}
                          </td>
                          <td className="px-2 py-1.5" onClick={parar}>
                            {podeEditar ? (
                              <input
                                list="nr-responsaveis"
                                defaultValue={l.responsavel ?? ""}
                                key={l.responsavel ?? ""}
                                onBlur={(e) => {
                                  const v = e.target.value.trim() || null;
                                  if (v !== (l.responsavel ?? null)) void mudar(l.etapa, { responsavel: v });
                                }}
                                className="w-28 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700"
                                placeholder="—"
                              />
                            ) : (
                              l.responsavel ?? "—"
                            )}
                          </td>
                          <td className={`whitespace-nowrap px-2 py-1.5 ${vencido ? "font-medium text-red-600 dark:text-red-400" : ""}`} onClick={parar}>
                            {podeEditar ? (
                              <input type="date" value={l.prazo ?? ""} onChange={(e) => void mudar(l.etapa, { prazo: e.target.value || null })} className="rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700" />
                            ) : l.prazo ? (
                              dataBr(l.prazo)
                            ) : (
                              "—"
                            )}
                            {vencido && <span className="block text-[10px]">vencido</span>}
                          </td>

                          <td className="whitespace-nowrap px-2 py-1.5" onClick={parar}>
                            {l.chamado ? (
                              <Chip rotulo="chamado aberto" tom="bom" title={l.etapa.observacao ?? ""} />
                            ) : !podeEditar ? (
                              "—"
                            ) : chamandoDe === l.etapa.id ? (
                              <span className="flex flex-col gap-1">
                                <textarea
                                  value={obsDoChamado}
                                  onChange={(e) => setObsDoChamado(e.target.value)}
                                  rows={2}
                                  placeholder="observação para a equipe (opcional)"
                                  className="w-44 rounded border border-slate-300 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700"
                                />
                                <span className="flex gap-1">
                                  <button type="button" disabled={enviandoChamado} onClick={() => void abrirChamado(l.etapa)} className="rounded bg-teal-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                                    {enviandoChamado ? "abrindo…" : "abrir"}
                                  </button>
                                  <button type="button" onClick={() => setChamandoDe(null)} className="text-[11px] text-slate-400 hover:text-slate-600">
                                    sair
                                  </button>
                                </span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setObsDoChamado("");
                                  setChamandoDe(l.etapa.id);
                                }}
                                className={botaoMiudo(false)}
                                title="Abre um chamado na fila da manutenção com tudo desta etapa: código, HRN, máquina, o que fazer, horas, valor e prazo."
                              >
                                abrir chamado
                              </button>
                            )}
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
      </Secao>

      <Secao
        titulo="2ª etapa: a parte elétrica, por máquina"
        explica="O que espera a adequação elétrica de cada máquina, registrado para não se perder. O dinheiro dessa parte costuma estar na proposta da máquina (do fabricante ou do integrador), não no cenário."
      >
        {plano.eletricas.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma etapa elétrica aberta.</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {plano.eletricas.map((g) => {
              const propostas = base.propostas.filter((p) => g.equipamentoId && p.equipamentoId === g.equipamentoId && p.decisao !== "substituido");
              return (
                <div key={g.maquina} className="rounded-md border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{g.maquina}</p>
                    <span className="text-slate-500">
                      {g.pendencias.length} cenário(s) · maior HRN <strong className="tabular-nums">{g.maiorHrn ?? "—"}</strong>
                    </span>
                  </div>
                  <p className="mt-1 text-slate-500">
                    {propostas.length === 0
                      ? "Sem proposta elétrica ligada a esta máquina: é a fila de cotação."
                      : propostas.map((p) => `${p.codigo} ${brl(p.valorTotal)} (${p.decisao.replace("_", " ")}${propostaVencida(p, hoje) ? ", validade vencida" : ""})`).join(" · ")}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {g.pendencias.map(({ pendencia, etapa }) => (
                      <li key={etapa.id}>
                        <button type="button" className="text-left hover:underline" onClick={() => setAberta(pendencia.id)}>
                          <span className="font-mono text-slate-400">{pendencia.codigo}</span>{" "}
                          <span className="tabular-nums text-slate-500">{pendencia.hrn ?? ""}</span> <span className="text-slate-700 dark:text-slate-200">{etapa.oQue}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-3 text-[11px] text-slate-500">
          <strong>Referências de preço para itens elétricos</strong>: {REFERENCIAS_ELETRICAS.join("; ")}.
        </p>
      </Secao>

      {(plano.prontasParaFechar.length > 0 || plano.semEtapa.length > 0) && (
        <Secao titulo="Para arrumar" explica="O que a lista acima não mostra e pede uma ação de cadastro.">
          {plano.prontasParaFechar.length > 0 && (
            <div className="mb-3 text-xs">
              <p className="font-medium text-slate-700 dark:text-slate-200">As duas etapas feitas, falta fechar a pendência (data e evidência):</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {plano.prontasParaFechar.map((p) => (
                  <button key={p.id} type="button" className={botaoMiudo(false)} onClick={() => setAberta(p.id)}>
                    {p.codigo}
                  </button>
                ))}
              </div>
            </div>
          )}
          {plano.semEtapa.length > 0 && (
            <div className="text-xs">
              <p className="font-medium text-slate-700 dark:text-slate-200">Pendências de máquina sem as etapas (APR nova): abra e crie a física e a elétrica.</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {plano.semEtapa.map((p) => (
                  <button key={p.id} type="button" className={botaoMiudo(false)} onClick={() => setAberta(p.id)}>
                    {p.codigo}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Secao>
      )}

      {pendenciaAberta && (
        <PainelDaPendencia key={pendenciaAberta.id} p={pendenciaAberta} nr={nr} hoje={hoje} podeEditar={podeEditar} posicao="plano de ação" onFechar={() => setAberta(null)} onAnterior={null} onSeguinte={null} />
      )}
    </div>
  );
}
