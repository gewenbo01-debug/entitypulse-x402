#!/usr/bin/env python3
"""
Build a compact, zero-dependency gzipped JSON index from official government sanctions lists:
1. US Treasury OFAC SDN (SDN.CSV + ALT.CSV)
2. United Nations Security Council Consolidated List (consolidated.xml)

Extracts names, aliases, entity types, sanctions programs, and Digital Currency Addresses
(ETH/Base/Arbitrum/BSC 0x..., BTC, TRX, SOL, XMR, LTC) into data/sanctions-index.json.gz.
"""

import csv
import gzip
import io
import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "data" / "sanctions-index.json.gz"

OFAC_SDN_URL = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV"
OFAC_ALT_URL = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV"
UN_XML_URL = "https://scsanctions.un.org/resources/xml/en/consolidated.xml"

CRYPTO_RE = re.compile(
    r"Digital Currency Address\s*-\s*([A-Z0-9]+)\s+([A-Za-z0-9:_-]{20,80})",
    re.IGNORECASE,
)


def fetch_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "EntityPulse-SanctionsBuilder/1.1"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def norm_text(s: str) -> str:
    s = (s or "").lower().strip()
    s = re.sub(r"[^\w\s]", " ", s, flags=re.UNICODE)
    return re.sub(r"\s+", " ", s).strip()


def clean_cell(val: str) -> str:
    v = (val or "").strip()
    return "" if v == "-0-" else v


def parse_ofac(sdn_text: str, alt_text: str):
    by_id = {}
    for row in csv.reader(io.StringIO(sdn_text)):
        if len(row) < 12:
            continue
        ent_num = clean_cell(row[0])
        name = clean_cell(row[1])
        sdn_type = clean_cell(row[2]) or "entity"
        program = clean_cell(row[3])
        remarks = clean_cell(row[11])
        if not ent_num or not name:
            continue
        wallets = []
        for asset, addr in CRYPTO_RE.findall(remarks):
            wallets.append({"asset": asset.upper(), "address": addr.strip()})
        by_id[ent_num] = {
            "id": f"OFAC-{ent_num}",
            "src": "OFAC_SDN",
            "name": name,
            "type": sdn_type.lower(),
            "prog": program,
            "aliases": [],
            "wallets": wallets,
        }

    for row in csv.reader(io.StringIO(alt_text)):
        if len(row) < 4:
            continue
        ent_num = clean_cell(row[0])
        alt_name = clean_cell(row[3])
        if ent_num in by_id and alt_name and alt_name != by_id[ent_num]["name"]:
            aliases = by_id[ent_num]["aliases"]
            if len(aliases) < 12 and alt_name not in aliases:
                aliases.append(alt_name)

    return list(by_id.values())


def parse_un(xml_bytes: bytes):
    root = ET.fromstring(xml_bytes)
    entries = []

    def text_of(node, tag):
        el = node.find(tag)
        return (el.text or "").strip() if el is not None and el.text else ""

    for ind in root.findall(".//INDIVIDUAL"):
        ref = text_of(ind, "REFERENCE_NUMBER") or text_of(ind, "DATAID")
        parts = [
            text_of(ind, "FIRST_NAME"),
            text_of(ind, "SECOND_NAME"),
            text_of(ind, "THIRD_NAME"),
            text_of(ind, "FOURTH_NAME"),
        ]
        name = " ".join(p for p in parts if p).strip()
        if not name:
            continue
        aliases = []
        for al in ind.findall("./INDIVIDUAL_ALIAS/ALIAS_NAME"):
            if al.text and al.text.strip() and al.text.strip() != name and len(aliases) < 10:
                aliases.append(al.text.strip())
        prog = text_of(ind, "UN_LIST_TYPE") or "UN_CONSOLIDATED"
        entries.append({
            "id": f"UN-{ref}",
            "src": "UN_SC",
            "name": name,
            "type": "individual",
            "prog": prog,
            "aliases": aliases,
            "wallets": [],
        })

    for ent in root.findall(".//ENTITY"):
        ref = text_of(ent, "REFERENCE_NUMBER") or text_of(ent, "DATAID")
        name = text_of(ent, "FIRST_NAME")
        if not name:
            continue
        aliases = []
        for al in ent.findall("./ENTITY_ALIAS/ALIAS_NAME"):
            if al.text and al.text.strip() and al.text.strip() != name and len(aliases) < 10:
                aliases.append(al.text.strip())
        prog = text_of(ent, "UN_LIST_TYPE") or "UN_CONSOLIDATED"
        entries.append({
            "id": f"UN-{ref}",
            "src": "UN_SC",
            "name": name,
            "type": "entity",
            "prog": prog,
            "aliases": aliases,
            "wallets": [],
        })

    return entries


def main():
    print("Fetching OFAC SDN.CSV...")
    sdn_text = fetch_bytes(OFAC_SDN_URL).decode("utf-8", errors="replace")
    print("Fetching OFAC ALT.CSV...")
    alt_text = fetch_bytes(OFAC_ALT_URL).decode("utf-8", errors="replace")
    print("Fetching UN consolidated.xml...")
    un_xml = fetch_bytes(UN_XML_URL)

    ofac_entries = parse_ofac(sdn_text, alt_text)
    un_entries = parse_un(un_xml)
    all_entries = ofac_entries + un_entries

    wallet_count = sum(len(e["wallets"]) for e in all_entries)
    payload = {
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "sources": {
            "OFAC_SDN": OFAC_SDN_URL,
            "OFAC_ALT": OFAC_ALT_URL,
            "UN_CONSOLIDATED": UN_XML_URL,
        },
        "counts": {
            "ofac": len(ofac_entries),
            "un": len(un_entries),
            "total": len(all_entries),
            "wallets": wallet_count,
        },
        "entries": all_entries,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    with gzip.open(OUT_PATH, "wb", compresslevel=9) as f:
        f.write(raw)

    gz_size = OUT_PATH.stat().st_size
    print(f"Wrote {OUT_PATH} ({gz_size:,} bytes gz, {len(raw):,} bytes raw)")
    print("Counts:", payload["counts"])


if __name__ == "__main__":
    main()
