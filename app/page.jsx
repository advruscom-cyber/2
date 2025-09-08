
'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { QRCodeSVG } from 'qrcode.react';
import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, BarChart, Bar } from 'recharts';

dayjs.extend(relativeTime);

const pct = (n) => `${(n*100).toFixed(0)}%`;
function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    if (typeof window === 'undefined') return initialValue;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : initialValue;
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue];
}
function randomHex(len = 8) {
  const arr = new Uint8Array(len);
  if (typeof window !== 'undefined' && window.crypto) window.crypto.getRandomValues(arr);
  else for (let i=0;i<len;i++) arr[i]=Math.floor(Math.random()*256);
  return Array.from(arr).map(b=>b.toString(16).padStart(2,'0')).join('');
}

function useSeeder() {
  const [seeded, setSeeded] = useLocalStorage('__seeded__', false);
  const [, setCampaigns] = useLocalStorage('campaigns', []);
  const [, setStores] = useLocalStorage('stores', []);
  const [, setLedger] = useLocalStorage('ledger', []);
  useEffect(()=>{
    if (seeded) return;
    const now = dayjs();
    const demoStores = [
      { id: uuidv4(), name: 'Магазин №1 — Невский', address: 'СПб, Невский пр., 12', posVersion: 'POS 3.4.1', active: true },
      { id: uuidv4(), name: 'Магазин №2 — Василеостровский', address: 'СПб, 7-я линия ВО, 45', posVersion: 'POS 3.4.1', active: true },
    ];
    const demoCampaigns = [
      { id: uuidv4(), name: 'Скан на упаковке: +15', type: 'earn', active: true, start: now.subtract(7,'day').toISOString(), end: now.add(30,'day').toISOString(), budget: 2000, rule: { earnType: 'fixed', value: 15, maxPercent: 0.0, minReceipt: 0 }, caps: { perUserDay: 3, perStoreDay: 1000 }, skuFilter: '*', notes: 'Демо-кампания для статических QR' },
      { id: uuidv4(), name: 'Списания до 20% чека', type: 'burn', active: true, start: now.subtract(1,'day').toISOString(), end: now.add(60,'day').toISOString(), budget: 0, rule: { earnType: 'percent', value: 0, maxPercent: 0.2, minReceipt: 10 }, caps: { perUserDay: 999, perStoreDay: 99999 }, skuFilter: '*', notes: 'Демо-правило для одноразовых burn-токенов' },
    ];
    const demoLedger = Array.from({length: 24}).map((_,i)=>({
      id: uuidv4(),
      tsISO: now.subtract(24 - i, 'hour').toISOString(),
      userId: `u_${(i % 7)+1}`,
      kind: i % 3 === 0 ? 'burn' : 'earn',
      amount: i % 3 === 0 ? -Math.round(5 + Math.random()*20) : Math.round(5 + Math.random()*25),
      campaignId: demoCampaigns[i % demoCampaigns.length].id,
      storeId: demoStores[i % demoStores.length].id,
      note: 'demo'
    }));
    setStores(demoStores); setCampaigns(demoCampaigns); setLedger(demoLedger); setSeeded(true);
  }, [seeded]);
}

export default function Page() {
  useSeeder();
  const [tab, setTab] = useState('dashboard');
  const [campaigns, setCampaigns] = useLocalStorage('campaigns', []);
  const [stores, setStores] = useLocalStorage('stores', []);
  const [tokens, setTokens] = useLocalStorage('tokens', []);
  const [ledger, setLedger] = useLocalStorage('ledger', []);

  const todayStats = useMemo(()=>{
    const since = dayjs().startOf('day');
    const t = ledger.filter(l => dayjs(l.tsISO).isAfter(since));
    const earned = t.filter(x=>x.kind==='earn').reduce((s,x)=>s+x.amount,0);
    const burned = Math.abs(t.filter(x=>x.kind==='burn').reduce((s,x)=>s+x.amount,0));
    return { tx: t.length, earned, burned };
  }, [ledger]);

  const dailySeries = useMemo(()=>{
    const days = Array.from({length:14}).map((_,i)=>dayjs().subtract(13-i,'day').startOf('day'));
    return days.map(d=>{
      const t = ledger.filter(l=>dayjs(l.tsISO).isAfter(d) && dayjs(l.tsISO).isBefore(dayjs(d).add(1,'day')));
      return { day: d.format('DD MMM'), Earn: t.filter(x=>x.kind==='earn').reduce((s,x)=>s+x.amount,0), Burn: Math.abs(t.filter(x=>x.kind==='burn').reduce((s,x)=>s+x.amount,0)) };
    });
  }, [ledger]);

  function addCampaign(c){ setCampaigns(prev=>[c,...prev]); }
  function updateCampaign(id, patch){ setCampaigns(prev=>prev.map(c=>c.id===id?{...c,...patch}:c)); }
  function removeCampaign(id){ setCampaigns(prev=>prev.filter(c=>c.id!==id)); }

  function addStore(s){ setStores(prev=>[s,...prev]); }
  function updateStore(id, patch){ setStores(prev=>prev.map(c=>c.id===id?{...c,...patch}:c)); }
  function removeStore(id){ setStores(prev=>prev.filter(c=>c.id!==id)); }

  function addLedger(tx){ setLedger(prev=>[tx,...prev]); }

  function issueBurnToken({ amount, partnerId, ttlMin=10 }){
    const id = uuidv4();
    const jti = randomHex(8);
    const expISO = dayjs().add(ttlMin,'minute').toISOString();
    const token = { id, jti, type:'burn', amount, partnerId, expISO, status:'active' };
    setTokens(prev=>[token, ...prev]);
    return token;
  }
  function redeemToken(jti, storeId){
    setTokens(prev=>prev.map(t=>t.jti===jti?{...t, status:'redeemed'}:t));
    const tok = tokens.find(t=>t.jti===jti);
    if (tok){
      addLedger({ id: uuidv4(), tsISO: new Date().toISOString(), userId: 'demoUser', kind:'burn', amount: -Math.abs(tok.amount), campaignId: campaigns.find(c=>c.type==='burn')?.id, storeId, note: `redeem ${jti}` });
    }
  }
  function expireTokensSweep(){
    const now = dayjs();
    setTokens(prev=>prev.map(t => (t.status==='active' && dayjs(t.expISO).isBefore(now)) ? {...t, status:'expired'} : t));
  }
  useEffect(()=>{
    expireTokensSweep();
    const i = setInterval(expireTokensSweep, 60_000);
    return ()=>clearInterval(i);
  }, []);

  function exportJSON(){
    const data = { campaigns, stores, tokens, ledger };
    const blob = new Blob([JSON.stringify(data,null,2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `loyalty-admin-backup-${dayjs().format('YYYYMMDD-HHmm')}.json`; a.click(); URL.revokeObjectURL(url);
  }
  function importJSON(ev){
    const file = ev.target.files?.[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = ()=>{
      try{ const data = JSON.parse(reader.result); setCampaigns(data.campaigns||[]); setStores(data.stores||[]); setTokens(data.tokens||[]); setLedger(data.ledger||[]); }catch(e){ alert('Не удалось импортировать JSON: '+e.message); }
    }; reader.readAsText(file);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 py-6">
        <header className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-black text-white font-bold">LB</div>
            <div>
              <div className="text-sm text-gray-500">Админ-панель</div>
              <div className="font-semibold">Loyalty Booster</div>
            </div>
          </div>
          <nav className="flex gap-2">
            {['dashboard','campaigns','qr','ledger','stores','fraud','settings'].map(t=>(
              <button key={t} onClick={()=>setTab(t)} className={`btn ${tab===t?'btn-primary':''}`}>{t}</button>
            ))}
          </nav>
        </header>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard title="Операций сегодня" value={todayStats.tx} note="все транзакции" />
          <StatCard title="Начислено сегодня" value={`${todayStats.earned} баллов`} note="earn" />
          <StatCard title="Списано сегодня" value={`${todayStats.burned} баллов`} note="burn" />
          <StatCard title="Активные кампании" value={campaigns.filter(c=>c.active).length} note={`активных токенов: ${tokens.filter(t=>t.status==='active').length}`} />
        </div>

        <div className="mt-4">
          {tab==='dashboard' && <Dashboard series={dailySeries} ledger={ledger} stores={stores} />}
          {tab==='campaigns' && <Campaigns campaigns={campaigns} onAdd={addCampaign} onUpdate={updateCampaign} onRemove={removeCampaign} ledger={ledger} />}
          {tab==='qr' && <QR tokens={tokens} onIssue={issueBurnToken} onRedeem={redeemToken} stores={stores} />}
          {tab==='ledger' && <Ledger ledger={ledger} campaigns={campaigns} stores={stores} />}
          {tab==='stores' && <Stores stores={stores} onAdd={addStore} onUpdate={updateStore} onRemove={removeStore} />}
          {tab==='fraud' && <Fraud ledger={ledger} tokens={tokens} />}
          {tab==='settings' && <Settings exportJSON={exportJSON} importJSON={importJSON} />}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({title, desc}){
  return (
    <div className="mb-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {desc && <p className="text-sm text-gray-500">{desc}</p>}
    </div>
  );
}
function Card({children}){ return <div className="card">{children}</div>; }
function CardHeader({children}){ return <div className="card-header">{children}</div>; }
function CardTitle({children}){ return <div className="card-title">{children}</div>; }
function CardContent({children}){ return <div className="card-content">{children}</div>; }
function StatCard({ title, value, note }){
  return <Card><CardHeader><CardTitle className="text-sm text-gray-500">{title}</CardTitle></CardHeader><CardContent><div className="text-2xl font-semibold">{value}</div><div className="text-xs text-gray-500">{note}</div></CardContent></Card>;
}

function Dashboard({series, ledger, stores}){
  const byStore = useMemo(()=>stores.map(s=>({
    store: s.name,
    Earn: ledger.filter(l=>l.storeId===s.id && l.kind==='earn').reduce((a,b)=>a+b.amount,0),
    Burn: Math.abs(ledger.filter(l=>l.storeId===s.id && l.kind==='burn').reduce((a,b)=>a+b.amount,0)),
  })), [stores, ledger]);
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader><CardTitle>Earn vs Burn (14 дней)</CardTitle></CardHeader>
        <CardContent><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={series} margin={{left:10,right:10,top:10,bottom:0}}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" /><YAxis /><Tooltip /><Legend /><Line type="monotone" dataKey="Earn" strokeWidth={2} /><Line type="monotone" dataKey="Burn" strokeWidth={2} /></LineChart></ResponsiveContainer></div></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Активность по магазинам</CardTitle></CardHeader>
        <CardContent><div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={byStore}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="store" /><YAxis /><Tooltip /><Legend /><Bar dataKey="Earn" /><Bar dataKey="Burn" /></BarChart></ResponsiveContainer></div></CardContent>
      </Card>
    </div>
  );
}

function Campaigns({ campaigns, onAdd, onUpdate, onRemove, ledger }){
  const [q, setQ] = useState('');
  const filtered = campaigns.filter(c=>c.name.toLowerCase().includes(q.toLowerCase()));
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name:'', type:'earn', active:true, start: dayjs().toISOString(), end: dayjs().add(30,'day').toISOString(), budget:0, rule:{earnType:'fixed', value:10, maxPercent:0.2, minReceipt:0}, caps:{perUserDay:3, perStoreDay:1000}, skuFilter:'*', notes:'' });

  function submit(){
    onAdd({ ...form, id: uuidv4() });
    setOpen(false);
    setForm({ name:'', type:'earn', active:true, start: dayjs().toISOString(), end: dayjs().add(30,'day').toISOString(), budget:0, rule:{earnType:'fixed', value:10, maxPercent:0.2, minReceipt:0}, caps:{perUserDay:3, perStoreDay:1000}, skuFilter:'*', notes:'' });
  }

  return (
    <div className="space-y-3">
      <SectionTitle title="Кампании" desc="Создание правил earn/burn, бюджеты и лимиты" />
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <input className="input w-72" placeholder="Поиск кампаний" value={q} onChange={e=>setQ(e.target.value)} />
        <button className="btn btn-primary" onClick={()=>setOpen(true)}>Новая кампания</button>
      </div>

      {open && (
        <Card>
          <CardHeader><CardTitle>Создать кампанию</CardTitle></CardHeader>
          <CardContent>
            <div className="grid gap-2">
              <div><div className="text-sm text-gray-500 mb-1">Название</div><input className="input" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><div className="text-sm text-gray-500 mb-1">Тип</div>
                  <select className="select" value={form.type} onChange={e=>setForm({...form, type:e.target.value})}>
                    <option value="earn">Начисление (earn)</option>
                    <option value="burn">Списание (burn)</option>
                  </select>
                </div>
                <div><div className="text-sm text-gray-500 mb-1">Активна</div>
                  <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form, active:e.target.checked})} />Включено</label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><div className="text-sm text-gray-500 mb-1">Старт</div><input className="input" type="datetime-local" value={dayjs(form.start).format('YYYY-MM-DDTHH:mm')} onChange={e=>setForm({...form, start: dayjs(e.target.value).toISOString()})} /></div>
                <div><div className="text-sm text-gray-500 mb-1">Окончание</div><input className="input" type="datetime-local" value={dayjs(form.end).format('YYYY-MM-DDTHH:mm')} onChange={e=>setForm({...form, end: dayjs(e.target.value).toISOString()})} /></div>
              </div>
              <div><div className="text-sm text-gray-500 mb-1">Бюджет, €</div><input className="input" type="number" value={form.budget} onChange={e=>setForm({...form, budget:Number(e.target.value)})} /></div>
              {form.type==='earn' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div><div className="text-sm text-gray-500 mb-1">Тип начисления</div>
                    <select className="select" value={form.rule.earnType} onChange={e=>setForm({...form, rule:{...form.rule, earnType:e.target.value}})}>
                      <option value="fixed">Фикс (баллы)</option>
                      <option value="percent">Процент от суммы</option>
                    </select>
                  </div>
                  <div><div className="text-sm text-gray-500 mb-1">Значение</div><input className="input" type="number" value={form.rule.value} onChange={e=>setForm({...form, rule:{...form.rule, value:Number(e.target.value)}})} /></div>
                </div>
              ) : (
                <div><div className="text-sm text-gray-500 mb-1">Макс. % от чека</div><input className="input" type="number" value={form.rule.maxPercent} onChange={e=>setForm({...form, rule:{...form.rule, maxPercent:Number(e.target.value)}})} /></div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div><div className="text-sm text-gray-500 mb-1">Лимит/польз./день</div><input className="input" type="number" value={form.caps.perUserDay} onChange={e=>setForm({...form, caps:{...form.caps, perUserDay:Number(e.target.value)}})} /></div>
                <div><div className="text-sm text-gray-500 mb-1">Лимит/точку/день</div><input className="input" type="number" value={form.caps.perStoreDay} onChange={e=>setForm({...form, caps:{...form.caps, perStoreDay:Number(e.target.value)}})} /></div>
              </div>
              <div><div className="text-sm text-gray-500 mb-1">SKU фильтр</div><input className="input" value={form.skuFilter} onChange={e=>setForm({...form, skuFilter:e.target.value})} /></div>
              <div><div className="text-sm text-gray-500 mb-1">Заметки</div><textarea className="input" rows={3} value={form.notes} onChange={e=>setForm({...form, notes:e.target.value})} /></div>
              <div className="flex justify-end gap-2">
                <button className="btn" onClick={()=>setOpen(false)}>Отмена</button>
                <button className="btn btn-primary" onClick={submit}>Создать</button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {filtered.length === 0 ? (
        <Card><CardContent><div className="py-10 text-center text-sm text-gray-500">Кампаний нет. Создайте первую.</div></CardContent></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(c => <CampaignCard key={c.id} c={c} onUpdate={onUpdate} onRemove={onRemove} ledger={ledger} />)}
        </div>
      )}
    </div>
  );
}

function CampaignCard({c, onUpdate, onRemove, ledger}){
  const earn = ledger.filter(l=>l.campaignId===c.id && l.kind==='earn').reduce((s,x)=>s+x.amount,0);
  const burn = Math.abs(ledger.filter(l=>l.campaignId===c.id && l.kind==='burn').reduce((s,x)=>s+x.amount,0));
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <div className="font-medium">{c.name}</div>
            <div className="text-xs text-gray-500">{c.type==='earn'?'Начисление':'Списание'} · <span className="badge">{c.active?'Активна':'Пауза'}</span> · {dayjs(c.start).format('DD.MM')}—{dayjs(c.end).format('DD.MM')}</div>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn" onClick={()=>onUpdate(c.id,{active: !c.active})}>{c.active?'Выключить':'Включить'}</button>
            <button className="btn" onClick={()=>onRemove(c.id)}>Удалить</button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-sm">Правило: {c.type==='earn' ? (c.rule.earnType==='fixed' ? `+${c.rule.value} баллов` : `${pct(c.rule.value)} от суммы`) : `Макс. скидка ${pct(c.rule.maxPercent)}`}</div>
        {c.notes && <div className="text-xs text-gray-500 mt-1">{c.notes}</div>}
        <div className="grid grid-cols-2 gap-2 text-sm mt-2">
          <div className="rounded-lg bg-gray-100 p-2">Earn: <b>{earn}</b></div>
          <div className="rounded-lg bg-gray-100 p-2">Burn: <b>{burn}</b></div>
        </div>
      </CardContent>
    </Card>
  );
}

function QR({ tokens, onIssue, onRedeem, stores }){
  const [amount, setAmount] = useState(10);
  const [partnerId, setPartnerId] = useState('partner_demo');
  const [ttl, setTtl] = useState(10);
  const [issued, setIssued] = useState(null);
  const [redeemJti, setRedeemJti] = useState('');
  const [redeemStore, setRedeemStore] = useState(stores[0]?.id);

  useEffect(()=>{ if (!redeemStore && stores[0]) setRedeemStore(stores[0].id); }, [stores, redeemStore]);

  function issue(){ const t = onIssue({ amount: Number(amount), partnerId, ttlMin: Number(ttl) }); setIssued(t); }
  function redeem(){ if (!redeemJti) return; onRedeem(redeemJti, redeemStore); setRedeemJti(''); }

  const active = tokens.filter(t=>t.status==='active');

  return (
    <div className="space-y-3">
      <SectionTitle title="QR / Одноразовые токены (burn)" desc="Эмулятор выдачи токена для списания и его погашение" />
      <Card>
        <CardHeader><CardTitle>Выдать одноразовый токен</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div><div className="text-sm text-gray-500 mb-1">Сумма списания (баллы)</div><input className="input" type="number" value={amount} onChange={e=>setAmount(e.target.value)} /></div>
            <div><div className="text-sm text-gray-500 mb-1">Партнёр ID</div><input className="input" value={partnerId} onChange={e=>setPartnerId(e.target.value)} /></div>
            <div><div className="text-sm text-gray-500 mb-1">TTL (мин)</div><input className="input" type="number" value={ttl} onChange={e=>setTtl(e.target.value)} /></div>
          </div>
          <button className="btn btn-primary mt-3" onClick={issue}>Выдать токен</button>
          {issued && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Card><CardHeader><CardTitle>QR токен</CardTitle></CardHeader><CardContent><div className="flex flex-col items-center gap-2"><QRCodeSVG value={JSON.stringify({ t:'burn', jti: issued.jti, amount: issued.amount, partner: issued.partnerId, exp: issued.expISO })} size={220} /><div className="text-xs text-gray-500">jti: {issued.jti} · истекает {dayjs(issued.expISO).fromNow()}</div></div></CardContent></Card>
              <Card><CardHeader><CardTitle>Детали</CardTitle></CardHeader><CardContent className="text-sm space-y-1"><div>Сумма: <b>{issued.amount}</b> баллов</div><div>Партнёр: <b>{issued.partnerId}</b></div><div>Статус: <span className="badge">active</span></div><div>Истекает: {dayjs(issued.expISO).format('DD.MM.YYYY HH:mm')}</div></CardContent></Card>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Погасить токен</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input className="input" placeholder="введите jti токена" value={redeemJti} onChange={e=>setRedeemJti(e.target.value)} />
            <select className="select" value={redeemStore} onChange={e=>setRedeemStore(e.target.value)}>
              {stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button className="btn btn-primary" onClick={redeem}>Погасить</button>
          </div>
          <div className="text-xs text-gray-500 mt-2">Активные токены: {active.length}. Истёкшие автоматически помечаются как expired.</div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Все токены</CardTitle></CardHeader>
        <CardContent>
          {tokens.length===0 ? <div className="py-8 text-center text-sm text-gray-500">Токенов нет</div> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-gray-500"><th className="p-2">jti</th><th className="p-2">amount</th><th className="p-2">partner</th><th className="p-2">exp</th><th className="p-2">status</th></tr></thead><tbody>{tokens.map(t=>(<tr key={t.id} className="border-b last:border-0"><td className="p-2 font-mono text-xs">{t.jti}</td><td className="p-2">{t.amount}</td><td className="p-2">{t.partnerId}</td><td className="p-2">{dayjs(t.expISO).format('DD.MM HH:mm')}</td><td className="p-2">{t.status}</td></tr>))}</tbody></table></div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Ledger({ ledger, campaigns, stores }){
  const [q, setQ] = useState('');
  const rows = ledger.filter(l => l.userId.includes(q) || ((campaigns.find(c=>c.id===l.campaignId)?.name)||'').toLowerCase().includes(q.toLowerCase())).slice(0,300);
  return (
    <div className="space-y-3">
      <SectionTitle title="Леджер" desc="Движение баллов: earn, burn, expire, adjust" />
      <input className="input w-80" placeholder="Фильтр по пользователю/кампании" value={q} onChange={e=>setQ(e.target.value)} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-gray-500"><th className="p-2">Время</th><th className="p-2">Пользователь</th><th className="p-2">Тип</th><th className="p-2">Сумма</th><th className="p-2">Кампания</th><th className="p-2">Точка</th><th className="p-2">Примечание</th></tr></thead>
          <tbody>{rows.map(l=>(<tr key={l.id} className="border-b last:border-0"><td className="p-2 whitespace-nowrap">{dayjs(l.tsISO).format('DD.MM HH:mm')}</td><td className="p-2">{l.userId}</td><td className="p-2">{l.kind}</td><td className="p-2">{l.amount}</td><td className="p-2">{campaigns.find(c=>c.id===l.campaignId)?.name||'—'}</td><td className="p-2">{stores.find(s=>s.id===l.storeId)?.name||'—'}</td><td className="p-2">{l.note||''}</td></tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}

function Stores({ stores, onAdd, onUpdate, onRemove }){
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name:'', address:'', posVersion:'POS 3.4.1', active:true });
  function submit(){ onAdd({ ...form, id: uuidv4() }); setOpen(false); setForm({ name:'', address:'', posVersion:'POS 3.4.1', active:true }); }
  return (
    <div className="space-y-3">
      <SectionTitle title="Точки продаж" desc="Магазины, кассы и статусы POS" />
      <button className="btn btn-primary" onClick={()=>setOpen(true)}>Добавить точку</button>
      {open && (
        <Card><CardHeader><CardTitle>Новая точка</CardTitle></CardHeader><CardContent>
          <div className="grid gap-2">
            <div><div className="text-sm text-gray-500 mb-1">Название</div><input className="input" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} /></div>
            <div><div className="text-sm text-gray-500 mb-1">Адрес</div><input className="input" value={form.address} onChange={e=>setForm({...form, address:e.target.value})} /></div>
            <div><div className="text-sm text-gray-500 mb-1">Версия POS</div><input className="input" value={form.posVersion} onChange={e=>setForm({...form, posVersion:e.target.value})} /></div>
            <div><label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form, active:e.target.checked})} />Активна</label></div>
            <div className="flex justify-end gap-2"><button className="btn" onClick={()=>setOpen(false)}>Отмена</button><button className="btn btn-primary" onClick={submit}>Сохранить</button></div>
          </div>
        </CardContent></Card>
      )}
      {stores.length===0 ? <Card><CardContent><div className="py-10 text-center text-sm text-gray-500">Нет точек продаж</div></CardContent></Card> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {stores.map(s=>(<Card key={s.id}><CardHeader><div className="flex items-start justify-between"><div className="font-medium">{s.name}</div><div className="flex gap-2"><button className="btn" onClick={()=>onUpdate(s.id,{active: !s.active})}>{s.active?'Пауза':'Включить'}</button><button className="btn" onClick={()=>onRemove(s.id)}>Удалить</button></div></div></CardHeader><CardContent className="text-sm"><div className="text-gray-500">{s.address}</div><div>POS: {s.posVersion}</div><div>Статус: <span className="badge">{s.active?'активна':'пауза'}</span></div></CardContent></Card>))}
        </div>
      )}
    </div>
  );
}

function Fraud({ ledger, tokens }){
  const anomalies = useMemo(()=>{
    const lastHour = dayjs().subtract(1,'hour');
    const tx1h = ledger.filter(l=>dayjs(l.tsISO).isAfter(lastHour));
    const earns = tx1h.filter(l=>l.kind==='earn').map(l=>l.amount);
    const medianEarn = earns.length ? earns.sort((a,b)=>a-b)[Math.floor(earns.length/2)] : 10;
    const suspiciousBurns = tx1h.filter(l=>l.kind==='burn' && Math.abs(l.amount) > 2 * (medianEarn || 10));
    const expSoon = tokens.filter(t=>t.status==='active' && dayjs(t.expISO).diff(dayjs(),'minute') <= 5);
    return { suspiciousBurns, expSoon };
  }, [ledger, tokens]);
  return (
    <div className="space-y-3">
      <SectionTitle title="Антифрод (демо)" desc="Всплески списаний и токены, истекающие скоро" />
      <Card><CardHeader><CardTitle>Списания сверх медианы (за 1 час)</CardTitle></CardHeader><CardContent>{anomalies.suspiciousBurns.length===0 ? <div className="text-sm text-gray-500">Нет подозрительных событий.</div> : <ul className="list-disc pl-6 text-sm">{anomalies.suspiciousBurns.map(l=>(<li key={l.id}>Пользователь <b>{l.userId}</b> списал <b>{Math.abs(l.amount)}</b> · {dayjs(l.tsISO).fromNow()}</li>))}</ul>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Токены, истекающие ≤ 5 мин</CardTitle></CardHeader><CardContent>{anomalies.expSoon.length===0 ? <div className="text-sm text-gray-500">Нет.</div> : <ul className="list-disc pl-6 text-sm">{anomalies.expSoon.map(t=>(<li key={t.id}><span className="font-mono">{t.jti}</span> — {t.amount} баллов · истекает {dayjs(t.expISO).fromNow()}</li>))}</ul>}</CardContent></Card>
    </div>
  );
}

function Settings({ exportJSON, importJSON }){
  return (
    <div className="space-y-3">
      <SectionTitle title="Настройки" desc="Экспорт/импорт состояния (локально в браузере)" />
      <div className="flex gap-2 items-center">
        <button className="btn" onClick={exportJSON}>Экспорт JSON</button>
        <label className="btn">
          Импорт JSON
          <input type="file" accept="application/json" onChange={importJSON} className="hidden" />
        </label>
      </div>
      <div className="text-xs text-gray-500">Данные хранятся в localStorage браузера. Для продакшена подключите backend.</div>
    </div>
  );
}
