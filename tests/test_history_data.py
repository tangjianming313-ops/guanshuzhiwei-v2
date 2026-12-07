import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "data/history-front4-export-7798.txt"
INDEX = ROOT / "data/history-index.json"
AUTO = ROOT / "data/draws-auto.json"


class HistoryDataIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = [
            line.strip()
            for line in BASE.read_text(encoding="utf-8").splitlines()
            if re.fullmatch(r"\d{4}", line.strip())
        ]
        cls.index = json.loads(INDEX.read_text(encoding="utf-8"))
        cls.auto = json.loads(AUTO.read_text(encoding="utf-8"))
        cls.draws = cls.index["draws"]

    def test_index_schema_and_issue_order(self):
        self.assertEqual(self.index["count"], len(self.draws))
        self.assertGreaterEqual(len(self.draws), len(self.base))
        issues = [row["issue"] for row in self.draws]
        self.assertEqual(len(issues), len(set(issues)))
        self.assertEqual(issues, sorted(issues))
        for row in self.draws:
            self.assertRegex(row["issue"], r"^\d{7}$")
            self.assertRegex(row["date"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertRegex(row["number"], r"^\d{5}$")
            self.assertEqual(row["front4"], row["number"][:4])

    def test_all_baseline_rows_match_official_index(self):
        self.assertEqual(len(self.base), 7798)
        self.assertEqual(self.base, [row["front4"] for row in self.draws[:len(self.base)]])

    def test_auto_increment_is_exact_index_suffix(self):
        self.assertEqual(self.auto["baseAnchor"], self.base[-12:])
        expected = self.draws[len(self.base):]
        self.assertEqual(len(self.auto["draws"]), len(expected))
        for actual, indexed in zip(self.auto["draws"], expected):
            self.assertEqual(actual["issue"], indexed["issue"])
            self.assertEqual(actual["date"], indexed["date"])
            self.assertEqual(actual["number"], indexed["number"])

    def test_latest_metadata_matches_final_draw(self):
        latest = self.draws[-1]
        self.assertEqual(self.index["latestIssue"], latest["issue"])
        self.assertEqual(self.auto["latestIssue"], latest["issue"])
        self.assertEqual(self.auto["latestDate"], latest["date"])
        self.assertEqual(self.auto["latestNumber"], latest["number"])


if __name__ == "__main__":
    unittest.main()
