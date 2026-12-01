"""Fixtures sintéticos: se ejecuta desde regresion.test.js, sin cartolas privadas."""
import csv
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile

script = Path(__file__).resolve().parents[1] / 'scripts/importar_stripe.py'
spec = importlib.util.spec_from_file_location('stripe', script)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
base = dict(id='txn_charge', Type='charge', Source='ch_test', Amount='26.00', Fee='1.44', Net='24.56', Currency='usd',
            **{'Created (UTC)':'2026-10-06 12:00', 'Available On (UTC)':'2026-11-01',
               'orderId (metadata)':'order_test', 'description (metadata)':'Producto - cliente@example.test',
               'contactId (metadata)':'contact_private'})
charge = mod.movimientos_balance(base, '2026-10-31')
assert [t['monto'] for t in charge] == [26, -1.44]
assert all('@' not in t['desc'] and 'contactId' not in t for t in charge)
assert mod.movimientos_balance(base, '2026-10-05') == []
assert mod.movimientos_balance(dict(base, Type='payout'), '2026-11-30') == []
assert mod.movimientos_balance(dict(base, **{'description (metadata)':'Add new card'}), '2026-11-30') == []
saas = dict(base, Amount='1', Fee='.33', Net='.67', **{'saasPlanId (metadata)':'plan_test'})
assert mod.movimientos_balance(saas, '2026-11-30')[0]['stripeConcepto'] == 'saas'
refund = dict(id='txn_refund', Type='refund', Source='ch_test', Amount='-10', Fee='0', Net='-10', Currency='usd',
              **{'Created (UTC)':'2026-11-06 13:00'})
assert mod.movimientos_balance(refund, '2026-10-31', charge) == []
assert mod.movimientos_balance(refund, '2026-11-30', charge)[0]['monto'] == -10
fee = dict(refund, id='txn_fee', Type='stripe_fee', Source='', Amount='-.03', Net='-.03')
assert mod.movimientos_balance(fee, '2026-11-30')[0]['stripeTipo'] == 'fee'
alias = {k:v for k,v in base.items() if k != 'Created (UTC)'}
alias['Created'] = '2026-10-06 12:00'
assert mod.movimientos_balance(alias, '2026-10-31') == charge
for bad in [dict(base, Currency='eur'), dict(base, Type='adjustment'), dict(base, Net='25')]:
    try:
        mod.movimientos_balance(bad, '2026-11-30')
        raise AssertionError('Debe rechazar fila inválida')
    except ValueError:
        pass

with tempfile.TemporaryDirectory() as tmp:
    hist, source = Path(tmp)/'historico.json', Path(tmp)/'input.csv'
    hist.write_text('[]')
    def run(rows, hasta='2026-11-30'):
        cols = list(dict.fromkeys(k for r in rows for k in r))
        with source.open('w', newline='') as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader(); w.writerows(rows)
        subprocess.run([sys.executable, '-B', str(script), str(source), '--hasta', hasta, '--historico', str(hist)], check=True, capture_output=True)
        return json.loads(hist.read_text())
    # Refund antes del charge en el CSV. El cobro de octubre y su fee sobreviven.
    imported = run([refund, base, fee])
    assert len(imported) == 4
    assert run([refund, base, fee, base]) == imported
    # Otro reembolso parcial del mismo cargo y día no pisa el anterior.
    refund2 = dict(refund, id='txn_refund2', Amount='-5', Net='-5')
    imported2 = run([refund2])
    assert len(imported2) == 5
    assert run([refund2]) == imported2
    assert sum(t['monto'] for t in imported2 if t['stripeTipo'] == 'reembolso') == -15
    assert len(run([base], '2026-10-31')) == 5  # no borra reembolsos ya importados
    # Transición desde unified_payments: reemplaza charge/fee, sin duplicar.
    hist.write_text(json.dumps([{k:v for k,v in t.items() if k != 'stripeBalanceId'} for t in charge]))
    assert len(run([base])) == 2
print('balance_history: OK')
