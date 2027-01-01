"""A stand-in for a Python app that follows the network, such as an indexer.

`rehearse` runs it before and after the upgrade. It exits 0 only if it can still do the two
things it relies on: decode a ledger, and read events.
"""

import os
import sys
import time
from importlib.metadata import version
from urllib.request import Request, urlopen

from stellar_sdk import Keypair, SorobanServer, stellar_xdr

rpc_url = os.environ["STELLAR_RPC_URL"]
friendbot_url = os.environ["STELLAR_FRIENDBOT_URL"]
sequence = int(os.environ["PREFLIGHT_LEDGER"])
protocol = int(os.environ["PREFLIGHT_PROTOCOL"])

print(f"stellar-sdk {version('stellar-sdk')}, checking ledger {sequence}")

with SorobanServer(rpc_url) as server:
    # 1. Events. Funding a new account makes one, so there is something to read.
    fund = f"{friendbot_url}?addr={Keypair.random().public_key}"
    # Some friendbots refuse Python's default user agent.
    urlopen(Request(fund, headers={"User-Agent": "upgrade-preflight"}), timeout=60).close()
    for _ in range(30):
        events = server.get_events(start_ledger=sequence, limit=5).events
        if events:
            break
        time.sleep(1)
    if not events:
        sys.exit("RPC returned no events, so reading them was not checked.")
    print(f"Read {len(events)} event(s).")

    # 2. A ledger closed on the protocol the network is on now, decoded from XDR.
    ledger = server.get_ledgers(start_ledger=sequence, limit=1).ledgers[0]
    entry = stellar_xdr.LedgerHeaderHistoryEntry.from_xdr(ledger.header_xdr)
    stellar_xdr.LedgerCloseMeta.from_xdr(ledger.metadata_xdr)
    decoded = entry.header.ledger_version.uint32
    if decoded != protocol:
        sys.exit(f"Decoded protocol {decoded} from ledger {sequence}, expected {protocol}.")
    print(f"Read and decoded ledger {ledger.sequence}, protocol {decoded}.")
