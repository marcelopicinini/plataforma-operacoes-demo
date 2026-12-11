"use client";

import { useState } from "react";

export const TERMOS: { termo: string; texto: string }[] = [

  {
    termo: "Datas impossíveis entre máquinas",
    texto:
      "O ERP diz que a OP termina numa máquina DEPOIS de já ter começado na máquina seguinte. As duas datas não podem ser verdade ao mesmo tempo: alguma delas vai furar. Na fila da plataforma, o mesmo problema aparece como \"fila fora de ordem\", e o Sequenciar sugere a correção.",
  },
  {
    termo: "Fila fora de ordem",
    texto:
      "A fila sequenciada põe uma etapa da OP antes de a etapa anterior da mesma OP terminar. Como está, é impossível: a máquina não tem o material na hora marcada. A plataforma segue a fila e só aponta: a OP espera a etapa anterior, as outras seguem no lugar delas. No Sequenciar, a linha mostra a correção: marcar que a etapa passa na máquina a partir do fim da anterior (as outras OPs seguem) ou mover para antes da OP que começa depois.",
  },
  {
    termo: "Data de entrega impossível",
    texto:
      "Pela fila sequenciada de cada máquina (velocidade real, setup e parada), a OP termina mais de 1 dia depois da data prometida ao cliente (até meio dia é atenção, até 1 dia é possível atraso). Conta a revisão final junto. Quando a fila põe uma etapa antes de a anterior acabar (fila fora de ordem), a OP espera a anterior e é essa espera que entra na data.",
  },
  {
    termo: "Prazo já vencido",
    texto:
      "A data prometida já passou e a OP continua na programação. Não é previsão: é dívida.",
  },
  {
    termo: "Passa por +1 máquina",
    texto:
      "A OP tem roteiro: começa numa máquina e segue para outras (Seq 20 → 30 → 40). Só entra na seguinte depois de sair da anterior. É aí que nascem as esperas que ninguém vê olhando uma máquina de cada vez.",
  },
  {
    termo: "Risco de entrega",
    texto:

      "Semáforo por OP na fila da máquina, pelo atraso frente à data prometida: " +
      "verde = no prazo; azul = ATENÇÃO (até meio dia além da virada, ainda cumpre); " +
      "âmbar = POSSÍVEL ATRASO (de meio dia a um dia, um turno bom resolve); " +
      "vermelho = VÃO ATRASAR (mais de um dia, alguém precisa decidir algo); " +
      "cinza = sem data no ERP, que não é o mesmo que estar no prazo.",
  },
  {
    termo: "Setup x parada",
    texto:
      "Setup é o ajuste quando a OP seguinte usa a MESMA ferramenta e só muda o acabamento, rápido. Parada é quando troca o ferramental, bem mais demorado. É a diferença entre os dois que faz valer a pena agrupar OPs da mesma ferramenta.",
  },
  {
    termo: "Setups evitáveis",
    texto:
      "OPs da mesma ferramenta que estão separadas na fila por outras no meio. Juntando, você troca o ferramental menos vezes e ganha o tempo da diferença entre parada e setup.",
  },
  {
    termo: "Carga por dia",
    texto:
      "Quantas horas de trabalho estão programadas para a máquina em cada dia, contra a jornada dela. Acima da jornada, o excesso escorrega para o dia seguinte e empurra tudo o que vem depois.",
  },
  {
    termo: "Gargalo da OP",
    texto:
      "A máquina onde aquela OP passa mais tempo. É onde mexer costuma render mais, e onde atrasar dói mais.",
  },
];

export function Glossario({ termos }: { termos?: string[] }) {
  const [aberto, setAberto] = useState(false);
  const lista = termos
    ? TERMOS.filter((t) => termos.includes(t.termo))
    : TERMOS;

  return (
    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <button
        onClick={() => setAberto((a) => !a)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left"
      >
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Como ler esta tela
        </span>
        <span className="text-xs text-slate-400">
          {aberto ? "esconder" : `o que significa cada termo (${lista.length})`}
        </span>
      </button>
      {aberto && (
        <dl className="grid gap-3 border-t border-slate-100 px-4 py-3 sm:grid-cols-2 dark:border-slate-800">
          {lista.map((t) => (
            <div key={t.termo}>
              <dt className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t.termo}
              </dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.texto}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function ajudaDe(termo: string): string | undefined {
  return TERMOS.find((t) => t.termo === termo)?.texto;
}
