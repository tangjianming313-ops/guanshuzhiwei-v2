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
        if not re.fullmatch(r"\\d{7}", issue):
            raise RuntimeError("来源出现无效期号，拒绝更新")
        if not re.fullmatch(r"\\d{4}-\\d{2}-\\d{2}", date):
            raise RuntimeError("来源出现无效开奖日期，拒绝更新")
        if not re.fullmatch(r"\\d{5}", number):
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
            if re.fullmatch(r"\\d{4}", x.strip())]
    if len(base) != 7798:
        raise RuntimeError(f"基础历史文件条数异常：{len(base)}，预期 7798；拒绝同步")

    old = json.loads(AUTO_FILE.read_text(encoding="utf-8")) if AUTO_FILE.exists() else {"draws": []}
    old_draws = old.get("draws", [])
    if not isinstance(old_draws, list):
        raise RuntimeError("自动数据结构异常，拒绝更新")

    source = fetch_source()
    source_front4 = [r["number"][:4] for r in source]
    anchor = (base + [str(r.get("number", ""))[:4] for r in old_draws])[-12:]
    anchor_start = None
    for i in range(len(source_front4) - len(anchor) + 1):
        if source_front4[i:i + len(anchor)] == anchor:
            anchor_start = i
    if anchor_start is None:
        raise RuntimeError("第三方数据无法与网站现有历史连续12期对齐，拒绝更新")

    new_rows = source[anchor_start + len(anchor):]
    old_by_issue = {str(r["issue"]): r for r in old_draws if isinstance(r, dict) and r.get("issue")}
    for row in new_rows:
        old_by_issue[row["issue"]] = row
    merged = sorted(old_by_issue.values(), key=lambda r: int(str(r["issue"])))

    seen = set()
    previous = 0
    for row in merged:
        issue, number = str(row.get("issue", "")), str(row.get("number", ""))
        if not re.fullmatch(r"\\d{7}", issue) or not re.fullmatch(r"\\d{5}", number):
            raise RuntimeError("增量记录格式异常，拒绝写入")
        if issue in seen or int(issue) <= previous:
            raise RuntimeError("增量记录期号重复或倒序，拒绝写入")
        seen.add(issue)
        previous = int(issue)

    latest = source[-1]
    output = {
        "source": "17500.cn 排列五历史数据镜像（GitHub 自动同步）",
        "sourceUrl": SOURCE_URL,
        "game": "排列五",
        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "latestIssue": latest["issue"],
        "latestDate": latest["date"],
        "latestNumber": latest["number"],
        "baseAnchor": base[-12:],
        "draws": merged,
    }
    AUTO_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
    print(f"同步成功：新增/累计增量 {len(merged)} 条；最新 {latest['issue']} {latest['date']} {latest['number']}")
    print(f"数据来源：{SOURCE_URL}")

if __name__ == "__main__":
    main()
