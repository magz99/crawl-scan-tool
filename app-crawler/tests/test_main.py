import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import main  # noqa: E402


def parse(*args):
    return main.init_argparse().parse_args(list(args))


def test_level_defaults_to_aa():
    assert parse("-fp", "site", "-url", "https://example.com").level == "aa"


@pytest.mark.parametrize("level", ["a", "aa", "aaa"])
def test_accepts_each_wcag_level(level):
    assert parse("-fp", "site", "-url", "https://example.com", "-level", level).level == level


def test_rejects_an_unknown_level():
    with pytest.raises(SystemExit):
        parse("-fp", "site", "-url", "https://example.com", "-level", "aaaa")


def test_spider_gets_the_level(monkeypatch):
    calls = []
    monkeypatch.setattr(main.subprocess, "call", lambda cmd: calls.append(cmd))
    main.execute_spider("site", "https://example.com", "aaa")
    assert calls[0][-1] == "aaa"


def test_scanner_gets_the_level(monkeypatch):
    calls = []
    monkeypatch.setattr(main.subprocess, "call", lambda cmd: calls.append(cmd))
    main.on_after_complete("/crawls/site/site.txt", "site", "https://example.com", "a")
    assert calls[0][-1] == "a"
