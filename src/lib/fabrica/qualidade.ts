import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizarNomeTeste } from "@/lib/qualidade/graficos";
import { gerador, hojeLocal, msDoDia, semente } from "./modelo";
import { EMPRESA_DEMO, simulacaoAtual } from "./servidor";

type Teste = { nome: string; unidade: string; spec: string; alvo: number; desvio: number; sentido: "maior" | "menor" | "faixa"; casas: number };

export const TESTES: Teste[] = [
  { nome: "Diâmetro externo", unidade: "mm", spec: "25,00 ± 0,05", alvo: 25.0, desvio: 0.015, sentido: "faixa", casas: 3 },
  { nome: "Comprimento", unidade: "mm", spec: "120,0 ± 0,2", alvo: 120.0, desvio: 0.06, sentido: "faixa", casas: 2 },
  { nome: "Dureza", unidade: "HRC", spec: "45 ± 3", alvo: 45, desvio: 0.9, sentido: "faixa", casas: 1 },
  { nome: "Resistência à tração", unidade: "MPa", spec: "mín. 600", alvo: 660, desvio: 18, sentido: "maior", casas: 0 },
  { nome: "Rugosidade (Ra)", unidade: "µm", spec: "máx. 1,6", alvo: 0.9, desvio: 0.25, sentido: "menor", casas: 2 },
  { nome: "Camada de zinco", unidade: "µm", spec: "mín. 8", alvo: 11, desvio: 1.1, sentido: "maior", casas: 1 },
  { nome: "Planicidade", unidade: "mm", spec: "máx. 0,10", alvo: 0.05, desvio: 0.015, sentido: "menor", casas: 3 },
];

const DIAS = 120;
const VALIDADE_MS = 60 * 60_000;
let feitoEm = 0;

function normal(g: ReturnType<typeof gerador>): number {
  const u = Math.max(1e-9, g.r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * g.r());
}

export async function sincronizarQualidade(sb: SupabaseClient, forcar = false): Promise<void> {
  if (!forcar && Date.now() - feitoEm < VALIDADE_MS) return;
  feitoEm = Date.now();

  await sb.from("tipos_teste").upsert(
    TESTES.map((t) => ({
      empresa_id: EMPRESA_DEMO,
      nome: t.nome,
      nome_chave: normalizarNomeTeste(t.nome),
      especificacao_padrao: t.spec,
      grupo: "inicial",
      tipo_medida: "numerico",
      unidade: t.unidade,
      sentido_melhor: t.sentido,
    })),
    { onConflict: "empresa_id,nome_chave", ignoreDuplicates: true }
  );

  const sim = await simulacaoAtual();
  const hoje = hojeLocal();
  const limite = new Date(msDoDia(hoje) - DIAS * 86_400_000).toISOString().slice(0, 10);
  const feitas = sim.ops.filter((o) => o.entradaEstoque && o.entradaEstoque >= limite && o.entradaEstoque <= hoje);

  const { data: existentes } = await sb.from("ensaios").select("numero").eq("empresa_id", EMPRESA_DEMO).gte("criado_em", `${limite}T00:00:00Z`);
  const jaTem = new Set((existentes ?? []).map((e) => String(e.numero)));

  const linhas = feitas
    .filter((o) => !jaTem.has(`Q${o.op}`))
    .map((o) => {
      const g = gerador(semente(`ensaio|${o.op}`));
      const deriva = g.r() < 0.06 ? 2.6 : 1;
      const testado = (o.op * 7919) % 100 >= 18;
      const testes = TESTES.map((t) => {
        const ruim = deriva > 1 && g.r() < 0.35;
        const z = normal(g) * (ruim ? deriva : 1);
        const sinal = t.sentido === "maior" ? -1 : 1;
        const valor = t.alvo + (ruim ? sinal * Math.abs(z) : z) * t.desvio;
        return { nome: t.nome, especificacao: t.spec, resultado: testado ? Number(valor.toFixed(t.casas)) : null };
      });
      const d = o.entradaEstoque!;
      return {
        empresa_id: EMPRESA_DEMO,
        numero: `Q${o.op}`,
        ano: Number(d.slice(0, 4)),
        familia: o.item.familia.nome,
        produto: `${o.item.codigo} ${o.item.descricao}`,
        op: String(o.op),
        tipo_material: "Produto acabado",
        data_texto: `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`,
        testes,
        quantidade: o.aprov,
        origem_teste: "Inspeção final",
        cliente: o.cliente,
        testado,
        caixa: `Estante ${"ABCD"[o.op % 4]}${1 + (o.op % 6)} · prateleira ${1 + (o.op % 4)}`,
        criado_em: `${d}T${String(10 + (o.op % 8)).padStart(2, "0")}:00:00Z`,
      };
    });
  for (let i = 0; i < linhas.length; i += 100) {
    await sb.from("ensaios").insert(linhas.slice(i, i + 100));
  }
}
