"""Tests for document classification, parsing, and profile verification."""

from app.ocr.classifier import classify_document
from app.ocr.parser import parse_certificate_fields
from app.services.document_service import DocumentService


CERTIFICATE_TEXT = """
INCOME CERTIFICATE
Applicant Name: Nikhil Kumar
Annual Income: Rs. 2,40,000
State: Karnataka
District: Bengaluru Urban
Certificate Number: INC-2024-918274
Issue Date: 02-Feb-2024
"""

def test_classifier_identifies_income_certificate():
    assert classify_document(CERTIFICATE_TEXT) == "Income Certificate"


def test_parser_extracts_structured_fields():
    fields = parse_certificate_fields(CERTIFICATE_TEXT)

    assert fields["name"] == "Nikhil Kumar"
    assert fields["annual_income"] == 240000.0
    assert fields["state"] == "Karnataka"
    assert fields["district"] == "Bengaluru Urban"
    assert fields["certificate_number"] == "INC-2024-918274"


def test_verification_returns_verified_for_matching_profile():
    result = DocumentService.verify_document_against_profile(
        {"extracted_data": parse_certificate_fields(CERTIFICATE_TEXT)},
        {
            "name": "Nikhil Kumar",
            "annual_income": 240000,
            "state": "Karnataka",
            "district": "Bengaluru Urban",
        },
    )

    assert result["verification_status"] == "VERIFIED"
    assert all(item["status"] == "MATCH" for item in result["profile_comparison"])


def test_verification_detects_income_mismatch():
    result = DocumentService.verify_document_against_profile(
        {"extracted_data": {"name": "Nikhil Kumar", "annual_income": 480000}},
        {"name": "Nikhil Kumar", "annual_income": 240000},
    )

    assert result["verification_status"] == "MISMATCH"
    assert any(item["field_name"] == "annual_income" and not item["match"] for item in result["profile_comparison"])


def test_verification_requests_review_for_unreadable_document():
    result = DocumentService.verify_document_against_profile(
        {"extracted_data": {}}, {"name": "Nikhil Kumar"}
    )

    assert result["verification_status"] == "NEEDS_REVIEW"
