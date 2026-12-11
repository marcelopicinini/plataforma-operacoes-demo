"use client";

import { ehRevisaoFinal } from "@/lib/pcp/roteiro";

export default function AvisoSemParametro({
  centros,
  maquinas,
  erroLeitura,
}: {
  centros: readonly string[];
  maquinas: readonly { centro: string; descricao: string }[];
  erroLeitura?: string | null;
}) {
  if (erroLeitura) {
    return (
      <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-500/10 dark:text-red-300">
        <strong>Não consegui ler os parâmetros das máquinas</strong>, então não calculo
        nenhuma estimativa nesta tela. Preferir isto a calcular com valores padrão é proposital: número chutado com cara de número medido é o defeito mais
        caro desta plataforma. Detalhe técnico: {erroLeitura}
      </p>
    );
  }

  const nomes = centros
    .map((c) => ({ centro: c, descricao: maquinas.find((m) => m.centro === c)?.descricao ?? c }))
    .filter((m) => !ehRevisaoFinal(m.centro) && !ehRevisaoFinal(m.descricao))
    .map((m) => m.descricao);
  if (nomes.length === 0) return null;

  return (
    <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
      <strong>
        {nomes.length === 1 ? "Uma máquina ficou fora" : `${nomes.length} máquinas ficaram fora`}
      </strong>{" "}
      da conta por não ter parâmetros cadastrados: {nomes.join(", ")}. A fila dela continua
      existindo, só não tem estimativa de horário. Cadastrar velocidade, setup e jornada no
      PCP resolve. Até lá a plataforma prefere não mostrar número a mostrar número chutado.
    </p>
  );
}
