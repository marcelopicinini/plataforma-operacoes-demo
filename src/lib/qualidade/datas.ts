export const DIA_DA_IMPORTACAO = "2026-07-23";

export function veioDaImportacao(criadoEm: string | null | undefined): boolean {
  if (!criadoEm) return false;
  return criadoEm.slice(0, 10) === DIA_DA_IMPORTACAO;
}

export function dataDoEnsaioISO(texto: string | null | undefined): string | null {
  if (!texto) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(texto).trim());
  if (iso) {
    const ano = Number(iso[1]);
    const mes = Number(iso[2]);
    const dia = Number(iso[3]);
    if (ano >= 2015 && ano <= 2100 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
      return iso[0];
    }
    return null;
  }

  const m = /(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/.exec(String(texto));
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  let ano = Number(m[3]);
  if (m[3].length === 2) ano += 2000;
  if (!(dia >= 1 && dia <= 31) || !(mes >= 1 && mes <= 12)) return null;

  if (ano < 2015 || ano > 2100) return null;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function paraBr(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export function dataParaFiltrar(
  dataTexto: string | null | undefined,
  criadoEm: string | null | undefined
): string | null {
  return dataDoEnsaioISO(dataTexto) ?? (criadoEm ? criadoEm.slice(0, 10) : null);
}
