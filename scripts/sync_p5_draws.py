#!/usr/bin/env python3
"""Incrementally sync official China Sports Lottery P5 results.

The checked-in base history is immutable. New draws are stored separately in
 data/draws-auto.json and appended by the browser only after strict validation.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

# Scheduled by GitHub Actions every 20 minutes; source is the official Sporttery API.
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE_FILE = ROOT / "data/history-front4-export-7798.txt"
AUTO_FILE = ROOT / "data/draws-auto.json"
API = "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://m.lottery.gov.cn/",
}

def request_page(page):
    query = urllib.parse.urlencode({
        "gameNo": "37", "provinceId": "0", "pageSize": "100",
        "isVerify": "1", "pageNo": str(page),
    })
    req = urllib.request.Request(API + "?" + query, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as response:
        raw = response.read().decode("utf-8-sig")
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise RuntimeError("官方接口返回格式不是 JSON 对象")
    return payload

def walk(obj):
    if isinstance(obj, dict):
        yield obj
        for value in obj.values():
            yield from walk(value)
    elif isinstance(obj, list):
        for value in obj:
            yield from walk(value)

def parse_rows(payload):
    found = []
    for item in walk(payload):
        issue = item.get("lotteryDrawNum") or item.get("issue") or item.get("drawNo")
        result = item.get("lotteryDrawResult") or item.get("drawResult") or item.get("result")
        if issue is None or not isinstance(result, str):
            continue
        issue = str(issue).strip()
        digits = re.findall(r"(?<!\d)\d(?!\d)", result)
        if len(digits) == 5:
            number = "".join(digits)
        else:
            compact = re.sub(r"\D", "", result)
            if len(compact) != 5:
                continue
            number = compact
        if not re.fullmatch(r"\d{5,8}", issue):
            continue
        date = item.get("lotteryDrawTime") or item.get("drawDate") or item.get("lotteryDrawDate") or ""
        found.append({"issue": issue, "date": str(date), "number": number})
    unique = {}
    for row in found:
        unique[row["issue"]] = row
    return sorted(unique.values(), key=lambda x: int(x["issue"]))

def main():
    base = [x.strip() for x in BASE_FILE.read_text(encoding="utf-8").splitlines() if re.fullmatch(r"\d{4}", x.strip())]
    if len(base) != 7798:
        raise RuntimeError(f"基础历史文件条数异常：{len(base)}，预期 7798；拒绝同步")
    old = {"draws": []}
    if AUTO_FILE.exists():
        old = json.loads(AUTO_FILE.read_text(encoding="utf-8"))
    old_draws = old.get("draws", [])
    if not isinstance(old_draws, list):
        raise RuntimeError("draws-auto.json 数据结构异常")

    # Read the latest pages. The baseline's final 12-number sequence must be
    # found intact in official data before any new result can be appended.
    official = []
    for page in range(1, 6):
        payload = request_page(page)
        rows = parse_rows(payload)
        if not rows and page == 1:
            raise RuntimeError("官方接口未返回可识别的排列五开奖记录")
        official.extend(rows)
        time.sleep(0.35)
    by_issue = {r["issue"]: r for r in official}
    official = sorted(by_issue.values(), key=lambda x: int(x["issue"]))
    prior_numbers = [str(r.get("number", ""))[:4] for r in old_draws if isinstance(r, dict)]
    anchor = (base + prior_numbers)[-12:]
    anchor_start = None
    values = [r["number"][:4] for r in official]
    for i in range(0, len(values) - len(anchor) + 1):
        if values[i:i+len(anchor)] == anchor:
            anchor_start = i
    if anchor_start is None:
        raise RuntimeError("官方最近开奖记录中找不到基础历史末尾连续12条锚点；为避免错接数据，本次不更新")

    known = {str(r.get("issue")): r for r in old_draws if isinstance(r, dict) and r.get("issue")}
    for row in official[anchor_start + len(anchor):]:
        known[row["issue"]] = row

    merged = sorted(known.values(), key=lambda x: int(str(x["issue"])))
    # Strict duplicate and format checks; only newly issued records after anchor.
    seen = set()
    for row in merged:
        issue, number = str(row.get("issue", "")), str(row.get("number", ""))
        if issue in seen or not re.fullmatch(r"\d{5,8}", issue) or not re.fullmatch(r"\d{5}", number):
            raise RuntimeError("增量记录存在重复期号或号码格式错误；拒绝写入")
        seen.add(issue)
    latest = official[-1] if official else (merged[-1] if merged else None)
    output = {
        "source": "中国体育彩票官方网站",
        "gameNo": "37",
        "updatedAt": (old.get("updatedAt") if old_draws == merged and old.get("updatedAt") else time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())),
        "latestIssue": latest["issue"] if latest else "",
        "latestDate": latest.get("date", "") if latest else "",
        "latestNumber": latest["number"] if latest else "",
        "baseAnchor": base[-12:],
        "draws": merged,
    }
    AUTO_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"同步完成：增量期数 {len(merged)}；最新 {output['latestIssue']} {output['latestNumber']}")
    print(f"数据文件：{AUTO_FILE}")

if __name__ == "__main__":
    main()
