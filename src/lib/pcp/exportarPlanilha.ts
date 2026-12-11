export type Celula = string | number | Date | null;

export async function baixarPlanilha(
  nome: string,
  colunas: string[],
  linhas: Celula[][],

  aba = "Carteira"
): Promise<void> {
  const XLSX = await import("xlsx");
  const aoa: unknown[][] = [colunas, ...linhas];
  const folha = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });

  folha["!cols"] = colunas.map((titulo, i) => {
    const maior = linhas.reduce((max, l) => {
      const v = l[i];
      const texto = v instanceof Date ? "00/00/0000" : String(v ?? "");
      return Math.max(max, texto.length);
    }, titulo.length);
    return { wch: Math.min(Math.max(maior + 2, 8), 45) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, folha, aba.slice(0, 31));
  XLSX.writeFile(wb, `${nome}.xlsx`, { compression: true });
}
