import unittest,json
from pathlib import Path
from resource_data import validate_data
from resource_policy import supported,DATA_PATH,ELEMENT_PATHS,MIN_ENGINE_CODE
class DataTest(unittest.TestCase):
    def test_real_data(self):
        raw=(Path(__file__).resolve().parents[2]/DATA_PATH).read_bytes()
        validate_data(raw)
        for p in ELEMENT_PATHS|{DATA_PATH}:
            self.assertTrue(supported(p,MIN_ENGINE_CODE))
            self.assertFalse(supported(p,MIN_ENGINE_CODE-1))
        self.assertFalse(supported("assets/elements/未知.webp",MIN_ENGINE_CODE))
        j=json.loads(raw);j["templates"][0]["effect"]="<script>"
        with self.assertRaises(ValueError):validate_data(json.dumps(j).encode())
if __name__=="__main__":unittest.main()
