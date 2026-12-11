export interface FichaComVariante {
  ficha: number;
  versao: number;
  seq: number;
  variante_comercial: string;
  cliente: string;
}

export const normalizarVariante = (s: string): string =>
  s.trim().toUpperCase().replace(/\s+/g, " ");

export interface AvisoDeVariante {

  igual: boolean;

  fichas: number;

  clientes: string[];

  exemplos: FichaComVariante[];

  parecidas: string[];
}

export function avisoDeVariante(digitado: string, achadas: readonly FichaComVariante[]): AvisoDeVariante {
  const alvo = normalizarVariante(digitado);
  if (alvo === "") {
    return { igual: false, fichas: 0, clientes: [], exemplos: [], parecidas: [] };
  }

  const iguais = achadas.filter((f) => normalizarVariante(f.variante_comercial) === alvo);
  const fichas = new Set(iguais.map((f) => f.ficha));
  const clientes = [...new Set(iguais.map((f) => f.cliente.trim()).filter(Boolean))];

  const parecidas = [
    ...new Set(
      achadas
        .map((f) => normalizarVariante(f.variante_comercial))
        .filter((c) => c !== alvo && c !== "")
    ),
  ].sort();

  return {
    igual: iguais.length > 0,
    fichas: fichas.size,
    clientes,
    exemplos: iguais.slice(0, 5),
    parecidas: parecidas.slice(0, 8),
  };
}

export function fraseDoAviso(a: AvisoDeVariante): string | null {
  if (!a.igual) return null;
  const nFichas = a.fichas === 1 ? "1 ficha" : `${a.fichas} fichas`;
  if (a.clientes.length === 0) return `Este nome de variante já existe em ${nFichas}.`;
  if (a.clientes.length === 1) {
    return `Este nome de variante já existe em ${nFichas}, do cliente ${a.clientes[0]}.`;
  }
  const lista = a.clientes.slice(0, 3).join(", ");
  const resto = a.clientes.length > 3 ? ` e mais ${a.clientes.length - 3}` : "";
  return `Este nome de variante já existe em ${nFichas}, dos clientes ${lista}${resto}.`;
}
