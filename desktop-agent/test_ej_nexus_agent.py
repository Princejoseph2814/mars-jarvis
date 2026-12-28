import importlib.util
import pathlib
import unittest
from unittest import mock

MODULE_PATH = pathlib.Path(__file__).with_name("ej_nexus_agent.py")
SPEC = importlib.util.spec_from_file_location("ej_nexus_agent", MODULE_PATH)
agent = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(agent)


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
