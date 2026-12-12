"""Trip request parser supporting deterministic mock mode and optional Gemini mode."""
import os
from pathlib import Path

from dotenv import load_dotenv
from pydantic import ValidationError

from mock_llm import mock_parse_trip_request
from schemas import TripQuery

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv()


class LLMResponseError(Exception):
    """Raised when the model returns an empty, invalid, or unparseable response."""


def extract_trip_query(text: str) -> TripQuery:
    """Parse free-text trip search input into a validated TripQuery."""
    mode = (os.getenv("LLM_MODE") or "mock").strip().lower()

    if mode == "mock":
        raw = mock_parse_trip_request(text)
    elif mode == "gemini":
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise LLMResponseError("GEMINI_API_KEY is not configured")
        try:
            from google import genai
            from google.genai import types
        except ImportError as exc:
            raise LLMResponseError("google-genai package is not installed") from exc

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=text,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=TripQuery,
                system_instruction=(
                    "Extract origin, destination, max_fare_inr, and bus_type "
                    "(AC Sleeper, AC Seater, Non-AC Seater) from the request, or null if absent."
                ),
            ),
        )
        raw = response.text or ""
    else:
        raise LLMResponseError(f"Unsupported LLM_MODE: {mode}")

    if not raw or not raw.strip():
        raise LLMResponseError("Model returned an empty reply")

    try:
        return TripQuery.model_validate_json(raw)
    except ValidationError as exc:
        raise LLMResponseError("Model reply did not match TripQuery schema") from exc
