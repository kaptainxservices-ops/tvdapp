import { SlidersHorizontal } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import type { AppState, Doc } from '@/data/types';
import { canSeeBanks, suppliers, traders, visibleClients } from '@/store/selectors';
import { Button, Chips, Row, T } from './core';
import { openSheet } from './overlay';

export type FilterValues = Record<string, string>;
export interface FilterField { key: string; label: string; options: { key: string; label: string; count?: number }[] }

const any = { key: '', label: 'Any' };
export const commonFields = (s: AppState): Record<string, FilterField> => ({
  company: { key: 'company', label: 'Company', options: [any, { key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }] },
  employee: { key: 'employee', label: 'Employee', options: [any, ...(s.role === 'employee' ? [] : traders(s).map((u) => ({ key: u.id, label: u.name })))] },
  client: { key: 'client', label: 'Client', options: [any, ...visibleClients(s).map((c) => ({ key: c.id, label: c.name }))] },
  supplier: { key: 'supplier', label: 'Supplier', options: [any, ...suppliers(s).map((c) => ({ key: c.id, label: c.name }))] },
  date: { key: 'date', label: 'Date', options: [any, { key: '7', label: 'Last 7 days' }, { key: '30', label: 'Last 30 days' }, { key: '90', label: 'Last 90 days' }] },
  status: { key: 'status', label: 'Deal status', options: [any, ...['pending', 'active', 'completed', 'cancelled'].map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1) }))] },
  currency: { key: 'currency', label: 'Currency', options: [any, ...['GBP', 'EUR', 'USD'].map((k) => ({ key: k, label: k }))] },
  country: { key: 'country', label: 'Country', options: [any, ...[...new Set(s.parties.map((p) => p.country))].map((k) => ({ key: k, label: k }))] },
});
export { canSeeBanks };

/** The VAT categories used on these documents, most used first, each with how many documents carry it. */
export function vatField(docs: Doc[]): FilterField {
  const n = new Map<string, number>();
  docs.forEach((d) => { if (d.vatCategory) n.set(d.vatCategory, (n.get(d.vatCategory) ?? 0) + 1); });
  return { key: 'vat', label: 'VAT category', options: [any, ...[...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, c]) => ({ key: k, label: k, count: c }))] };
}

function Panel({ fields, value, onApply, close }: { fields: FilterField[]; value: FilterValues; onApply: (v: FilterValues) => void; close: () => void }) {
  const [v, setV] = useState(value);
  return (
    <View style={{ gap: 14 }}>
      {fields.filter((f) => f.options.length > 1).map((f) => (
        <View key={f.key} style={{ gap: 7 }}>
          <T v="overline" muted>{f.label}</T>
          <Chips bleed={false} value={v[f.key] ?? ''} onChange={(k) => setV({ ...v, [f.key]: k })} options={f.options} />
        </View>
      ))}
      <Row gap={10}>
        <Button flex kind="secondary" title="Reset" onPress={() => { onApply({}); close(); }} />
        <Button flex title="Apply filters" onPress={() => { onApply(v); close(); }} />
      </Row>
    </View>
  );
}

/** Open the filters sheet from any custom control. */
export const openFilters = (fields: FilterField[], value: FilterValues, onApply: (v: FilterValues) => void) =>
  openSheet('Filters', (close) => <Panel fields={fields} value={value} onApply={onApply} close={close} />);

export function FilterButton({ fields, value, onApply }: { fields: FilterField[]; value: FilterValues; onApply: (v: FilterValues) => void }) {
  const n = Object.values(value).filter(Boolean).length;
  return <Button small kind={n ? 'primary' : 'secondary'} icon={SlidersHorizontal} title={n ? `Filters · ${n}` : 'Filters'} onPress={() => openFilters(fields, value, onApply)} />;
}
