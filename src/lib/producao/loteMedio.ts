import { itemEhLoteParcial } from "../loteParcial";

export const ROTULO_LOTE_COMO_O_BI = "como o BI sem lote parcial";

export class SomaDeLote {
  private ordem = 0;
  private comOrdem = 0;
  private geralCheio = 0;
  private cheias = 0;
  private meias = 0;
  private readonly vistas = new Set<string>();

  contarOp(op: number | string, descr: string | null | undefined, qtdOrdem: number | null | undefined): boolean {
    const meia = itemEhLoteParcial(descr);
    const chave = String(op);
    if (this.vistas.has(chave)) return !meia;
    this.vistas.add(chave);
    if (meia) {
      this.meias++;
      return false;
    }
    this.cheias++;
    const q = Number(qtdOrdem);
    if (q > 0) {
      this.ordem += q;
      this.comOrdem++;
    }
    return true;
  }

  somarGeral(descr: string | null | undefined, pecas: number | null | undefined): void {
    if (itemEhLoteParcial(descr)) return;
    this.geralCheio += Number(pecas) || 0;
  }

  get loteMedio(): number | null {
    return this.comOrdem > 0 ? this.ordem / this.comOrdem : null;
  }

  get loteMedioComoOBi(): number | null {
    return this.cheias > 0 ? this.geralCheio / this.cheias : null;
  }

  get lotesDeLoteParcial(): number {
    return this.meias;
  }

  get lotesCheios(): number {
    return this.cheias;
  }

  get ordemCheia(): number {
    return this.ordem;
  }
}

export const arredondarLote = (n: number | null): number | null => (n === null ? null : Math.round(n));
