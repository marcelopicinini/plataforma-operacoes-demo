import AbaLeadTime from "@/components/pcp/leadTime/AbaLeadTime";

export const metadata = { title: "PCP · Lead time e cumprimento de entrega" };

type Parametro = string | string[] | undefined;
const um = (v: Parametro) => (Array.isArray(v) ? v[0] : v);

export default async function LeadTimePage({ searchParams }: { searchParams: Promise<{ aba?: Parametro; de?: Parametro; ate?: Parametro; periodo?: Parametro; escopo?: Parametro }> }) {
  const { aba, de, ate, periodo, escopo } = await searchParams;
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Lead time e cumprimento de entrega</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Cada cliente analisado separadamente: entregas no prazo e em atraso, o histórico e quantos dias, em média,
            cada item leva do pedido à entrega. Uma média única que mistura todos os clientes esconde quem está sendo mal atendido; aqui isso aparece.
          </p>
        </header>
        <AbaLeadTime abaInicial={um(aba)} periodoInicial={{ de: um(de), ate: um(ate), periodo: um(periodo) }} escopoInicial={um(escopo)} />
      </div>
    </main>
  );
}
