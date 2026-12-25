// The paper slip. It is designed for two readers: a mechanic with a pen, and
// a camera. Hence boxes for the digits that matter, one line per job, and a
// tick for whose car it is.

const ROWS = 7;

function Boxes({ n }: { n: number }) {
  return (
    <span className="inline-flex align-middle">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="-ml-px h-[7.5mm] w-[6.5mm] border border-black first:ml-0" />
      ))}
    </span>
  );
}

const Tick = () => <span className="inline-block h-[5mm] w-[5mm] shrink-0 border-[1.5px] border-black" />;

function Field({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span className={`flex items-end gap-[1.5mm] ${className}`}>
      <span className="shrink-0 text-[9.5px] leading-none text-gray-700">{label}</span>
      <span className="h-[5.5mm] flex-1 border-b border-black" />
    </span>
  );
}

export function Slip({ no }: { no: number | null }) {
  return (
    <section className="flex h-[148.5mm] w-[210mm] flex-col overflow-hidden px-[11mm] py-[8mm] text-black">
      <header className="flex items-end justify-between border-b-2 border-black pb-[2mm]">
        <div>
          <div className="text-[17px] font-extrabold uppercase leading-tight">Сайн Хайбрид сервис</div>
          <div className="text-[10px] text-gray-700">Засвар үйлчилгээний падаан</div>
        </div>
        <div className="flex items-center gap-[1.5mm] text-[11px]">
          <span className="font-semibold">Огноо</span>
          <span className="font-bold">20</span><Boxes n={2} />
          <span>он</span><Boxes n={2} /><span>сар</span><Boxes n={2} /><span>өдөр</span>
        </div>
        <div className="text-right text-[19px] font-extrabold tabular-nums leading-tight">
          № {no ? String(no).padStart(6, '0') : '________'}
        </div>
      </header>

      <div className="mt-[2.5mm] grid grid-cols-2 gap-[3mm]">
        <div className="border border-black p-[2mm]">
          <div className="flex items-center gap-[2mm] text-[13px] font-extrabold"><Tick /> VICTORY CAR</div>
          <div className="mt-[2mm] flex items-center gap-[2mm] text-[9.5px] leading-tight">
            <span>Арлын дугаарын<br />сүүлийн 4 орон</span>
            <Boxes n={4} />
          </div>
        </div>
        <div className="border border-black p-[2mm]">
          <div className="flex items-center gap-[2mm] text-[13px] font-extrabold">
            <Tick /> БУСАД
            <Field label="Улсын дугаар" className="ml-[2mm] flex-1 font-normal" />
          </div>
          <div className="mt-[2.5mm] flex gap-[2mm]">
            <Field label="Нэр" className="flex-1" />
            <Field label="Утас" className="flex-1" />
          </div>
        </div>
      </div>
      <Field label="Машины марк, загвар" className="mt-[2mm]" />

      <table className="mt-[3mm] w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-gray-200">
            <th className="w-[8mm] border border-black py-[1mm]">№</th>
            <th className="border border-black py-[1mm]">Хийсэн ажил / сольсон сэлбэг</th>
            <th className="w-[15mm] border border-black py-[1mm]">Тоо</th>
            <th className="w-[45mm] border border-black py-[1mm]">Дүн (₮)</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: ROWS }, (_, i) => (
            <tr key={i} className="h-[8mm]">
              <td className="border border-black text-center">{i + 1}</td>
              <td className="border border-black" />
              <td className="border border-black" />
              <td className="border border-black" />
            </tr>
          ))}
          <tr className="h-[9mm]">
            <td colSpan={3} className="border border-black pr-[3mm] text-right text-[13px] font-extrabold">НИЙТ ДҮН</td>
            <td className="border-2 border-black" />
          </tr>
        </tbody>
      </table>

      <div className="mt-auto flex gap-[8mm]">
        <Field label="Засварчин (гарын үсэг)" className="flex-1" />
        <Field label="Хүлээн авсан (гарын үсэг)" className="flex-1" />
      </div>
    </section>
  );
}

/** One A4 sheet: two slips and the line to cut along. */
export function SlipSheet({ first }: { first: number | null }) {
  return (
    <article className="window-card relative mx-auto h-[297mm] w-[210mm] break-after-page overflow-hidden bg-white shadow-sm ring-1 ring-gray-200 last:break-after-auto print:shadow-none print:ring-0">
      <Slip no={first} />
      <Slip no={first ? first + 1 : null} />
      <span className="absolute left-0 top-[148.5mm] w-full border-t border-dashed border-gray-500" />
    </article>
  );
}
