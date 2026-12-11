"use client";

import type { ProgramacaoAtiva } from "@/lib/pcp/useProgramacaoAtiva";
import { useNomesDeUsuarios } from "@/lib/perfil/useNomesDeUsuarios";

export function UltimaPublicacao({
  prog,
  centro,
}: {
  prog: ProgramacaoAtiva;

  centro?: string | null;
}) {
  const { publicacao, importadoEmIso } = prog;
  const daMaquina = centro ? publicacao.porCentro[centro] : null;

  const em = centro ? (daMaquina?.em ?? null) : publicacao.em;
  const porId = centro ? (daMaquina?.por ?? null) : publicacao.por;
  const nomes = useNomesDeUsuarios(porId ? [porId] : []);
  const quem = porId ? nomes[porId] : undefined;

  if (publicacao.colunaFalta) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        <strong>Ainda não registro a data da publicação.</strong> A ordem que você publicar chega
        nas outras telas normalmente, mas eu não consigo mostrar aqui QUANDO foi — falta rodar a
        migração <code>110-publicacao-da-sequencia.sql</code> no banco. Até lá, a comparação com o
        Visualizar tem de ser pela ordem das OPs, não pelo horário.
      </p>
    );
  }

  if (!em) {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {centro ? "Esta máquina não tem sequência publicada pela plataforma" : "Nenhuma sequência publicada por aqui ainda"}
        . A ordem em uso é a que o TXT do ERP trouxe
        {importadoEmIso
          ? ` em ${new Date(importadoEmIso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
          : ""}
        .
      </p>
    );
  }

  const quando = new Date(em).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });

  const sobrescrita = Boolean(importadoEmIso && importadoEmIso > em);

  return (
    <p
      className={`rounded-md border px-3 py-2 text-xs ${
        sobrescrita
          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
      }`}
    >
      <strong>
        {centro ? "Sequência desta máquina publicada em " : "Última publicação: "}
        {quando}
      </strong>
      {quem ? ` por ${quem}` : ""}
      {!centro && (
        <>
          {" · "}
          {publicacao.maquinas} máquina{publicacao.maquinas === 1 ? "" : "s"} com sequência da
          plataforma
        </>
      )}
      .
      {sobrescrita && (
        <>
          {" "}
          ⚠️ <strong>Uma importação do ERP entrou depois disso</strong> (
          {new Date(importadoEmIso!).toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
          })}
          ) e regravou a ordem das máquinas. O que está valendo agora é o TXT: sequencie e publique
          de novo.
        </>
      )}
    </p>
  );
}
