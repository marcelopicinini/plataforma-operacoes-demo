import { describe, expect, it } from "vitest";
import { categoriaDoItem, ehFerramental, type ItemCadastro } from "@/lib/materiais/regua";

const cad = (item: string, descr: string, familiaDescr = ""): ItemCadastro => ({
  item, descr, un: "UN", grupo: "", fabricado: false, familia: "", familiaDescr, obsoleto: null,
});

describe("categoria do material na estrutura do produto", () => {
  it.each([
    [cad("732000", "SUPORTE SP-320 ZINCADO"), "produto"],
    [cad("100200", "BARRA ACO SAE 1045 1 POL"), "base"],
    [cad("100300", "CHAPA ACO 3MM"), "chapa"],
    [cad("100400", "MATRIZ FLANGE 210"), "suporte"],
    [cad("100500", "PRIMER EPOXI CINZA"), "pintura-primer"],
    [cad("100600", "TINTA PO PRETA"), "pintura-acabamento"],
    [cad("100700", "PASSIVADOR TRIVALENTE"), "quimico"],
    [cad("100800", "CAIXA PAPELAO 40X30"), "embalagem"],
    [cad("100900", "PARAFUSO M8"), "outro"],
  ])("%o → %s", (i, categoria) => {
    expect(categoriaDoItem(i)).toBe(categoria);
  });
  it("sem cadastro é 'outro'", () => {
    expect(categoriaDoItem(undefined)).toBe("outro");
  });
  it("reconhece ferramental pela descrição", () => {
    expect(ehFerramental("Punção 12mm")).toBe(true);
    expect(ehFerramental("FLANGE FL-210")).toBe(false);
  });
});
