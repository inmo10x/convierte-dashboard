'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeHistorico, mergeTxnArrays, computePL, pd, dk, esMovimientoBancario, lineaDe, esPrepagoExp, clasificarPrepagoExp, TC_MENSUAL, PREVIRED_DEVENGO_DESDE, PREVIRED_MENSUAL, esPagoDeudaPrevired, txnMk } = require('../logica.js');

let passed = 0;
let failed = 0;
function check(label, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    failed++;
    console.error(`FALLO ${label}: ${error.message}`);
  }
}
function equalNumber(label, actual, expected) {
  assert.equal(actual, expected,
    `${label}: esperado ${expected}, obtenido ${actual}, diferencia ${actual - expected}`);
}

try {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'historico.json'), 'utf8'));
  const rate = () => 950;
  const normalized = normalizeHistorico(raw, rate);
  const txns = mergeTxnArrays([], normalized);
  const ahora = new Date('2026-09-01T12:00:00');
  // T9: desde mayo PREVIRED usa el costo mensual devengado; los pagos
  // desde junio reducen deuda. Cambian res y resAcel, nunca resExp.
  const references = {
    '2026-01': [-14558937, -14108408, -454507],
    '2026-02': [-90780, 343130, -437961],
    '2026-03': [8053463, 8518043, -464944],
    '2026-04': [-5180118, -4712272, -467846],
    '2026-05': [-3312356, -5958768, 2644876],
    '2026-06': [-3095569, -3641202, 544865],
    // T12: Stripe directo (productos/SaaS/fees), payouts como traspasos y
    // pagos variables HighLevel como costo. Impacto revisado antes de actualizar.
    // Corrección T12: consumo wallet reconocido como ingreso eXp: +$1.484.902,
    // +$760.241 y +$1.985.895 en ago/sep/oct. Acelerador no cambia.
    // Enero–julio conservan las referencias de T12 inicial.
    '2026-07': [2999101, -5044231, 5457092],
    '2026-08': [458270, -2779416, 3237686],
    // Sep −1.364 y oct +24.125: el importador ahora carga los pagos reembolsados
    // (cobro, comisión que Stripe no devuelve y reembolso en su propia fecha).
    '2026-09': [861807, -2382685, 3123943],
    '2026-10': [8473724, -3688698, 12162324],
  };
  for (const [mes, expected] of Object.entries(references)) {
    const pl = computePL({ txns, cobros: [], ventas: [], cuotas: [], rate, mes, ahora });
    ['res', 'resAcel', 'resExp'].forEach((field, i) => {
      check(`${mes} ${field}`, () => {
        equalNumber(`${mes} ${field}`, Math.round(pl[field]), expected[i]);
      });
    });
  }

  const plMes = (mes, movimientos = txns) => computePL({
    txns: movimientos, cobros: [], ventas: [], cuotas: [], rate, mes, ahora,
  });
  for (const mes of Object.keys(references)) {
    check(`${mes} costo del servicio neto no negativo`, () => {
      assert.ok(plMes(mes).costoServ >= 0, `${mes}: ${plMes(mes).costoServ}`);
    });
  }
  for (const [fecha, src, monto] of [
    ['2026-06-25', 'santander', -472225],
    ['2026-07-14', 'mp', -464420],
    ['2026-07-29', 'mp', -468080],
  ]) {
    check(`${fecha} recarga GHL es consumo`, () => {
      const matches = txns.filter(t=>dk(t.date)===fecha && t.src===src && t.montoOrig===monto);
      assert.equal(matches.length, 1);
      assert.equal(`${matches[0].cat}/${matches[0].sub}`, 'costo_servicio/ghl');
    });
  }
  check('plan MP de US$298 sigue como herramienta', () => {
    const t = txns.find(t=>dk(t.date)==='2026-07-08' && t.src==='mp' && t.montoOrig===-277875);
    assert.ok(t);
    assert.equal(`${t.cat}/${t.sub}`, 'overhead/herramienta');
  });
  check('excepción MP exige fecha, fuente y monto exactos', () => {
    const caso = {date:'2026-08-07',src:'mp',desc:'MP: Highlevel Inc.',monto:-453055};
    // Esta fecha no coincide con la excepción de agosto.
    const [otro] = normalizeHistorico([{...caso,date:'2026-09-07'}], () => 1000);
    assert.equal(otro.cat, 'costo_servicio');
    for (const cambio of [{date:'2026-08-08'}, {src:'santander'}, {monto:-453056}]) {
      const [t] = normalizeHistorico([{...caso,...cambio}], rate);
      assert.equal(`${t.cat}/${t.sub}`, 'costo_servicio/ghl');
    }
  });
  check('libro parcial: suscripción MP no se refactura como consumo a eXp', () => {
    const movimientos = normalizeHistorico([
      {date:'2026-07-08',desc:'MP: Highlevel Inc.',monto:-277875,src:'mp'},
    ], rate);
    const pl = plMes('2026-07', movimientos);
    equalNumber('ghlRef', pl.ghlRef, 0);
    equalNumber('costoServ', pl.costoServ, 0);
    equalNumber('resExp', pl.resExp, 0);
    equalNumber('resAcel', pl.resAcel, -277875-PREVIRED_MENSUAL['2026-07']);
  });
  check('suscripción Relay AC de US$297 usa monto original', () => {
    const t = txns.find(t=>dk(t.date)==='2026-08-05' && t.src==='relay' && t.montoOrig===-297);
    assert.ok(t);
    assert.equal(t.monto, -272545);
    assert.equal(`${t.cat}/${t.sub}`, 'overhead/herramienta');
  });
  check('excepción MP agosto y cargos similares de julio', () => {
    const t = txns.find(t=>dk(t.date)==='2026-08-07' && t.src==='mp' && t.montoOrig===-453055);
    assert.ok(t);
    assert.equal(`${t.cat}/${t.sub}`, 'overhead/herramienta');
    assert.equal(lineaDe(t, rate), 'exp');
    for (const monto of [-464420, -468080]) {
      const julio = txns.find(t=>dk(t.date).startsWith('2026-07') && t.src==='mp' && t.montoOrig===monto);
      assert.ok(julio);
      assert.equal(lineaDe(julio, rate), 'acelerador');
    }
    for (const cambio of [{date:pd('2026-08-08')}, {src:'santander'}, {montoOrig:-453056}]) {
      assert.equal(lineaDe({...t,...cambio}, rate), 'acelerador');
    }
  });
  check('From Sueldo Guillermo reduce nómina por $275.298', () => {
    const retornos = txns.filter(t=>t.historico && dk(t.date).startsWith('2026-08') && t.cat==='team' && t.monto>0);
    assert.equal(retornos.length, 1);
    const t = retornos[0];
    assert.equal(dk(t.date), '2026-08-04');
    assert.equal(t.desc, 'From Sueldo Guillermo — Transfer');
    equalNumber('retorno CLP', t.monto, Math.round(300 * 917.66));
    equalNumber('reducción nómina', plMes('2026-08').nomina,
      plMes('2026-08', txns.filter(x=>x!==t)).nomina - 275298);
    const otros = normalizeHistorico([
      {date:'2026-08-04',desc:'From Sueldo Karim',monto:100,src:'relay',usd:true},
      {date:'2026-08-04',desc:'Sueldo Guillermo',monto:200,src:'relay',usd:true},
      {date:'2026-08-04',desc:'Josna',monto:300,src:'relay',usd:true},
    ], rate);
    equalNumber('solo From Sueldo resta', plMes('2026-08', otros).nomina, -91766);
    equalNumber('otros positivos team excluidos', plMes('2026-08', otros).colabUSD, 0);
  });
  check('suscripción eXp septiembre es gasto propio y no prepago', () => {
    const movimientos = normalizeHistorico([
      {date:'2026-09-01',desc:'InmoCRM eXp — ACH',monto:1000,src:'relay',usd:true},
      {date:'2026-09-05',desc:'HighLevel — InmoCRM eXp',monto:-497,src:'relay',usd:true},
      {date:'2026-09-14',desc:'HighLevel — InmoCRM eXp',monto:-300,src:'relay',usd:true},
    ], rate);
    const t = movimientos[1];
    assert.equal(`${t.cat}/${t.sub}`, 'overhead/herramienta');
    assert.equal(esPrepagoExp(t, rate), false);
    assert.equal(lineaDe(t, rate), 'exp');
    const pl = plMes('2026-09', movimientos);
    equalNumber('gasto suscripción', pl.expGHL, Math.round(497 * 947.27)+Math.round(300 * 947.27));
    equalNumber('resultado eXp', pl.resExp, plMes('2026-09',[]).resExp-Math.round(497 * 947.27)-Math.round(300 * 947.27));
    assert.equal(movimientos[0].sub, 'transferencia_interna');
    const consumo = txns.find(t=>dk(t.date)==='2026-08-14' && t.src==='relay' && t.montoOrig===-300);
    assert.ok(consumo);
    assert.equal(`${consumo.cat}/${consumo.sub}`, 'costo_servicio/ghl');
  });
  check('rangos inclusivos en USD y CLP, HighLevel y AppLevel', () => {
    for (const usd of [true, false]) for (const marca of ['HighLevel', 'AppLevel'])
      for (const src of ['mp', 'santander', 'relay']) for (const subcuenta of [false, true]) {
      for (const importe of [289.99, 290, 315, 315.01, 489.99, 490, 525, 525.01]) {
        const suscripcion = (importe>=290 && importe<=315) || (importe>=490 && importe<=525 && src==='relay' && subcuenta);
        const [t] = normalizeHistorico([{date:'2026-08-05',desc:marca+(subcuenta?' — InmoCRM AC':''),
          monto:usd?-importe:-importe*917.66,usd,src}], rate);
        assert.equal(t.cat, suscripcion?'overhead':'costo_servicio', `${marca} ${importe} usd=${usd} src=${src} subcuenta=${subcuenta}`);
      }
    }
  });

  // T12 reemplaza los tests del antiguo pasivo ACH menos pagos por el
  // ledger Stripe y el rebilling GHL, con cortes y monedas independientes.
  check('importador Stripe: neto, status, corte UTC e idempotencia',()=>{
    require('node:child_process').execFileSync('python3',['-B','-c',`
import csv, importlib.util, json, pathlib, subprocess, sys, tempfile
spec=importlib.util.spec_from_file_location('stripe', 'scripts/importar_stripe.py')
mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
row={'id':'ch_test','Created date (UTC)':'2026-10-31 23:59:59','Amount':'100.00',
     'Amount Refunded':'25.15','Fee':'3.20','Status':'Paid','Currency':'usd',
     'Description':'Workshop, con comas\\nsegunda línea','Statement Descriptor':'ACELERADOR INMOB',
     'walletId (metadata)':'','entityId (metadata)':'','saasPlanId (metadata)':''}
assert [t['monto'] for t in mod.movimientos(row,'2026-10-31')]==[100.0,-3.2,-25.15]
assert mod.movimientos(dict(row,Status='Failed'),'2026-10-31')==[]
assert [t['monto'] for t in mod.movimientos(dict(row,Status='Refunded',**{'Refunded date (UTC)':'2026-10-31 23:59:59'}),'2026-10-31')]==[100.0,-3.2,-25.15]
assert mod.movimientos(dict(row,**{'Created date (UTC)':'2026-11-01 00:00:00'}),'2026-10-31')==[]
with tempfile.TemporaryDirectory() as tmp:
    csvfile=pathlib.Path(tmp)/'stripe.csv'; ledger=pathlib.Path(tmp)/'historico.json'
    ledger.write_text('[]')
    with csvfile.open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=row); w.writeheader(); w.writerow(row)
    cmd=[sys.executable,'-B','scripts/importar_stripe.py',str(csvfile),'--hasta','2026-10-31','--historico',str(ledger)]
    subprocess.check_call(cmd,stdout=subprocess.DEVNULL)
    original=ledger.read_bytes()
    subprocess.check_call(cmd,stdout=subprocess.DEVNULL)
    assert ledger.read_bytes()==original
    assert json.loads(original)[0]['desc']==row['Description']
`],{cwd:path.join(__dirname,'..')});
  });
  check('Stripe cuenta 4: payout del 24-jul ("ACELERADOR INMOB — ACELERADOR") es traspaso, no ingreso', () => {
    const p=normalized.find(t=>t.src==='relay'&&t.desc==='ACELERADOR INMOB — ACELERADOR');
    assert.ok(p); assert.equal(p.monto>0,true); assert.equal(p.cat,'other'); assert.equal(p.sub,'transferencia_interna');
  });
  check('Stripe cuenta 4: contracargo del 16-sep (reembolso 25,88 + comisión 15) y 11 comisiones de cuenta de jul–oct', () => {
    const b=raw.filter(t=>t.src==='stripe'&&t.stripeBalanceId&&t.date<'2026-11-01');
    assert.equal(b.length,13);
    assert.equal(Math.round(b.reduce((s,t)=>s+t.monto*100,0))/100,-50.76);
    const c=b.filter(t=>t.date==='2026-09-16'); assert.equal(c.length,2);
    assert.equal(c.filter(t=>t.stripeTipo==='reembolso')[0].monto,-25.88);
    assert.equal(c.filter(t=>t.stripeTipo==='fee')[0].monto,-15);
    assert.equal(b.filter(t=>t.stripeConcepto==='cuenta').length,11);
  });
  check('Stripe: 150 cobros (Paid y Refunded) hasta octubre con su fee, sin noviembre', () => {
    const stripe=raw.filter(t=>t.src==='stripe'&&t.date<='2026-10-31');
    // 301 del export de pagos (150 cobros + 150 fees + 1 reembolso, sin verificaciones de tarjeta)
    // + 13 de balance_history: 11 comisiones de cuenta sueltas y el contracargo del 16-sep (reembolso + fee).
    assert.equal(stripe.length,314);
    assert.equal(new Set(stripe.map(t=>t.stripeId)).size,161);
    assert.ok(stripe.every(t=>t.usd && t.date<='2026-10-31'));
    for(const t of stripe.filter(t=>t.stripeTipo==='cobro'))
      assert.equal(stripe.filter(f=>f.stripeId===t.stripeId&&f.stripeTipo==='fee'&&!f.stripeBalanceId).length,1);
  });
  for(const [label,filtro,cat,sub,linea,pais] of [
    ['CL real',t=>/Sub-Account - CL/.test(t.desc),'prepago_exp','prepago','exp','CL'],
    ['MX descripción manda sobre entityId de Karim',t=>/Sub-Account - MX/.test(t.desc),'prepago_exp','prepago','exp','MX'],
    ['BR descripción manda sobre entityId sin país',t=>/Sub-Account - BR/.test(t.desc),'prepago_exp','prepago','exp','BR'],
    ['CL manual',t=>/Manual Recharge/.test(t.desc)&&t.entityId==='XMQPGYDIk8qnssDMW1oX','prepago_exp','prepago','exp','CL'],
    ['wallet antes sin país ahora BR',t=>/Manual Recharge/.test(t.desc)&&t.entityId==='1hLHWISsV3Zo9qE608zq','prepago_exp','prepago','exp','BR'],
    ['aporte Karim',t=>/Manual Recharge/.test(t.desc)&&t.entityId==='Zr7BpeEMLEcTzko2DdeI','other','aporte_socio','exp',undefined],
    ['SaaS metadata',t=>!!t.saasPlanId,'ingreso','saas','exp',undefined],
    ['SaaS creación sin metadata',t=>t.desc==='Subscription creation'&&!t.saasPlanId,'ingreso','saas','exp',undefined],
    ['campaña',t=>t.desc==='Campaña de Captación en 90 min ($17)','ingreso','stripe_producto','acelerador',undefined],
    ['plantillas',t=>/Plantillas/.test(t.desc),'ingreso','stripe_producto','acelerador',undefined],
    ['workshop',t=>/Workshop/.test(t.desc),'ingreso','stripe_producto','acelerador',undefined],
    ['descriptor Acelerador',t=>t.desc==='ACELERADOR INMOB','ingreso','stripe_producto','acelerador',undefined],
  ]) check('Stripe clasificación '+label,()=>{
    const t=txns.find(t=>t.src==='stripe'&&t.stripeTipo==='cobro'&&filtro(t));
    assert.ok(t,label);
    assert.equal(t.cat,cat);assert.equal(t.sub,sub);assert.equal(lineaDe(t,rate),linea);assert.equal(t.pais,pais);
    const fee=txns.find(f=>f.stripeId===t.stripeId&&f.stripeTipo==='fee');
    assert.equal(fee.cat,'overhead');assert.equal(fee.sub,'bancario');assert.equal(lineaDe(fee,rate),linea);
  });
  check('aporte Karim principal no afecta resultados ni deuda países',()=>{
    const aporte=txns.find(t=>t.sub==='aporte_socio');
    assert.equal(aporte.montoOrig,500);
    const sin=plMes('2026-10',txns.filter(t=>t!==aporte)), con=plMes('2026-10');
    for(const k of ['res','resAcel','resExp','deudaPaisesUSD','porCobrarPaisesUSD']) equalNumber(k,con[k],sin[k]);
    equalNumber('saldo Stripe incluye aporte',Math.round((con.saldoStripeUSD-sin.saldoStripeUSD)*100),50000);
    // La comisión bancaria de US$14,80 sí es costo, como los demás fees.
  });
  check('deuda por país al 31-oct y control septiembre',()=>{
    const p=plMes('2026-10');
    for(const [pais,saldo] of Object.entries({CL:-60.67,EC:138.89,COL:-41.23,PR:-59.46,BR:44.42,MX:24.75,RD:-114.56,PE:-76.12}))
      equalNumber(pais,p.detallePaises[pais].saldoUSD,saldo);
    equalNumber('pasivos sin compensar',p.deudaPaisesUSD,208.06);
    equalNumber('activos sin compensar',p.porCobrarPaisesUSD,352.04);
    const sep=plMes('2026-09');
    for(const [pais,saldo] of Object.entries({EC:330.64,COL:467.42,PR:493.86}))
      equalNumber(pais,sep.detallePaises[pais].saldoUSD,saldo);
    // T13: todos los países parten de cero el 1-oct.
    equalNumber('MX saldo inicial',p.detallePaises.MX.saldoInicialUSD,0);
    equalNumber('MX aún sin wallet septiembre',sep.detallePaises.MX.saldoInicialUSD,0);
    equalNumber('MX recargas desde octubre',p.detallePaises.MX.recargasUSD,250);
    equalNumber('BR antes de wallet',sep.detallePaises.BR.consumoUSD,0);
  });
  // Efecto de cargar los pagos reembolsados (ver referencias de sep y oct).
  const AJUSTE_REEMBOLSOS={'2026-09':-1364,'2026-10':24125};
  // Comisiones de cuenta de Stripe (línea eXp) agregadas desde balance_history en jul–oct: bajan el resultado eXp.
  const FEES_CUENTA_STRIPE_CLP={'2026-08':5551,'2026-09':47,'2026-10':570};
  // Contracargo del 16-sep (US$ 25,88 + US$ 15 de comisión) sobre una venta de Acelerador.
  const CONTRACARGO_STRIPE_CLP={'2026-09':38724};
  check('consumo wallet es ingreso eXp del mes, separado de fees y caja',()=>{
    const controles=[
      ['2026-08',1618.14,1484902,1758335,-1021081,-2779416],
      ['2026-09',802.56,760241,2363749,141701,-2342597],
      ['2026-10',2021.72,1985895,10176999,6464274,-3712823],
    ];
    for(const [mes,usd,clp,expAntes,resAntes,acelAntes] of controles){
      const p=plMes(mes), soloReporte=plMes(mes,[]);
      equalNumber(mes+' USD',p.ingExpConsumoRevendidoUSD,usd);
      equalNumber(mes+' CLP',p.ingExpConsumoRevendido,clp);
      equalNumber(mes+' TC',clp,Math.round(usd*TC_MENSUAL[mes]));
      equalNumber(mes+' incremento eXp',p.resExp-expAntes,clp-FEES_CUENTA_STRIPE_CLP[mes]);
      equalNumber(mes+' incremento total',p.res-resAntes,clp+(AJUSTE_REEMBOLSOS[mes]||0)-FEES_CUENTA_STRIPE_CLP[mes]-(CONTRACARGO_STRIPE_CLP[mes]||0));
      equalNumber(mes+' Acelerador intacto',p.resAcel,acelAntes+(AJUSTE_REEMBOLSOS[mes]||0)-(CONTRACARGO_STRIPE_CLP[mes]||0));
      equalNumber(mes+' ingreso sin cartola ficticia',soloReporte.ingExp,clp);
      equalNumber(mes+' caja sin movimiento',soloReporte.ingOpUSD,0);
      equalNumber(mes+' desglose ingreso',p.ingExp,p.ingExpFee+p.ingExpRefacturacion+clp);
    }
    for(const mes of ['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07'])
      equalNumber(mes+' sin ingreso wallet',plMes(mes).ingExpConsumoRevendido,0);
    equalNumber('agregado CLP por TC mensual',plMes(null).ingExpConsumoRevendido,8485172);
  });
  check('wallet: deuda neta + ingreso reconocido = recargas + saldo inicial',()=>{
    let reconocido=0;
    for(const mes of ['2026-08','2026-09','2026-10']){
      const p=plMes(mes);
      if(mes==='2026-10') reconocido=0; // apertura cero; no revierte ingreso histórico
      reconocido+=Math.round(p.ingExpConsumoRevendidoUSD*100);
      let consumo=0, fondos=0;
      for(const [pais,d] of Object.entries(p.detallePaises)){
        // Cuando el saldo es negativo, deuda neta = deuda menos por cobrar.
        equalNumber(mes+' '+pais,
          Math.round(d.deudaUSD*100)-Math.round(d.porCobrarUSD*100)+Math.round(d.consumoUSD*100),
          Math.round(d.recargasUSD*100)+Math.round(d.saldoInicialUSD*100));
        consumo+=Math.round(d.consumoUSD*100);
        fondos+=Math.round(d.recargasUSD*100)+Math.round(d.saldoInicialUSD*100);
      }
      equalNumber(mes+' consumo acumulado reconocido',consumo,reconocido);
      equalNumber(mes+' identidad consolidada',
        Math.round(p.deudaPaisesUSD*100)-Math.round(p.porCobrarPaisesUSD*100)+reconocido,fondos);
    }
  });
  check('memo acumulado, TC de cierre y meses futuros excluidos',()=>{
    const p=plMes('2026-10');
    equalNumber('Stripe',p.saldoStripeUSD,0);
    equalNumber('HighLevel',p.saldoHistoricoGHLPorConciliarUSD,1378.90);
    for(const campo of ['deudaPaises','porCobrarPaises','saldoHistoricoGHLPorConciliar','saldoStripe']){
      equalNumber(campo,p[campo],Math.round(p[campo+'USD']*982.28));
      equalNumber('total último cierre '+campo,plMes(null)[campo],plMes('2026-11')[campo]);
    }
    const futuro=normalizeHistorico([{...raw.find(t=>t.src==='stripe'&&t.walletId),date:'2026-11-01',monto:999}],rate);
    assert.deepEqual(plMes('2026-10',[...txns,...futuro]),p);
    for(const campo of ['deudaPaisesUSD','porCobrarPaisesUSD','saldoHistoricoGHLPorConciliarUSD','saldoStripeUSD'])
      equalNumber('junio '+campo,plMes('2026-06')[campo],0);
  });
  check('payouts ACH son traspasos; STRIPE — ACH de otra cuenta sigue ingreso',()=>{
    for(const desc of ['InmoCRM eXp — ACH','ACELERADOR INMOB — ACH','InmoCRM eXp — ACH Pull']){
      const [t]=normalizeHistorico([{date:'2026-09-01',desc,monto:100,usd:true,src:'relay',cat:'prepago_exp'}],rate);
      assert.equal(t.cat,'other');assert.equal(t.sub,'transferencia_interna');
      assert.equal(clasificarPrepagoExp(t,rate).cat,'other');
    }
    const ts=txns.filter(t=>t.src==='relay'&&t.desc==='STRIPE — ACH');
    assert.ok(ts.length);assert.ok(ts.every(t=>t.cat==='ingreso'));
  });

  // El ledger mantiene 2729 entradas; los dos asientos generados no son histórico.
  check('total histórico', () => equalNumber('entradas originales', raw.length, 2729));
  check('total normalizado', () => {
    equalNumber('históricos normalizados', normalized.filter(t=>t.historico).length, 2729);
    equalNumber('incluidos reversos', normalized.length, 2731);
  });
  check('total combinado', () => equalNumber('incluidos reversos', txns.length, 2731));

  check('dos reversos reales en septiembre, con CLP y clasificación originales', () => {
    const reversos = normalized.filter(t=>t.reverso);
    assert.equal(reversos.length, 2);
    assert.deepEqual(reversos.map(t=>[dk(t.date), t.cat, t.sub, t.monto]).sort(), [
      ['2026-09-01', 'team', 'finiquito', 2598340],
      ['2026-09-01', 'team', 'nomina', 1040626],
    ]);
    for (const provision of normalized.filter(t=>t.provision)) {
      const reverso = reversos.find(t=>t.desc.includes(provision.desc));
      assert.ok(reverso, 'cada provisión debe generar su reverso');
      assert.equal(reverso.monto, -provision.monto);
      assert.equal(reverso.montoOrig, reverso.monto);
      assert.equal(reverso.usd, false);
      assert.equal(reverso.provision, false);
      assert.equal(reverso.historico, false);
    }
    equalNumber('conversión exacta Guillermo', -Math.round(-1134 * 917.66), 1040626);
    equalNumber('resultado septiembre sin cartolas', plMes('2026-09', normalized.filter(t=>t.reverso)).res, 3638966+plMes('2026-09',[]).res);
  });
  check('una provisión sola genera reverso, incluso al cambiar de año', () => {
    const rawCaso = [{date:'2026-12-31',desc:'Provisión sueldo prueba',monto:-12345,src:'mp',provision:true}];
    const copia = JSON.stringify(rawCaso);
    const movimientos = normalizeHistorico(rawCaso, rate);
    assert.equal(movimientos.length, 2);
    assert.equal(movimientos[1].reverso, true);
    assert.equal(dk(movimientos[1].date), '2027-01-01');
    assert.equal(movimientos[1].monto, 12345);
    assert.equal(movimientos[1].cat, movimientos[0].cat);
    assert.equal(movimientos[1].sub, movimientos[0].sub);
    assert.equal(JSON.stringify(rawCaso), copia, 'no muta el histórico');
    assert.equal(normalizeHistorico([{...rawCaso[0],provision:false}], rate).length, 1);
  });
  check('provisión y pago real: costo cero al pagar y X entre ambos meses', () => {
    const X = 123456;
    const movimientos = normalizeHistorico([
      {date:'2026-07-31',desc:'Provisión finiquito prueba',monto:-X,src:'mp',provision:true},
      {date:'2026-08-10',desc:'Pago finiquito prueba',monto:-X,src:'mp'},
    ], rate);
    equalNumber('costo julio', plMes('2026-07', movimientos).finiquito, X);
    equalNumber('costo agosto neto', plMes('2026-08', movimientos).finiquito, 0);
    equalNumber('costo conjunto', plMes(null, movimientos).finiquito, X);
    equalNumber('resultado conjunto', plMes(null, movimientos).res, -X-Object.values(PREVIRED_MENSUAL).reduce((s,v)=>s+v,0)+1484902);
    assert.equal(movimientos.filter(esMovimientoBancario).length, 1);
  });
  check('pago USD conserva diferencia de cambio tras el reverso', () => {
    const movimientos = normalizeHistorico([
      {date:'2026-08-31',desc:'Provisión sueldo prueba',monto:-1134,src:'relay',usd:true,provision:true},
      {date:'2026-09-03',desc:'Sueldo Guillermo',monto:-1134,src:'relay',usd:true},
    ], rate);
    equalNumber('diferencia de cambio', plMes('2026-09', movimientos).nomina,
      -Math.round(-1134 * 947.27) - 1040626);
  });
  check('reverso eXp reduce costo sin convertirse en ingreso', () => {
    const movimientos = normalizeHistorico([
      {date:'2026-08-31',desc:'Provisión Daniel Álvarez',monto:-100,src:'g66',provision:true},
      {date:'2026-09-03',desc:'Pago Daniel Álvarez',monto:-100,src:'g66'},
    ], rate);
    const septiembre = plMes('2026-09', movimientos);
    for (const campo of ['expDaniel', 'gastoExp', 'resExp', 'ingExp', 'ingOpUSD']) {
      equalNumber(campo, septiembre[campo], plMes('2026-09',[])[campo]);
    }
    equalNumber('costo total eXp', plMes(null, movimientos).expDaniel, 100);
  });
  check('asientos excluidos de cuentas y del último cierre bancario T3', () => {
    equalNumber('movimientos bancarios', normalized.filter(esMovimientoBancario).length, 2727);
    const sinAsientos = normalized.filter(esMovimientoBancario);
    equalNumber('saldo agregado T3', plMes(null).deudaPaises, plMes(null, sinAsientos).deudaPaises);
    equalNumber('saldo USD agregado T3', plMes(null).deudaPaisesUSD, plMes(null, sinAsientos).deudaPaisesUSD);
  });

  // Identidades de los dos pendientes actuales: detecta también sustituciones
  // que mantengan el conteo en dos y lista fecha, glosa y monto de cada nuevo.
  const knownUnclassified = [
    ['2026-07-09', 'Envío a cuenta bancaria Acelerador inmobiliario llc', -48, 'g66'],
    ['2026-08-30', 'MP: reserva pendiente de liberación', -9993, 'mp'],
  ];
  check('sin clasificar', () => {
    const pending = normalized.filter(t => t.cat === 'other' && t.sub === 'sin_clasificar');
    const added = pending.filter(t => !knownUnclassified.some(([date, desc, amount, src]) =>
      dk(t.date) === date && t.desc === desc && t.montoOrig === amount && t.src === src));
    const details = added.map(t => `${dk(t.date)} | ${t.desc} | monto ${t.monto} CLP`).join('\n');
    assert.ok(pending.length === 2 && added.length === 0,
      `sin clasificar: esperado 2, obtenido ${pending.length}, diferencia ${pending.length - 2}` +
      `\nNuevos:\n${details || '(ninguno)'}`);
  });

  // Cada caso real coincide con reglas de destinos distintos. La primera manda:
  // WHOP* precede BLUEHACK (advisory) y WHOP (ingreso/whop).
  // HIGHLEVEL AGENCY precede HIGHLEVEL (costo_servicio/ghl).
  // TELEFONICA DEL SUR precede TELEFONICA (overhead/oficina).
  const orderedCases = [
    ['2026-01-02', 'Compra WHOP*BLUEHACKERS', -2308750, 'santander', 'overhead', 'herramienta'],
    ['2026-01-05', 'Compra HIGHLEVEL AGENCY', -275571, 'santander', 'overhead', 'herramienta'],
    ['2026-07-24', 'MP: Telefonica Del Sur', -21879, 'mp', 'overhead', 'telecom'],
  ];
  for (const [date, desc, amount, src, cat, sub] of orderedCases) {
    check(`orden KW_MAP: ${date} ${desc}`, () => {
      const matches = normalized.filter(t => dk(t.date) === date && t.desc === desc &&
        t.montoOrig === amount && t.src === src);
      assert.equal(matches.length, 1, 'el movimiento de referencia debe existir exactamente una vez');
      assert.equal(`${matches[0].cat}/${matches[0].sub}`, `${cat}/${sub}`);
    });
  }

  check('Relay: toda fila bancaria tiene cuenta (solo la provisión de sueldo de agosto queda sin cuenta)', () => {
    const sin=raw.filter(t=>t.src==='relay'&&!t.cuenta);
    assert.equal(sin.length,1); assert.equal(sin[0].provision,true);
    const jul=raw.filter(t=>t.src==='relay'&&t.date<'2026-09-01'&&t.cuenta);
    assert.equal(jul.length,172);
    assert.deepEqual(['Business Checking','InmoCRM AC','InmoCRM eXp'].map(c=>jul.filter(t=>t.cuenta===c).length),[150,13,9]);
  });
  check('histórico anterior a septiembre intacto y libro ordenado', () => {
    const crypto = require('node:crypto');
    const anteriores = raw.filter(t=>t.src!=='stripe'&&t.date<'2026-09');
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(anteriores)).digest('hex'),
      'b4282341661492bfc09f835e707fe15412b5fca91691c3a830c323a64b0d230a');
    assert.ok(raw.every((t,i)=>!i || t.date>=raw[i-1].date));
  });
  const sepRaw = raw.filter(t=>t.src!=='stripe'&&t.date.startsWith('2026-09'));
  const sep = normalized.filter(t=>t.historico && dk(t.date).startsWith('2026-09'));
  const sumaOriginal = ts => ts.reduce((s,t)=>s+Math.round(t.montoOrig*100),0)/100;
  check('septiembre: 267 movimientos y cero sin clasificar', () => {
    assert.equal(sepRaw.length,267);
    assert.equal(sep.filter(t=>t.sub==='sin_clasificar').length,0);
  });
  for (const [src,usd,cuenta,n,neto] of [
    ['mp',false,null,42,-886213], ['santander',false,null,20,-46],
    ['scotiabank',false,null,10,300000], ['g66',true,null,16,-4.77],
    ['g66',false,null,3,-3114], ['relay',true,'Business Checking',118,672.70],
    ['relay',true,'InmoCRM AC',42,-10], ['relay',true,'InmoCRM eXp',10,-870],
    ['relay',true,'Overhead HH',6,21.74],
  ]) check(`septiembre conciliación ${src} ${cuenta||''} ${usd?'USD':'CLP'}`, () => {
    const ts=sep.filter(t=>t.src===src && t.usd===usd && (!cuenta||t.cuenta===cuenta));
    assert.equal(ts.length,n);
    equalNumber('neto moneda original',sumaOriginal(ts),neto);
  });
  // Cada caso exige cantidad y monto además de categoría: no pasa con una
  // selección vacía ni si desaparece una de las patas o pagos repetidos.
  function casoSep(label, filtro, n, monto, cat, sub, linea='acelerador') {
    check(`septiembre ${label}`, () => {
      const ts=sep.filter(filtro);
      assert.equal(ts.length,n);
      equalNumber('monto original',sumaOriginal(ts),monto);
      for (const t of ts) {
        assert.equal(t.cat,cat,t.desc);
        if(sub) assert.equal(t.sub,sub,t.desc);
        assert.equal(lineaDe(t,rate),linea,t.desc);
      }
    });
  }
  casoSep('Lisdey cuota 2',t=>/LISDEY/i.test(t.desc),1,-300,'ingreso','devolucion');
  casoSep('Daniel Relay',t=>t.src==='relay'&&/DANIEL/i.test(t.desc),1,-243,'team','socio_exp','exp');
  casoSep('Josna Mahalo',t=>/MAHALO/i.test(t.desc),1,-500,'team','colab_usd');
  casoSep('Household',t=>t.cuenta==='Overhead HH'&&t.monto<0,4,-128.26,'overhead','household');
  casoSep('Railway Tavern',t=>/TAVERN/i.test(t.desc),1,-5,'overhead','bienestar');
  casoSep('Grok y Cursor',t=>/GROK|CURSOR/i.test(t.desc),2,-50,'overhead','herramienta');
  casoSep('Relay Banking Fees',t=>/BANKING FEES/i.test(t.desc),1,-8,'overhead','bancario');
  casoSep('países G66 incluido EXPWORLD Ecuador',t=>t.src==='g66'&&/RECEPCIÓN/i.test(t.desc),5,3464.65,'ingreso','transferencia','exp');
  casoSep('Daniel G66',t=>t.src==='g66'&&/DANIEL/i.test(t.desc),3,-2582,'team','socio_exp','exp');
  casoSep('cinco comisiones recepción G66',t=>t.src==='g66'&&t.desc==='Cargo por servicio',5,-50,'overhead','bancario');
  casoSep('costo cambio',t=>/COSTO DE TIPO/i.test(t.desc),1,-14.24,'overhead','bancario');
  casoSep('intereses G66',t=>/INTERESES GANADOS/i.test(t.desc),1,0.58,'ingreso','no_operacional');
  casoSep('conversión USD',t=>t.src==='g66'&&/CONVERSIÓN/i.test(t.desc)&&t.usd,1,-823.76,'other','transferencia_interna');
  casoSep('conversión CLP',t=>t.src==='g66'&&/CONVERSIÓN/i.test(t.desc)&&!t.usd,1,791740,'other','transferencia_interna');
  casoSep('finiquito Ignacio',t=>/RIVERA ZAMORA/i.test(t.desc),2,-2598340,'team','finiquito');
  casoSep('sueldos MP socios',t=>t.src==='mp'&&t.monto<0&&/KARIM|GUILLERMO/i.test(t.desc),8,-3600000,'team','nomina');
  casoSep('sueldos Relay netos',t=>t.src==='relay'&&/SUELDO/i.test(t.desc),20,-2600,'team','nomina');
  casoSep('Nury y Alexandra',t=>t.src==='mp'&&/NURY|ALEXANDRA/i.test(t.desc),2,-1628651,'team','nomina');
  casoSep('Claudia',t=>/CLAUDIA/i.test(t.desc),1,-190108,'team','comision');
  casoSep('siete ingresos MP internos',t=>t.src==='mp'&&/INGRESO DE DINERO/i.test(t.desc),7,4205870,'other','transferencia_interna');
  casoSep('cuota cliente MP 30 septiembre',t=>t.src==='mp'&&dk(t.date)==='2026-09-30'&&t.montoOrig===450000,1,450000,'ingreso','mercadopago');
  casoSep('Paris y reembolso personal',t=>/REEMBOLSO PAGO PERSONAL/i.test(t.desc),2,6,'other','anulado');
  casoSep('venta muebles Álvaro',t=>/SOTO ZUNIGA/i.test(t.desc),1,120000,'ingreso','no_operacional');
  casoSep('cowork Wedo',t=>/WEDO/i.test(t.desc),1,-218942,'overhead','arriendo');
  casoSep('devolución Urban Green',t=>/URBAN GREEN/i.test(t.desc),1,-150000,'ingreso','devolucion');
  casoSep('reserva Urban Green cobrada',t=>t.src==='scotiabank'&&t.montoOrig===150000,1,150000,'ingreso','transferencia');
  casoSep('eXp Chile',t=>t.src==='santander'&&/EXP CHILE/i.test(t.desc),8,2818234,'ingreso','transferencia','exp');
  casoSep('payout Stripe recibido',t=>t.src==='relay'&&t.desc==='InmoCRM eXp — ACH'&&t.monto>0,15,2085.46,'other','transferencia_interna','exp');
  casoSep('ACH Pull países',t=>/ACH PULL/i.test(t.desc),1,-24.93,'other','transferencia_interna','exp');
  casoSep('consumo países',t=>t.cuenta==='InmoCRM eXp'&&/HIGHLEVEL/i.test(t.desc)&&t.montoOrig!==-497,6,-1330,'costo_servicio','ghl','exp');
  casoSep('suscripción eXp',t=>t.cuenta==='InmoCRM eXp'&&t.montoOrig===-497,1,-497,'overhead','herramienta','exp');
  casoSep('suscripción AC',t=>t.cuenta==='InmoCRM AC'&&t.montoOrig===-497,1,-497,'overhead','herramienta');
  casoSep('consumo AC',t=>t.cuenta==='InmoCRM AC'&&/HIGHLEVEL/i.test(t.desc)&&t.montoOrig!==-497,27,-519.54,'costo_servicio','ghl');
  check('septiembre traspasos Relay: ambas patas excluidas', () => {
    const ts=sep.filter(t=>t.src==='relay'&&/TRASPASO INTERNO/i.test(t.desc));
    assert.equal(ts.length,38);
    equalNumber('neto traspasos',sumaOriginal(ts),0);
    for(const t of ts) assert.equal(`${t.cat}/${t.sub}`,'other/transferencia_interna');
  });
  check('ZapSign fecha de compra septiembre', () => {
    const ts=sep.filter(t=>/ZAPSIGN/i.test(t.desc));
    assert.equal(ts.length,1);
    assert.equal(dk(ts[0].date),'2026-09-30');
    equalNumber('cargo USD',ts[0].montoOrig,-12.12);
  });
  check('septiembre finiquito neto y saldo países', () => {
    const pl=plMes('2026-09');
    equalNumber('finiquito neteado',pl.finiquito,0);
    equalNumber('deuda países USD',pl.deudaPaisesUSD,1860.67);
    equalNumber('nómina neta de retornos y reverso',pl.nomina,6650926);
  });
  check('todo costo Acelerador entra a gastoAcel', () => {
    const costos=txns.filter(t=>lineaDe(t,rate)==='acelerador' &&
      ['team','overhead','pauta','impuestos','costo_servicio'].includes(t.cat) &&
      (t.monto<0 || t.reverso || (t.monto>0&&t.cat==='team'&&/FROM SUELDO/i.test(t.desc))));
    assert.ok(costos.length>0);
    for(const t of costos) {
      // Un anticipo solo cuenta en su propio mes (el agregado cierra en el último mes bancario).
      if(t.anticipo){ assert.equal(Math.round(plMes(txnMk(t),[t]).nomina), Math.round(-t.monto), t.desc); continue; }
      const pl=plMes(null,[t]);
      // El consumo refacturado sí entró al costo, luego pasó a eXp.
      assert.ok(Math.abs(pl.gastoAcel+pl.ghlRef-Object.values(PREVIRED_MENSUAL).reduce((s,v)=>s+v,0)-(esPagoDeudaPrevired(t)?0:-t.monto))<1e-6,t.desc);
    }
  });
  check('overhead nuevo aparece en total y Otros sin enumerar subcategoría', () => {
    const [t]=normalizeHistorico([{date:'2026-09-30',desc:'prueba',monto:-123,src:'mp'}],rate);
    const pl=plMes('2026-09',[{...t,cat:'overhead',sub:'rubro_futuro'}]);
    equalNumber('total overhead',pl.totalOH,123);
    equalNumber('Otros',pl.otrosOH,123);
    equalNumber('gasto Acelerador',pl.gastoAcel,123+PREVIRED_MENSUAL['2026-09']);
    for(const mes of Object.keys(references)) {
      const p=plMes(mes);
      equalNumber(`${mes} filas overhead`,p.herr+p.arr+p.adv+p.banc+p.tel+p.otrosOH,p.totalOH);
    }
  });

  check('PREVIRED mensual exacto incluso sin pagos', () => {
    for(const [mes,importe] of Object.entries(PREVIRED_MENSUAL)) {
      equalNumber(mes,plMes(mes,[]).previred,importe);
      equalNumber(mes,plMes(mes).previred,importe);
    }
  });
  check('PREVIRED informado para todos los meses cerrados con TC', () => {
    for(const [mes,tc] of Object.entries(TC_MENSUAL)) {
      if(mes>=PREVIRED_DEVENGO_DESDE&&tc!=null)
        assert.ok(Number.isFinite(PREVIRED_MENSUAL[mes]),`Falta PREVIRED_MENSUAL para mes cerrado ${mes}`);
    }
  });
  check('noviembre PREVIRED provisorio visible sin falta liquidación', () => {
    const p=plMes('2026-11');
    assert.equal(p.previred,1504464);
    assert.equal(p.previredFaltante,false);
    assert.equal(p.previredProvisorio,true);
    assert.deepEqual(p.mesesPreviredFaltantes,[]);
    equalNumber('deuda noviembre',p.deudaPrevired,3799807);
    assert.equal(plMes('2026-10').previredProvisorio,false);
    assert.equal(plMes(null).previredFaltante,false);
    assert.equal(plMes(null).previredProvisorio,true);
    assert.deepEqual(plMes('2026-12').mesesPreviredFaltantes,['2026-12']);
  });
  check('pago octubre solo reduce deuda, nunca resultados', () => {
    for(const desc of ['PREVIRED','Isapre Consalud','AFP Habitat','FONASA']) {
      const pagos=normalizeHistorico([{date:'2026-10-08',desc,monto:-100000,src:'mp'}],rate);
      for(const mes of [...new Set([...Object.keys(references),'2026-10',null])]) {
        // Un movimiento neutro fija el mismo cierre bancario para el memo USD.
        const base=[...txns,...normalizeHistorico([{date:'2026-10-01',desc:'Relay: traspaso interno',monto:0,src:'relay'}],rate)];
        const antes=plMes(mes,base), despues=plMes(mes,[...base,...pagos]);
        for(const k of Object.keys(antes)) {
          if(typeof antes[k]==='number')
            equalNumber(`${mes} ${k}`,despues[k],antes[k]-(k==='deudaPrevired'&&(!mes||mes>='2026-10')?100000:0));
          else assert.deepEqual(despues[k],antes[k],`${mes} ${k}`);
        }
      }
    }
  });
  check('deuda PREVIRED cierres y límite bancario', () => {
    const deudas=[3003189,1993290,3399692,2914855,4417273];
    deudas.forEach((v,i)=>equalNumber('deuda',plMes(`2026-0${i+5}`).deudaPrevired,v));
    equalNumber('total último mes tabla',plMes(null).deudaPrevired,plMes('2026-11').deudaPrevired);
  });

  const octRaw=raw.filter(t=>t.src!=='stripe'&&t.date.startsWith('2026-10'));
  const oct=normalized.filter(t=>t.historico&&dk(t.date).startsWith('2026-10'));
  check('octubre: histórico anterior intacto, 301 nuevos y cero sin clasificar', () => {
    assert.equal(require('node:crypto').createHash('sha256')
      .update(JSON.stringify(raw.filter(t=>t.src!=='stripe'&&t.date<'2026-10'))).digest('hex'),
      '4e4387f44621f6f6c802c451ba29f8807a2b78c3941f61e4b98b7f9f260b816b');
    assert.equal(octRaw.length,302);   // 301 del cierre + el depósito de US$ 400 en Business Savings (30-oct) que faltaba
    assert.equal(oct.filter(t=>t.sub==='sin_clasificar').length,0);
    assert.ok(raw.every((t,i)=>!i||t.date>=raw[i-1].date));
  });
  for(const [src,usd,cuenta,n,neto] of [
    ['mp',false,null,34,517154],['santander',false,null,24,169683],
    ['scotiabank',false,null,25,956355],['g66',true,null,17,0.27],
    ['relay',true,'Business Checking',120,1119.68],['relay',true,'InmoCRM AC',58,120],
    ['relay',true,'InmoCRM eXp',17,-545.77],['relay',true,'Overhead HH',6,108.81],
  ]) check(`octubre conciliación ${src} ${cuenta||''}`,()=>{
    const ts=oct.filter(t=>t.src===src&&t.usd===usd&&(!cuenta||t.cuenta===cuenta));
    assert.equal(ts.length,n);
    equalNumber('neto',sumaOriginal(ts),neto);
  });
  function casoOct(label,filtro,n,monto,cat,sub,linea='acelerador') {
    check(`octubre ${label}`,()=>{
      const ts=oct.filter(filtro);
      assert.equal(ts.length,n);
      equalNumber('monto original',sumaOriginal(ts),monto);
      for(const t of ts) {
        assert.equal(`${t.cat}/${t.sub}`,`${cat}/${sub}`,t.desc);
        assert.equal(lineaDe(t,rate),linea,t.desc);
      }
    });
  }
  casoOct('Guillermo vía G66 CLP',t=>t.name==='Guillermo — sueldo vía Global66 CLP'&&!t.anticipo,4,-3100000,'team','nomina');
  casoOct('traspasos MP a Scotiabank',t=>t.src==='mp'&&/Agencia Convierte/.test(t.desc)&&['2026-10-08','2026-10-20'].includes(dk(t.date)),4,-1650000,'other','transferencia_interna');
  casoOct('refacturación Santander separada',t=>t.src==='santander'&&t.sub==='refacturacion_ghl',3,214721,'ingreso','refacturacion_ghl','exp');
  casoOct('fee Santander',t=>t.src==='santander'&&/EXP CHILE/i.test(t.desc)&&t.sub!=='refacturacion_ghl',8,5368752,'ingreso','transferencia','exp');
  casoOct('refacturación Perú',t=>t.src==='g66'&&t.sub==='refacturacion_ghl',1,55.17,'ingreso','refacturacion_ghl','exp');
  casoOct('devoluciones CLP',t=>!t.usd&&t.sub==='devolucion',3,-1950000,'ingreso','devolucion');
  casoOct('Lisdey cuota 3',t=>/LISDEY/i.test(t.desc),1,-300,'ingreso','devolucion');
  casoOct('Nury comisión',t=>t.src==='scotiabank'&&/NURY/i.test(t.desc),1,-174420,'team','comision');
  casoOct('Josna',t=>/MAHALO/i.test(t.desc),2,-950,'team','colab_usd');
  casoOct('crédito',t=>/Pago Cobranzas|Pago Cuota Crédito/.test(t.desc),2,-1377831,'impuestos','credito');
  casoOct('sobregiro',t=>/Sobregiro/.test(t.desc),1,-27,'overhead','bancario');
  casoOct('SII',t=>/SII/.test(t.desc),2,-461486,'impuestos','sii');
  casoOct('Skool ingresos',t=>/SKOOL — ACH/.test(t.desc),3,95.70,'ingreso','transferencia');
  casoOct('G66 a Relay',t=>t.src==='relay'&&/Agencia Conviert/.test(t.desc),1,2006,'other','transferencia_interna');
  casoOct('ahorro',t=>/Business Savings/.test(t.desc),1,-400,'other','transferencia_interna');
  casoOct('deuda PREVIRED e Isapre',t=>t.sub==='previred',9,-3626394,'team','previred');
  check('anticipos: cuatro pagos de octubre imputados a noviembre',()=>{
    const ts=oct.filter(t=>t.anticipo);
    assert.equal(ts.length,4);
    equalNumber('CLP',sumaOriginal(ts.filter(t=>!t.usd)),-2000000);
    equalNumber('USD',sumaOriginal(ts.filter(t=>t.usd)),-1000);
    for(const t of ts) {
      assert.equal(dk(t.date),'2026-10-30');
      assert.equal(txnMk(t),'2026-11');
      assert.equal(`${t.cat}/${t.sub}`,'team/nomina');
    }
    equalNumber('nómina octubre sin anticipos',plMes('2026-10').nomina,plMes('2026-10',txns.filter(t=>!t.anticipo)).nomina);
    equalNumber('nómina noviembre',ts.filter(t=>txnMk(t)==='2026-11').reduce((s,t)=>s-t.monto,0),2982280);
    assert.equal(txnMk({...ts[0],date:pd('2026-12-30')}),'2027-01');
  });
  check('octubre desglose del cierre',()=>{
    const p=plMes('2026-10');
    const esperado={ingOp:16398569,ingExp:13827639,ingExpFee:11572831,
      ingExpRefacturacion:268913,pauta:2363109,costoServ:545791,
      nomina:8693211,previred:1504464,colabUSD:3472360,comision:174420,
      totalTeam:13844455,totalOH:1494595,sii:461486,cred:1377831,
      expGHL:1598925,expBanc:66390,expDaniel:0,ingNoOp:98,
      deudaPaisesUSD:208.06,porCobrarPaisesUSD:352.04,deudaPrevired:2295343};
    for(const [k,v] of Object.entries(esperado)) equalNumber(k,p[k],v);
    const devoluciones=oct.filter(t=>t.sub==='devolucion').reduce((s,t)=>s+t.monto,0);
    equalNumber('devoluciones',devoluciones,-2244684);
    equalNumber('ventas brutas',p.ingOp-devoluciones,18643253);
    equalNumber('memo total último cierre',plMes(null).deudaPrevired,p.deudaPrevired+1504464);
  });

  check('fecha ISO local', () => {
    const date = pd('2026-01-01');
    assert.deepEqual([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()], [2026, 0, 1, 0]);
  });
  check('reimportar el histórico no duplica movimientos', () => {
    assert.deepEqual(mergeTxnArrays(txns, normalized), txns);
  });
  check('deduplicación conserva multiplicidad y no muta las entradas', () => {
    const t = normalized[0];
    const existing = Object.freeze([t]);
    const incoming = Object.freeze([t, t]);
    const combined = mergeTxnArrays(existing, incoming);
    assert.deepEqual(combined, [t, t]);
    assert.deepEqual(mergeTxnArrays(combined, incoming), combined);
  });
  // Hallazgos de la revisión adversarial de T9/T10 (resueltos por Opus).
  check('el agregado sin mes cuadra con la suma de los meses mostrados', () => {
    const ultimoBanco = txns.filter(esMovimientoBancario).reduce((u,t)=>{const k=dk(t.date).slice(0,7);return k>u?k:u;},'');
    const meses = [...new Set(txns.map(txnMk))].filter(k=>k<=ultimoBanco);
    const total = computePL({ txns, cobros: [], ventas: [], cuotas: [], rate, mes: null, ahora });
    const suma = meses.reduce((s,m)=>s+plMes(m).res,0);
    assert.equal(Math.round(total.res), Math.round(suma));
  });
  check('un anticipo exportado y vuelto a cargar sigue imputado al mes siguiente', () => {
    const ant = raw.filter(t=>t.anticipo);
    assert.equal(ant.length, 6);
    // Mismo mapeo que exportHistorico() en index.html: conserva la marca anticipo.
    const exportado = normalizeHistorico(raw, rate).filter(t=>t.anticipo).map(t=>({
      date: dk(t.date), desc: t.desc, monto: t.usd&&t.montoOrig!=null?t.montoOrig:t.monto,
      usd: !!t.usd, rut: t.rut||'', src: t.src, ...(t.anticipo?{anticipo:true}:{}) }));
    const recargado = normalizeHistorico(exportado, rate);
    assert.ok(recargado.every(t=>t.anticipo && txnMk(t)===(dk(t.date).startsWith('2026-10')?'2026-11':'2026-12')));
    assert.match(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'), /anticipo:true/);
  });
  // Revisión adversarial de T12 (resuelto por Opus): reembolsos en el importador de Stripe.
  check('importador Stripe: Paid → Refunded no deja cobros obsoletos y es idempotente', () => {
    const os = require('node:os'); const cp = require('node:child_process');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stripe-'));
    const hist = path.join(dir, 'h.json'); fs.writeFileSync(hist, '[]');
    const cols = ['id','Created date (UTC)','Amount','Amount Refunded','Currency','Fee','Refunded date (UTC)','Status','Description','Statement Descriptor','walletId (metadata)','entityId (metadata)','saasPlanId (metadata)'];
    const csvDe = fila => cols.join(',')+'\n'+cols.map(c=>fila[c]??'').join(',')+'\n';
    const base = {id:'ch_test','Created date (UTC)':'2026-10-06 10:00:00',Amount:'100.00',Currency:'usd',Fee:'3.00',Description:'Workshop'};
    const correr = (fila, hasta='2026-11-30') => { const f=path.join(dir,'x.csv'); fs.writeFileSync(f,csvDe(fila));
      const r=cp.spawnSync('python3',['-I',path.join(__dirname,'..','scripts','importar_stripe.py'),f,'--hasta',hasta,'--historico',hist]);
      assert.equal(r.status,0,String(r.stderr)); return JSON.parse(fs.readFileSync(hist,'utf8')); };
    const total = l => Math.round(l.reduce((s,t)=>s+t.monto,0)*100)/100;
    assert.equal(total(correr({...base,Status:'Paid','Amount Refunded':'0'})), 97);
    const reemb = {...base,Status:'Refunded','Amount Refunded':'100.00','Refunded date (UTC)':'2026-11-06 09:00:00'};
    let l = correr(reemb);
    assert.equal(total(l), -3);                       // se pierde la comisión, no el cobro
    assert.equal(l.find(t=>t.stripeTipo==='reembolso').date, '2026-11-06');
    assert.deepEqual(correr(reemb), l);               // idempotente
    assert.equal(total(correr(reemb,'2026-10-31')), 97); // reembolso posterior al corte queda fuera
  });

  // T13: noviembre. Controles independientes de los montos fuente y del P&L.
  const novRaw=raw.filter(t=>t.date.startsWith('2026-11'));
  const nov=txns.filter(t=>dk(t.date).startsWith('2026-11'));
  const sumOrig=ts=>Math.round(ts.reduce((a,t)=>a+(t.montoOrig??t.monto),0)*100)/100;
  for(const [src,n,neto] of [['relay',150,4618.40],['scotiabank',19,938749],['santander',16,-169683],['mp',6,-358659]])
    check('noviembre cartola '+src,()=>{
      const ts=nov.filter(t=>t.src===src); assert.equal(ts.length,n); equalNumber('neto',sumOrig(ts),neto);
    });
  for(const [cuenta,n,apertura,cierre] of [
    ['Business Checking',95,1793.15,6438.27],['InmoCRM AC',47,130,0],
    ['InmoCRM eXp',0,200.23,200.23],['Overhead HH',7,130.55,233.80],['Business Savings',1,400,400.03]])
    check('noviembre Relay '+cuenta,()=>{
      const ts=nov.filter(t=>t.src==='relay'&&t.cuenta===cuenta); assert.equal(ts.length,n);
      equalNumber('cierre',Math.round((apertura+sumOrig(ts))*100)/100,cierre);
    });
  check('noviembre traspasos internos sin P&L',()=>{
    const relay=nov.filter(t=>/Relay: traspaso interno/.test(t.desc));
    assert.equal(sumOrig(relay),0);
    const bancos=nov.filter(t=>t.sub==='transferencia_interna'&&t.src!=='relay');
    assert.equal(sumOrig(bancos),0); assert.equal(bancos.length,6);
    for(const t of [...relay,...bancos]) assert.equal(t.cat,'other');
  });
  check('noviembre sueldos, comisiones y anticipos correctos',()=>{
    for(const socio of ['Karim','Guillermo']){
      const sueldo=txns.filter(t=>t.src==='relay'&&t.desc.includes('Sueldo '+socio)&&txnMk(t)==='2026-11');
      assert.equal(sumOrig(sueldo),-1000);
      const anticipo=nov.filter(t=>t.desc.includes('Sueldo '+socio)&&t.anticipo);
      assert.equal(anticipo.length,1);assert.equal(anticipo[0].montoOrig,-500);assert.equal(txnMk(anticipo[0]),'2026-12');
    }
    assert.equal(sumOrig(nov.filter(t=>/Nury/.test(t.desc)&&t.sub==='nomina')),-819009);
    assert.equal(sumOrig(nov.filter(t=>/Nury/.test(t.desc)&&t.sub==='comision')),-380034);
    assert.equal(sumOrig(nov.filter(t=>/Alexandra/.test(t.desc))),-809642);
    assert.equal(sumOrig(nov.filter(t=>t.name==='Guillermo — sueldo vía Global66 CLP')),-500000);
    assert.equal(sumOrig(nov.filter(t=>t.src==='scotiabank'&&/Karim/.test(t.desc))),-500000);
  });
  check('noviembre excepciones comerciales y ausencias confirmadas',()=>{
    assert.equal(sumOrig(nov.filter(t=>/DANITZA/.test(t.desc))),1000100);
    const higgs=nov.find(t=>/Higgsfield/.test(t.desc));
    assert.equal(higgs.montoOrig,-480);assert.equal(higgs.sub,'herramienta');
    assert.equal(sumOrig(nov.filter(t=>/Lisdey/.test(t.desc))),-300);
    assert.equal(nov.filter(t=>/Josna|Mahalo|Kassel/i.test(t.desc)).length,0);
    assert.equal(nov.filter(t=>['previred','sii','credito'].includes(t.sub)).length,0);
    assert.equal(nov.filter(t=>t.src==='g66').length,0);
    assert.equal(nov.filter(t=>t.sub==='sin_clasificar').length,0);
  });
  check('noviembre HighLevel AC y eXp separados, ningún pago inventado',()=>{
    const ac=nov.filter(t=>t.cuenta==='InmoCRM AC'&&/HighLevel/.test(t.desc));
    assert.equal(ac.length,28); assert.equal(sumOrig(ac),-1006.87);
    for(const t of ac) assert.equal(lineaDe(t,rate),'acelerador');
    const p=plMes('2026-11'); assert.equal(p.expGHL,4086892);
    equalNumber('Diferencia histórica sin noviembre',p.saldoHistoricoGHLPorConciliarUSD,1378.90);
    equalNumber('Diferencia histórica estable',p.saldoHistoricoGHLPorConciliarUSD,plMes('2026-10').saldoHistoricoGHLPorConciliarUSD);
    assert.equal(p.porPagarExpDanielUSD,4090);
    assert.equal(p.porPagarExpDanielPorDefinirUSD,179.70);
    assert.equal(p.porPagarExpDanielTotalUSD,4269.70);
    assert.equal(p.expGHLDevengadoUSD,4090);
    assert.equal(p.expGHLDevengado,Math.round(4090*999.24));
    assert.equal(plMes(null).expGHLDevengado,p.expGHLDevengado);
    for(const mes of Object.keys(references)) {
      assert.equal(plMes(mes).expGHLDevengado,0);
      assert.equal(plMes(mes).porPagarExpDanielTotalUSD,0);
    }
    const antes=JSON.stringify(txns);plMes('2026-11');
    assert.equal(JSON.stringify(txns),antes);
    assert.equal(nov.filter(t=>t.cuenta==='InmoCRM eXp'&&/HighLevel/i.test(t.desc)).length,0);
    // Cambiar planes no cambia P&L: sólo el pasivo por definir.
    const datos=require('../logica.js').CIERRE_NOVIEMBRE.highLevelTerceros;
    const planes=datos.planesPorDefinirUSD;
    try {
      datos.planesPorDefinirUSD=0;
      assert.equal(plMes('2026-11').res,p.res);
      assert.equal(plMes('2026-11').porPagarExpDanielTotalUSD,4090);
    } finally { datos.planesPorDefinirUSD=planes; }
  });
  check('noviembre Stripe bruto, comisiones, reembolso y sin doble payout',()=>{
    const ts=nov.filter(t=>t.src==='stripe'); assert.equal(ts.length,84);
    assert.equal(sumOrig(ts.filter(t=>t.stripeTipo==='cobro')),4317);
    assert.equal(sumOrig(ts.filter(t=>t.stripeTipo==='fee')),-139.83);
    assert.equal(sumOrig(ts.filter(t=>t.stripeTipo==='reembolso')),-26);
    assert.equal(sumOrig(ts.filter(t=>t.cat==='prepago_exp')),4100);
    assert.equal(sumOrig(ts.filter(t=>t.sub==='stripe_producto')),137);
    assert.equal(sumOrig(ts.filter(t=>t.sub==='saas')),80);
    const payouts=nov.filter(t=>t.desc==='InmoCRM eXp — ACH');
    assert.equal(payouts.length,13);assert.equal(sumOrig(payouts),4132.54);
    for(const t of payouts) assert.equal(t.cat,'other');
    const otras=nov.filter(t=>t.desc==='STRIPE — ACH');assert.equal(otras.length,20);assert.equal(sumOrig(otras),9232.51);
    for(const t of otras) assert.equal(t.cat,'ingreso');
    const p=plMes('2026-11');assert.equal(p.saldoStripeUSD,18.63);assert.equal(p.saldoStripeCalculadoUSD,18.63);
    assert.equal(p.diferenciaStripePorConciliarUSD,0);
  });
  check('noviembre metadata Stripe sin contactos ni tarjetas',()=>{
    const permitidos=['date','desc','src','usd','cuenta','stripeId','stripeBalanceId','stripeTipo','stripeConcepto','walletId','entityId','saasPlanId','monto'];
    for(const t of novRaw.filter(t=>t.src==='stripe')){
      assert.ok(Object.keys(t).every(k=>permitidos.includes(k)));
      assert.ok(!/@|https?:|Daniel|Qualitá/.test(t.desc));
    }
  });
  for(const [pais,consumo,recargas,saldo] of [
    ['MX',324.93,250,-74.93],['RD',114.56,0,-114.56],['PE',76.42,0,-76.42],
    ['BR',3126.64,3049,-77.64],['COL',102,0,-102],['PR',59.46,0,-59.46],
    ['CL',2337.06,2428.74,91.68],['EC',138.02,250,111.98]])
    check('noviembre cuadre país '+pais,()=>{
      const d=plMes('2026-11').detallePaises[pais];
      assert.equal(d.saldoInicialUSD,0);assert.equal(d.consumoUSD,consumo);
      assert.equal(d.recargasUSD,recargas);assert.equal(d.saldoUSD,saldo);
    });
  check('noviembre créditos septiembre separados y corte CSV documentado',()=>{
    const p=plMes('2026-11'), {CIERRE_NOVIEMBRE:c}=require('../logica.js');
    assert.equal(p.creditosSeptiembrePorConfirmarUSD,1291.92);
    assert.equal(p.deudaPaisesUSD,203.66);assert.equal(p.porCobrarPaisesUSD,505.01);
    assert.equal(c.consumoGHL.corte,'2026-11-27');assert.equal(c.consumoGHL.diferenciaUSD,0.87);
    assert.equal(c.mercadoPago.saldo,52369);assert.equal(c.mercadoPago.provisorio,true);
    assert.equal(p.ingExpConsumoRevendidoUSD,4257.37);
  });
  check('noviembre computePL exacto y resultado por línea',()=>{
    const p=plMes('2026-11');
    // T14: sólo costo eXp +round(4090*999.24); planes excluidos. Referencias ene–oct intactas.
    const esperado={ingOp:13513004,ingNoOp:30,ingExp:4334072,ingTot:17847106,
      gastoAcel:16014587,gastoExp:4218498,resAcel:-2501583,resExp:115574,res:-2385979,
      nomina:7110171,comision:380034,previred:1504464,deudaPrevired:3799807};
    for(const [k,v] of Object.entries(esperado)) equalNumber(k,p[k],v);
    assert.equal(p.ingTot-p.gastoAcel-p.gastoExp,p.res);
    assert.equal(require('../logica.js').ultimoMesConDatos(txns),'2026-11');
  });
  check('UI P&L: noviembre renderiza montos y avisos provisorios',()=>{
    const vm=require('node:vm'), logic=require('../logica.js');
    const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
    for(const script of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
    const render=html.slice(html.indexOf('function renderPL(){'),html.indexOf('function renderVentas(){'));
    // Aislar únicamente renderPL (termina antes del siguiente encabezado).
    const fn=render.slice(0,render.indexOf('\n}\n')+3);
    const element={innerHTML:''};
    const context={activeMonth:'2026-11',allMonths:()=>['2026-10','2026-11'],plData:plMes,
      ml:k=>k,fmt:n=>String(n),pct:n=>String(n),tcFor:logic.tcFor,
      WALLETS_EXP:logic.WALLETS_EXP,CIERRE_NOVIEMBRE:logic.CIERRE_NOVIEMBRE,
      document:{getElementById:()=>element}};
    vm.runInNewContext(fn+';renderPL();',context);
    assert.match(element.innerHTML,/provisorio \(base octubre\)/);
    assert.match(element.innerHTML,/52369|52\.369/);
    assert.match(element.innerHTML,/3799807/);
    assert.match(element.innerHTML,/Por pagar a eXp\/Daniel/);
    assert.match(element.innerHTML,/4\.269,70/);
    assert.match(element.innerHTML,/planes por definir/);
    assert.match(element.innerHTML,/Elizabeth/);
    assert.ok(!element.innerHTML.includes('por confirmar medio de pago'));
    assert.ok(!element.innerHTML.includes('Posible crédito'));
    assert.match(element.innerHTML,/Créditos al 30-sep por confirmar/);
    assert.ok(!element.innerHTML.includes('falta liquidación'));
    assert.ok(!element.innerHTML.includes('NaN'));
    context.activeMonth=null;vm.runInNewContext(fn+';renderPL();',context);
    assert.ok(!element.innerHTML.includes('NaN'));
  });
  check('balance_history: formatos, corte, privacidad y reimportación',()=>{
    const cp=require('node:child_process');
    const r=cp.spawnSync('python3',['-B',path.join(__dirname,'stripe_balance.test.py')],{encoding:'utf8'});
    assert.equal(r.status,0,r.stdout+r.stderr);
  });
} catch (error) {
  failed++;
  console.error(`FALLO al preparar o calcular la regresión: ${error.stack || error.message}`);
}

console.log(`Regresión: ${passed} verificaciones pasaron; ${failed} fallaron.`);
process.exitCode = failed ? 1 : 0;
