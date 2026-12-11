"use client";

import { folgaEmTexto, type Vizinhas } from "@/lib/pcp/vizinhas";
import type { EtapaFeita } from "@/lib/pcp/etapaFeita";

function vizinhasDoFeito(e: EtapaFeita) {
  return { seq: e.seq, maquina: e.maquina.trim() || e.centro, data: `${e.ultimaFoto.slice(8, 10)}/${e.ultimaFoto.slice(5, 7)}` };
}

export function CelulaVizinha({
  lado,
  vizinhas,
  className = "",
}: {
  lado: "anterior" | "seguinte";

  vizinhas: Vizinhas;

  className?: string;
}) {

  if (vizinhas.semRoteiro) {
    return (
      <td
        className={`py-0.5 text-[0.7rem] text-slate-400 ${className}`}
        title="Esta OP não tem roteiro calculado: ela só aparece numa revisora, e a revisão final fica fora do escalonamento (três revisoras em paralelo, trabalho não sequenciado). Não é primeira nem última etapa — é falta de dado."
      >
        sem roteiro
      </td>
    );
  }
  const v = lado === "anterior" ? vizinhas.anterior : vizinhas.seguinte;
  if (!v && lado === "anterior" && vizinhas.anteriorFeita && vizinhas.anteriorFeitaNa) {

    const f = vizinhasDoFeito(vizinhas.anteriorFeitaNa);
    return (
      <td
        className={`py-0.5 text-[0.7rem] text-emerald-700 dark:text-emerald-400 ${className}`}
        title={`A etapa anterior (seq ${f.seq}) foi na ${f.maquina} e já saiu da programação: estava no TXT até ${f.data}, então o material está pronto para esta máquina.`}
      >
        {f.maquina} · feita
      </td>
    );
  }
  if (!v && lado === "anterior" && vizinhas.anteriorFeita) {
    return (
      <td
        className={`py-0.5 text-[0.7rem] text-emerald-700 dark:text-emerald-400 ${className}`}
        title="A etapa anterior desta OP já foi apontada no ERP e saiu da programação: o material está pronto para esta máquina."
      >
        anterior feita
      </td>
    );
  }
  if (!v) {
    return (
      <td className={`py-0.5 text-[0.7rem] text-slate-400 ${className}`}>
        {lado === "anterior" ? "1ª etapa" : "última"}
      </td>
    );
  }
  const quando = lado === "anterior" ? v.operacao.fim : v.operacao.inicio;
  const hora = quando
    ? quando.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "sem data";
  const explica = v.impossivel
    ? lado === "anterior"
      ? `A etapa anterior (${v.operacao.maquina}) termina em ${hora}, DEPOIS de esta começar: esta máquina vai esperar material.`
      : `A etapa seguinte (${v.operacao.maquina}) começa em ${hora}, ANTES de esta terminar: a próxima etapa está furada.`
    : `${lado === "anterior" ? "Vem da" : "Vai para a"} ${v.operacao.maquina}, que ${lado === "anterior" ? "termina" : "começa"} em ${hora}.${
        v.horas !== null ? ` Folga de ${folgaEmTexto(v.horas)} entre as duas etapas.` : ""
      }`;
  return (

    <td
      className={`py-0.5 text-[0.7rem] whitespace-nowrap ${className} ${
        v.impossivel ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400"
      }`}
      title={explica}
    >
      <span className="font-medium">{v.operacao.maquina}</span>
      <span className="tabular-nums"> · {hora}</span>
      {v.horas !== null && (
        <span
          className={`ml-1 tabular-nums ${
            v.impossivel ? "font-semibold" : "text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {folgaEmTexto(Math.abs(v.horas))}
        </span>
      )}
    </td>
  );
}
