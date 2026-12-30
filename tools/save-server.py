#!/usr/bin/env python3
"""seito-sim 保存データの受け取りサーバー（仕様 23.16）。

MPC 上で常駐し、Tailscale Serve 経由（tailnet 内だけ）で
https://checkesmpc.tail1dda21.ts.net/seito-save として公開される。
プレイヤーが画面のボタンを押したときだけ保存データが送られる。
受け取ったデータは推測できないコードを付け、30日で消す。
保存先は Library の中ではなく、このファイルと同じ場所の saves フォルダ。
"""
import json
import os
import re
import secrets
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8766
BASE = Path(__file__).resolve().parent
SAVE_DIR = Path(os.environ.get("SEITO_SAVE_DIR", BASE / "saves"))
MAX_BYTES = 8 * 1024 * 1024
KEEP_DAYS = 30
ALLOWED_ORIGINS = {
    "https://oniikazu0902-source.github.io",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
}
CODE_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def summary_of(save_text):
    """保存データから要旨だけを取り出す。読めなければ None。"""
    try:
        data = json.loads(save_text)
        s = data["state"]
        me = s["parties"]["player"]
        p = s["player"]
        t = int(s["t"])
        m0 = 11 + t
        return {
            "party": me.get("name"),
            "leader": p.get("leader"),
            "date": f"{2026 + m0 // 12}年{m0 % 12 + 1}月",
            "support": round(float(me.get("support", 0)), 1),
            "lower": me.get("lower"),
            "upper": (me.get("upperA") or 0) + (me.get("upperB") or 0),
            "fundsManYen": p.get("funds"),
            "members": p.get("members"),
            "pm": s.get("government", {}).get("pm"),
            "coalition": s.get("government", {}).get("coalition"),
        }
    except Exception:
        return None


def cleanup():
    SAVE_DIR.mkdir(parents=True, exist_ok=True)
    limit = time.time() - KEEP_DAYS * 86400
    for f in SAVE_DIR.glob("*.json"):
        try:
            if f.stat().st_mtime < limit:
                f.unlink()
        except OSError:
            pass


class Handler(BaseHTTPRequestHandler):
    server_version = "SeitoSave/1.0"

    def log_message(self, fmt, *args):
        pass

    def cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def reply(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def path_code(self):
        # Tailscale Serve の --set-path で前置きが付く場合と付かない場合の両方を受ける
        parts = [p for p in self.path.split("?")[0].split("/") if p]
        if parts and parts[0] == "seito-save":
            parts = parts[1:]
        return parts

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        if self.path_code():
            return self.reply(404, {"ok": False, "error": "not found"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if n <= 0 or n > MAX_BYTES:
            return self.reply(413, {"ok": False, "error": "size"})
        try:
            payload = json.loads(self.rfile.read(n).decode("utf-8"))
            save_text = payload["save"]
            assert isinstance(save_text, str)
        except Exception:
            return self.reply(400, {"ok": False, "error": "bad request"})
        summ = summary_of(save_text)
        if summ is None:
            return self.reply(400, {"ok": False, "error": "not a seito-sim save"})
        cleanup()
        code = secrets.token_urlsafe(18)
        record = {
            "code": code,
            "receivedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
            "expiresInDays": KEEP_DAYS,
            "appVersion": payload.get("appVersion"),
            "summary": summ,
            "save": save_text,
        }
        SAVE_DIR.mkdir(parents=True, exist_ok=True)
        (SAVE_DIR / f"{code}.json").write_text(
            json.dumps(record, ensure_ascii=False), encoding="utf-8")
        self.reply(200, {"ok": True, "code": code, "summary": summ,
                         "expiresInDays": KEEP_DAYS})

    def do_GET(self):
        parts = self.path_code()
        if not parts:
            return self.reply(200, {"ok": True, "service": "seito-save",
                                    "keepDays": KEEP_DAYS})
        code = parts[0]
        if not CODE_RE.match(code):
            return self.reply(404, {"ok": False, "error": "not found"})
        cleanup()
        f = SAVE_DIR / f"{code}.json"
        if not f.exists():
            return self.reply(404, {"ok": False, "error": "not found or expired"})
        record = json.loads(f.read_text(encoding="utf-8"))
        if len(parts) > 1 and parts[1] == "summary":
            record = {k: record[k] for k in
                      ("code", "receivedAt", "expiresInDays", "appVersion", "summary")}
        self.reply(200, {"ok": True, **record})

    def do_DELETE(self):
        parts = self.path_code()
        if not parts or not CODE_RE.match(parts[0]):
            return self.reply(404, {"ok": False, "error": "not found"})
        f = SAVE_DIR / f"{parts[0]}.json"
        if f.exists():
            f.unlink()
        self.reply(200, {"ok": True, "deleted": True})


if __name__ == "__main__":
    cleanup()
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
