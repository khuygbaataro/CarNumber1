'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bank, Contact, PayResult, Role, ServiceData, ServiceInvoice, serviceApi } from '@/lib/serviceApi';

const money = (n: number) => `${Math.round(n).toLocaleString('en-US')}₮`;
const slip = (n: number) => `№${String(n).padStart(6, '0')}`;
const car = (v: ServiceInvoice) => [v.carName, v.last4 && `#${v.last4}`].filter(Boolean).join(' ');
const message = (e: unknown) => (e instanceof Error ? e.message : 'Алдаа гарлаа');

const STATUS = {
  unpaid: { label: 'Төлөөгүй', cls: 'bg-accent/10 text-accent' },
  paid: { label: 'Төлсөн', cls: 'bg-green-100 text-green-800' },
  void: { label: 'Цуцалсан', cls: 'bg-gray-200 text-gray-600' },
} as const;

export default function ServicePage() {
  const [data, setData] = useState<ServiceData | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('unpaid');
  const [by, setBy] = useState('service');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [paying, setPaying] = useState<ServiceInvoice[] | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ status, by, from, to, q: text }).toString();
  const turn = useRef(0);

  const load = useCallback(async () => {
    // Typing quickly starts several requests; only the last may be shown.
    const mine = ++turn.current;
    try {
      const d = await serviceApi.list(query);
      if (mine !== turn.current) return;
      setData(d);
      setPicked(new Set());
      setError('');
    } catch (e) {
      if (mine === turn.current) setError(message(e));
    }
  }, [query]);

  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  const rows = data?.rows || [];
  const unpaid = rows.filter((r) => r.status === 'unpaid');
  const chosen = unpaid.filter((r) => picked.has(r._id));
  const shownTotal = rows.filter((r) => r.status !== 'void').reduce((s, r) => s + r.total, 0);
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  const unpay = async (v: ServiceInvoice) => {
    if (!window.confirm(`${slip(v.slipNo)} (${money(v.total)}) төлбөрийн баталгааг буцаах уу? Сайн Хайбридад мэдэгдэл очно.`)) return;
    setBusy(true);
    try {
      await serviceApi.unpay(v._id);
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const excel = async () => {
    setBusy(true);
    try {
      await serviceApi.excel(query);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const paid = (r: PayResult) => {
    setPaying(null);
    setNotice(
      `${r.count} нэхэмжлэх, ${money(r.total)} төлөгдсөн гэж бүртгэгдлээ. ` +
        (r.complete ? '' : 'Зарим нь энэ хооронд өөрчлөгдсөн тул жагсаалтаа шалгана уу. ') +
        (r.notified.sent
          ? 'Сайн Хайбридад мессежээр мэдэгдлээ.'
          : 'Сайн Хайбридад мессеж хүрээгүй ч чатботоос асуухад төлөгдсөн гэж харагдана.')
    );
    load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Сервис төлбөр</h1>
          <p className="mt-1 text-sm text-gray-600">Сайн Хайбрид сервисээс Victory Car-т ирсэн нэхэмжлэх</p>
        </div>
        <Link href="/admin/service/print" className="btn-outline">🖨 Падаан хэвлэх</Link>
      </div>

      {error && <p className="mt-4 rounded-lg bg-accent/10 p-3 text-sm text-accent" role="alert">{error}</p>}
      {notice && (
        <p className="mt-4 flex justify-between gap-3 rounded-lg bg-green-100 p-3 text-sm text-green-900" role="status">
          {notice}
          <button type="button" onClick={() => setNotice('')} aria-label="Хаах">✕</button>
        </p>
      )}

      {data && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="card p-5">
            <div className="text-sm text-gray-600">Нийт төлөх</div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-gray-900">{money(data.summary.unpaid.total)}</div>
            <div className="mt-1 text-sm text-gray-600">{data.summary.unpaid.count} нэхэмжлэх</div>
          </div>
          <div className="card p-5">
            <div className="text-sm text-gray-600">Сүүлийн 7 хоногт төлсөн</div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-gray-900">{money(data.summary.week.total)}</div>
            <div className="mt-1 text-sm text-gray-600">
              {data.summary.week.count} нэхэмжлэх
              {data.summary.drafts > 0 && ` · Сайн Хайбрид ${data.summary.drafts} падаанаа батлаагүй байна`}
            </div>
          </div>
        </div>
      )}

      <div className="card mt-6 flex flex-wrap items-end gap-3 p-4">
        <label>
          <span className="label">Төлөв</span>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="unpaid">Төлөөгүй</option>
            <option value="paid">Төлсөн</option>
            <option value="all">Бүгд</option>
            <option value="void">Цуцалсан</option>
          </select>
        </label>
        <label>
          <span className="label">Огноо</span>
          <select className="input" value={by} onChange={(e) => setBy(e.target.value)}>
            <option value="service">Засварын</option>
            <option value="paid">Төлсөн</option>
          </select>
        </label>
        <label>
          <span className="label">Эхлэх</span>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span className="label">Дуусах</span>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="min-w-[180px] flex-1">
          <span className="label">Хайх</span>
          <input className="input" placeholder="0938, Prius, тос…" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="button" className="btn-outline" onClick={excel} disabled={busy || !rows.length}>⬇ Excel</button>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-200">
        {!data ? (
          <p className="p-6 text-center text-gray-500">{error ? '—' : 'Уншиж байна...'}</p>
        ) : !rows.length ? (
          <p className="p-6 text-center text-gray-500">
            {status === 'unpaid' && !text && !from && !to ? 'Төлөөгүй нэхэмжлэх алга.' : 'Тохирох нэхэмжлэх алга.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs text-gray-600">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox" aria-label="Бүх төлөөгүйг сонгох" disabled={!unpaid.length}
                      checked={unpaid.length > 0 && chosen.length === unpaid.length}
                      onChange={(e) => setPicked(new Set(e.target.checked ? unpaid.map((r) => r._id) : []))}
                    />
                  </th>
                  <th className="px-3 py-3">Огноо</th>
                  <th className="px-3 py-3">Машин</th>
                  <th className="px-3 py-3">Хийсэн ажил</th>
                  <th className="px-3 py-3 text-right">Дүн</th>
                  <th className="px-3 py-3">Төлөв</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((v) => (
                  <Fragment key={v._id}>
                    <tr className={picked.has(v._id) ? 'bg-brand-tint' : ''}>
                      <td className="px-3 py-3">
                        {v.status === 'unpaid' && (
                          <input type="checkbox" aria-label={`${slip(v.slipNo)} сонгох`} checked={picked.has(v._id)} onChange={() => toggle(v._id)} />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                        {v.serviceDate}
                        {v.dayNo ? <div className="text-xs text-gray-500">өдрийн №{v.dayNo}</div> : null}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-gray-900">{car(v)}</div>
                        <div className="text-xs text-gray-500">{slip(v.slipNo)}</div>
                      </td>
                      <td className="max-w-sm px-3 py-3 text-gray-700">
                        <button
                          type="button" className="text-left hover:text-brand-800"
                          aria-expanded={open === v._id}
                          onClick={() => setOpen(open === v._id ? null : v._id)}
                        >
                          <span className="line-clamp-2">{v.lines.map((l) => l.name).join(', ')}</span>
                          <span className="text-xs text-gray-500 underline">{open === v._id ? 'Хураах' : 'Дэлгэрэнгүй'}</span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{money(v.total)}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[v.status].cls}`}>{STATUS[v.status].label}</span>
                        {v.paidDate && <div className="mt-1 text-xs tabular-nums text-gray-500">{v.paidDate}</div>}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {v.status === 'unpaid' && (
                          <button type="button" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-ink hover:bg-brand-hover" onClick={() => setPaying([v])}>
                            Төлөх
                          </button>
                        )}
                        {v.status === 'paid' && (
                          <button type="button" disabled={busy} className="text-xs text-gray-500 underline hover:text-accent" onClick={() => unpay(v)}>
                            Буцаах
                          </button>
                        )}
                      </td>
                    </tr>
                    {open === v._id && (
                      <tr className="bg-gray-50">
                        <td />
                        <td colSpan={6} className="px-3 py-4">
                          <div className="flex flex-wrap items-start gap-6">
                            <table className="min-w-[280px] flex-1 text-sm">
                              <tbody>
                                {v.lines.map((l, i) => (
                                  <tr key={i} className="border-b border-gray-200">
                                    <td className="py-1.5 pr-4">{l.name}{l.qty !== 1 && ` ×${l.qty}`}</td>
                                    <td className="py-1.5 text-right tabular-nums">{money(l.amount || 0)}</td>
                                  </tr>
                                ))}
                                <tr className="font-bold">
                                  <td className="py-1.5">Нийт</td>
                                  <td className="py-1.5 text-right tabular-nums">{money(v.total)}</td>
                                </tr>
                              </tbody>
                            </table>
                            {v.image && (
                              <a href={v.image} target="_blank" rel="noreferrer" className="block text-xs text-gray-600 underline">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={v.image} alt="Падааны зураг" className="mb-1 h-40 rounded border border-gray-200 object-contain" />
                                Зургийг томоор нээх
                              </a>
                            )}
                          </div>
                          {v.chassis !== v.last4 && <p className="mt-2 text-xs text-gray-600">Арлын дугаар: {v.chassis}</p>}
                          {v.paidBy && <p className="mt-2 text-xs text-gray-600">Баталгаажуулсан: {v.paidBy}</p>}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                <tr>
                  <td colSpan={4} className="px-3 py-3 text-right">Энэ жагсаалтын нийт ({rows.length})</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{money(shownTotal)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {chosen.length > 0 && (
        <div className="sticky bottom-4 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink p-4 text-white shadow-lg">
          <span>{chosen.length} нэхэмжлэх · <b className="tabular-nums">{money(chosen.reduce((s, r) => s + r.total, 0))}</b></span>
          <button type="button" className="btn-primary" onClick={() => setPaying(chosen)}>Сонгосныг төлөх</button>
        </div>
      )}

      {data && <BankCard key={data.bank.changedAt || 'new'} bank={data.bank} onSaved={load} />}
      <Contacts />

      {paying && data && (
        <PayModal rows={paying} bank={data.bank} onClose={() => setPaying(null)} onPaid={paid} />
      )}
    </div>
  );
}

function CopyRow({ label, value, copy }: { label: string; value: string; copy?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-gray-100 py-2.5">
      <div className="min-w-0">
        <div className="text-xs text-gray-500">{label}</div>
        <div className="break-words font-semibold text-gray-900">{value}</div>
      </div>
      {copy && (
        <button
          type="button" className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs hover:bg-gray-50"
          onClick={() => navigator.clipboard.writeText(copy).then(() => setDone(true), () => {})}
        >
          {done ? 'Хуулсан ✓' : 'Хуулах'}
        </button>
      )}
    </div>
  );
}

function PayModal({ rows, bank, onClose, onPaid }: {
  rows: ServiceInvoice[]; bank: Bank; onClose: () => void; onPaid: (r: PayResult) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDialogElement>(null);
  const total = rows.reduce((s, r) => s + r.total, 0);
  const reference = (rows.length <= 4 ? rows.map((r) => r.last4 || r.slipNo).join(' ') : `${rows.length} mashin`) + ' servis';

  useEffect(() => box.current?.showModal(), []);

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      onPaid(await serviceApi.pay(rows.map((r) => r._id), total));
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={box} aria-labelledby="pay-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      className="w-[min(94vw,460px)] rounded-2xl p-6 shadow-xl backdrop:bg-black/50"
    >
      <h2 id="pay-title" className="text-lg font-bold">Нэхэмжлэх төлөх</h2>
      {!bank.accountNumber ? (
        <p className="mt-3 text-sm text-gray-700">Сайн Хайбридын данс тохируулаагүй байна. Энэ хуудасны доод хэсэгт дансыг оруулсны дараа төлнө үү.</p>
      ) : (
        <>
          <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto text-sm text-gray-700">
            {rows.map((r) => (
              <li key={r._id} className="flex justify-between gap-3">
                <span>{car(r)}</span><span className="tabular-nums">{money(r.total)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-xl bg-gray-50 px-4 py-1">
            <CopyRow label="Банк" value={bank.bankName} />
            <CopyRow label="Данс" value={bank.accountNumber} copy={bank.accountNumber} />
            <CopyRow label="Хүлээн авагч" value={bank.accountHolder} copy={bank.accountHolder} />
            <CopyRow label="Дүн" value={money(total)} copy={String(total)} />
            <CopyRow label="Гүйлгээний утга" value={reference} copy={reference} />
          </div>
          <p className="mt-3 text-sm text-gray-600">Банкны аппаараа шилжүүлсний дараа доорх товчийг дарна уу. Энэ товч өөрөө мөнгө шилжүүлэхгүй.</p>
        </>
      )}
      {error && <p className="mt-3 text-sm text-accent" role="alert">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" className="btn-outline" onClick={onClose} disabled={busy}>Болих</button>
        {bank.accountNumber && (
          <button type="button" className="btn-primary" onClick={confirm} disabled={busy}>
            {busy ? 'Бүртгэж байна…' : 'Шилжүүлсэн, баталгаажуулах'}
          </button>
        )}
      </div>
    </dialog>
  );
}

function BankCard({ bank, onSaved }: { bank: Bank; onSaved: () => void }) {
  const [form, setForm] = useState(bank);
  const [edit, setEdit] = useState(!bank.accountNumber);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await serviceApi.saveBank(form);
      setEdit(false);
      onSaved();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  const input = (key: 'bankName' | 'accountNumber' | 'accountHolder', label: string) => (
    <label className="min-w-[180px] flex-1">
      <span className="label">{label}</span>
      <input required className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );
  return (
    <section className="card mt-10 p-5">
      <h2 className="font-bold text-gray-900">Сайн Хайбридын данс</h2>
      {edit ? (
        <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-3">
          {input('bankName', 'Банк')}
          {input('accountNumber', 'Дансны дугаар')}
          {input('accountHolder', 'Хүлээн авагчийн нэр')}
          <button className="btn-primary" disabled={busy}>Хадгалах</button>
          {error && <p className="w-full text-sm text-accent" role="alert">{error}</p>}
        </form>
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
          <span>
            {bank.bankName} · <b>{bank.accountNumber}</b> · {bank.accountHolder}
            {bank.changedAt && (
              <span className="block text-xs text-gray-500">
                Сүүлд өөрчилсөн: {bank.changedBy}, {new Date(bank.changedAt).toLocaleDateString('en-CA')}
              </span>
            )}
          </span>
          <button type="button" className="btn-outline" onClick={() => setEdit(true)}>Өөрчлөх</button>
        </div>
      )}
    </section>
  );
}

function Contacts() {
  const [list, setList] = useState<Contact[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    serviceApi.contacts().then(setList).catch((e) => setError(message(e)));
  }, []);
  const change = async (c: Contact, role: Role) => {
    setError('');
    try {
      const next = await serviceApi.setRole(c._id, role);
      setList((l) => (l || []).map((x) => (x._id === next._id ? next : x)));
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <section className="card mt-4 p-5">
      <h2 className="font-bold text-gray-900">Чатбот ашиглах эрх</h2>
      <p className="mt-1 text-sm text-gray-600">
        Хүн чатбот руу анх бичихэд 4 оронтой код авна. Кодыг нь асууж тулгаад эрхийг нь сонгоно уу.
      </p>
      {error && <p className="mt-2 text-sm text-accent" role="alert">{error}</p>}
      {list && !list.length && <p className="mt-3 text-sm text-gray-500">Одоогоор хэн ч бичээгүй байна.</p>}
      <ul className="mt-3 divide-y divide-gray-100">
        {(list || []).map((c) => (
          <li key={c._id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <span>
              <b>{c.name || 'Нэр тодорхойгүй'}</b> <span className="text-gray-500">код {c.code}</span>
            </span>
            <select
              aria-label={`${c.name || c.code} эрх`} className="input w-auto"
              value={c.role} onChange={(e) => change(c, e.target.value as Role)}
            >
              <option value="pending">Хүлээгдэж байна</option>
              <option value="sain">Сайн Хайбрид (падаан илгээнэ)</option>
              <option value="victory">Victory Car (зөвхөн харна)</option>
              <option value="blocked">Хориглосон</option>
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}
