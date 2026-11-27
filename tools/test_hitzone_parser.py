import copy
import re
import unittest
from build_database import parse_monster_details, is_hitzone_numeric_cell, is_hitzone_data_row, protect_reviewed_monster_hitzones


def pages(*body):
    head = [""] * 19
    head[1:4] = ["시험", "시험", "부위"]
    return [{"url": "https://example.invalid/monster/meat_d.htm", "tables": [{"rows": [head, *body]}]}]


def row(part, cells):
    r = [""] * 19
    r[3] = part
    r[4:14] = cells
    return r


class HitzoneParserTest(unittest.TestCase):
    def test_legacy_failure_reproduced(self):
        vals = ["23 / 40", "27 / 45", "30 / 55", "20 / 30", "0 / 5", "5 / 10", "10 / 5", "60", "-", "-"]
        self.assertLess(sum(bool(re.fullmatch(r"-?\d+", x)) for x in vals), 5)
        p = parse_monster_details(pages(row("머리", vals)))[0]["parts"][0]
        self.assertEqual(list(p.values())[1:], vals)

    def test_plain(self):
        v = ["160", "150", "50", "10", "10", "25", "25", "30", "0", "100"]
        self.assertEqual(list(parse_monster_details(pages(row("머리약점", v)))[0]["parts"][0].values())[1:], v)

    def test_space_compounds(self):
        v = ["10 20 75", "17 30 75", "10 30 56", "10 0 20", "10 0 20", "20 10 35", "20 10 35", "30 15 40", "-", "-"]
        self.assertEqual(list(parse_monster_details(pages(row("머리", v)))[0]["parts"][0].values())[1:], v)

    def test_parentheses(self):
        v = ["70(85)", "75(80)", "60(70)", "5(10)", "10(15)", "5(10)", "15(20)", "30", "-", "-"]
        self.assertEqual(len(parse_monster_details(pages(row("머리", v)))[0]["parts"]), 1)

    def test_unknown(self):
        self.assertTrue(is_hitzone_numeric_cell("35 / ?"))
        self.assertTrue(is_hitzone_numeric_cell("? / 35"))
        self.assertFalse(is_hitzone_numeric_cell("?"))
        self.assertFalse(is_hitzone_numeric_cell("-"))
        self.assertFalse(is_hitzone_numeric_cell("35abc"))
        self.assertFalse(is_hitzone_numeric_cell("35(20"))
        v = ["30 / 15", "30 / 15", "25 / ?", "15 / 10", "5 / 5", "?", "-", "?", "-", "-"]
        self.assertEqual(len(parse_monster_details(pages(row("팔", v)))[0]["parts"]), 1)

    def test_zero_fullwidth(self):
        self.assertTrue(is_hitzone_numeric_cell("0"))
        self.assertTrue(is_hitzone_numeric_cell("0／10"))
        self.assertTrue(is_hitzone_numeric_cell("10（20）"))

    def test_reject_text(self):
        v = ["부위", "35 / 40", "35 / 45", "35 / 45", "0 / 5", "0 / 5", "0 / 5", "20 / 25", "-", "-"]
        self.assertFalse(is_hitzone_data_row(v))
        self.assertFalse(is_hitzone_data_row(["30 / 40"] * 4 + ["?"] * 6))

    def test_status_meta_short(self):
        r = row("머리", ["50"] * 10)
        r[1:3] = ["기본 체력", "2000"]
        r[14:19] = ["독", "60(150)", "100", "50", "300"]
        m = parse_monster_details(pages(["짧음"], r))[0]
        self.assertEqual(m["meta"], {"baseHp": "2000"})
        self.assertEqual(m["statuses"][0]["status"], "독")
        self.assertEqual(len(m["parts"]), 1)

    def test_publish_preserves_audit(self):
        old = [{"id":"1", "name":"시험", "parts":[{"part":"머리"}], "hitzoneAuditStatus":"부분 검증"}]
        new = copy.deepcopy(old)
        del new[0]["hitzoneAuditStatus"]
        protect_reviewed_monster_hitzones(old, new)
        self.assertEqual(new, old)

    def test_publish_blocks_reviewed_change(self):
        old = [{"id":"1", "name":"시험", "parts":[{"part":"머리"}], "hitzoneAuditStatus":"부분 검증"}]
        new = [{"id":"1", "name":"시험", "parts":[]}]
        with self.assertRaisesRegex(ValueError, "reviewed parts differ"):
            protect_reviewed_monster_hitzones(old, new)

    def test_publish_blocks_roster_loss(self):
        with self.assertRaisesRegex(ValueError, "missing monster"):
            protect_reviewed_monster_hitzones([{"id":"1", "name":"시험"}], [])

    def test_publish_blocks_duplicate(self):
        with self.assertRaisesRegex(ValueError, "duplicate monster ID"):
            protect_reviewed_monster_hitzones([], [{"id":"1"}, {"id":"1"}])


if __name__ == "__main__":
    unittest.main()
