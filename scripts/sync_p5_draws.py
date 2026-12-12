#!/usr/bin/env python3
"""Sync P5 results from the public, automatically refreshed 17500.cn mirror.

The upstream mirror publishes the complete five-digit draw history as CSV.
This script verifies the feed against the V2 baseline before appending anything.
"""
import csv
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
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
    # Bypass short-lived raw-content caches and retry transient failures.
    last_error = None
    raw = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                SOURCE_URL + f"?_sync={int(time.time())}",
                headers={**HEADERS, "Cache-Control": "no-cache"},
            )
            with urllib.request.urlopen(req, timeout=30) as response:
                raw = response.read().decode("utf-8-sig")
            break
        except Exception as exc:
            last_error = exc
            if attempt < 3:
                time.sleep(20 * (attempt + 1))
    if raw is None:
        raise RuntimeError(f"开奖数据源连续请求失败：{last_error}")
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


def fetch_official_recent():
    """Fetch recent P5 draws from the China Sports Lottery public API."""
    url = (
        "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry"
        "?gameNo=37&provinceId=0&pageSize=100&isVerify=1&pageNo=1"
    )
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
        ),
        "Accept": "application/json",
        "Referer": "https://m.lottery.gov.cn/",
        "Cache-Control": "no-cache",
    }
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=25) as response:
        payload = json.loads(response.read().decode("utf-8"))
    items = payload.get("value", {}).get("list", [])
    if not items:
        raise RuntimeError("体彩官方接口未返回排列五历史记录")
    rows = []
    for item in items:
        period = str(item.get("lotteryDrawNum", "")).strip()
        draw_time = str(item.get("lotteryDrawTime", "")).strip()
        draw_date = draw_time[:10]
        number = "".join(str(item.get("lotteryDrawResult", "")).split())
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", draw_date):
            raise RuntimeError("体彩官方接口返回无效开奖日期")
        if re.fullmatch(r"\d{7}", period):
            issue = period
        elif re.fullmatch(r"\d{5}", period):
            issue = f"{draw_date[:4]}{int(period[-3:]):03d}"
        else:
            raise RuntimeError(f"体彩官方接口返回无效期号：{period}")
        if not re.fullmatch(r"\d{5}", number):
            raise RuntimeError(f"体彩官方接口返回无效开奖号码：{number}")
        rows.append({"issue": issue, "date": draw_date, "number": number})
    rows.sort(key=lambda row: row["issue"])
    if len({row["issue"] for row in rows}) != len(rows):
        raise RuntimeError("体彩官方接口存在重复期号")
    return rows

def fetch_public_recent():
    """Fetch recent P5 draws from a secondary public JSON feed."""
    url = (
        "https://api.huiniao.top/interface/home/lotteryHistory"
        "?type=plw&page=1&limit=100"
    )
    req = urllib.request.Request(url, headers={
        "User-Agent": HEADERS["User-Agent"],
        "Accept": "application/json",
        "Cache-Control": "no-cache",
    })
    with urllib.request.urlopen(req, timeout=25) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if payload.get("code") != 1:
        raise RuntimeError(f"备用公开接口返回异常：{payload.get('info')}")
    data = payload.get("data", {})
    items = data.get("data", {}).get("list", [])
    if not items:
        raise RuntimeError("备用公开接口没有返回排列五记录")
    rows = []
    for item in items:
        period = str(item.get("code", "")).strip()
        draw_date = str(item.get("day", "")).strip()
        digits = [item.get(key) for key in ("one", "two", "three", "four", "five")]
        if not re.fullmatch(r"\\d{4}-\\d{2}-\\d{2}", draw_date):
            raise RuntimeError("备用公开接口返回无效开奖日期")
        if not re.fullmatch(r"\\d{5}", period):
            raise RuntimeError(f"备用公开接口返回无效期号：{period}")
        if any(value is None or not str(value).isdigit() for value in digits):
            raise RuntimeError(f"备用公开接口返回不完整开奖号码：{item}")
        number = "".join(str(value) for value in digits)
        issue = f"{draw_date[:4]}{int(period[-3:]):03d}"
        rows.append({"issue": issue, "date": draw_date, "number": number})
    if len({row["issue"] for row in rows}) != len(rows):
        raise RuntimeError("备用公开接口存在重复期号")
    return sorted(rows, key=lambda row: row["issue"])


def merge_official_recent(source):
    """Prefer the official API; use a public secondary feed only as fallback."""
    try:
        recent = fetch_official_recent()
        source_name = "官方体彩接口"
    except Exception as official_error:
        print(f"体彩官方接口暂不可用：{official_error}")
        try:
            recent = fetch_public_recent()
            source_name = "备用公开接口"
        except Exception as fallback_error:
            print(f"备用公开接口也不可用：{fallback_error}")
            return source
    by_issue = {row["issue"]: row for row in source}
    for row in recent:
        existing = by_issue.get(row["issue"])
        if existing and existing != row:
            raise RuntimeError(
                f"{source_name}与主镜像逐期数据不一致：{row['issue']} "
                f"{existing} != {row}"
            )
        by_issue[row["issue"]] = row
    merged = sorted(by_issue.values(), key=lambda row: row["issue"])
    if merged[-1]["issue"] > source[-1]["issue"]:
        print(
            f"{source_name}补齐镜像滞后数据：{source[-1]['issue']} "
            f"-> {merged[-1]['issue']}"
        )
    return merged


def main():
    base = [x.strip() for x in BASE_FILE.read_text(encoding="utf-8").splitlines()
            if re.fullmatch(r"\d{4}", x.strip())]
    if len(base) != 7798:
        raise RuntimeError(f"基础历史文件条数异常：{len(base)}，预期 7798；拒绝同步")

    old_index = json.loads(INDEX_FILE.read_text(encoding="utf-8")) if INDEX_FILE.exists() else {}
    old_auto = json.loads(AUTO_FILE.read_text(encoding="utf-8")) if AUTO_FILE.exists() else {}
    source = merge_official_recent(fetch_source())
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
    index_draws = [{**row, "front4": row["number"][:4]} for row in source]
    index_same = old_index.get("draws") == index_draws
    index_output = {
        "source": "BrookeMa/pl5-data public mirror of 17500.cn",
        "sourceUrl": SOURCE_URL,
        "generatedAt": old_index.get("generatedAt") if index_same else time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(source),
        "firstIssue": source[0]["issue"],
        "latestIssue": source[-1]["issue"],
        "draws": index_draws,
    }

    # Keep the existing 7,798-row text baseline unchanged. Everything after
    # that verified prefix is the issue-labelled incremental tail.
    incremental = source[len(base):]
    latest = source[-1]
    # Do not report a green sync while the upstream feed is still on yesterday's draw.
    # P5 draws are normally published around 21:25 China time; allow a short delay.
    china_now = datetime.now(ZoneInfo("Asia/Shanghai"))
    expected_date = None
    if china_now.hour >= 22 and (china_now.hour > 22 or china_now.minute >= 15):
        expected_date = china_now.date()
    elif china_now.hour < 2:
        expected_date = china_now.date() - timedelta(days=1)
    if expected_date and latest["date"] < expected_date.isoformat():
        raise RuntimeError(
            f"上游开奖数据尚未更新：最新为 {latest['issue']} / {latest['date']}，"
            f"当前应至少包含 {expected_date.isoformat()} 的开奖；保留旧数据并标记同步失败"
        )
    auto_same = (
        old_auto.get("draws") == incremental
        and old_auto.get("latestIssue") == latest["issue"]
        and old_auto.get("latestNumber") == latest["number"]
        and old_auto.get("latestDate") == latest["date"]
    )
    auto_output = {
        "source": "17500.cn 排列五历史数据镜像（GitHub 自动同步）",
        "sourceUrl": SOURCE_URL,
        "game": "排列五",
        "updatedAt": old_auto.get("updatedAt") if auto_same else time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "latestIssue": latest["issue"],
        "latestDate": latest["date"],
        "latestNumber": latest["number"],
        "baseAnchor": base[-12:],
        "draws": incremental,
    }

    index_text = json.dumps(index_output, ensure_ascii=False, indent=2) + "\n"
    auto_text = json.dumps(auto_output, ensure_ascii=False, indent=2) + "\n"
    if not INDEX_FILE.exists() or INDEX_FILE.read_text(encoding="utf-8") != index_text:
        INDEX_FILE.write_text(index_text, encoding="utf-8")
    if not AUTO_FILE.exists() or AUTO_FILE.read_text(encoding="utf-8") != auto_text:
        AUTO_FILE.write_text(auto_text, encoding="utf-8")
    print(f"官方历史核验通过：基础 {len(base)} 条 + 增量 {len(incremental)} 条 = {len(source)} 条")
    print(f"最新开奖：{latest['issue']} {latest['date']} {latest['number']}")
    print(f"来源：{SOURCE_URL}")
if __name__ == "__main__":
    main()
