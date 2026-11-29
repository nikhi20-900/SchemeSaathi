"""Document upload, OCR, and verification API routes."""

from __future__ import annotations

import uuid
import logging
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models import Document, UserProfile
from app.services.document_service import DocumentService

router = APIRouter(prefix="/documents", tags=["documents"])
logger = logging.getLogger(__name__)

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}


def _profile_dict(profile: UserProfile | None) -> dict:
    if profile is None:
        return {}
    return {
        column.name: getattr(profile, column.name)
        for column in UserProfile.__table__.columns
        if column.name != "id"
    }


@router.post("/upload")
def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Only PDF, JPG, JPEG, and PNG files are supported.")

    # Read at most one byte over the limit so oversized uploads cannot consume
    # unbounded memory before validation.
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Document size must not exceed 10 MB.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_path = UPLOAD_DIR / f"{uuid.uuid4().hex}{extension}"
    stored_path.write_bytes(content)

    profile = db.execute(select(UserProfile).order_by(UserProfile.id.asc())).scalar_one_or_none()
    document = Document(
        document_type=file.content_type or extension.lstrip("."),
        file_path=str(stored_path),
        profile_id=profile.id if profile else None,
        verification_status="NEEDS_REVIEW",
        required=False,
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    try:
        result = DocumentService.process_document(str(stored_path), _profile_dict(profile))
    except Exception as exc:
        logger.exception("Document processing failed for %s", file.filename)
        result = {
            "verification_status": "NEEDS_REVIEW",
            "document_type": document.document_type,
            "extracted_data": {},
            "profile_comparison": [],
            "summary": "Document could not be processed. Please upload a clearer file or review it manually.",
            "ocr_text": "",
        }

    document.document_type = result.get("document_type", document.document_type)
    document.ocr_text = result.get("ocr_text", "")
    document.extracted_data = result.get("extracted_data", {})
    document.verification_status = result["verification_status"]
    db.commit()

    return {
        "message": result["summary"],
        "document_id": str(document.id),
        "filename": file.filename,
        "verification_status": document.verification_status,
        "document_type": document.document_type,
        "extracted_data": document.extracted_data,
        "profile_comparison": result.get("profile_comparison", []),
        "summary": result["summary"],
    }


@router.post("/{document_id}/verify")
def verify_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(Document, int(document_id)) if document_id.isdigit() else None
    if document is None:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")

    profile = db.execute(select(UserProfile).order_by(UserProfile.id.asc())).scalar_one_or_none()
    if not document.file_path or not Path(document.file_path).is_file():
        raise HTTPException(status_code=404, detail="Stored document file is no longer available.")

    try:
        result = DocumentService.process_document(document.file_path, _profile_dict(profile))
    except Exception:
        logger.exception("Document reprocessing failed for document %s", document_id)
        result = {
            "verification_status": "NEEDS_REVIEW",
            "summary": "Document could not be processed. Please review it manually.",
            "profile_comparison": [],
            "extracted_data": {},
            "ocr_text": "",
            "document_type": document.document_type,
        }

    document.document_type = result.get("document_type", document.document_type)
    document.ocr_text = result.get("ocr_text", "")
    document.extracted_data = result.get("extracted_data", {})
    document.verification_status = result["verification_status"]
    db.commit()
    db.refresh(document)

    return {
        "message": result["summary"],
        "document_id": str(document.id),
        "document_type": document.document_type,
        "verification_status": document.verification_status,
        "extracted_data": document.extracted_data,
        "profile_comparison": result.get("profile_comparison", []),
        "summary": result["summary"],
    }


@router.get("/samples")
def get_sample_documents(db: Session = Depends(get_db)):
    samples = db.execute(
        select(Document)
        .where(Document.required.is_(True))
        .order_by(Document.scheme_id.asc(), Document.document_type.asc())
    ).scalars()

    return {
        "samples": [
            {
                "id": sample.id,
                "scheme_id": sample.scheme_id,
                "document_type": sample.document_type,
                "description": sample.description,
            }
            for sample in samples
        ]
    }
