"""Run with: python -m unittest discover -s tests -v"""
import json
from pathlib import Path
import sys
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import create_server
from simulation import DEFAULTS, compare, normalize, simulate


class ModelTests(unittest.TestCase):
    def test_original_baseline(self):
        result = simulate()
        self.assertEqual(result['completed'], 50)
        self.assertAlmostEqual(result['avgWip'], 7.520833333333333)
        self.assertAlmostEqual(result['avgFlow'] / 60, 8.198333333333332)
        self.assertEqual(result['constraints'], [1])
        self.assertTrue(result['conserved'])

    def test_fixture_improvement(self):
        data = compare({'fixture': True, 'pull': True, 'limit': 5}, {})
        before, after = data['baseline'], data['experiment']
        self.assertEqual(after['completed'], 70)
        self.assertLess(after['avgWip'], before['avgWip'])
        self.assertLessEqual(after['peakWip'], 5)
        self.assertFalse(after['releaseLimited'])

    def test_parallel_assembly_moves_constraint(self):
        self.assertEqual(simulate({'parallel': True})['constraints'], [2])

    def test_release_limit_can_reduce_output(self):
        result = compare({'pull': True, 'limit': 1}, {})['experiment']
        self.assertEqual(result['peakWip'], 1)
        self.assertTrue(result['releaseLimited'])
        self.assertLess(result['completed'], 50)

    def test_faster_preparation_does_not_fix_assembly(self):
        result = simulate({'times': [10, 70, 40]})
        self.assertEqual(result['constraints'], [1])
        self.assertLessEqual(result['completed'], 51)

    def test_zero_buffer_means_direct_handoff(self):
        result = simulate({'buffer': 0})
        self.assertEqual(result['avgQueues'], [0, 0])
        self.assertTrue(result['conserved'])

    def test_repeatable_variation(self):
        self.assertEqual(simulate({'variation': True}), simulate({'variation': True}))

    def test_invalid_configuration_and_bounds(self):
        self.assertRaises(ValueError, normalize, [])
        self.assertRaises(ValueError, normalize, {'pull': 'yes'})
        self.assertEqual(normalize({'times': [-1, 999], 'buffer': 99})['times'], [10, 180, 40])
        self.assertEqual(normalize({'buffer': 99})['buffer'], 20)

    def test_conservation_and_limits_across_192_scenarios(self):
        for buffer in (0, 1, 6, 20):
            for limit in (1, 2, 5, 20):
                for parallel in (False, True):
                    for variation in (False, True):
                        for arrival in (10, 72, 180):
                            with self.subTest(buffer=buffer, limit=limit, parallel=parallel,
                                              variation=variation, arrival=arrival):
                                result = simulate(dict(buffer=buffer, pull=True, limit=limit,
                                                       parallel=parallel, variation=variation,
                                                       arrival=arrival))
                                self.assertTrue(result['conserved'])
                                self.assertLessEqual(result['peakWip'], limit)
                                for frame in result['snapshots']:
                                    self.assertTrue(all(n <= buffer for n in frame['queues']))
                                for u, b in zip(result['utilization'], result['blockedPct']):
                                    self.assertLessEqual(u + b, 100.000001)


class BackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = create_server(0)
        cls.worker = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.worker.start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.worker.join(2)

    def get(self, path):
        with urlopen(self.base + path, timeout=10) as response:
            return response.status, response.headers, response.read()

    def post(self, path, payload, content_type='application/json'):
        request = Request(self.base + path, json.dumps(payload).encode(),
                          {'Content-Type': content_type}, method='POST')
        with urlopen(request, timeout=10) as response:
            return response.status, json.load(response)

    def test_page_and_all_frontend_assets(self):
        for route in ('/', '/static/app.js', '/static/config.js', '/static/style.css'):
            status, headers, body = self.get(route)
            self.assertEqual(status, 200)
            self.assertGreater(len(body), 100)
        self.assertIn(b'/static/app.js', self.get('/')[2])

    def test_health_and_simulation_endpoint(self):
        self.assertTrue(json.loads(self.get('/api/health')[2])['ok'])
        self.assertEqual(self.post('/api/simulate', {})[1]['completed'], 50)

    def test_compare_endpoint(self):
        _, payload = self.post('/api/compare', {'config': {'fixture': True, 'pull': True}, 'baseline': {}})
        self.assertEqual(payload['experiment']['completed'], 70)
        self.assertEqual(payload['baseline']['completed'], 50)

    def test_invalid_requests_are_reported(self):
        for payload in ([], {'config': []}, {'config': {'pull': 'invalid'}}):
            with self.assertRaises(HTTPError) as error:
                self.post('/api/compare', payload)
            self.assertEqual(error.exception.code, 400)
        with self.assertRaises(HTTPError) as error:
            self.post('/api/simulate', {}, 'text/plain')
        self.assertEqual(error.exception.code, 415)

    def test_source_files_are_not_served(self):
        for route in ('/app.py', '/simulation.py', '/../app.py', '/static/../app.py'):
            with self.assertRaises(HTTPError) as error:
                self.get(route)
            self.assertEqual(error.exception.code, 404)


if __name__ == '__main__':
    unittest.main()
