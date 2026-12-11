"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import {
  DESFECHOS,
  ESTADOS,
  nomeCompletoDoItem,
  nomeDaFicha,
  type Desfecho,
  type Estado,
  type Ficha,
} from "@/lib/projetos/tipos";
import type { aplicarVeredito } from "@/lib/projetos/veredito";
import { DATAS_DA_FICHA, situacaoDaFicha } from "@/lib/projetos/historicoProjetos";
import { CAMPOS_EDITAVEIS, type CampoEditavel } from "@/lib/projetos/editarFicha";
import { ROTULO_DO_MATERIAL } from "@/lib/projetos/material";
import Janela from "@/components/ui/Janela";
import ComboBox from "@/components/ui/ComboBox";
import { Aviso, botao, botaoMiudo } from "@/components/ui/base";
import { BotaoCancelar, Historia, dataBr, dataHoraBr } from "./comuns";

export type AbaDaFicha = "detalhes" | "situacao" | "corrigir";

const CAMPO_EDICAO =
  "mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950";

export const rotuloDoDesfecho = (d: Desfecho | null): string =>
  d === null ? "" : (DESFECHOS.find((x) => x.id === d)?.rotulo ?? d);

export default function FichaNaJanela({
  ficha: fc,
  aba,
  aoTrocarAba,
  rascunho,
  setRascunho,
  salvando,
  aviso,
  aoAplicar,
  aoSalvar,
  aoFechar,
}: {

  ficha: Ficha;
  aba: AbaDaFicha;

  aoTrocarAba: (aba: AbaDaFicha) => void;
  rascunho: Partial<Record<CampoEditavel, string>>;
  setRascunho: Dispatch<SetStateAction<Partial<Record<CampoEditavel, string>>>>;
  salvando: boolean;

  aviso: string | null;
  aoAplicar: (estado: Estado, extra: Parameters<typeof aplicarVeredito>[2]) => void;
  aoSalvar: () => void;
  aoFechar: () => void;
}) {
  const ABAS: { id: AbaDaFicha; nome: string }[] = [
    { id: "detalhes", nome: "Detalhes" },
    { id: "situacao", nome: ESTADOS[fc.estado].aberto ? "Situação" : "Corrigir situação" },
    { id: "corrigir", nome: "Corrigir dados" },
  ];

  return (
    <Janela titulo={`Ficha ${nomeDaFicha(fc)} · ${fc.cliente} · ${fc.variante_comercial}`} aoFechar={aoFechar}>
      <div className="space-y-3">
        <nav className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
          {ABAS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => aoTrocarAba(x.id)}
              className={`-mb-px border-b-2 px-3 py-1.5 text-sm font-medium ${
                aba === x.id
                  ? "border-teal-500 text-teal-700 dark:text-teal-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {x.nome}
            </button>
          ))}
        </nav>

        <Aviso texto={aviso} />

        {aba === "detalhes" && (
          <div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Bloco titulo="Identificação">
                <Dado rotulo="Ficha" valor={nomeDaFicha(fc)} />
                <Dado rotulo="Item" valor={nomeCompletoDoItem(fc)} />
                <Dado rotulo="DP" valor={fc.dp} />
                <Dado rotulo="Por que" valor={fc.motivo} />
                <Dado rotulo="Urgente" valor={fc.urgente ? "sim" : null} />
              </Bloco>
              <Bloco titulo="Cliente">
                <Dado rotulo="Cliente" valor={fc.cliente} />
                <Dado rotulo="Código" valor={fc.cliente_codigo} />
                <Dado rotulo="Grupo" valor={fc.cliente_grupo} />
                <Dado rotulo="Marca" valor={fc.marca} />
                <Dado rotulo="Representante" valor={fc.representante} />
                <Dado rotulo="Solicitante" valor={fc.solicitante} />
                <Dado rotulo="Canal" valor={fc.canal_venda} />
              </Bloco>
              <Bloco titulo="Material">
                <Dado rotulo={ROTULO_DO_MATERIAL.produto} valor={fc.produto} />
                <Dado rotulo={ROTULO_DO_MATERIAL.geometria} valor={fc.geometria} />

                <Dado rotulo="Liga (tipo)" valor={fc.base_tipo} />
                <Dado rotulo="Variante de base" valor={fc.variante_base} />
                <Dado rotulo="Liga (registro antigo)" valor={fc.base_tipo || fc.variante_base ? null : fc.familia_base} />
                <Dado rotulo={ROTULO_DO_MATERIAL.variante_comercial} valor={fc.variante_comercial} />
              </Bloco>
              <Bloco titulo="Pranchetas/peças">
                <Dado rotulo="Pranchetas" valor={fc.qtd_prancheta} />
                <Dado rotulo="Peças" valor={fc.qtd_provas} />
                <Dado rotulo="Tamanho das peças" valor={fc.tamanho_provas} />
                <Dado rotulo="Observações" valor={fc.observacoes} />
              </Bloco>
              <Bloco titulo="Engenharia">
                <Dado rotulo="Projetista" valor={fc.eng_responsavel} />
                <Dado rotulo="Veredito da engenharia" valor={fc.eng_veredito} />
                <Dado rotulo="Observação da engenharia" valor={fc.eng_observacao} />
                <Dado rotulo="Entregue a" valor={fc.entregue_a} />
                <Dado rotulo="Item ERP" valor={fc.item ?? fc.item_erp} />
                <Dado rotulo="Item ERP (parcial)" valor={fc.item_meia} />
              </Bloco>
              <Bloco titulo="Situação">
                <Dado rotulo="Situação" valor={situacaoDaFicha(fc)} />
                <Dado rotulo="Estado" valor={ESTADOS[fc.estado].rotulo} />
                <Dado rotulo="Desfecho" valor={rotuloDoDesfecho(fc.desfecho)} />
                <Dado rotulo="Motivo" valor={fc.motivo_situacao} />
                <Dado rotulo="Manifestação" valor={fc.manifestacao} />
              </Bloco>
            </div>

            <div className="mt-4">
              <p className="mb-1 text-[0.7rem] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Datas gravadas
              </p>
              <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
                {DATAS_DA_FICHA.map((d) => {
                  const v = fc[d.id] as string | null | undefined;
                  return (
                    <p
                      key={d.id}
                      title={d.explica}
                      className={v ? "text-xs text-slate-600 dark:text-slate-300" : "text-xs text-slate-400 dark:text-slate-600"}
                    >
                      <span className="text-slate-500 dark:text-slate-400">{d.rotulo}: </span>
                      <span className="tabular-nums">{v ? (v.length > 10 ? dataHoraBr(v) : dataBr(v)) : "—"}</span>
                    </p>
                  );
                })}
              </div>
              <div className="mt-2">
                <Historia f={fc} />
              </div>
            </div>
          </div>
        )}

        {aba === "situacao" && (
          <div>
            {ESTADOS[fc.estado].aberto ? (
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                A ficha <strong>{nomeDaFicha(fc)}</strong> está em <strong>{ESTADOS[fc.estado].rotulo}</strong>
                {fc.enviada_em ? ` desde a entrega em ${dataBr(fc.enviada_em)}` : ""}. O que o cliente respondeu?
                Grava a data do retorno e entra nas análises como qualquer outra.
              </p>
            ) : (
              <p className="mb-2 text-xs text-rose-700 dark:text-rose-400">
                <strong>Corrigindo uma ficha já encerrada.</strong> A ficha {nomeDaFicha(fc)} está em{" "}
                <strong>{situacaoDaFicha(fc)}</strong>
                {fc.retorno_em ? `, com retorno do cliente em ${dataBr(fc.retorno_em)}` : ""}. A correção fica
                gravada com a data de hoje como <em>alteração de status</em>, e a data do retorno do cliente não
                muda: o prazo continua sendo medido pela primeira resposta.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {DESFECHOS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={salvando}
                  title={d.explica}
                  onClick={() => aoAplicar(d.estado, { desfecho: d.id })}
                  className={`rounded border px-2 py-1 text-xs transition disabled:opacity-40 ${
                    d.tom === "bom"
                      ? "border-slate-300 text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
                      : "border-slate-300 text-slate-600 hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  {d.rotulo}
                </button>
              ))}

              <BotaoCancelar
                ficha={fc}
                desabilitado={salvando}
                salvando={salvando}
                aoCancelar={(motivo) => aoAplicar("cancelado", { motivo_situacao: motivo })}
              />
              <button
                type="button"
                onClick={aoFechar}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Deixa como está
              </button>
            </div>
            <p className="mt-2 text-[0.7rem] text-slate-400">
              &quot;Reprovado, fazer nova versão&quot; aqui só registra o veredito: a versão seguinte não é criada
              a partir do histórico, para não entrar trabalho antigo na fila de hoje. Para refazer a variante, abra a
              ficha nova pela Programação comercial.
            </p>
          </div>
        )}

        {aba === "corrigir" && (
          <div>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
              Corrigindo a ficha <strong>{nomeDaFicha(fc)}</strong>. Fica registrado quem mudou o quê no histórico
              da ficha. Situação, desfecho e as datas do fluxo não são editáveis aqui: elas são a medição do
              processo. Trocar a <strong>variante comercial</strong>, o <strong>cliente</strong> ou a{" "}
              <strong>marca</strong> troca também nas outras versões e famílias da ficha {fc.ficha} que tinham o
              mesmo valor: esses três são da ficha, não da linha.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPOS_EDITAVEIS.map((c) => {

                const Rotulo = c.tipo === "sim_nao" ? "div" : "label";
                return (
                  <Rotulo key={c.id} className="block">
                    <span className="block text-[0.7rem] font-medium text-slate-600 dark:text-slate-300">
                      {c.rotulo}
                      {"obrigatorio" in c && c.obrigatorio && <span className="text-rose-600 dark:text-rose-400"> *</span>}
                    </span>
                    {c.tipo === "longo" ? (
                      <textarea
                        rows={2}
                        value={rascunho[c.id] ?? ""}
                        onChange={(e) => setRascunho((r) => ({ ...r, [c.id]: e.target.value }))}
                        className={CAMPO_EDICAO}
                      />
                    ) : c.tipo === "opcoes" ? (
                      <div className="mt-0.5">

                        <ComboBox
                          opcoes={[
                            { value: "", label: "(vazio)" },
                            ...c.opcoes.map((o) => ({ value: o, label: o })),
                            ...((rascunho[c.id] ?? "") !== "" && !(c.opcoes as readonly string[]).includes(rascunho[c.id] ?? "")
                              ? [{ value: rascunho[c.id] ?? "", label: `${rascunho[c.id]} (fora da lista)` }]
                              : []),
                          ]}
                          valor={rascunho[c.id] ?? ""}
                          onChange={(v) => setRascunho((r) => ({ ...r, [c.id]: v }))}
                        />
                      </div>
                    ) : c.tipo === "sim_nao" ? (
                      <span className="mt-0.5 flex gap-1">
                        {(
                          [
                            ["false", "não"],
                            ["true", "sim"],
                          ] as const
                        ).map(([v, rotulo]) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setRascunho((r) => ({ ...r, [c.id]: v }))}
                            className={botaoMiudo((rascunho[c.id] === "true" ? "true" : "false") === v)}
                          >
                            {rotulo}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <input
                        type={c.tipo === "data" ? "date" : c.tipo === "numero" ? "number" : "text"}
                        min={c.tipo === "numero" ? 0 : undefined}
                        step={c.tipo === "numero" ? 1 : undefined}
                        value={rascunho[c.id] ?? ""}
                        onChange={(e) => setRascunho((r) => ({ ...r, [c.id]: e.target.value }))}
                        className={CAMPO_EDICAO}
                      />
                    )}
                  </Rotulo>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" disabled={salvando} onClick={aoSalvar} className={botao("firme", "pequeno")}>
                {salvando ? "Salvando…" : "Salvar correção"}
              </button>
              <button
                type="button"
                onClick={aoFechar}
                className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Deixa como está
              </button>
            </div>
          </div>
        )}
      </div>
    </Janela>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[0.7rem] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
        {titulo}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string | number | null | undefined }) {
  if (valor === null || valor === undefined || valor === "") return null;
  return (
    <p className="text-xs text-slate-700 dark:text-slate-300">
      <span className="text-slate-500 dark:text-slate-400">{rotulo}: </span>
      {valor}
    </p>
  );
}
