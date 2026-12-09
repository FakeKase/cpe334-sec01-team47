"""Offline unit tests for deploy/smoke_test.py (the network is mocked).

Run (repo root):  python3 -m unittest discover -s deploy/tests -p 'test_smoke.py'
CI runs it too (.github/workflows/ci-docker.yml).

Covers: public checks pass + login skipped without credentials; a DB that is not
ready fails even if HTTP answers; the session is logged out even if a check fails.
CHANGE ME: if you change the endpoints in smoke_test.py, update `response()` below.
"""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('smoke', Path(__file__).parents[1] / 'smoke_test.py')
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


SHA = 'a' * 40


class SmokeTests(unittest.TestCase):
    def response(self, base, path, data=None, token=None):
        return {
            '/api/health': b'{"status":"ok","commit":"' + SHA.encode() + b'"}',
            '/api/ready': b'{"db":"connected"}',
            '/': b'<html></html>',
            '/api/categories': b'[{"id":1}]',
            '/api/auth/login': b'{"token":"test-session"}',
            '/api/auth/me': b'{"id":1}',
            '/api/auth/logout': b'{}',
        }[path]

    @patch.dict('os.environ', {}, clear=True)
    def test_public_checks_pass_and_skip_optional_login(self):
        with patch.object(smoke, 'request', side_effect=self.response) as req:
            smoke.check('https://demo.test')
            self.assertEqual(req.call_count, 4)

    @patch.dict('os.environ', {}, clear=True)
    def test_db_not_ready_fails_even_when_http_responds(self):
        def disconnected(base, path, **kwargs):
            return b'{"db":"disconnected"}' if path == '/api/ready' else self.response(base, path)
        with patch.object(smoke, 'request', side_effect=disconnected), patch.object(smoke.time, 'sleep'):
            with self.assertRaisesRegex(RuntimeError, '/api/ready'):
                smoke.check('https://demo.test')

    @patch.dict('os.environ', {'SMOKE_EMAIL': 'smoke@example.test', 'SMOKE_PASSWORD': 'test-only'}, clear=True)
    def test_session_is_logged_out_even_if_me_fails(self):
        def broken_me(base, path, data=None, token=None):
            if path == '/api/auth/me':
                raise ValueError('Broken response')
            return self.response(base, path, data, token)
        with patch.object(smoke, 'request', side_effect=broken_me) as req:
            with self.assertRaisesRegex(RuntimeError, 'Login smoke'):
                smoke.check('https://demo.test')
            self.assertEqual(req.call_args.args[1], '/api/auth/logout')

    def check_with(self, health, env):
        def respond(base, path, data=None, token=None):
            return health if path == '/api/health' else self.response(base, path, data, token)
        with patch.dict('os.environ', env, clear=True), patch.object(smoke, 'request', side_effect=respond),                 patch.object(smoke.time, 'sleep'):
            smoke.check('https://demo.test')

    def test_running_commit_must_equal_the_deployed_tag(self):
        running = self.response('', '/api/health')
        self.check_with(running, {'EXPECTED_COMMIT': SHA})
        with self.assertRaisesRegex(RuntimeError, 'commit'):
            self.check_with(running, {'EXPECTED_COMMIT': 'b' * 40})

    def test_missing_commit_fails_a_deploy_but_not_a_rollback_to_an_older_image(self):
        old = b'{"status":"ok"}'
        with self.assertRaisesRegex(RuntimeError, 'commit'):
            self.check_with(old, {'EXPECTED_COMMIT': SHA})
        self.check_with(old, {'EXPECTED_COMMIT': SHA, 'ROLLBACK': 'true'})
        with self.assertRaisesRegex(RuntimeError, 'commit'):
            self.check_with(b'{"status":"ok","commit":"unknown"}', {'EXPECTED_COMMIT': SHA, 'ROLLBACK': 'true'})


if __name__ == '__main__':
    unittest.main()
