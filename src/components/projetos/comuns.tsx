"use client";

import { useState } from "react";
import type { SituacaoDoPrazo } from "@/lib/projetos/fila";
import { nomeDaFicha, type Ficha } from "@/lib/projetos/tipos";
import { MOTIVO_OUTRO, useMotivosDeCancelamento } from "@/lib/projetos/motivosDeCancelamento";
import Janela from "@/components/ui/Janela";
import { usePergunta } from "@/components/ui/Pergunta";
import { botao } from "@/components/ui/base";

export const dataBr = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR") : "—";

export const dataHoraBr = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

export const TOM_PRAZO: Record<SituacaoDoPrazo, string> = {
  atrasada: "font-semibold text-rose-700 dark:text-rose-400",
  hoje: "font-semibold text-amber-700 dark:text-amber-400",
  no_prazo: "text-slate-600 dark:text-slate-300",
  sem_prazo: "text-slate-400",
};

export const ROTULO_PRAZO: Record<SituacaoDoPrazo, string> = {
  atrasada: "atrasada",
  hoje: "hoje",
  no_prazo: "",
  sem_prazo: "sem prazo",
};

export function partesDoQueProduzir(f: Ficha): string[] {
  const partes: string[] = [];
  if (f.qtd_prancheta) {
    partes.push(`${f.qtd_prancheta} prancheta${f.qtd_prancheta === 1 ? "" : "s"}`);
  }
  if (f.qtd_provas) {
    partes.push(`${f.qtd_provas} peça${f.qtd_provas === 1 ? "" : "s"} ${f.tamanho_provas ?? ""}`.trim());
  }

  if (f.qtd_pecas) {
    partes.push(`${String(f.qtd_pecas).replace(".", ",")} pç`);
  }
  return partes;
}

export function oQueProduzir(f: Ficha): string {
  return partesDoQueProduzir(f).join(" · ") || "—";
}

export function combina(f: Ficha, busca: string): boolean {
  const t = busca.trim().toLowerCase();
  if (!t) return true;
  const alvo = [
    nomeDaFicha(f),
    f.cliente,
    f.marca,
    f.variante_comercial,
    f.produto,
    f.geometria,
    f.familia_base,
    f.eng_responsavel,
    f.solicitante,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return t.split(/\s+/).every((p) => alvo.includes(p));
}

export function MarcaUrgente({ urgente }: { urgente: boolean }) {
  if (!urgente) return null;
  return (
    <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-rose-700 print:border print:border-black dark:bg-rose-500/15 dark:text-rose-300">
      urgente
    </span>
  );
}

export function Cartao({
  titulo,
  valor,
  tom = "neutro",
  sufixo,
}: {
  titulo: string;
  valor: number | string;
  tom?: "neutro" | "ruim" | "atencao" | "urgente";
  sufixo?: string;
}) {
  const cor =
    tom === "ruim"
      ? "text-rose-700 dark:text-rose-400"
      : tom === "urgente"
        ? "text-rose-600 dark:text-rose-400"
        : tom === "atencao"
          ? "text-amber-700 dark:text-amber-400"
          : "text-slate-900 dark:text-slate-100";
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-xs text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className={`mt-0.5 text-2xl font-bold tabular-nums ${cor}`}>{valor}</div>
      {sufixo && <div className="text-[0.7rem] text-slate-400">{sufixo}</div>}
    </div>
  );
}

export function Historia({ f }: { f: Ficha }) {
  const passos: { rotulo: string; quando: string | null }[] = [
    { rotulo: "criada", quando: f.criado_em ?? null },
    { rotulo: "recebida na engenharia", quando: f.eng_inicio },
    { rotulo: "finalizada", quando: f.eng_fim },
    { rotulo: "ok do comercial", quando: f.comercial_ok_em },
    { rotulo: "enviada ao cliente", quando: f.enviada_em },

    { rotulo: "retorno do cliente", quando: f.retorno_em },
    { rotulo: "veredito", quando: f.veredito_em },
    { rotulo: "peça piloto de volta", quando: f.retorno_eng_em ?? null },

    { rotulo: "status alterado", quando: f.status_alterado_em ?? null },
  ].filter((p) => p.quando);
  if (passos.length === 0) return null;
  return (
    <span className="text-[0.7rem] text-slate-400">
      {passos
        .map((p) => `${p.rotulo} ${p.quando!.length > 10 ? dataHoraBr(p.quando) : dataBr(p.quando)}`)
        .join("  ·  ")}
    </span>
  );
}

export const HERANCA_ATE = "2026-08-01";

export function ehHeranca(f: Ficha): boolean {
  return f.entrada_em < HERANCA_ATE;
}

export function MarcaHeranca({ f }: { f: Ficha }) {
  if (!ehHeranca(f)) return null;
  return (
    <span
      className="ml-1.5 text-[0.65rem] text-slate-400"
      title="veio da importacao da planilha, com o prazo que la estava"
    >
      da planilha
    </span>
  );
}

export function BotaoCancelar({
  ficha,
  desabilitado,
  salvando,
  aoCancelar,
}: {
  ficha: Ficha;
  desabilitado: boolean;
  salvando: boolean;
  aoCancelar: (motivo: string) => void | Promise<void>;
}) {
  const [aberto, setAberto] = useState(false);

  const motivos = useMotivosDeCancelamento();
  const pergunta = usePergunta();

  async function cancelarCom(motivo: string) {
    await aoCancelar(motivo);
    setAberto(false);
  }

  async function escolher(motivo: string) {

    if (motivo === MOTIVO_OUTRO) {
      const texto = await pergunta.pedirTexto({
        titulo: `Cancelar ${nomeDaFicha(ficha)}`,
        texto: "Qual o motivo do cancelamento?",
        rotulo: "Motivo",
        placeholder: "qual motivo?",
        obrigatorio: true,
        sim: "Cancelar a ficha",
        nao: "Voltar",
        perigo: true,
      });
      if (texto) await cancelarCom(texto);
      return;
    }
    const ok = await pergunta.confirmar({
      titulo: `Cancelar ${nomeDaFicha(ficha)}`,
      texto: `Cancelar a ficha pelo motivo "${motivo}"?`,
      sim: "Cancelar a ficha",
      nao: "Voltar",
      perigo: true,
    });
    if (ok) await cancelarCom(motivo);
  }

  return (
    <>
      <button
        type="button"
        disabled={desabilitado || salvando}
        onClick={() => setAberto(true)}
        title="Encerrar esta ficha sem levar ao fim. Vai pedir o motivo."
        className="rounded border border-slate-300 px-1.5 py-1 text-[0.7rem] text-slate-500 transition hover:border-red-400 hover:text-red-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400 dark:hover:text-red-400"
      >
        {salvando ? "cancelando…" : "cancelar"}
      </button>
      {aberto && (
        <Janela titulo={`Cancelar ${nomeDaFicha(ficha)}: qual o motivo?`} largura="max-w-md" aoFechar={() => setAberto(false)}>
          <div className="flex flex-col gap-2">
            {motivos.map((motivo) => (
              <button key={motivo} type="button" disabled={salvando} onClick={() => void escolher(motivo)} className={`${botao("calmo")} text-left`}>
                {motivo}
              </button>
            ))}
            <button type="button" disabled={salvando} onClick={() => void escolher(MOTIVO_OUTRO)} className={`${botao("calmo")} text-left italic`}>
              outro (escrever)…
            </button>
          </div>
        </Janela>
      )}
      {pergunta.janela}
    </>
  );
}
