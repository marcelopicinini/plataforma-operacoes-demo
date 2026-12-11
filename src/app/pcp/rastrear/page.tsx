import Rastrear from "@/components/pcp/Rastrear";

export const metadata = { title: "Rastrear pedido" };

export default function RastrearPage() {
  return (
    <main className="flex-1 bg-pagina px-6 py-8 sm:px-10 dark:bg-slate-900">
      <div className="largura-painel">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Quando sai o pedido?
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Busque por <strong>cliente</strong> ou por <strong>número de pedido</strong>. A tela
            mostra os itens do pedido, onde cada um está na fábrica, a data prevista e{" "}
            <strong>qual operação manda na data</strong>. O gargalo quase nunca é a operação mais
            longa: costuma ser a fila da máquina, e são consertos diferentes.
          </p>
          <p className="mt-2 max-w-3xl text-xs text-slate-400">
            O vínculo entre pedido e OP não existe no ERP e é inferido por item e quantidade. Onde
            o vínculo é fraco, a tela mostra as candidatas e não mostra data: promessa em cima de
            palpite é o único erro que esta tela não pode cometer.
          </p>
        </header>
        <Rastrear />
      </div>
    </main>
  );
}
