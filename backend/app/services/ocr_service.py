"""OCR service facade."""

from app.ocr.extractor import DocumentExtractor

class OCRService:
    @staticmethod
    def extract_text_from_file(file_path: str) -> str:
        return DocumentExtractor.extract_raw_text(file_path)
