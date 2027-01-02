import importlib.util
import json
import pathlib
import threading
import unittest
import urllib.error
import urllib.request
from unittest import mock

MODULE_PATH = pathlib.Path(__file__).with_name("ej_nexus_agent.py")
SPEC = importlib.util.spec_from_file_location("ej_nexus_agent", MODULE_PATH)
agent = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(agent)


class LocalOfflinePilotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original_port = agent.LOCAL_BRIDGE_PORT
        cls.server = agent.ThreadingHTTPServer((agent.LOCAL_BRIDGE_HOST, 0), agent.LocalBridgeHandler)
        agent.LOCAL_BRIDGE_PORT = cls.server.server_port
        cls.token = "test-local-pilot-token"
        cls.server.bridge_token = cls.token
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=3)
        agent.LOCAL_BRIDGE_PORT = cls.original_port

    def call_local(self, path, method="GET", body=None, token=None, origin=None):
        raw = None if body is None else json.dumps(body).encode("utf-8")
        headers = {
            "Host": f"{agent.LOCAL_BRIDGE_HOST}:{agent.LOCAL_BRIDGE_PORT}",
            "Origin": origin or "https://princejoseph2814.github.io",
        }
        if token:
            headers["Authorization"] = "Bearer " + token
        if raw is not None:
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(
            f"http://{agent.LOCAL_BRIDGE_HOST}:{agent.LOCAL_BRIDGE_PORT}{path}",
            data=raw,
            headers=headers,
            method=method,
        )
        try:
            response = urllib.request.urlopen(request, timeout=3)
        except urllib.error.HTTPError as error:
            response = error
        return response.code, json.loads(response.read().decode("utf-8"))

    def test_local_pilot_binds_only_to_loopback(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")

    def test_health_requires_one_time_token(self):
        status, payload = self.call_local("/health")
        self.assertEqual(status, 401)
        self.assertFalse(payload["ok"])
        status, payload = self.call_local("/health", token=self.token)
        self.assertEqual(status, 200)
        self.assertTrue(payload["ok"])
        self.assertEqual(payload["mode"], "local")

    def test_local_bridge_rejects_untrusted_origins(self):
        status, payload = self.call_local(
            "/health", token=self.token, origin="https://evil.example"
        )
        self.assertEqual(status, 403)
        self.assertFalse(payload["ok"])

    def test_local_command_allowlist_works_without_cloud(self):
        status, payload = self.call_local(
            "/command",
            method="POST",
            token=self.token,
            body={"command_type": "ping", "payload": {}},
        )
        self.assertEqual(status, 200)
        self.assertEqual(payload["result"], "Desktop companion is online.")

    def test_local_bridge_rejects_shell_and_unapproved_commands(self):
        status, payload = self.call_local(
            "/command",
            method="POST",
            token=self.token,
            body={"command_type": "run_shell", "payload": {"command": "whoami"}},
        )
        self.assertEqual(status, 400)
        self.assertFalse(payload["ok"])

    @mock.patch.object(agent, "execute", return_value={"mime_type": "image/png", "image_base64": "dGVzdA=="})
    def test_screen_snapshot_requires_local_token_and_returns_user_requested_capture(self, capture):
        status, payload = self.call_local("/screenshot")
        self.assertEqual(status, 401)
        capture.assert_not_called()
        status, payload = self.call_local("/screenshot", token=self.token)
        self.assertEqual(status, 200)
        self.assertEqual(payload["result"]["mime_type"], "image/png")
        capture.assert_called_once_with({"command_type": "screen_snapshot", "payload": {}})


class CommandSafetyTests(unittest.TestCase):
    def test_ping(self):
        self.assertEqual(agent.execute({"command_type": "ping"}), "Desktop companion is online.")

    def test_system_info_returns_expected_fields(self):
        import json
        result = json.loads(agent.execute({"command_type": "system_info"}))
        self.assertTrue({"os", "release", "machine", "python"} <= set(result))

    @mock.patch.object(agent.webbrowser, "open", return_value=True)
    def test_open_url_accepts_https(self, open_browser):
        result = agent.execute({
            "command_type": "open_url",
            "payload": {"url": "https://example.com/path"}
        })
        self.assertIn("Opened link", result)
        open_browser.assert_called_once_with("https://example.com/path", new=2)

    def test_open_url_rejects_unsafe_or_malformed_urls(self):
        for url in ("javascript:alert(1)", "file:///etc/passwd", "https:///missing-host", "data:text/plain,hello"):
            with self.subTest(url=url):
                with self.assertRaises(RuntimeError):
                    agent.execute({"command_type": "open_url", "payload": {"url": url}})

    @mock.patch.object(agent, "launch_approved")
    def test_launch_app_uses_only_approved_app_names(self, launch):
        agent.execute({"command_type": "launch_app", "payload": {"app": "calculator"}})
        launch.assert_called_once_with("calculator")

    def test_launch_app_rejects_unapproved_app(self):
        with self.assertRaises(RuntimeError):
            agent.execute({"command_type": "launch_app", "payload": {"app": "shell"}})

    def test_unknown_command_is_rejected(self):
        with self.assertRaises(RuntimeError):
            agent.execute({"command_type": "run_shell", "payload": {"command": "whoami"}})


if __name__ == "__main__":
    unittest.main()
