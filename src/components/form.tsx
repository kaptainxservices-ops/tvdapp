/** Building blocks shared by the deal, PO, proforma and transfer forms. */
import { ChevronDown, Minus, Plus, Trash2 } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import type { AppState, CompanyId, Currency, Line } from '@/data/types';
import { FX, money, SYM } from '@/lib/format';
import { canSeeCost, productById, stockRows } from '@/store/selectors';
import { font, useTheme } from '@/theme';
import { ProductArt } from './common';
import { Button, Card, Field, Press, Row, T } from './core';
import { pick } from './overlay';

export function Select({ label, value, placeholder, items, selected, onPick, error }: { label: string; value?: string; placeholder?: string; items: { key: string; title: string; sub?: string; value?: string }[]; selected?: string; onPick: (k: string) => void; error?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T v="caption" muted>{label}</T>
      <Press onPress={() => pick(label, items, onPick, selected)} scale={0.99} accessibilityLabel={`${label}: ${value ?? 'not selected'}`}
        style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: error ? t.bad : t.line, backgroundColor: t.surface, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T style={{ flex: 1 }} color={value ? t.text : t.text3} numberOfLines={1}>{value ?? placeholder ?? 'Select'}</T>
        <ChevronDown size={16} color={t.text3} />
      </Press>
      {error ? <T v="caption" color={t.bad}>{error}</T> : null}
    </View>
  );
}

export function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const t = useTheme();
  const btn = { width: 44, height: 44, borderRadius: 12, backgroundColor: t.surfaceAlt, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <Row gap={8}>
      <Press accessibilityLabel={`Decrease ${label}`} onPress={() => onChange(Math.max(1, value - 10))} style={btn}><Minus size={17} color={t.text} /></Press>
      <View style={{ flex: 1 }}><Field accessibilityLabel={label} value={String(value || '')} keyboardType="number-pad" onChangeText={(x) => onChange(Number(x.replace(/\D/g, '')) || 0)} style={{ textAlign: 'center', fontFamily: font.semibold }} /></View>
      <Press accessibilityLabel={`Increase ${label}`} onPress={() => onChange(value + 10)} style={btn}><Plus size={17} color={t.text} /></Press>
    </Row>
  );
}

export const priceInput = (v: string) => Number(v.replace(/[^\d.]/g, '')) || 0;

export function defaultLine(s: AppState, productId: string, currency: Currency, qty = 20): Line {
  const p = productById(s, productId);
  return { productId, qty, buy: Math.round(p.cost / FX[currency]), sell: Math.round(p.price / FX[currency]) };
}

export function AddProduct({ s, company, lines, currency, onAdd }: { s: AppState; company?: CompanyId; lines: Line[]; currency: Currency; onAdd: (l: Line) => void }) {
  const stock = stockRows(s, company ?? 'ALL');
  return (
    <Button kind="secondary" icon={Plus} title={lines.length ? 'Add another product' : 'Add product'}
      onPress={() => pick('Choose a product', s.products.filter((p) => !lines.some((l) => l.productId === p.id)).map((p) => ({ key: p.id, title: `${p.brand} ${p.model}`, sub: `${p.storage} · ${p.colour}`, value: `${stock.find((r) => r.product.id === p.id)!.available} free` })), (id) => onAdd(defaultLine(s, id, currency)))} />
  );
}

export function LineEditor({ s, lines, currency, onChange, mode, company }: { s: AppState; lines: Line[]; currency: Currency; onChange: (l: Line[]) => void; mode: 'products' | 'qty' | 'price' | 'all'; company?: CompanyId; side?: string }) {
  const t = useTheme();
  const stock = stockRows(s, company ?? 'ALL');
  const set = (i: number, patch: Partial<Line>) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <View style={{ gap: 10 }}>
      {lines.map((l, i) => {
        const p = productById(s, l.productId);
        const free = stock.find((r) => r.product.id === l.productId)!.available;
        return (
          <Card key={l.productId} style={{ gap: 10 }} pad={13}>
            <Row gap={11}>
              <ProductArt product={p} />
              <View style={{ flex: 1 }}>
                <T v="strong">{p.model}</T>
                <T v="small" muted>{p.storage} · {p.colour} · {free} free in stock</T>
              </View>
              {mode === 'products' || mode === 'all' ? <Press accessibilityLabel={`Remove ${p.model}`} hitSlop={10} onPress={() => onChange(lines.filter((_, k) => k !== i))}><Trash2 size={17} color={t.bad} /></Press> : null}
            </Row>
            {mode === 'qty' || mode === 'all' ? <Stepper label={`Quantity of ${p.model}`} value={l.qty} onChange={(qty) => set(i, { qty })} /> : null}
            {mode === 'price' || mode === 'all' ? (
              <Row gap={10} top>
                {canSeeCost(s) ? <View style={{ flex: 1 }}><Field label="Buying price" prefix={SYM[currency]} keyboardType="decimal-pad" value={String(l.buy || '')} onChangeText={(v) => set(i, { buy: priceInput(v) })} /></View> : null}
                <View style={{ flex: 1 }}><Field label="Selling price" prefix={SYM[currency]} keyboardType="decimal-pad" value={String(l.sell || '')} onChangeText={(v) => set(i, { sell: priceInput(v) })} /></View>
              </Row>
            ) : null}
            {mode !== 'products' ? <Row between><T v="small" muted>{l.qty} × {money(l.sell, currency)}</T><T v="strong">{money(l.qty * l.sell, currency)}</T></Row> : null}
          </Card>
        );
      })}
      {mode === 'products' || mode === 'all' ? <AddProduct s={s} company={company} lines={lines} currency={currency} onAdd={(l) => onChange([...lines, l])} /> : null}
    </View>
  );
}
