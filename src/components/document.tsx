import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React from 'react';
import { Platform, Text, View, type TextStyle } from 'react-native';

import { DOC_LABEL } from '@/data/seed';
import type { AppState, Doc } from '@/data/types';
import { dateFull, money } from '@/lib/format';
import { me, partyName, productById } from '@/store/selectors';
import { act } from '@/store/store';
import { font } from '@/theme';
import { toast } from './overlay';

const INK = '#141A28';
const MUTE = '#6E7280';
const BRASS = '#97713A';
const RULE = '#E4DFD4';

/** Everything a page needs, shared by the on-screen preview and the exported PDF. */
function content(s: AppState, d: Doc) {
  const company = s.companies[d.company];
  const bank = s.banks.find((b) => b.id === d.bankId)!;
  const party = s.parties.find((p) => p.id === d.partyId);
  const icCompany = d.partyId === 'ic_uk' ? s.companies.UK : d.partyId === 'ic_nl' ? s.companies.NL : undefined;
  const vat = d.total - d.net >= 0 && d.vatRate ? Math.round(d.net * d.vatRate) : 0;
  const supplierDoc = d.type === 'SINV' || d.type === 'BPO';
  return {
    company, bank, vat,
    title: DOC_LABEL[d.type],
    issuer: supplierDoc ? partyName(s, d.partyId) : company.name,
    toLabel: d.type === 'PO' ? 'Supplier' : 'Bill to',
    toName: supplierDoc ? company.name : partyName(s, d.partyId),
    toLines: icCompany ? [icCompany.address, `VAT ${icCompany.vat}`] : supplierDoc ? [company.address, `VAT ${company.vat}`] : [party ? `${party.contact} · ${party.country}` : '', party ? `VAT ${party.vat}` : ''],
    rows: d.lines.map((l) => { const p = productById(s, l.productId); return { name: `${p.brand} ${p.model}`, spec: `${p.storage} · ${p.colour} · ${p.spec}`, qty: l.qty, price: money(l.price, d.currency, 2), total: money(l.qty * l.price, d.currency, 2) }; }),
    vatNote: d.vatRate ? `VAT ${(d.vatRate * 100).toFixed(0)}%` : `VAT · ${d.vatCategory}`,
    reverse: /reverse|postponed/i.test(d.vatCategory) ? 'Reverse charge: VAT to be accounted for by the recipient.' : d.vatCategory === 'Zero-rated export' ? 'Zero-rated supply for export.' : '',
    bankLines: [bank.name, `${bank.currency} account ${bank.account}`, bank.sortOrIban, `SWIFT ${bank.swift}`],
  };
}

export function DocumentPaper({ state, doc, width }: { state: AppState; doc: Doc; width: number }) {
  const c = content(state, doc);
  const k = width / 360;
  const txt = (size: number, extra?: TextStyle): TextStyle => ({ fontFamily: font.regular, fontSize: size * k, lineHeight: size * k * 1.45, color: INK, ...extra });
  const label = txt(6.5, { fontFamily: font.semibold, letterSpacing: 1, color: MUTE, textTransform: 'uppercase' });
  const watermark = state.settings.watermark && state.role !== 'owner';
  return (
    <View accessibilityLabel={`${c.title} ${doc.ref} preview`} style={{ width, minHeight: width * 1.38, backgroundColor: '#FFFEFB', borderRadius: 4, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
      <View style={{ height: 5 * k, backgroundColor: INK }} />
      <View style={{ padding: 20 * k, gap: 13 * k, flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={txt(26, { fontFamily: font.serif, lineHeight: 28 * k })}>TVD</Text>
            <Text style={txt(7, { color: MUTE })}>{c.issuer}</Text>
            <Text style={txt(6.5, { color: MUTE, maxWidth: 160 * k })}>{c.company.address}</Text>
            <Text style={txt(6.5, { color: MUTE })}>VAT {c.company.vat} · Reg {c.company.reg}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', maxWidth: 150 * k }}>
            <Text style={txt(15, { fontFamily: font.serif, color: BRASS, lineHeight: 18 * k, textAlign: 'right' })}>{c.title}</Text>
            <Text style={txt(8.5, { fontFamily: font.semibold })}>{doc.ref}</Text>
            <Text style={txt(6.5, { color: MUTE })}>Issued {dateFull(doc.date)}</Text>
            <Text style={txt(6.5, { color: MUTE })}>Due {dateFull(doc.due)}</Text>
          </View>
        </View>
        <View style={{ borderTopWidth: 1, borderColor: RULE, paddingTop: 9 * k }}>
          <Text style={label}>{c.toLabel}</Text>
          <Text style={txt(10, { fontFamily: font.semibold })}>{c.toName}</Text>
          {c.toLines.filter(Boolean).map((l) => <Text key={l} style={txt(6.5, { color: MUTE })}>{l}</Text>)}
        </View>
        <View>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: INK, paddingBottom: 3 * k }}>
            <Text style={[label, { flex: 1 }]}>Description</Text>
            <Text style={[label, { width: 32 * k, textAlign: 'right' }]}>Qty</Text>
            <Text style={[label, { width: 66 * k, textAlign: 'right' }]}>Unit</Text>
            <Text style={[label, { width: 74 * k, textAlign: 'right' }]}>Amount</Text>
          </View>
          {c.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', paddingVertical: 6 * k, borderBottomWidth: 1, borderColor: RULE }}>
              <View style={{ flex: 1 }}>
                <Text style={txt(7.5, { fontFamily: font.semibold })}>{r.name}</Text>
                <Text style={txt(6, { color: MUTE })}>{r.spec}</Text>
              </View>
              <Text style={txt(7.5, { width: 32 * k, textAlign: 'right' })}>{r.qty}</Text>
              <Text style={txt(7.5, { width: 66 * k, textAlign: 'right' })}>{r.price}</Text>
              <Text style={txt(7.5, { width: 74 * k, textAlign: 'right' })}>{r.total}</Text>
            </View>
          ))}
        </View>
        <View style={{ alignSelf: 'flex-end', width: 180 * k, gap: 2 * k }}>
          {[['Net', money(doc.net, doc.currency, 2)], [c.vatNote, money(c.vat, doc.currency, 2)]].map(([a, b]) => (
            <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={txt(7, { color: MUTE, flex: 1 })}>{a}</Text><Text style={txt(7)}>{b}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: INK, paddingTop: 4 * k, marginTop: 3 * k }}>
            <Text style={txt(9, { fontFamily: font.semibold })}>Total {doc.currency}</Text>
            <Text style={txt(13, { fontFamily: font.serif, lineHeight: 16 * k })}>{money(doc.total, doc.currency, 2)}</Text>
          </View>
          {doc.paid > 0 ? <Text style={txt(6.5, { color: '#1F7A5C', textAlign: 'right' })}>Paid {money(doc.paid, doc.currency, 2)}</Text> : null}
        </View>
        {c.reverse ? <Text style={txt(6.5, { color: MUTE })}>{c.reverse}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 14 * k, marginTop: 'auto', borderTopWidth: 1, borderColor: RULE, paddingTop: 9 * k }}>
          <View style={{ flex: 1 }}>
            <Text style={label}>Payment terms</Text>
            <Text style={txt(7)}>{doc.terms}</Text>
            {doc.notes ? <Text style={txt(6.5, { color: MUTE })}>{doc.notes}</Text> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={label}>Bank details</Text>
            {c.bankLines.map((l) => <Text key={l} style={txt(6.5)}>{l}</Text>)}
          </View>
        </View>
        {doc.signed ? <Text style={txt(11, { fontFamily: font.serifItalic, color: '#32589C' })}>Signed and filed ✓</Text> : null}
      </View>
      {watermark ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: -width / 2, right: -width / 2, alignItems: 'center', justifyContent: 'space-around', transform: [{ rotate: '-28deg' }] }}>
          {[0, 1, 2, 3].map((i) => <Text key={i} numberOfLines={1} style={txt(13, { color: 'rgba(151,113,58,0.17)', fontFamily: font.bold })}>{me(state).name.toUpperCase()} · CONFIDENTIAL · {me(state).name.toUpperCase()}</Text>)}
        </View>
      ) : null}
    </View>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[ch]);

function html(state: AppState, doc: Doc) {
  const c = content(state, doc);
  const wm = state.settings.watermark && state.role !== 'owner' ? `<div style="position:fixed;top:42%;left:0;right:0;text-align:center;transform:rotate(-28deg);font-size:34px;color:rgba(151,113,58,.18)">${esc(me(state).name.toUpperCase())} · CONFIDENTIAL</div>` : '';
  return `<html><head><meta charset="utf-8"><style>body{font-family:-apple-system,Helvetica,sans-serif;color:${INK};padding:40px;font-size:12px}h1{font-family:Georgia,serif;font-weight:400;margin:0}table{width:100%;border-collapse:collapse;margin:24px 0}th{text-align:left;font-size:10px;text-transform:uppercase;color:${MUTE};border-bottom:1px solid ${INK};padding:6px 0}td{padding:10px 0;border-bottom:1px solid ${RULE}}.r{text-align:right}.m{color:${MUTE}}</style></head><body>${wm}
<table style="margin-top:0"><tr><td style="border:0"><h1 style="font-size:40px">TVD</h1>${esc(c.issuer)}<br><span class="m">${esc(c.company.address)}<br>VAT ${esc(c.company.vat)}</span></td><td class="r" style="border:0"><h1 style="color:${BRASS}">${esc(c.title)}</h1><b>${esc(doc.ref)}</b><br>Issued ${dateFull(doc.date)}<br>Due ${dateFull(doc.due)}</td></tr></table>
<span class="m">${c.toLabel}</span><br><b>${esc(c.toName)}</b><br>${c.toLines.map(esc).join('<br>')}
<table><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit</th><th class="r">Amount</th></tr>${c.rows.map((r) => `<tr><td><b>${esc(r.name)}</b><br><span class="m">${esc(r.spec)}</span></td><td class="r">${r.qty}</td><td class="r">${r.price}</td><td class="r">${r.total}</td></tr>`).join('')}</table>
<div class="r">Net ${money(doc.net, doc.currency, 2)}<br>${esc(c.vatNote)} ${money(c.vat, doc.currency, 2)}<h1>Total ${money(doc.total, doc.currency, 2)}</h1></div>
<p class="m">${esc(c.reverse)}</p><table><tr><td><b>Payment terms</b><br>${esc(doc.terms)}<br>${esc(doc.notes ?? '')}</td><td><b>Bank details</b><br>${c.bankLines.map(esc).join('<br>')}</td></tr></table></body></html>`;
}

/** On iPhone this produces a real PDF and opens the share sheet; on web it is simulated. */
export async function downloadDocument(state: AppState, doc: Doc) {
  act.logEvent('Downloaded document', doc.ref);
  if (Platform.OS === 'web') return toast(`${doc.ref}.pdf saved (simulated on web)`);
  try {
    const { uri } = await Print.printToFileAsync({ html: html(state, doc) });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    else toast(`${doc.ref}.pdf saved`);
  } catch {
    toast('Could not create the PDF on this device', true);
  }
}
