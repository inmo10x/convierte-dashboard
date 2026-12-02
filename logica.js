const RUT_MAP = {
  '16495676':{ name:'Guillermo (Socio)',         cat:'team',     sub:'nomina'   },
  '16608090':{ name:'Karim (Director)',           cat:'team',     sub:'nomina'   },
  '15763593':{ name:'Ignacio (Closer)',           cat:'team',     sub:'nomina'   },
  '28712920':{ name:'María (Traffic Sr)',         cat:'team',     sub:'nomina'   },
  '16630410':{ name:'Alexandra (Social)',         cat:'team',     sub:'nomina'   },
  '16941029':{ name:'Alexander (Foreign)',        cat:'team',     sub:'nomina'   },
  '17506376':{ name:'Nury (KAM)',                 cat:'team',     sub:'nomina'   },
  '17652139':{ name:'Claudia (Confirmer)',        cat:'team',     sub:'comision' },
  '16523408':{ name:'Arriendo Oficina',           cat:'overhead', sub:'arriendo' },
  '76187287':{ name:'Telefonía',                  cat:'overhead', sub:'telecom'  },
  '11498999':{ name:'Devolución cliente',         cat:'other',    sub:'devolucion'},
  '19359163':{ name:'Pago puntual (Maximiliano)', cat:'other',    sub:'puntual'  },
  '77008658':{ name:'Pago de trámite',            cat:'other',    sub:'tramite'  },
  '13918250':{ name:'Devolución cliente (ene)',   cat:'other',    sub:'devolucion'}, // Alvaro Bonich
  '18257052':{ name:'Devolución reserva (ene)',   cat:'other',    sub:'devolucion'},
  '96572800':{ name:'Imposiciones atrasadas',     cat:'team',     sub:'previred' },
  '16994268':{ name:'Daniel (Socio eXp 50%)',     cat:'team',     sub:'socio_exp'}, // 50% líquido proyecto eXp
  '77450452':{ name:'Pago interno',               cat:'other',    sub:'interno'  },
  // Formato alternativo Santander: "0RRRRRRRRD Transf a NOMBRE" → extrae 0+primeros7
  '01660809':{ name:'Karim (Director)',           cat:'team',     sub:'nomina'   },
  '01649567':{ name:'Guillermo (Socio)',          cat:'team',     sub:'nomina'   },
  '01576359':{ name:'Ignacio (Closer)',           cat:'team',     sub:'comision' }, // "015763593K Transf a Ignacio"
};
const KW_MAP = [
  {kw:['SKOOL — ACH'], cat:'ingreso', sub:'transferencia'},
  {kw:['IMPUESTO SOBREGIRO'], cat:'overhead', sub:'bancario'},
  {kw:['PAGO COBRANZAS POR CAJAS'], cat:'impuestos', sub:'credito'},
  // Excepciones específicas antes de marcas generales (Facebook / Railway).
  {kw:['FACEBOOK — OVERHEAD HH'], cat:'overhead', sub:'household'},
  {kw:['THE RAILWAY TAVERN'], cat:'overhead', sub:'bienestar'},
  {kw:['SOCIEDAD WEDO CONSULTING'], cat:'overhead', sub:'arriendo'},
  {kw:['TELEFONICA PROVIDENCIA'], cat:'overhead', sub:'telecom'},
  {kw:['COSTO DE TIPO DE CAMBIO','RELAY — BANKING FEES','RECUP COM PLAN'], cat:'overhead', sub:'bancario'},
  {kw:['INTERESES GANADOS','VENTA MUEBLES OFICINA'], cat:'ingreso', sub:'no_operacional'},
  // ── Transferencias internas G66↔Santander (excluir de gastos) ──────────
  {kw:['CONVERSI','AGENCIA CONVIERTE','AGENCIA CONVIER','GLOBAL AGENCIA','MP: RETIRO','MP: INGRESO DE DINERO','77450452-4','RELAY: TRASPASO INTERNO'],cat:'other', sub:'transferencia_interna'},
  {kw:['MP: COMISIÓN','MP: COMISION'],                                        cat:'overhead', sub:'financiero'           },
  {kw:['MP: PAGO RECIBIDO'],                                                  cat:'ingreso',  sub:'mercadopago'          },
  {kw:['MP: SUELDO'],                                                         cat:'team',     sub:'nomina'               },
  {kw:['MP: PAGO META ADS'],                                                  cat:'pauta',    sub:'digital'              },
  {kw:['ALEXANDRA ALBORNOZ'],                                                 cat:'team',     sub:'nomina'               },
  {kw:['ACH (KA)'],                                                           cat:'team',     sub:'colab_usd'            },
  {kw:['IGNACIO RIVERA','RIVERA ZAMORA'],                                     cat:'team',     sub:'comision'             },
  {kw:['PARQUE EMPRESARIAL'],                                                 cat:'overhead', sub:'arriendo'             },
  {kw:['MAKE.COM','ATLASSIAN','CAPTIONS','MIRAGE','ADOBE','MP: FLOW','FINTOC','LOOM'],cat:'overhead', sub:'herramienta' },
  {kw:['MERCADO LIBRE'],                                                      cat:'overhead', sub:'oficina'              },
  {kw:['MP: DEVOLUCI'],                                                       cat:'ingreso',  sub:'devolucion'           },
  {kw:['VENTA CON LINK','VENTA POR SUSCRIPCI','MP: VENTA'],                   cat:'ingreso',  sub:'mercadopago'          },
  {kw:['TELEFONICA DEL SUR'],                                                 cat:'overhead', sub:'telecom'              },
  // ── Relay (cuenta USD de la LLC) ────────────────────────────────────────
  {kw:['SUELDO GUILLERMO','SUELDO KARIM','PROVISIÓN SUELDO'],                  cat:'team',     sub:'nomina'               },
  {kw:['LISDEY CASTRO'],                                                      cat:'ingreso',  sub:'devolucion'           },
  {kw:['EXP PUERTO RICO','INMOCRM EXP — ACH'],                                cat:'ingreso',  sub:'transferencia'        },
  {kw:['STRIPE — ACH','ACELERADOR INMOB — ACH'],                              cat:'ingreso',  sub:'transferencia'        },
  {kw:['HIGGSFIELD'],                                                         cat:'overhead', sub:'herramienta'          },
  // ── Comisiones y cargos G66 (overhead bancario) ─────────────────────────
  {kw:['CARGO POR SERVICIO','COMISIÓN ENVÍO','COMISION ENVIO'],               cat:'overhead', sub:'bancario'             },
  // ── Intereses (ingreso financiero menor) ─────────────────────────────────
  // ── Ingresos NO operacionales (no son venta: van bajo la línea) ─────────
  {kw:['INTERESES ABONADOS','INTERESES PAGADOS','TESORER','REGAL'],           cat:'ingreso',  sub:'no_operacional'       },
  // ── Reversos de compras: ni ingreso ni gasto ────────────────────────────
  {kw:['REVERSO','REVERSA'],                                                  cat:'other',    sub:'reverso'              },
  // ── Préstamo interno entre cuentas propias (a devolver) ─────────────────
  {kw:['PRÉSTAMO INTERNO','PRESTAMO INTERNO'],                                cat:'other',    sub:'prestamo'             },
  // ── Errores y reembolsos: se anulan, no son gasto ni ingreso ────────────
  {kw:['TRANSFERENCIA MAL HECHA','DEVOLUCIÓN TRANSFERENCIA','REEMBOLSO'],     cat:'other',    sub:'anulado'              },
  // ──────────────────────────────────────────────────────────────────────────
  {kw:['PREVIRED','AFP ','ISAPRE','FONASA','CCAF','COMPIN'],               cat:'team',     sub:'previred'   },
  {kw:['SEBASTIAN CADENA','CADENA CHIQUITO','CLAUDIA BARDAVID'],                            cat:'team',sub:'comision'  },
  {kw:['IGNACIO RIVERA'],                                                                  cat:'team',sub:'comision'  },
  {kw:['MARIA PERALTA','MARÍA PERALTA'],                                                   cat:'team',sub:'nomina'    },
  {kw:['DANIEL ÁLVAREZ','DANIEL ALVAREZ','DANIEL ÁLVA','DANIEL ALVA'],                     cat:'team',sub:'socio_exp' },
  {kw:['GLOBAL66','JOSNA','PATRICIA PAUL','PATRICIA ACOSTA','JUAN S','MINERVA','CADENA','ELBER','ALEXANDER G','ALEXANDER STEPHAN','(ALEXANDER','CLARITY PROFITS','OSPINA RIOS','SALAZAR PEÑA','JOSNA MALAVE'],cat:'team',sub:'colab_usd'},
  {kw:['WHOP*'],                                                              cat:'overhead', sub:'herramienta'},  // compra en Whop (suscripción/curso)
  {kw:['FACEBK','FACEBOOK','META ADS','GOOGLE','TIKTOK ADS','INSTAGRAM ADS'], cat:'pauta', sub:'digital'    },
  // GHL: la suscripción de agencia es herramienta; todo lo demás (recargas de
  // mensajería/WhatsApp, AppLevel) es costo del servicio. Validado por Karim 09-2026.
  {kw:['HIGHLEVEL AGENCY'],                                                   cat:'overhead', sub:'herramienta'},
  {kw:['HIGHLEVEL','HIGH LEVEL','APPLEVEL','APP LEVEL'],                    cat:'costo_servicio', sub:'ghl'},
  {kw:['SKOOL','WASABIL','KUTT','CLICKUP','CLAUDE AI','CLAUDE.AI','ANTHROPIC','OPENAI','CHATGPT','LOVABLE','GAMMA','NOTION','CANVA','NAME-CHEAP','NAMECHEAP','FIRMAVIRTUAL','ZAPSIGN','COMPRA MP','TASKLET','HOSTINGER','RAILWAY','GITHUB','CONTENTCREATOR','GROK','CURSOR'],    cat:'overhead', sub:'herramienta'},
  {kw:['LATAM.COM','GRUPO DHL','HOTEL ','OK PARKING','CONCESA','MAIPO PONIENTE','NOTARIA'],cat:'overhead', sub:'viajes_admin'},
  {kw:['SBX ','STA ISABEL','MARINA VINA','INMOBILIARIA SACO','EDUARDO GAMBOA','UNIRED','ESSBIO','PAGOS CGE','TELEFONICA','GASTOS COMUNES','E-CERTCHI'],cat:'overhead', sub:'oficina'},
  {kw:['KFC ','MCDONALD','SUBWAY','DOMINO','PEDIDOSYA','UBER EATS','RAPPI'],  cat:'overhead', sub:'bienestar'   },
  {kw:['FLOW PROP','PROPITEQ','BLUEHACK'],                                  cat:'overhead', sub:'advisory'   },
  {kw:['MERCADO PAGO','MP ','MERCADOPAGO'],                                 cat:'overhead', sub:'financiero' },
  {kw:['ARTISAN','CAFÉ','CAFE '],                                           cat:'overhead', sub:'bienestar'  },
  {kw:['EASY ','IKEA','DP *IKEA','SODIMAC'],                               cat:'overhead', sub:'muebles'    },
  {kw:['TOTTUS','JUMBO','LIDER','HIP LIDER'],                              cat:'overhead', sub:'oficina'    },
  {kw:['WORK CAFÉ','WORKCAFE','STARBUCKS'],                                 cat:'overhead', sub:'reuniones'  },
  {kw:['KIOSCLUB','CHRISMARY','GONZALEZ BARDA'],                            cat:'overhead', sub:'oficina'    },
  {kw:['COM.MANTENCION','MANTENCION PLAN','CUOTA MANEJO','COMISION BANCO','IVA POR COMISION'], cat:'overhead', sub:'bancario'   },
  {kw:['ENTEL','MOVISTAR','CLARO','WOM','VTR'],                            cat:'overhead', sub:'telecom'    },
  {kw:['SII','S.I.I','PPM ','IMPUESTO IVA','DECLARACION IVA'],              cat:'impuestos',sub:'sii'        },
  {kw:['CREDITO','CRÉDITO','CUOTA CREDITO','BCI','SCOTIABANK'],             cat:'impuestos',sub:'credito'    },
  {kw:['TRANSFERENCIA RECIBIDA','ABONO TRANSF','DEPOSITO'],                 cat:'ingreso',  sub:'transferencia'},
  {kw:['WHOP','STRIPE','PAYPAL'],                                           cat:'ingreso',  sub:'whop'       },
];

// ── Tipo de cambio mensual (dólar observado promedio, SII) ────────────────
// Cada movimiento en USD se convierte con el TC del mes al que pertenece.
// Los meses en null caen al valor manual de Fuentes & Config.
// Fuente oficial: sii.cl → Valores y Fechas → Dólar observado (promedio mensual)
const TC_MENSUAL = {
  '2026-01': 884, '2026-02': 862, '2026-03': 910, '2026-04': 898,
  '2026-05': 898, '2026-06': 903, '2026-07': 931, '2026-08': 917.66, '2026-09': 947.27, '2026-10': 982.28, '2026-11': 999.24,
};
// Devengo validado: desde mayo los pagos cancelan deuda acumulada.
const PREVIRED_DEVENGO_DESDE = '2026-05';
const PREVIRED_MENSUAL = {
  '2026-05': 3003189, '2026-06': 2847690, '2026-07': 1994291,
  '2026-08': 1978598, '2026-09': 1502418, '2026-10': 1504464, '2026-11': 1504464,
};
// Noviembre: liquidación pendiente; usar octubre por decisión validada.
const PREVIRED_PROVISORIO = {'2026-11': true};
const CIERRE_NOVIEMBRE = {
  mercadoPago: {apertura:411028, neto:-358659, saldo:52369, provisorio:true},
  consumoGHL: {corte:'2026-11-27', resumenUSD:4256.50, csvUSD:4257.37, diferenciaUSD:0.87},
  saldoStripeConfirmadoUSD:18.63,
  highLevelTerceros: {
    mes:'2026-11', tarjeta:'0863', acreedor:'eXp/Daniel',
    recibos:40, recargas:37, walletUSD:4090, planesPorDefinirUSD:179.70,
    recargasConfirmadas:18, recargasConfirmadasUSD:1800,
    planes:[{fecha:'2026-11-07',concepto:'Agencia — Financial Aid 90% off sobre US$497',usd:49.70},
      {fecha:'2026-11-11',concepto:'WhatsApp x8',usd:80},
      {fecha:'2026-11-15',concepto:'AI Employee',usd:50}],
  },
  pendientes: [
    'Mercado Pago: cierre implícito $52.369, provisorio; falta settlement y saldo oficial. Diferencia anterior ~$138.600 pendiente.',
    'PREVIRED noviembre: $1.504.464 provisorio (octubre); liquidación y certificado de deuda pendientes.',
    'Por pagar a eXp/Daniel (HighLevel pagado con Visa 0863): US$4.090 de 37 recargas del wallet Agency - Inmo eXp CRM, costo devengado eXp; más US$179,70 por definir = US$4.269,70 (40 recibos). Sin salida bancaria de Convierte.',
    'Plan de agencia GHL de noviembre pagado con 0863; línea por definir. Planes fuera del P&L: agencia US$49,70 el 7-nov (Financial Aid 90% off sobre US$497), WhatsApp x8 US$80 el 11-nov y AI Employee US$50 el 15-nov.',
    'Visa 0863 de Daniel/eXp: 18 recargas confirmadas por US$1.800; resto atribuido por fecha desde 4-nov. La referencia a ~22 inferidas no coincide con 37 menos 18 = 19; cantidad pendiente de aclaración. Septiembre/octubre pagados con Visa 1178 de Convierte/Relay.',
    'Los abonos de países por Stripe acct 4 entraron a Karim vía payouts a Relay. Decisión: cuenta por pagar a eXp/Daniel; se compensará/devolverá la diferencia tras cerrar el trato con Elizabeth por el saldo pendiente; importe final pendiente.',
    'Extensión de plataforma noviembre: US$497 por facturar a eXp, receptor sin definir; no es ingreso.',
    'El supuesto crédito US$50 era el plan de agencia de US$49,70 del 7-nov, pagado con Visa 0863; no es crédito.',
    'Devolución Kassel: pendiente, no registrada.',
    'Lisdey: cuota 4 de 6 pagada; quedan US$600.',
    'Consumo GHL CSV al 27-nov US$4.257,37; supera el resumen US$4.256,50 en US$0,87.',
    'Stripe: cierre informado US$18,63; arrastre de octubre US$843,31 pendiente de conciliación, sin ajuste ficticio.',
  ],
};
function esPagoDeudaPrevired(t){
  return esMovimientoBancario(t) && t.cat==='team' && t.sub==='previred' && dk(t.date)>='2026-06-01';
}
function devengoPrevired(m){
  if(m<PREVIRED_DEVENGO_DESDE) return 0;
  return PREVIRED_MENSUAL[m] ?? 0;
}
function tcFor(d, rateFn = () => rate()){
  const k = d instanceof Date ? mk(d) : String(d||'').slice(0,7);
  return TC_MENSUAL[k] || rateFn();
}

function mk(d){ return d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`:null; }

// Re-extrae el RUT desde la glosa con la normalización vigente. La glosa manda
// sobre el valor precalculado (historico.json / localStorage pueden traer RUTs
// generados con la normalización antigua que cortaba mal el DV pegado).
function extractRut(desc,rutCol){
  const d=String(desc||'');
  const m1=d.match(/^(\d{8,10})[kK]?\s/);
  const m2=d.match(/(\d{1,2})\.(\d{3})\.(\d{3})-[\dkK]/i);
  const raw=m1?m1[1]:m2?(m2[1]+m2[2]+m2[3]):String(rutCol||'').replace(/\D/g,'');
  return raw.length>=9&&raw[0]==='0'?raw.slice(1,9):raw.slice(0,8);
}

// montoUSD se resuelve con la moneda original y el TC del mes del movimiento.
function montoEnUSD(t, rateFn){
  return t.usd ? t.montoOrig : t.monto / tcFor(t.date, rateFn);
}
function esCargoGhlSubcuentaRelay(t){
  return t.src==='relay' && /^(HIGH\s?LEVEL|APP\s?LEVEL)\s+—\s+\S/i.test(t.desc||'');
}
function categorize(desc,rut,monto,montoUSD,contexto={}){
  const d=desc.toUpperCase();
  const excepcion=excepcionLinea({...contexto, monto});
  if(excepcion) return {name:desc.slice(0,50),cat:excepcion.cat,sub:excepcion.sub};
  // Costo único de salida: manda sobre el mapa de RUT, porque es la misma
  // persona pero el pago no es sueldo recurrente.
  if(/FINIQUITO|INDEMNIZAC/.test(d)) return {name:desc.slice(0,50),cat:'team',sub:'finiquito'};
  if(RUT_MAP[rut]) return {...RUT_MAP[rut]};
  for(const rule of KW_MAP) if(rule.kw.some(k=>d.includes(k))){
    const a=Math.abs(montoUSD);
    // El plan mayor por tarjeta/MP es consumo de billetera; solo Relay
    // con glosa de subcuenta permite reconocerlo como suscripción.
    if(rule.sub==='ghl' && monto<0 && ((a>=290&&a<=315)||(a>=490&&a<=525&&esCargoGhlSubcuentaRelay({...contexto,desc}))))
      return {name:desc.slice(0,50),cat:'overhead',sub:'herramienta'};
    return {name:desc.slice(0,50),cat:rule.cat,sub:rule.sub};
  }
  return {name:desc.slice(0,50),cat:monto>0?'ingreso':'other',sub:monto>0?'transferencia':'sin_clasificar'};
}

// T12: el payout de esta cuenta Stripe es un traspaso, incluido ACH Pull.
// STRIPE — ACH pertenece a otra cuenta y conserva su clasificación.
function esTraspasoStripe(t){
  return t.src==='relay' && /^(INMOCRM EXP|ACELERADOR INMOB) — (?:ACH(?: Pull)?|ACELERADOR)$/i.test(t.desc||'');
}
function clasificacionStripe(t){
  const pais=(t.desc||'').match(/Sub-Account\s*-\s*(CL|BR|EC|MX|RD|PE|COL|PR)\s*-/i)?.[1].toUpperCase();
  const wallet=!!t.walletId || /Recharge/i.test(t.desc||'');
  const paisWallet=pais || ({XMQPGYDIk8qnssDMW1oX:'CL',
    '1hLHWISsV3Zo9qE608zq':'BR'}[t.entityId]);
  const aporte=wallet && !pais && t.entityId==='Zr7BpeEMLEcTzko2DdeI';
  const saas=!!t.saasPlanId || /Subscription creation/i.test(t.desc||'');
  const linea=wallet||saas||t.stripeConcepto==='cuenta'?'exp':'acelerador';
  if(t.stripeTipo==='fee') return {cat:'overhead',sub:'bancario',linea};
  if(aporte) return {cat:'other',sub:'aporte_socio',linea};
  // Reembolso de un producto: resta de las ventas como cualquier devolución.
  if(t.stripeTipo==='reembolso' && !wallet) return {cat:'ingreso',sub:'devolucion',linea};
  if(wallet){
    if(!paisWallet) throw new Error('Recarga Stripe sin país conocido: '+t.stripeId);
    return {cat:'prepago_exp',sub:'prepago',linea,pais:paisWallet};
  }
  return {cat:'ingreso',sub:saas?'saas':'stripe_producto',linea};
}
function esPrepagoExp(t){ return t.src==='stripe' && t.cat==='prepago_exp'; }
// También reclasifica cachés locales que conservaban la categoría anterior.
function clasificarPrepagoExp(t, rateFn){
  if(t.src==='stripe') return {...t,...clasificacionStripe(t)};
  if(esTraspasoStripe(t)) return {...t,cat:'other',sub:'transferencia_interna'};
  if(t.src==='relay' && /INMOCRM EXP/i.test(t.desc||'') && esCargoGhlSubcuentaRelay(t)){
    const suscripcion=Math.abs(montoEnUSD(t,rateFn))>=490 && Math.abs(montoEnUSD(t,rateFn))<=525;
    return {...t,cat:suscripcion?'overhead':'costo_servicio',sub:suscripcion?'herramienta':'ghl'};
  }
  return t;
}

const CONSUMO_GHL_PAISES = {
  '2026-08':{CL:1303.81,BR:122.48,EC:177.97,MX:140,RD:0.38,PE:96.44,COL:84.56,PR:51.80},
  '2026-09':{CL:627.44,BR:337.34,EC:137.69,MX:89.13,RD:70.10,PE:52.38,COL:31.29,PR:6.14},
  '2026-10':{CL:639.41,BR:754.58,EC:111.11,MX:225.25,RD:114.56,PE:76.12,COL:41.23,PR:59.46},
  // CSV gzip de rebilling, deduplicado por Transaction ID; corte 27-nov.
  '2026-11':{CL:1697.65,BR:2372.06,EC:26.91,MX:99.68,RD:0,PE:0.30,COL:60.77,PR:0},
};
// Desde octubre, apertura cero para la deuda de todos los países.
// El reconocimiento histórico ago/sep se conserva, separado de esta apertura.
const WALLETS_EXP = {
  CL:['2026-08',0], EC:['2026-08',146.30], COL:['2026-08',73.26], PR:['2026-08',51.80],
  BR:['2026-10',0], MX:['2026-10',0], RD:['2026-10',0], PE:['2026-10',0],
};
const CREDITOS_SEPTIEMBRE_POR_CONFIRMAR = {EC:330.64,COL:467.42,PR:493.86};
// Ingreso al consumir el wallet, sin crear un movimiento bancario ficticio.
// Se excluyen los países aún refacturados por factura y el consumo desconocido.
function consumoWalletUSD(mes){
  return Object.entries(CONSUMO_GHL_PAISES[mes]||{})
    .filter(([pais])=>WALLETS_EXP[pais] && mes>=WALLETS_EXP[pais][0])
    .reduce((s,[,consumo])=>s+Math.round(consumo*100),0)/100;
}
function memoStripePaises(txns, cierre, rateFn){
  const centavos=n=>Math.round(n*100);
  const banco=txns.filter(t=>esMovimientoBancario(t)&&mk(t.date)<=cierre);
  const detallePaises={};
  for(const [pais,[desdeHistorico,inicialHistorico]] of Object.entries(WALLETS_EXP)){
    const desde=cierre>='2026-10'?'2026-10':desdeHistorico;
    const inicial=cierre>='2026-10'?0:inicialHistorico;
    const recargas=banco.filter(t=>esPrepagoExp(t)&&t.pais===pais&&mk(t.date)>=(pais==='BR'&&cierre<'2026-10'?'2026-08':desde))
      .reduce((s,t)=>s+centavos(montoEnUSD(t,rateFn)),0);
    const consumo=Object.entries(CONSUMO_GHL_PAISES).filter(([m])=>m>=desde&&m<=cierre)
      .reduce((s,[,p])=>s+centavos(p[pais]||0),0);
    const saldoInicial=cierre>=desde?centavos(inicial):0;
    const saldo=saldoInicial+recargas-consumo;
    detallePaises[pais]={saldoInicialUSD:saldoInicial/100,recargasUSD:recargas/100,consumoUSD:consumo/100,
      saldoUSD:saldo/100,deudaUSD:Math.max(0,saldo)/100,porCobrarUSD:Math.max(0,-saldo)/100};
  }
  const deudaPaisesUSD=Object.values(detallePaises).reduce((s,p)=>s+centavos(p.deudaUSD),0)/100;
  const porCobrarPaisesUSD=Object.values(detallePaises).reduce((s,p)=>s+centavos(p.porCobrarUSD),0)/100;
  const saldoStripeCalculadoUSD=banco.filter(t=>t.src==='stripe'||esTraspasoStripe(t))
    .reduce((s,t)=>s+(t.src==='stripe'?1:-1)*centavos(montoEnUSD(t,rateFn)),0)/100;
  // Diferencia histórica ago–oct entre rebilling y pagos variables: conservar
  // para conciliación; no implica HighLevel impago ni deuda con Daniel.
  const consumo=Object.entries(CONSUMO_GHL_PAISES).filter(([m])=>m<=cierre&&m<'2026-11')
    .reduce((s,[,p])=>s+Object.values(p).reduce((a,v)=>a+centavos(v),0),0);
  const pagado=banco.filter(t=>mk(t.date)>='2026-08'&&mk(t.date)<'2026-11'&&t.src==='relay'&&
    /INMOCRM EXP/i.test(t.desc||'')&&t.sub==='ghl')
    .reduce((s,t)=>s-centavos(montoEnUSD(t,rateFn)),0);
  const saldoHistoricoGHLPorConciliarUSD=(consumo-pagado)/100;
  const ghl=CIERRE_NOVIEMBRE.highLevelTerceros;
  const porPagarExpDanielUSD=cierre>=ghl.mes?ghl.walletUSD:0;
  const porPagarExpDanielPorDefinirUSD=cierre>=ghl.mes?ghl.planesPorDefinirUSD:0;
  const porPagarExpDanielTotalUSD=Math.round((porPagarExpDanielUSD+porPagarExpDanielPorDefinirUSD)*100)/100;
  const saldoStripeUSD=cierre==='2026-11'?CIERRE_NOVIEMBRE.saldoStripeConfirmadoUSD:saldoStripeCalculadoUSD;
  const diferenciaStripePorConciliarUSD=Math.round((saldoStripeCalculadoUSD-saldoStripeUSD)*100)/100;
  const creditosSeptiembrePorConfirmar=cierre>='2026-10'?CREDITOS_SEPTIEMBRE_POR_CONFIRMAR:{};
  const creditosSeptiembrePorConfirmarUSD=Object.values(creditosSeptiembrePorConfirmar).reduce((s,v)=>s+centavos(v),0)/100;
  const tc=tcFor(cierre,rateFn);
  return {porPagarExpDanielUSD,porPagarExpDanielPorDefinirUSD,porPagarExpDanielTotalUSD,
    porPagarExpDaniel:Math.round(porPagarExpDanielUSD*tc),
    porPagarExpDanielPorDefinir:Math.round(porPagarExpDanielPorDefinirUSD*tc),
    porPagarExpDanielTotal:Math.round(porPagarExpDanielTotalUSD*tc),
    saldoStripeCalculadoUSD,diferenciaStripePorConciliarUSD,creditosSeptiembrePorConfirmar,creditosSeptiembrePorConfirmarUSD,
    creditosSeptiembrePorConfirmarCLP:Math.round(creditosSeptiembrePorConfirmarUSD*tc),
    detallePaises,deudaPaisesUSD,porCobrarPaisesUSD,saldoStripeUSD,saldoHistoricoGHLPorConciliarUSD,
    deudaPaises:Math.round(deudaPaisesUSD*tc),porCobrarPaises:Math.round(porCobrarPaisesUSD*tc),
    saldoStripe:Math.round(saldoStripeUSD*tc),saldoHistoricoGHLPorConciliar:Math.round(saldoHistoricoGHLPorConciliarUSD*tc)};
}

function pd(s){
  if(!s) return null;
  const str=String(s).trim();
  let m=str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if(m) return new Date(+m[3],+m[2]-1,+m[1]);
  m=str.match(/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})/); // handles ISO with or without time
  if(m) return new Date(+m[1],+m[2]-1,+m[3]);
  const n=parseFloat(str);
  if(!isNaN(n)&&n>40000) return new Date((n-25569)*86400*1000);
  const d=new Date(s); return isNaN(d)?null:d;
}

function normalizeHistorico(raw, rateFn){
  const movimientos = raw.map(r => {
      const usd   = !!r.usd;
      const monto = usd ? Math.round(r.monto * tcFor(r.date, rateFn)) : r.monto;
      const rut   = extractRut(r.desc, r.rut);
      const cat   = categorize(r.desc, rut, monto, montoEnUSD({...r, monto, montoOrig:r.monto, usd}, rateFn), r);
      // cat_hint from G66 overrides when no RUT match
      // pd() interpreta 'YYYY-MM-DD' como fecha LOCAL; new Date() lo leería como UTC
      // y en Chile (UTC-4) correría cada movimiento un día hacia atrás.
      return clasificarPrepagoExp({ ...cat, ...r, rut, date: pd(r.date), monto, montoOrig: r.monto, usd, historico: true }, rateFn);
    });
  // El costo se reconoce al provisionar y se revierte al mes siguiente para
  // no duplicarlo al cargar el pago real. Revertimos el CLP ya convertido y
  // redondeado: aplicar el TC del pago borraría una diferencia de cambio real.
  const reversos = movimientos.filter(t => t.provision === true).map(t => ({
    ...t,
    date: new Date(t.date.getFullYear(), t.date.getMonth()+1, 1),
    desc: `Reverso de provisión (${dk(t.date)}): ${t.desc}`,
    monto: -t.monto, montoOrig: -t.monto, usd: false,
    provision: false, reverso: true, historico: false,
    linea: lineaDe(t, rateFn),
  }));
  return [...movimientos, ...reversos];
}

// Provisiones y reversos son asientos contables, no movimientos de una cuenta.
function esMovimientoBancario(t){ return !t.provision && !t.reverso; }

// Clave de dedup: fecha completa + descripción + monto original + fuente.
// El sufijo #n permite N pagos idénticos el mismo día (cartolas solapadas siguen dedupando).
function dk(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function txnKeys(arr){
  const c={};
  return arr.map(t=>{
    const amt=t.usd?`U${t.montoOrig}`:`C${t.montoOrig??t.monto}`;
    const b=`${dk(t.date)}|${t.desc}|${amt}|${t.src}`;
    c[b]=(c[b]||0)+1;
    return `${b}#${c[b]}`;
  });
}
function mergeTxnArrays(existing,newt){
  const ex=new Set(txnKeys(existing));
  const keys=txnKeys(newt);
  const added=newt.filter((t,i)=>!ex.has(keys[i]));
  return [...existing,...added].sort((a,b)=>a.date-b.date);
}

// ═══════════════════════════════════════════════
// COMPUTE
// ═══════════════════════════════════════════════
// Consumo GHL refacturado a eXp por mes (USD). Es un pass-through: lo que se
// le cobra a los países ES su consumo, así que sirve para separar la parte
// variable de GHL que le corresponde. El resto de los cargos variables
// (mensajería y WhatsApp de la cuenta Agencia Convierte) queda en Acelerador.
// Fuente: panel GHL → wallet por sub-cuenta. Meses en null: todo a Acelerador.
const GHL_EXP_MENSUAL = {
  '2026-01': null, '2026-02': null, '2026-03': null, '2026-04': null,
  '2026-05': null, '2026-06': 1149.08, '2026-07': 1186.88, '2026-08': 1966.64,
};
// Desde agosto 2026 eXp cobra y paga su GHL desde su propia subcuenta Relay
// (los países prepagan el consumo ahí mismo), así que ese costo ya está en su
// línea y no se traspasa consumo desde las cuentas de Agencia Convierte.
const GHL_EXP_PROPIO_DESDE = '2026-08';

// ══════════════════════════════
// LÍNEA DE NEGOCIO
// ══════════════════════════════
// 'exp' = InmoCRM eXp: negocio externo que administra Daniel (50% del líquido).
//   Ingresos: fees de los 8 países. Costos directos: cuenta GHL de US$495 con sus
//   variables. La parte variable se separa por el monto refacturado, no por
//   la cuenta desde la que se pagó (ver GHL_EXP_MENSUAL).
// 'acelerador' = el resto del negocio, con toda la nómina, pauta y overhead.
// Excepciones confirmadas por fecha + fuente + monto original. La suscripción
// de eXp de agosto se pagó por MP y es herramienta por esta excepción,
// independientemente del rango USD. Las recargas de junio/julio por tarjeta
// o MP son consumo; no inferir suscripción ni línea por esos montos.
const EXCEPCIONES_LINEA = [
  {date:'2026-08-07', src:'mp', monto:-453055, linea:'exp', cat:'overhead', sub:'herramienta'},
];
function excepcionLinea(t){
  const fecha=t.date instanceof Date?dk(t.date):String(t.date||'').slice(0,10);
  return EXCEPCIONES_LINEA.find(e=>fecha===e.date && t.src===e.src && !t.usd && (t.montoOrig??t.monto)===e.monto);
}
function lineaDe(t, rateFn = () => rate()){
  if(t.src==='stripe') return clasificacionStripe(t).linea;
  if(t.reverso && t.linea) return t.linea;
  const excepcion=excepcionLinea(t);
  if(excepcion) return excepcion.linea;
  const d=(t.desc||'').toUpperCase();
  if(t.sub==='socio_exp') return 'exp';
  if(/AGENCY SUB|INMOCRM EXP/.test(d)) return 'exp';
  // Dos suscripciones GHL cada mes desde enero: la de ~US$297 es Agencia
  // Convierte y la de ~US$495 es InmoCRM eXp. Solo se distinguen por monto.
  if(/HIGHLEVEL AGENCY/.test(d)) return Math.abs(t.monto)/tcFor(t.date, rateFn)>400?'exp':'acelerador';
  if(/EXP CHILE|EXP PUERTO RICO|EXP MX|EXP BRASIL|EXP COLOMBIA|EXP PERU|EXP ECUADOR|EXPWORLD ECUADOR/.test(d)) return 'exp';
  if(t.src==='g66' && /^ABONO/.test(d) && !/CLIENTE/.test(d)) return 'exp';
  return 'acelerador';
}

// Último mes con datos propios (banco, cobros o ventas). Un anticipo de sueldo
// no abre por sí solo un mes nuevo: el dashboard y el agregado usan este mismo
// corte, para que el total cuadre con la suma de los meses mostrados.
function ultimoMesConDatos(txns,cobros=[],ventas=[]){
  let u='';
  for(const t of txns) if(esMovimientoBancario(t)&&!t.anticipo){const k=mk(t.date); if(k>u) u=k;}
  for(const r of [...cobros,...ventas]){const k=mk(r.date); if(k&&k>u) u=k;}
  return u;
}

// Los pagos antiguos de PREVIRED conservan su imputación al mes anterior.
function txnMk(t){
  // El anticipo conserva fecha bancaria y TC originales; cambia el mes de sueldo.
  if(t.anticipo){
    const d=new Date(t.date); d.setDate(1); d.setMonth(d.getMonth()+1);
    return mk(d);
  }
  if(t.cat==='team'&&t.sub==='previred'&&!esPagoDeudaPrevired(t)){
    const d=new Date(t.date); d.setDate(1); d.setMonth(d.getMonth()-1);
    return mk(d);
  }
  return mk(t.date);
}

function filterBy(arr,m){ return m?arr.filter(r=>mk(r.date)===m):arr; }

function computePL({ txns, cobros, ventas, cuotas, rate, mes: m, ahora = new Date() }){
  const r=rate();
  const cierrePrevired=m||Object.keys(PREVIRED_MENSUAL).sort().at(-1);
  const mesesPrevired=[];
  for(let k=PREVIRED_DEVENGO_DESDE;k<=cierrePrevired;){
    mesesPrevired.push(k);
    const d=pd(k+'-01'); d.setMonth(d.getMonth()+1); k=mk(d);
  }
  // El agregado también puede contener anticipos de meses aún sin liquidación.
  const mesesCalculados=m?mesesPrevired:[...new Set([...mesesPrevired,...txns.filter(t=>!t.anticipo||txnMk(t)<=ultimoMesConDatos(txns,cobros,ventas)).map(txnMk)])];
  const mesesPreviredFaltantes=mesesCalculados.filter(k=>k>=PREVIRED_DEVENGO_DESDE&&PREVIRED_MENSUAL[k]==null).sort();
  const previredFaltante=mesesPreviredFaltantes.length>0;
  const mesesPreviredProvisorios=mesesPrevired.filter(k=>PREVIRED_PROVISORIO[k]);
  const previredProvisorio=m?!!PREVIRED_PROVISORIO[m]:mesesPreviredProvisorios.length>0;
  const acumuladoPrevired=mesesPrevired.reduce((s,k)=>s+devengoPrevired(k),0);
  const deudaPrevired=acumuladoPrevired+txns.filter(t=>esPagoDeudaPrevired(t)&&mk(t.date)<=cierrePrevired)
    .reduce((s,t)=>s+t.monto,0);
  const previredDevengado=m?devengoPrevired(m):acumuladoPrevired;
  // Sin mes, el agregado cierra en el último mes bancario: un anticipo pagado
  // al cierre pertenece a un período que todavía no se muestra ni se cerró.
  const ultimoBanco=ultimoMesConDatos(txns,cobros,ventas);
  const fc=filterBy(cobros,m), fv=filterBy(ventas,m),
        ft=m?txns.filter(t=>txnMk(t)===m):txns.filter(t=>!t.anticipo||txnMk(t)<=ultimoBanco);
  const cobUSD  = fc.reduce((s,x)=>s+x.monto,0);
  // Cada cobro se convierte con el TC de su propio mes
  const cobCLP  = fc.reduce((s,x)=>s+x.monto*tcFor(x.date, rate),0);
  const ventaUSD= fv.reduce((s,x)=>s+x.venta,0);
  const cobVUSD = fv.reduce((s,x)=>s+x.cobrado,0);
  const arUSD   = fv.reduce((s,x)=>s+x.pendiente,0);
  const whopUSD = fc.filter(x=>x.metodo==='Whop').reduce((s,x)=>s+x.monto,0);
  const trUSD   = fc.filter(x=>x.metodo==='Transferencia').reduce((s,x)=>s+x.monto,0);
  const mpUSD   = fc.filter(x=>x.metodo==='Mercado Pago').reduce((s,x)=>s+x.monto,0);
  // Los subtotales operacionales miran solo Acelerador; eXp va aparte
  const ftA=ft.filter(t=>lineaDe(t, rate)!=='exp'), ftE=ft.filter(t=>lineaDe(t, rate)==='exp'&&!esPrepagoExp(t, rate));
  // Saldo a la fecha de cierre: usa fecha bancaria y todos los meses anteriores,
  // no el subconjunto del mes contable. Sin mes, cierra el último mes bancario.
  const mesSaldo=m||txns.filter(esMovimientoBancario).reduce((ultimo,t)=>{const k=mk(t.date);return k>ultimo?k:ultimo;},'');
  const memo= memoStripePaises(txns,mesSaldo,rate);
  // Los retornos desde las cuentas de sueldo de socios reducen la nómina,
  // igual que los reversos contables. Otros abonos de team siguen excluidos.
  const esCosto=t=>t.monto<0||t.reverso||(t.monto>0&&t.cat==='team'&&/FROM SUELDO/i.test(t.desc||''));
  const bc=(cat,sub)=>ftA.filter(t=>t.cat===cat&&(!sub||t.sub===sub)&&esCosto(t)&&!esPagoDeudaPrevired(t)).reduce((s,t)=>s-t.monto,0);
  const pauta=bc('pauta');
  const nomina=bc('team','nomina'), previred=bc('team','previred')+previredDevengado, colabUSD=bc('team','colab_usd'), comision=bc('team','comision');
  const finiquito=bc('team','finiquito');
  const teamOth=ftA.filter(t=>t.cat==='team'&&esCosto(t)&&!['nomina','previred','colab_usd','comision','finiquito'].includes(t.sub)).reduce((s,t)=>s-t.monto,0);
  const totalTeam=nomina+previred+colabUSD+comision+finiquito+teamOth;
  const teamRec=totalTeam-finiquito;   // costo recurrente, sin costos únicos de salida
  const herr=bc('overhead','herramienta'), arr=bc('overhead','arriendo'), adv=bc('overhead','advisory');
  const banc=bc('overhead','bancario'), tel=bc('overhead','telecom'), reu=bc('overhead','reuniones');
  const mue=bc('overhead','muebles'), of=bc('overhead','oficina'), fin=bc('overhead','financiero'), free=bc('overhead','freelance');
  const costoServ=bc('costo_servicio');
  // Sumar por categoría incluye también subcategorías nuevas sin fila propia.
  const totalOH0=bc('overhead');
  const otrosOH=totalOH0-herr-arr-adv-banc-tel;
  const sii=bc('impuestos','sii'), cred=bc('impuestos','credito');
  const totalTax=sii+cred;
  // ── INGRESOS: desde los movimientos bancarios (base caja, igual que los gastos) ──
  // Operacionales = ventas. No operacionales = intereses, beneficios tributarios,
  // regalías. Las transferencias internas y préstamos quedan fuera (cat 'other').
  // Suma ambos signos: las devoluciones a clientes restan del ingreso
  const ins=ftA.filter(t=>t.cat==='ingreso');
  const ingOp   = ins.filter(t=>t.sub!=='no_operacional').reduce((s,t)=>s+t.monto,0);
  const ingNoOp = ins.filter(t=>t.sub==='no_operacional').reduce((s,t)=>s+t.monto,0);
  // Cada movimiento se convierte con el TC de su mes (vale también para el agregado)
  // Cash Collected del panel = ventas cobradas de ambas líneas, cada movimiento
  // convertido con el TC de su mes (vale también para el agregado del período)
  const ingOpUSD= ins.filter(t=>t.sub!=='no_operacional').reduce((s,t)=>s+t.monto/tcFor(t.date, rate),0)
                + ftE.filter(t=>t.monto>0&&!t.reverso&&t.cat!=='other').reduce((s,t)=>s+t.monto/tcFor(t.date, rate),0);
  // Desglose de ingresos operacionales por origen
  const ingWhop = ins.filter(t=>t.sub==='whop').reduce((s,t)=>s+t.monto,0);
  const ingMP   = ins.filter(t=>t.sub==='mercadopago').reduce((s,t)=>s+t.monto,0);
  const ingTrf  = ingOp-ingWhop-ingMP;
  // ── eXp / InmoCRM: negocio externo, con sus propios ingresos y costos ──
  // Traspasos entre subcuentas propias (Relay To/From InmoCRM eXp) no son ingreso ni costo
  const mesesReventa=Object.keys(CONSUMO_GHL_PAISES).filter(k=>m?k===m:k<=ultimoBanco);
  const ingExpConsumoRevendidoUSD=mesesReventa.reduce((s,k)=>s+Math.round(consumoWalletUSD(k)*100),0)/100;
  // Redondear cada total mensual a CLP; el agregado suma esos mismos importes.
  const ingExpConsumoRevendido=mesesReventa.reduce((s,k)=>s+Math.round(consumoWalletUSD(k)*tcFor(k,rate)),0);
  const ingExp   =ingExpConsumoRevendido+ftE.filter(t=>t.monto>0&&!t.reverso&&t.cat!=='other').reduce((s,t)=>s+t.monto,0);
  const ingExpRefacturacion=ftE.filter(t=>t.cat==='ingreso'&&t.sub==='refacturacion_ghl').reduce((s,t)=>s+t.monto,0);
  const ingExpFee=ingExp-ingExpRefacturacion-ingExpConsumoRevendido;
  const expDaniel=ftE.filter(t=>esCosto(t)&&t.sub==='socio_exp').reduce((s,t)=>s-t.monto,0);
  // Consumo variable refacturado: se mueve desde el costo del servicio de Acelerador a eXp.
  // Nunca más de lo que efectivamente se pagó de GHL variable ese mes.
  const meses   = m?[m]:[...new Set(ft.map(txnMk))];
  const ghlVar  = ftA.filter(t=>t.cat==='costo_servicio'&&t.sub==='ghl'&&t.monto<0)
                     .reduce((s,t)=>s+Math.abs(t.monto),0);
  const ghlRef  = Math.min(ghlVar, meses.filter(k=>k<GHL_EXP_PROPIO_DESDE)
                     .reduce((s,k)=>s+(GHL_EXP_MENSUAL[k]||0)*(TC_MENSUAL[k]||r),0));
  const expBanc =ftE.filter(t=>esCosto(t)&&t.cat==='overhead'&&t.sub==='bancario').reduce((s,t)=>s-t.monto,0);
  // Devengo único de noviembre pagado por terceros; no se inserta en txns.
  // Los planes por definir permanecen exclusivamente en el memo del pasivo.
  const ghlTerceros=CIERRE_NOVIEMBRE.highLevelTerceros;
  const expGHLDevengadoUSD=(m?m===ghlTerceros.mes:ultimoBanco>=ghlTerceros.mes)?ghlTerceros.walletUSD:0;
  const expGHLDevengado=Math.round(expGHLDevengadoUSD*tcFor(ghlTerceros.mes,rate));
  const expGHL  =ftE.filter(t=>esCosto(t)&&t.sub!=='socio_exp'&&t.sub!=='bancario'&&t.cat!=='other').reduce((s,t)=>s-t.monto,0)+ghlRef+expGHLDevengado;
  const gastoExp =expDaniel+expGHL+expBanc;
  const resExp   =ingExp-gastoExp;
  // ── Resultado operacional (Acelerador), ya neto del consumo refacturado ──
  // Lo refacturado sale del costo del servicio (nunca de las suscripciones)
  const totalOH  =totalOH0, costoServNeto=costoServ-ghlRef;
  const mb=ingOp-pauta-costoServNeto;
  const gastoAcel=pauta+costoServNeto+totalTeam+totalOH+totalTax;
  const resAcel  =ingOp-gastoAcel;
  // ── Resultado neto = operacional + eXp + otros no operacionales ──
  const ingTot=ingOp+ingExp+ingNoOp;          // incluye consumo reconocido desde wallet
  const res=resAcel+resExp+ingNoOp;
  // AR vencido (cuotas no pagadas con vencimiento pasado)
  const now=ahora;
  const vencidoUSD=cuotas.filter(c=>!c.pagado&&c.porPagar>0&&c.venc<now).reduce((s,c)=>s+c.porPagar,0);
  return {cobUSD,cobCLP,cobVUSD,ventaUSD,arUSD,whopUSD,trUSD,mpUSD,
          ingOp,ingNoOp,ingTot,ingOpUSD,ingWhop,ingMP,ingTrf,
          gastoAcel,resAcel,ingExp,ingExpFee,ingExpRefacturacion,ingExpConsumoRevendido,ingExpConsumoRevendidoUSD,expDaniel,expGHL,expGHLDevengado,expGHLDevengadoUSD,expBanc,gastoExp,resExp,...memo,deudaPrevired,
          pauta,nomina,previred,previredProvisorio,mesesPreviredProvisorios,previredFaltante,mesesPreviredFaltantes,colabUSD,comision,finiquito,teamOth,totalTeam,teamRec,
          herr,costoServ:costoServNeto,arr,adv,banc,tel,reu,mue,of,fin,free,otrosOH,totalOH,ghlRef,
          sii,cred,totalTax,mb,res,vencidoUSD,
          tRate:ventaUSD?cobVUSD/ventaUSD*100:0};
}

if (typeof module !== 'undefined' && module.exports) module.exports = {
  CIERRE_NOVIEMBRE, CREDITOS_SEPTIEMBRE_POR_CONFIRMAR, PREVIRED_PROVISORIO, PREVIRED_DEVENGO_DESDE, PREVIRED_MENSUAL, esPagoDeudaPrevired, RUT_MAP, KW_MAP, TC_MENSUAL, GHL_EXP_MENSUAL, GHL_EXP_PROPIO_DESDE,
  extractRut, categorize, montoEnUSD, esPrepagoExp, clasificarPrepagoExp, lineaDe, txnMk, mk, tcFor, filterBy, computePL,
  clasificacionStripe, esTraspasoStripe, consumoWalletUSD, memoStripePaises, CONSUMO_GHL_PAISES, WALLETS_EXP,
  pd, normalizeHistorico, esMovimientoBancario, ultimoMesConDatos, mergeTxnArrays, dk,
};
