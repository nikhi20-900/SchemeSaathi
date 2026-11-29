"""Process extracted document fields and compare them with a profile."""

from __future__ import annotations

import re
from typing import Any

from app.ocr.classifier import classify_document
from app.ocr.parser import parse_certificate_fields
from app.services.ocr_service import OCRService


def _text(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip().casefold()


def _matches(field_name: str, extracted: Any, profile: Any) -> bool:
    if field_name == "annual_income":
        try:
            return abs(float(extracted) - float(profile)) < 0.01
        except (TypeError, ValueError):
            return False
    return _text(extracted) == _text(profile)

class DocumentService:
    PROFILE_FIELDS = {
        "name": "name",
        "date_of_birth": "date_of_birth",
        "annual_income": "annual_income",
        "state": "state",
        "district": "district",
        "category": "category",
    }

    @classmethod
    def process_document(cls, file_path: str, profile_data: dict[str, Any]) -> dict[str, Any]:
        raw_text = OCRService.extract_text_from_file(file_path)
        extracted_data = parse_certificate_fields(raw_text)
        result = cls.verify_document_against_profile(
            {"extracted_data": extracted_data}, profile_data
        )
        result.update({
            "ocr_text": raw_text,
            "document_type": classify_document(raw_text),
        })
        return result

    @classmethod
    def verify_document_against_profile(
        cls, document_data: dict[str, Any], profile_data: dict[str, Any]
    ) -> dict[str, Any]:
        extracted_data = document_data.get("extracted_data") or {}
        comparisons = []
        mismatches = []

        for field_name, extracted_value in extracted_data.items():
            profile_field = cls.PROFILE_FIELDS.get(field_name)
            if not profile_field:
                continue
            profile_value = profile_data.get(profile_field)
            if profile_value is None:
                comparisons.append({
                    "field_name": field_name,
                    "extracted_value": extracted_value,
                    "profile_value": None,
                    "match": False,
                    "status": "NOT_FOUND",
                })
                continue
            match = _matches(field_name, extracted_value, profile_value)
            comparisons.append({
                "field_name": field_name,
                "extracted_value": extracted_value,
                "profile_value": profile_value,
                "match": match,
                "status": "MATCH" if match else "MISMATCH",
            })
            if not match:
                mismatches.append(field_name)

        comparable = [item for item in comparisons if item["status"] != "NOT_FOUND"]
        if not extracted_data:
            status = "NEEDS_REVIEW"
            summary = "No readable certificate fields were found."
        elif mismatches:
            status = "MISMATCH"
            summary = f"Possible mismatch in: {', '.join(mismatches)}."
        elif not comparable:
            status = "NEEDS_REVIEW"
            summary = "No extracted fields could be compared with the profile."
        elif any(item["status"] == "NOT_FOUND" for item in comparisons):
            status = "MISSING"
            summary = "Some extracted fields are missing from the profile."
        else:
            status = "VERIFIED"
            summary = "Extracted document fields match the citizen profile."

        return {
            "verification_status": status,
            "extracted_data": extracted_data,
            "profile_comparison": comparisons,
            "summary": summary,
        }
