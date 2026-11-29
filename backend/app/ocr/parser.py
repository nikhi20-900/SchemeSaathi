"""Parse common structured fields from OCR output."""

from __future__ import annotations

import re

from app.eligibility.validators import normalize_income


_PATTERNS = {
    "name": r"(?:applicant|candidate|beneficiary|holder)\s*(?:name)?\s*[:\-]\s*(.+)",
    "date_of_birth": r"(?:date of birth|dob|birth date)\s*[:\-]\s*(.+)",
    "state": r"(?:state|residing state|domicile state)\s*[:\-]\s*(.+)",
    "district": r"(?:district|residing district)\s*[:\-]\s*(.+)",
    "certificate_type": r"(?:certificate type|document type)\s*[:\-]\s*(.+)",
    "certificate_number": r"(?:certificate no\.?|certificate number|cert\.? no\.?)\s*[:\-]\s*([A-Za-z0-9\-/]+)",
    "issue_date": r"(?:issue date|date of issue|issued on)\s*[:\-]\s*(.+)",
    "category": r"(?:category|caste|community)\s*[:\-]\s*(.+)",
}


def _match(text: str, pattern: str) -> str | None:
    result = re.search(pattern, text, flags=re.IGNORECASE | re.MULTILINE)
    return result.group(1).strip() if result else None

def parse_certificate_fields(raw_text: str) -> dict:
    text = raw_text.replace("\r", "")
    fields: dict[str, object] = {}
    for field_name, pattern in _PATTERNS.items():
        value = _match(text, pattern)
        if value:
            fields[field_name] = value

    income = re.search(
        r"(?:annual|family|household)?\s*income[^\d₹Rs]{0,20}(?:₹|Rs\.?\s*)?([\d,]+(?:\.\d+)?)\s*(lakh|lakhs|crore|crores)?",
        text,
        flags=re.IGNORECASE,
    )
    if income:
        fields["annual_income"] = normalize_income(
            f"{income.group(1)} {income.group(2) or ''}"
        )
    return fields
