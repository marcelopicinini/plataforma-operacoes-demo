export function moverBloco(
  ordem: string[],
  marcadas: Set<string>,
  direcao: number,
  fixos: Set<string> = new Set()
): string[] {
  const alvos = ordem.filter((id) => marcadas.has(id) && !fixos.has(id));
  if (alvos.length === 0) return ordem;

  const resto = ordem.filter((id) => !alvos.includes(id));
  const primeiro = ordem.indexOf(alvos[0]);

  let piso = 0;
  while (piso < resto.length && fixos.has(resto[piso])) piso++;
  let teto = resto.length;
  while (teto > piso && fixos.has(resto[teto - 1])) teto--;

  let destino: number;
  if (direcao === 0) destino = piso;
  else if (!Number.isFinite(direcao)) destino = teto;
  else {

    const antes = resto.filter((id) => ordem.indexOf(id) < primeiro).length;
    destino = Math.max(piso, Math.min(teto, antes + direcao));
  }

  return [...resto.slice(0, destino), ...alvos, ...resto.slice(destino)];
}

export function marcarAoClicar(
  ordem: string[],
  marcadas: Set<string>,
  ancora: string | null,
  id: string,
  modificador: { ctrl?: boolean; shift?: boolean }
): { marcadas: Set<string>; ancora: string | null } {
  if (modificador.shift && ancora) {
    const a = ordem.indexOf(ancora);
    const b = ordem.indexOf(id);
    if (a >= 0 && b >= 0) {
      const faixa = ordem.slice(Math.min(a, b), Math.max(a, b) + 1);
      return { marcadas: new Set([...marcadas, ...faixa]), ancora };
    }
  }
  const nova = new Set(marcadas);
  if (modificador.ctrl) {
    if (nova.has(id)) nova.delete(id);
    else nova.add(id);
  } else {
    nova.clear();
    nova.add(id);
  }
  return { marcadas: nova, ancora: id };
}

export function marcarLeva<T>(
  itens: T[],
  campo: (item: T) => string | null | undefined,
  valor: string,
  id: (item: T) => string
): Set<string> {
  const alvo = String(valor ?? "").trim().toUpperCase();
  if (!alvo) return new Set();
  return new Set(
    itens.filter((i) => String(campo(i) ?? "").trim().toUpperCase() === alvo).map(id)
  );
}
