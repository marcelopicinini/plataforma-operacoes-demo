export interface DiaExtra {

  inicio: string;

  fim: string;
}

export interface CalendarioDaMaquina {
  sabado: DiaExtra | null;
  domingo: DiaExtra | null;

  paradas: ReadonlySet<string>;
}

export const SEM_FIM_DE_SEMANA: CalendarioDaMaquina = {
  sabado: null,
  domingo: null,
  paradas: new Set<string>(),
};

export const diaIso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function horaEmMinutos(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function minutosDoDiaExtra(d: DiaExtra | null): number {
  if (!d) return 0;
  const ini = horaEmMinutos(d.inicio);
  const fim = horaEmMinutos(d.fim);
  if (ini === null || fim === null || fim <= ini) return 0;
  return fim - ini;
}

export function capacidadeDoDia(
  data: Date,
  jornadaUtilMin: number,
  cal: CalendarioDaMaquina
): number {
  if (cal.paradas.has(diaIso(data))) return 0;
  const dow = data.getDay();
  if (dow === 6) return minutosDoDiaExtra(cal.sabado);
  if (dow === 0) return minutosDoDiaExtra(cal.domingo);
  return Math.max(0, jornadaUtilMin);
}

export function inicioDoDiaMin(
  data: Date,
  horaInicioMinPadrao: number,
  cal: CalendarioDaMaquina
): number {
  const dow = data.getDay();
  const extra = dow === 6 ? cal.sabado : dow === 0 ? cal.domingo : null;
  if (extra) return horaEmMinutos(extra.inicio) ?? horaInicioMinPadrao;
  return horaInicioMinPadrao;
}

export interface PosicaoNoCalendario {

  quando: Date;

  diaProdutivo: number;
}

export function posicionarNoCalendario(
  base: Date,
  offsetMin: number,
  jornadaUtilMin: number,
  horaInicioMinPadrao: number,
  cal: CalendarioDaMaquina,
  ehFim = false
): PosicaoNoCalendario {
  const dia = new Date(base);
  dia.setHours(0, 0, 0, 0);
  let restante = Math.max(0, offsetMin);
  let produtivos = 0;

  for (let voltas = 0; voltas < 800; voltas++) {
    const cap = capacidadeDoDia(dia, jornadaUtilMin, cal);
    if (cap > 0) {
      produtivos++;
      const fechaAqui = ehFim ? restante <= cap : restante < cap;
      if (fechaAqui) {
        const quando = new Date(dia);
        quando.setMinutes(inicioDoDiaMin(dia, horaInicioMinPadrao, cal) + restante);
        return { quando, diaProdutivo: produtivos };
      }
      restante -= cap;
    }
    dia.setDate(dia.getDate() + 1);
  }

  return { quando: dia, diaProdutivo: produtivos };
}

export function formatarQuando(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function dataParaOffsetNoCalendario(
  base: Date,
  data: Date,
  jornadaUtilMin: number,
  horaInicioMinPadrao: number,
  cal: CalendarioDaMaquina
): number {
  const alvo = new Date(data);
  const dia = new Date(base);
  dia.setHours(0, 0, 0, 0);
  const meiaNoiteAlvo = new Date(alvo);
  meiaNoiteAlvo.setHours(0, 0, 0, 0);
  if (meiaNoiteAlvo.getTime() < dia.getTime()) return 0;

  let acumulado = 0;
  for (let voltas = 0; voltas < 800; voltas++) {
    const cap = capacidadeDoDia(dia, jornadaUtilMin, cal);
    const mesmoDia = dia.getTime() === meiaNoiteAlvo.getTime();
    if (mesmoDia) {

      if (cap <= 0) return acumulado;
      const inicio = inicioDoDiaMin(dia, horaInicioMinPadrao, cal);
      const minNoDia = alvo.getHours() * 60 + alvo.getMinutes();
      if (minNoDia <= inicio) return acumulado;
      if (minNoDia >= inicio + cap) return acumulado + cap;
      return acumulado + (minNoDia - inicio);
    }
    acumulado += Math.max(0, cap);
    dia.setDate(dia.getDate() + 1);
  }
  return acumulado;
}

export function fimDoDiaNoOffset(
  base: Date,
  offsetMin: number,
  jornadaUtilMin: number,
  cal: CalendarioDaMaquina,
  ehFim = false
): number {
  const dia = new Date(base);
  dia.setHours(0, 0, 0, 0);
  let restante = Math.max(0, offsetMin);
  let acumulado = 0;
  for (let voltas = 0; voltas < 800; voltas++) {
    const cap = capacidadeDoDia(dia, jornadaUtilMin, cal);
    if (cap > 0) {
      const fechaAqui = ehFim ? restante <= cap : restante < cap;
      if (fechaAqui) return acumulado + cap;
      restante -= cap;
      acumulado += cap;
    }
    dia.setDate(dia.getDate() + 1);
  }
  return acumulado;
}

export function formatarHora(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatarDiaSemana(d: Date): string {
  const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${nomes[d.getDay()]} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}
