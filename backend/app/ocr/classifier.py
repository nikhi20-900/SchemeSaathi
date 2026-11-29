"""Classify certificate text using explainable keyword scoring."""

from __future__ import annotations


_KEYWORDS = {
    "Income Certificate": ("income certificate", "annual income", "family income", "form 16"),
    "Caste Certificate": ("caste certificate", "category certificate", "backward class", "scheduled caste"),
    "Domicile Certificate": ("domicile", "residence certificate", "resident of", "nativity"),
    "Aadhaar Card": ("aadhaar", "aadhar", "unique identification"),
    "Marks Card": ("marks card", "marksheet", "marks statement", "examination"),
}

def classify_document(raw_text: str) -> str:
    text = " ".join(raw_text.lower().split())
    if not text:
        return "Unknown Document Type"
    scores = {
        document_type: sum(keyword in text for keyword in keywords)
        for document_type, keywords in _KEYWORDS.items()
    }
    document_type, score = max(scores.items(), key=lambda item: item[1])
    return document_type if score else "Unknown Document Type"
