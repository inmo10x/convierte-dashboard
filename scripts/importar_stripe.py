#!/usr/bin/env python3
"""Importa pagos Stripe por ID, sin duplicados.
Uso: python3 scripts/importar_stripe.py export.csv --hasta 2026-10-31
Acepta unified_payments y balance_history (cuenta 4; cuentas 2/3 ya en Relay).
No guarda emails ni datos de tarjetas; los payouts ya se registran en Relay.
"""
import argparse
import csv
import json
from decimal import Decimal
from pathlib import Path

def movimientos(r, hasta):
    """Un cobro genera hasta tres movimientos, cada uno en su propia fecha:
    el cobro bruto y su comisión (fecha de creación) y, si lo hubo, el
    reembolso (fecha del reembolso). Stripe no devuelve la comisión de un
    pago reembolsado, así que la comisión se mantiene. Un reembolso posterior
    a --hasta queda fuera y entra con el mes en que ocurrió."""
    if r['Status'] not in ('Paid', 'Refunded') or r['Created date (UTC)'][:10] > hasta:
        return []
    # Verificación de tarjeta (US$ 1 que Stripe cobra y devuelve al instante): no es venta.
    if (r['Description'] or '').startswith('Add new card'):
        return []
    if r['Currency'].lower() != 'usd':
        raise ValueError(f"Moneda no soportada: {r['id']}")
    base = dict(date=r['Created date (UTC)'][:10], desc=r['Description'] or r['Statement Descriptor'],
                src='stripe', usd=True, cuenta='Stripe InmoCRM / Acelerador',
                stripeId=r['id'], walletId=r['walletId (metadata)'],
                entityId=r['entityId (metadata)'], saasPlanId=r['saasPlanId (metadata)'])
    fee = Decimal(r['Fee'] or '0')
    out = [dict(base, monto=float(Decimal(r['Amount'])), stripeTipo='cobro'),
           dict(base, monto=float(-fee), stripeTipo='fee')]
    reemb = Decimal(r['Amount Refunded'] or '0')
    # Sin fecha de reembolso en el export, se asume la del cobro.
    fecha_reemb = (r.get('Refunded date (UTC)') or r['Created date (UTC)'])[:10]
    if reemb > 0 and fecha_reemb <= hasta:
        out.append(dict(base, date=fecha_reemb, monto=float(-reemb), stripeTipo='reembolso'))
    return out

# Suscripción sin metadata, identificada en el cierre validado de noviembre.
SUSCRIPCIONES = {'ch_3Uc3DCLgWOU0LLWf1uXlq4Mf'}

def fecha_balance(r):
    return (r.get('Created (UTC)') or r.get('Created') or '')[:10]

def movimientos_balance(r, hasta, anteriores=()):
    fecha = fecha_balance(r)
    if not fecha or fecha > hasta or r['Type'] == 'payout':
        return []  # El traspaso ya existe en Relay.
    if r['Currency'].lower() != 'usd':
        raise ValueError('Moneda no soportada: ' + r['id'])
    tipo = r['Type']
    if tipo not in ('charge', 'refund', 'stripe_fee'):
        raise ValueError('Tipo balance_history no soportado: ' + tipo)
    desc = r.get('description (metadata)', '')
    original = next((t for t in anteriores if t.get('stripeId') == r['Source']
                     and t.get('stripeTipo') == 'cobro'), {})
    if desc.startswith('Add new card') or original.get('desc', '').startswith('Add new card'):
        return []
    base = dict(date=fecha, src='stripe', usd=True, cuenta='Stripe InmoCRM / Acelerador',
                stripeId=r['Source'] or r['id'], stripeBalanceId=r['id'],
                walletId=r.get('walletId (metadata)') or original.get('walletId', ''),
                entityId=r.get('entityId (metadata)') or original.get('entityId', ''),
                saasPlanId=r.get('saasPlanId (metadata)') or original.get('saasPlanId', ''))
    # Solo IDs de metadata y glosas genéricas: nunca contactos, emails o tarjetas.
    if tipo == 'stripe_fee':
        base.update(desc='Stripe: comisión de cuenta', stripeConcepto='cuenta')
    elif base['walletId']:
        base['desc'] = 'Stripe: recarga wallet'
    elif base['saasPlanId'] or r['Source'] in SUSCRIPCIONES or 'Subscription' in desc or original.get('stripeConcepto') == 'saas' or 'Subscription' in original.get('desc', ''):
        base.update(desc='Subscription creation', stripeConcepto='saas')
    elif r.get('orderId (metadata)') or original.get('stripeTipo') == 'cobro':
        base['desc'] = 'Stripe: producto Acelerador'
    else:
        raise ValueError('Cobro/reembolso sin clasificación: ' + r['id'])
    amount, fee = Decimal(r['Amount']), Decimal(r['Fee'] or '0')
    if amount - fee != Decimal(r['Net']):
        raise ValueError('Neto inconsistente: ' + r['id'])
    out = [dict(base, monto=float(amount), stripeTipo={'charge':'cobro', 'refund':'reembolso', 'stripe_fee':'fee'}[tipo])]
    if tipo == 'charge' or fee:
        out.append(dict(base, monto=float(-fee), stripeTipo='fee'))
    return out

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv')
    parser.add_argument('--hasta', required=True)
    parser.add_argument('--historico', type=Path, default=Path(__file__).resolve().parents[1] / 'historico.json')
    args = parser.parse_args()
    with open(args.csv, newline='', encoding='utf-8-sig') as f:
        filas = list(csv.DictReader(f))
    ledger = json.loads(args.historico.read_text())
    balance = bool(filas and 'Type' in filas[0])
    if balance:
        por_id = {}
        for fila in filas:
            if fila['id'] in por_id and por_id[fila['id']] != fila:
                raise ValueError('ID balance_history con contenido contradictorio: ' + fila['id'])
            por_id[fila['id']] = fila
        filas = list(por_id.values())
        # Resolver primero cobros: un refund puede anteceder al charge en el CSV.
        cobros = [t for r in filas if r['Type'] == 'charge'
                  for t in movimientos_balance(r, args.hasta, ledger)]
        nuevos = cobros + [t for r in filas if r['Type'] != 'charge'
                           for t in movimientos_balance(r, args.hasta, ledger + cobros)]
    else:
        nuevos = [t for r in filas for t in movimientos(r, args.hasta)]
    # Todo cobro presente en el export se reemplaza entero, cualquiera sea su
    # estado: así un pago que pasó de Paid a Refunded (o a fallido) no deja
    # movimientos obsoletos de una importación anterior.
    if balance:
        # Un refund de noviembre no borra el cobro original de octubre.
        def clave(t):
            return (t.get('stripeId'), t.get('stripeTipo'), t.get('date'))
        claves = {clave(t) for t in nuevos}
        ids_balance = {t['stripeBalanceId'] for t in nuevos}
        ledger = [t for t in ledger if (t.get('stripeBalanceId') not in ids_balance
                  if t.get('stripeBalanceId') else clave(t) not in claves)] + nuevos
    else:
        ids = {r['id'] for r in filas if r['Created date (UTC)'][:10] <= args.hasta}
        ledger = [t for t in ledger if t.get('stripeId') not in ids] + nuevos
    ledger.sort(key=lambda t: t['date'])
    args.historico.write_text(json.dumps(ledger, ensure_ascii=False) + '\n')
    print(f'{len(nuevos)} movimientos Stripe; {len(ledger)} entradas totales.')

if __name__ == '__main__':
    main()
