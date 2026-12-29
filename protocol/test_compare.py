import unittest, json
from h3 import ROOT, compare


class Comparison(unittest.TestCase):
    def setUp(self):
        self.ref = json.loads((ROOT / "reports/trace.json").read_text())
        self.h3 = json.loads((ROOT / "reports/http3.json").read_text())["results"]
        for reply in self.h3:
            reply.pop("scenario")
            reply.pop("compared_versions")

    def test_body(self):
        self.h3[0]["body"] = "different"
        with self.assertRaises(ValueError):
            compare(self.h3, self.ref)

    def test_separate_streams(self):
        self.h3[1]["stream"] = self.h3[0]["stream"]
        with self.assertRaises(ValueError):
            compare(self.h3, self.ref)

    def test_control(self):
        self.assertEqual(len(compare(self.h3, self.ref)["results"]), 4)
