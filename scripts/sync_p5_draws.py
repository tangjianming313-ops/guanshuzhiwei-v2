#!/usr/bin/env python3
"""Sync P5 results from the public, automatically refreshed 17500.cn mirror.

The upstream mirror publishes the complete five-digit draw history as CSV.
This script verifies the feed against the V2 baseline before appending anything.
"""
import csv
import io
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE_FILE = ROOT / "data/history-front4-export-7798.txt"
AUTO_FILE = ROOT / "data/draws-auto.json"
INDEX_FILE = ROOT / "data/history-index.json"
SOURCE_URL = "https://raw.githubusercontent.com/BrookeMa/pl5-data/main/pl5_5digit.csv"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; GuanshuZhiwei-P5-Sync/1.0)",
    "Accept": "text/csv,text/plain,*/*",
}

def fetch_source():
    req = urllib.request.Request(SOURCE_URL, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as response:
        raw = response.read().decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(raw))
    required = {"period", "date", "winningNumber"}
    if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
        raise RuntimeError("第三方 CSV 字段不符合约定，拒绝更新")
    rows = []
    for row in reader:
        issue = str(row.get("period", "")).strip()
        date = str(row.get("date", "")).strip()
        number = str(row.get("winningNumber", "")).strip()
        if not re.fullmatch(r"\d{7}", issue):
            raise RuntimeError("来源出现无效期号，拒绝更新")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            raise RuntimeError("来源出现无效开奖日期，拒绝更新")
        if not re.fullmatch(r"\d{5}", number):
            raise RuntimeError("来源出现无效5位开奖号码，拒绝更新")
        rows.append({"issue": issue, "date": date, "number": number})
    if len(rows) < 7000:
        raise RuntimeError(f"来源记录不足：{len(rows)}，拒绝更新")
    issues = [r["issue"] for r in rows]
    if len(set(issues)) != len(issues):
        raise RuntimeError("来源存在重复期号，拒绝更新")
    if issues != sorted(issues):
        raise RuntimeError("来源期号不是严格升序，拒绝更新")
    return rows

def main():
    base = [x.strip() for x in BASE_FILE.read_text(encoding="utf-8").splitlines()
            if re.fullmatch(r"\d{4}", x.strip())]
    if len(base) != 7798:
        raise RuntimeError(f"基础历史文件条数异常：{len(base)}，预期 7798；拒绝同步")

    source = fetch_source()
    source_front4 = [r["number"][:4] for r in source]
    if len(source) < len(base):
        raise RuntimeError("官方来源记录少于网站基础历史，拒绝同步")
    mismatches = [
        (i, base[i], source_front4[i], source[i]["issue"])
        for i in range(len(base)) if base[i] != source_front4[i]
    ]
    if mismatches:
        sample = mismatches[:5]
        raise RuntimeError(f"基础历史与官方来源逐期对照失败：{sample}；拒绝覆盖")

    # The full index is authoritative for history, dates and issue labels.
    index_output = {
        "source": "BrookeMa/pl5-data public mirror of 17500.cn",
        "sourceUrl": SOURCE_URL,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(source),
        "firstIssue": source[0]["issue"],
        "latestIssue": source[-1]["issue"],
        "draws": [
            {**row, "front4": row["number"][:4]}
            for row in source
        ],
    }

    # Keep the existing 7,798-row text baseline unchanged. Everything after
    # that verified prefix is the official, issue-labelled incremental tail.
    incremental = source[len(base):]
    latest = source[-1]
    auto_output = {
        "source": "17500.cn 排列五历史数据镜像（GitHub 自动同步）",
        "sourceUrl": SOURCE_URL,
        "game": "排列五",
        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "latestIssue": latest["issue"],
        "latestDate": latest["date"],
        "latestNumber": latest["number"],
        "baseAnchor": base[-12:],
        "draws": incremental,
    }

    INDEX_FILE.write_text(
        json.dumps(index_output, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    AUTO_FILE.write_text(
        json.dumps(auto_output, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"官方历史核验通过：基础 {len(base)} 条 + 增量 {len(incremental)} 条 = {len(source)} 条")
    print(f"最新开奖：{latest['issue']} {latest['date']} {latest['number']}")
    print(f"来源：{SOURCE_URL}")
if __name__ == "__main__":
    main()
