import type { SupabaseClient } from "@supabase/supabase-js";
import { ACABAMENTOS, CLIENTES, FAMILIAS, ehDiaDeTrabalho, gerador, hojeLocal, msDoDia, proximoDiaUtil, semente } from "./modelo";
import { EMPRESA_DEMO } from "./servidor";

const DIAS = 240;
const PRIMEIRA_FICHA = 5001;
const VALIDADE_MS = 60 * 60_000;
const TECNICOS = ["Técnica A", "Técnico B", "Técnica C"];
const REPRESENTANTES = ["Rep. Norte", "Rep. Serra", "Rep. Litoral", "Rep. Capital"];
const CANAIS = ["AUTOMOTIVO", "AGRÍCOLA", "LINHA BRANCA", "MÁQUINAS", "CONSTRUÇÃO", "REPOSIÇÃO"];
const TONS = ["REV A", "REV B", "REV C", "REV D", "REV E"];
const MOTIVOS = ["Desenvolvimento", "Desenvolvimento", "Desenvolvimento", "Redesenvolvimento", "Teste de processo", "Repetição de produto"];
let feitoEm = 0;

const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const somarDias = (iso: string, n: number) => dia(msDoDia(iso) + n * 86_400_000);
const instante = (iso: string, hora: number) => `${iso}T${String(hora + 3).padStart(2, "0")}:00:00Z`;

// Fichas de desenvolvimento de peça fictícias: entram ~1,5 por dia útil, passam pela fila do
// laboratório e vão ao cliente; as recentes ainda estão abertas, as antigas já têm desfecho.
export function fichasFicticias(hoje = hojeLocal()) {
  const fichas: Record<string, unknown>[] = [];
  let numero = PRIMEIRA_FICHA;
  for (let d = somarDias(hoje, -DIAS); d <= hoje; d = somarDias(d, 1)) {
    if (!ehDiaDeTrabalho(d)) continue;
    const gd = gerador(semente(`eng-dia|${d}`));
    const quantas = gd.inteiro(0, 3);
    for (let k = 0; k < quantas; k++) {
      const n = numero++;
      const g = gerador(semente(`ficha|${n}`));
      const familia = g.um(FAMILIAS);
      const cliente = g.um(CLIENTES);
      const cor = `${g.um(ACABAMENTOS)} ${g.um(TONS)}`;
      const urgente = g.r() < 0.12;
      const prazo = proximoDiaUtil(d, urgente ? 3 : 7);
      const idade = (msDoDia(hoje) - msDoDia(d)) / 86_400_000;
      const filaDias = g.inteiro(1, urgente ? 2 : 6);
      const engDias = g.inteiro(1, 3);
      const inicio = proximoDiaUtil(d, filaDias);
      const fim = proximoDiaUtil(inicio, engDias);
      const envio = proximoDiaUtil(fim, 1);
      const retorno = proximoDiaUtil(envio, g.inteiro(4, 25));
      const engReprova = g.r() < 0.1;

      let estado = "aguardando";
      const f: Record<string, unknown> = {
        empresa_id: EMPRESA_DEMO,
        ficha: n,
        versao: 1,
        seq: 10,
        entrada_em: d,
        entrega_prevista: prazo,
        urgente,
        cliente,
        representante: g.um(REPRESENTANTES),
        solicitante: "Comercial",
        canal_venda: g.um(CANAIS),
        motivo: g.um(MOTIVOS),
        produto: familia.nome,
        familia_base: familia.nome,
        geometria: familia.geometria ? `PERFIL ${g.um(familia.matrizes)}` : null,
        variante_comercial: cor,
        qtd_provas: g.inteiro(2, 6),
        tamanho_provas: g.r() < 0.7 ? "Lote piloto" : "Peça única",
        origem: "plataforma",
        criado_em: instante(d, 8 + g.inteiro(0, 8)),
      };
      if (hoje >= inicio) {
        estado = "desenvolvendo";
        f.eng_inicio = instante(inicio, 8);
        f.eng_responsavel = g.um(TECNICOS);
      }
      if (hoje >= fim) {
        f.eng_fim = instante(fim, 15);
        f.eng_veredito = engReprova ? "reprovada" : "liberada";
        estado = engReprova ? "eng_reprovou" : "aguardando_envio";
      }
      if (!engReprova && hoje >= envio) {
        f.enviada_em = envio;
        f.entregue_a = "Transportadora";
        estado = "aguardando_retorno";
      }
      if (!engReprova && hoje >= retorno && idade > 12) {
        const r = g.r();
        const desfecho = r < 0.45 ? "aprovado_com_pedido" : r < 0.65 ? "aprovado_sem_pedido" : r < 0.85 ? "reprovado_nova_versao" : "reprovado_encerrado";
        f.retorno_em = retorno;
        f.desfecho = desfecho;
        f.veredito_em = instante(retorno, 11);
        estado = desfecho.startsWith("aprovado") ? "aprovado" : desfecho === "reprovado_nova_versao" ? "reprovado" : "cancelado";
        f.motivo_situacao = estado === "aprovado" ? "1. Leve desvio dimensional" : estado === "reprovado" ? g.um(["2. Desvio dimensional", "3. Acabamento fora", "2. Não atendeu a expectativa"]) : "3. Sem retorno";
      }
      f.estado = estado;
      fichas.push(f);
    }
  }
  return fichas;
}

export async function sincronizarEngenharia(sb: SupabaseClient, forcar = false): Promise<void> {
  if (!forcar && Date.now() - feitoEm < VALIDADE_MS) return;
  feitoEm = Date.now();

  const { data: clientes } = await sb.from("projetos_cliente").select("nome").eq("empresa_id", EMPRESA_DEMO);
  const temCliente = new Set((clientes ?? []).map((c) => String(c.nome)));
  const faltam = CLIENTES.map((nome, i) => ({ empresa_id: EMPRESA_DEMO, codigo: String(1000 + i), nome, representante: REPRESENTANTES[i % REPRESENTANTES.length], uf: "RS", dias_uteis: 7 })).filter((c) => !temCliente.has(c.nome));
  if (faltam.length) await sb.from("projetos_cliente").insert(faltam);

  const cadastro = [
    ...FAMILIAS.map((f) => ({ tipo: "familia", nome: f.nome })),
    ...FAMILIAS.map((f) => ({ tipo: "base", nome: f.nome })),
    ...TECNICOS.map((nome) => ({ tipo: "projetista", nome })),
    ...REPRESENTANTES.map((nome) => ({ tipo: "representante", nome })),
    ...FAMILIAS.filter((f) => f.geometria).flatMap((f) => f.matrizes.map((m) => ({ tipo: "geometria", nome: `PERFIL ${m}` }))),
  ];
  const { data: noCadastro } = await sb.from("projetos_cadastro").select("tipo, nome").eq("empresa_id", EMPRESA_DEMO);
  const temNoCadastro = new Set((noCadastro ?? []).map((c) => `${c.tipo}|${String(c.nome).toUpperCase()}`));
  const faltaCadastrar = cadastro
    .filter((c, i) => cadastro.findIndex((x) => x.tipo === c.tipo && x.nome === c.nome) === i)
    .filter((c) => !temNoCadastro.has(`${c.tipo}|${c.nome.toUpperCase()}`))
    .map((c) => ({ ...c, empresa_id: EMPRESA_DEMO, origem: "manual", ativo: true }));
  if (faltaCadastrar.length) await sb.from("projetos_cadastro").insert(faltaCadastrar);

  const fichas = fichasFicticias();
  const { data: existentes } = await sb.from("projetos_ficha").select("ficha, estado").eq("empresa_id", EMPRESA_DEMO).gte("ficha", PRIMEIRA_FICHA);
  const estadoDe = new Map((existentes ?? []).map((e) => [Number(e.ficha), String(e.estado)]));
  const novas = fichas.filter((f) => !estadoDe.has(f.ficha as number));
  const mudaram = fichas.filter((f) => estadoDe.has(f.ficha as number) && estadoDe.get(f.ficha as number) !== f.estado);
  for (let i = 0; i < novas.length; i += 100) await sb.from("projetos_ficha").insert(novas.slice(i, i + 100));
  for (let i = 0; i < mudaram.length; i += 100) {
    await sb.from("projetos_ficha").upsert(mudaram.slice(i, i + 100), { onConflict: "empresa_id,ficha,versao,seq" });
  }
}
