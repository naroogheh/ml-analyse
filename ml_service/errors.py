from __future__ import annotations

from typing import Any

from flask import jsonify


class ApiError(Exception):
    def __init__(self, message: str, status: int) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def error(message: str, status: int) -> tuple[Any, int]:
    return jsonify({"error": message}), status
