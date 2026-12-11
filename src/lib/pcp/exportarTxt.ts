import type { MaquinaProgramacao } from "./parse";

const TITULOS = [
  "Cliente",
  "OrdProdu",
  "Seq",
  "DtTer",
  "Item",
  "Ferramenta",
  "Referencia",
  "QtdPrev",
  "DtIni",
  "HrIni",
  "DtFim",
  "HrFim",
] as const;

function numeroParaTxt(n: number | null): string {
  if (n === null) return "";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function dataHora(junto: string): [string, string] {
  const t = (junto ?? "").trim();
  if (!t) return ["", ""];
  const i = t.indexOf(" ");
  if (i < 0) return [t, ""];
  return [t.slice(0, i), t.slice(i + 1).trim()];
}

function carimboDeGeracao(agora: Date): string {
  const dd = String(agora.getDate()).padStart(2, "0");
  const mm = String(agora.getMonth() + 1).padStart(2, "0");
  const aaaa = agora.getFullYear();
  const hh = String(agora.getHours()).padStart(2, "0");
  const mi = String(agora.getMinutes()).padStart(2, "0");
  const ss = String(agora.getSeconds()).padStart(2, "0");
  return `${dd}/${mm}/${aaaa} - ${hh}:${mi}:${ss}`;
}

export function gerarTxtDaProgramacao(maquinas: MaquinaProgramacao[], agora: Date): string {
  const linhas: string[] = [
    "DEMO - Programacao exportada da plataforma",
    `Gerado em ------------ ${carimboDeGeracao(agora)}`,
    "",
  ];

  for (const m of maquinas) {
    linhas.push(`Centro de Trabalho: ${m.centro.toUpperCase()}  Descricao: ${m.descricao}`);
    linhas.push("");

    const celulas = m.itens.map((i) => {
      const [dtIni, hrIni] = dataHora(i.erpInicio);
      const [dtFim, hrFim] = dataHora(i.erpFim);
      return [
        i.cliente ?? "",
        i.op ?? "",
        String(i.seq ?? ""),
        i.dtTermino ?? "",
        i.item ?? "",
        i.ferramenta ?? "",
        i.referencia ?? "",
        numeroParaTxt(i.qtdPrev),
        dtIni,
        hrIni,
        dtFim,
        hrFim,
      ];
    });

    const larguras = TITULOS.map((t, j) =>
      Math.max(t.length, ...celulas.map((c) => c[j].length), 1)
    );
    const linhaDe = (campos: readonly string[]) =>
      campos.map((c, j) => c.padEnd(larguras[j])).join(" ").trimEnd();

    linhas.push(linhaDe(TITULOS));
    linhas.push(larguras.map((l) => "-".repeat(l)).join(" "));
    for (const c of celulas) linhas.push(linhaDe(c));
    linhas.push("");
    linhas.push(`Total Centro Trabalho: ${m.itens.length} operacoes`);
    linhas.push("");
  }

  return linhas.join("\r\n");
}

export function nomeDoArquivoTxt(rotulo: string, agora: Date): string {
  const dia = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
  const limpo = rotulo.replace(/[\\/:*?"<>|]/g, "").trim() || "programacao";
  return `Programacao ${limpo} ${dia}.txt`;
}
