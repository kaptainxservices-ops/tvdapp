/** Website documents: every proforma, invoice, order and shipping paper, with what needs checking at the top. */
import { Download, Mail } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';

import { confirm, toast } from '@/components/overlay';
import { DOC_LABEL } from '@/data/seed';
import type { Doc, DocType } from '@/data/types';
import { compact, date, money, toGBP } from '@/lib/format';
import { canApprove, canSeeCost, docOutstanding, overdueDays, partyName, visibleDocs } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Avatar, Btn, Cell, Chips, go, Page, SearchField, Segmented, Status, Table, type Col } from '../ui';

type Group = 'all' | 'check' | 'PI' | 'INV' | 'PO' | 'SINV' | 'ship' | 'notes';
const SHIP: DocType[] = ['SHIP', 'AWB', 'BPO', 'OTHER'];

export default function Documents() {
  const s = useApp();
  useAssistContext({ page: 'documents' });
  const costOk = canSeeCost(s);
  const approver = canApprove(s);
  const all = useMemo(() => [...visibleDocs(s)].sort((a, b) => b.date.localeCompare(a.date)), [s]);
  const waiting = all.filter((d) => d.status === 'pending' || d.status === 'changes');
  const [group, setGroup] = useState<Group>(approver && waiting.length ? 'check' : 'all');
  const [unpaidOnly, setUnpaidOnly] = useState<'any' | 'unpaid'>('any');
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase();
  const inGroup = (d: Doc) => group === 'all' || (group === 'check' ? d.status === 'pending' || d.status === 'changes' : group === 'ship' ? SHIP.includes(d.type) : group === 'notes' ? d.type === 'CN' || d.type === 'DN' : d.type === group);
  const rows = all.filter((d) => inGroup(d) && (unpaidOnly === 'any' || docOutstanding(d) > 0) && (!words || `${d.ref} ${partyName(s, d.partyId)} ${DOC_LABEL[d.type]}`.toLowerCase().includes(words)));
  const n = (g: Group) => all.filter((d) => g === 'all' || (g === 'check' ? d.status === 'pending' || d.status === 'changes' : g === 'ship' ? SHIP.includes(d.type) : g === 'notes' ? d.type === 'CN' || d.type === 'DN' : d.type === g)).length;
  const bundle = (kind: 'zip' | 'email') => confirm({
    title: kind === 'zip' ? 'Download these documents?' : 'Email these documents?', message: `${rows.length} files as one bundle, for example for your accountant.`, confirm: kind === 'zip' ? 'Download zip' : 'Email bundle',
    onConfirm: () => { act.logEvent(kind === 'zip' ? 'Downloaded document bundle' : 'Emailed document bundle', `${rows.length} files`); toast(kind === 'zip' ? 'Bundle ready (simulated)' : 'Bundle sent (simulated)'); },
  });

  const cols: Col<Doc>[] = [
    { key: 'r', header: 'Document', w: 'minmax(0,1.3fr)', sort: (d) => d.ref, render: (d) => <Cell main={d.ref} sub={DOC_LABEL[d.type]} /> },
    { key: 'p', header: 'With', w: 'minmax(0,1.6fr)', sort: (d) => partyName(s, d.partyId), render: (d) => <Cell left={<Avatar name={partyName(s, d.partyId)} size={30} />} main={partyName(s, d.partyId)} sub={`TVD ${d.company}`} /> },
    { key: 't', header: 'Total', w: 120, align: 'right', sort: (d) => toGBP(d.total, d.currency), render: (d) => <span className="w-strong">{money(d.total, d.currency)}</span> },
    { key: 'o', header: 'Still due', w: 120, align: 'right', sort: (d) => toGBP(docOutstanding(d), d.currency), render: (d) => { const o = docOutstanding(d); return !o || !['INV', 'DN', 'PO', 'SINV'].includes(d.type) ? <span className="w-cap">—</span> : <div><div className="w-strong" style={{ color: overdueDays(d) ? 'var(--bad)' : undefined }}>{money(o, d.currency)}</div>{overdueDays(d) ? <div className="w-cap" style={{ color: 'var(--bad)' }}>{overdueDays(d)} days late</div> : null}</div>; } },
    { key: 's', header: 'Status', w: 160, sort: (d) => d.status, render: (d) => <Status s={d.status} /> },
    { key: 'd', header: 'Date', w: 90, align: 'right', sort: (d) => d.date, render: (d) => <span className="w-small">{date(d.date)}</span> },
  ];

  return (
    <Page title="Documents" sub={`${all.length} files${waiting.length && approver ? ` · ${waiting.length} to check` : ''}`}
      actions={<><Btn kind="secondary" size="sm" icon={Mail} onClick={() => bundle('email')} disabled={!rows.length}>Email</Btn><Btn kind="secondary" size="sm" icon={Download} onClick={() => bundle('zip')} disabled={!rows.length}>Download</Btn></>}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Chips value={group} onChange={setGroup} items={[
          ...(approver ? [{ key: 'check' as const, label: 'To check', count: n('check') }] : []),
          { key: 'all', label: 'All' },
          { key: 'PI', label: 'Proformas', count: n('PI') },
          { key: 'INV', label: 'Invoices', count: n('INV') },
          ...(costOk ? [{ key: 'PO' as const, label: 'Orders', count: n('PO') }, { key: 'SINV' as const, label: 'Supplier bills', count: n('SINV') }] : []),
          { key: 'notes', label: 'Notes', count: n('notes') },
          { key: 'ship', label: 'Shipping', count: n('ship') },
        ]} />
        <div style={{ flex: 1 }} />
        <Segmented items={[{ key: 'any', label: 'Any' }, { key: 'unpaid', label: 'Unpaid' }] as const} value={unpaidOnly} onChange={setUnpaidOnly} />
        <SearchField value={q} onChange={setQ} placeholder="Search number or name" width={240} />
      </div>
      <Table cols={cols} rows={rows} rowKey={(d) => d.id} onRow={(d) => go(`/doc/${d.id}`)} page={20} empty="No documents match" />
      <div className="w-cap" style={{ textAlign: 'center' }}>{rows.length} shown · {compact(rows.reduce((a, d) => a + toGBP(d.total, d.currency), 0))} in total</div>
    </Page>
  );
}
