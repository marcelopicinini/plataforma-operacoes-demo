"use client";

export type UltimaColeta = {
  quando: string;
  ok: boolean;
  novos: number;
  mensagem: string | null;
} | null;

export const MINUTOS_ATE_ENVELHECER = 60;

const MINUTOS_ATE_PARAR = 60 * 6;

function minutosDesde(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / 60000;
}

export function quandoFoi(min: number): string {
  if (min < 2) return "agora";
  if (min < 60) return `há ${Math.round(min)} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)}h`;
  return `há ${Math.round(min / (60 * 24))} dias`;
}

export default function Frescor({ coleta }: { coleta: UltimaColeta }) {
  if (!coleta) {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
        <p className="font-semibold text-slate-800 dark:text-slate-200">
          Nenhuma coleta registrada ainda.
        </p>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          No PC da fábrica, dê <strong>clique duplo em “Coleta MES”</strong> na
          Área de Trabalho e deixe a janela aberta.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-500">
          Só para a primeira carga de todo o histórico, num terminal:{" "}
          <code className="text-xs">npx.cmd tsx scripts/mes-coletar.ts --tudo</code>
        </p>
      </div>
    );
  }

  const min = minutosDesde(coleta.quando);
  const parada = min > MINUTOS_ATE_PARAR;
  const velho = min > MINUTOS_ATE_ENVELHECER;
  const problema = velho || !coleta.ok;

  return (
    <div
      className={`rounded-lg border p-3 text-sm ${
        parada || !coleta.ok
          ? "border-red-400 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          : velho
            ? "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
            : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
      }`}
    >
      <span className="font-medium">
        {parada ? "A coleta está parada. " : problema ? "Atenção: " : ""}
        Última coleta {quandoFoi(min)}
      </span>
      <span className="text-xs">
        {" "}
        · {new Date(coleta.quando).toLocaleString("pt-BR")}
        {coleta.ok ? ` · ${coleta.novos} eventos novos` : ""}
      </span>

      {!coleta.ok && (
        <p className="mt-1 text-xs">A última coleta falhou: {coleta.mensagem ?? "sem detalhe"}</p>
      )}

      {parada && coleta.ok && (
        <p className="mt-1 text-xs">
          Os números abaixo NÃO incluem o que aconteceu desde então. No PC da
          fábrica, dê <strong>clique duplo em “Coleta MES”</strong> na Área de
          Trabalho e <strong>deixe a janela aberta</strong>: a primeira volta
          recupera todo o período parado, e daí em diante ela coleta a cada 2
          minutos sozinha. Fechar a janela para a coleta.
        </p>
      )}

      {velho && !parada && coleta.ok && (
        <p className="mt-1 text-xs">
          Os números são desse horário, não de agora.
        </p>
      )}
    </div>
  );
}
