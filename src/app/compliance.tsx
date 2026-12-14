import { useLocalSearchParams } from 'expo-router';
import { BookOpen, Check, Clock, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { go } from '@/components/common';
import { Button, Card, Group, ListRow, Progress, Row, Segmented, Stat, Status, T } from '@/components/core';
import { Donut } from '@/components/charts';
import { openSheet, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { SOPS } from '@/data/sops';
import { date, time } from '@/lib/format';
import { compliance, dealTitle, userById, visibleDeals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';

export const openSop = (i: number) => openSheet(SOPS[i].title, () => (
  <View style={{ gap: 12 }}>
    {SOPS[i].steps.map((step, k) => <Row key={k} gap={12} top><T v="figure" style={{ width: 24, fontSize: 20 }}>{k + 1}</T><T style={{ flex: 1 }}>{step}</T></Row>)}
  </View>
), SOPS[i].sub);

export default function Compliance() {
  const t = useTheme();
  const s = useApp();
  const params = useLocalSearchParams<{ deal?: string }>();
  const [tab, setTab] = useState<'deals' | 'audit' | 'sops'>('deals');
  const [dealId, setDealId] = useState(params.deal);
  const deals = visibleDeals(s, 'ALL').filter((d) => d.status !== 'cancelled');
  const deal = deals.find((d) => d.id === dealId);
  const scored = deals.slice(0, 30).map((d) => ({ d, c: compliance(s, d) }));
  const ok = scored.filter((x) => x.c.status === 'Compliant').length;

  if (deal) {
    const c = compliance(s, deal);
    const partyId = deal.clientId ?? deal.supplierId!;
    const fix = (key: string, docId?: string) => {
      if (key === 'vat') { act.verifyVat(partyId); return toast('VAT number verified (simulated)'); }
      if (docId && (key === 'po' || key === 'pi')) { act.signDoc(docId); return toast('Signed copy filed'); }
      const type = key === 'po' ? 'BPO' : key === 'pi' ? 'PI' : key === 'inv' ? (deal.type === 'buy' ? 'SINV' : 'INV') : key === 'ship' ? 'SHIP' : 'AWB';
      act.uploadDoc({ type, dealId: deal.id });
      toast('Document filed (simulated upload)');
    };
    return (
      <Screen eyebrow={`${deal.ref} · ${dealTitle(s, deal)}`} title="Compliance">
        <Card>
          <Row gap={18}>
            <Donut size={100} parts={[{ value: c.done, color: t.good }, { value: c.items.length - c.done, color: t.surfaceAlt }]}><T v="figure">{c.done}/{c.items.length}</T></Donut>
            <View style={{ flex: 1, gap: 8 }}><Status s={c.status} /><T v="small" muted>{c.items.filter((i) => i.state === 'missing').length} missing · {c.items.filter((i) => i.state === 'pending').length} pending verification</T></View>
          </Row>
        </Card>
        {c.items.map((item) => (
          <Card key={item.key} pad={13} style={{ gap: 8 }}>
            <Row gap={12}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: item.state === 'done' ? t.goodSoft : item.state === 'pending' ? t.warnSoft : t.badSoft }}>
                {item.state === 'done' ? <Check size={16} color={t.good} /> : item.state === 'pending' ? <Clock size={16} color={t.warn} /> : <X size={16} color={t.bad} />}
              </View>
              <View style={{ flex: 1 }}><T v="strong">{item.label}</T><T v="caption" faint>{item.hint}</T></View>
              <T v="caption" color={item.state === 'done' ? t.good : item.state === 'pending' ? t.warn : t.bad}>{item.state === 'done' ? 'Complete' : item.state === 'pending' ? 'Pending verification' : 'Missing'}</T>
            </Row>
            <Row gap={8}>
              {item.docId ? <Button flex small kind="ghost" title="Open document" onPress={() => go(`/doc/${item.docId}`)} /> : null}
              {item.state !== 'done' && item.key !== 'cat' ? <Button flex small kind="secondary" title={item.key === 'vat' ? 'Verify now' : item.state === 'pending' ? 'File signed copy' : 'Upload'} onPress={() => fix(item.key, item.docId)} /> : null}
            </Row>
          </Card>
        ))}
        <Row gap={8}><Button flex small kind="secondary" title="Open deal" onPress={() => go(`/deal/${deal.id}`)} /><Button flex small kind="ghost" title="All deals" onPress={() => setDealId(undefined)} /></Row>
      </Screen>
    );
  }

  return (
    <Screen title="Compliance" eyebrow="Ready for the accountant">
      <Segmented value={tab} onChange={setTab} options={[{ key: 'deals', label: 'Deals' }, { key: 'audit', label: 'Audit trail' }, { key: 'sops', label: 'SOPs' }]} />
      {tab === 'deals' ? (
        <Animated.View entering={FadeIn} style={{ gap: 14 }}>
          <Card swatch="sage"><Row gap={14}><Stat label="Compliant" tone="good" value={String(ok)} /><Stat label="In progress" tone="warn" value={String(scored.filter((x) => x.c.status === 'In progress').length)} /><Stat label="Action needed" tone="bad" value={String(scored.filter((x) => x.c.status === 'Action needed').length)} /></Row></Card>
          <Group empty="No deals">
            {scored.map(({ d, c }) => (
              <View key={d.id}>
                <ListRow title={`${d.ref} · ${dealTitle(s, d)}`} sub={`${c.done} of ${c.items.length} checks`} right={<Status s={c.status} />} onPress={() => setDealId(d.id)} />
                <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}><Progress height={3} value={c.done / c.items.length} tone={c.status === 'Compliant' ? 'good' : 'warn'} /></View>
              </View>
            ))}
          </Group>
        </Animated.View>
      ) : null}
      {tab === 'audit' ? (
        <Group empty="No changes recorded">
          {s.activity.filter((a) => s.role !== 'employee' || a.userId === 'u_rahul').slice(0, 50).map((a) => <ListRow key={a.id} title={a.action} sub={`${a.target}${a.before ? ` · ${a.before} → ${a.after}` : ''}\n${userById(s, a.userId)?.name} · ${date(a.at)} ${time(a.at)}`} />)}
        </Group>
      ) : null}
      {tab === 'sops' ? (
        <Group>{SOPS.map((p, i) => <ListRow key={p.title} left={<BookOpen size={18} color={t.accent} />} title={p.title} sub={p.sub} chevron onPress={() => openSop(i)} />)}</Group>
      ) : null}
    </Screen>
  );
}
