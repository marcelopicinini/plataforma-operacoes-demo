export const DIAS_DE_ENTRADA_ANTIGA = 30;

function dias(de: string, ate: string): number | null {
  const a = Date.parse(`${de.slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${ate.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

const br = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

export interface DatasConferidas {

  erros: string[];

  avisos: string[];
}

export function conferirDatasDaFicha(entrada: string, desejada: string | null, hojeISO: string): DatasConferidas {
  const erros: string[] = [];
  const avisos: string[] = [];
  if (entrada) {
    const d = dias(hojeISO, entrada);
    if (d !== null && d > 0) avisos.push(`A entrada (${br(entrada)}) está no futuro.`);
    else if (d !== null && -d > DIAS_DE_ENTRADA_ANTIGA) avisos.push(`A entrada (${br(entrada)}) é de mais de ${DIAS_DE_ENTRADA_ANTIGA} dias atrás. Confira o mês e o ano.`);
  }
  if (desejada) {
    const antesDaEntrada = entrada ? dias(entrada, desejada) : null;
    if (antesDaEntrada !== null && antesDaEntrada < 0) {
      erros.push(`A data que o cliente quer (${br(desejada)}) é antes da entrada (${br(entrada)}).`);
    } else {
      const d = dias(hojeISO, desejada);
      if (d !== null && d < 0) avisos.push(`A data que o cliente quer (${br(desejada)}) já passou.`);
    }
  }
  return { erros, avisos };
}

export function perguntaDaFicha(avisos: readonly string[]): string {
  return `Confira antes de cadastrar:\n\n${avisos.map((a) => `• ${a}`).join("\n")}\n\nCadastrar a ficha assim?`;
}
