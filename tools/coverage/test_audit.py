import copy
import json
import unittest
import audit


class Omissions(unittest.TestCase):
    def setUp(self):
        self.reg=json.loads(audit.REGISTER.read_text())
        self.source=copy.deepcopy(self.reg["discovery"])
        self.keys=audit.launcher()

    def check(self):
        return audit.check(self.reg,self.source,self.keys)

    def test_current(self):
        self.assertEqual(self.check(),[])

    def test_every_issue(self):
        for item in audit.OWNERS:
            with self.subTest(item=item):
                ref=self.reg["owners"].pop(item)
                self.assertTrue(self.check())
                self.reg["owners"][item]=ref

    def test_original_and_remix(self):
        for entry in list(self.keys):
            self.keys.remove(entry)
            self.assertTrue(self.check())
            self.keys.append(entry)

    def test_every_discovery_source(self):
        for key,items in self.source.items():
            with self.subTest(key=key):
                item=items.pop()
                self.assertTrue(self.check())
                items.append("new-unmapped-item")
                self.assertTrue(self.check())
                items[-1]=item

    def test_addition_even_after_blind_refresh(self):
        self.source["catalogue"].append("unknown")
        self.reg["discovery"]=copy.deepcopy(self.source)
        self.assertTrue(self.check())

    def test_repository(self):
        self.assertTrue(audit.check(self.reg,self.source,self.keys,self.reg["repos"]+["app-composer-next"]))


if __name__=="__main__":
    unittest.main()
