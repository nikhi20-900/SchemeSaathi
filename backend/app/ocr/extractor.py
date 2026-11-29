"""Extract text from PDF and image government documents."""

from __future__ import annotations

from pathlib import Path

class DocumentExtractor:
    SUPPORTED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

    @classmethod
    def extract_raw_text(cls, file_path: str) -> str:
        path = Path(file_path)
        if path.suffix.lower() not in cls.SUPPORTED_EXTENSIONS:
            raise ValueError("Only PDF, JPG, JPEG, and PNG files are supported.")
        if not path.is_file():
            raise FileNotFoundError(f"Document not found: {file_path}")

        if path.suffix.lower() == ".pdf":
            return cls._extract_pdf(path)
        return cls._extract_image(path)

    @staticmethod
    def _extract_image(path: Path) -> str:
        from PIL import Image
        import pytesseract

        with Image.open(path) as image:
            return pytesseract.image_to_string(image).strip()

    @classmethod
    def _extract_pdf(cls, path: Path) -> str:
        import pdfplumber

        with pdfplumber.open(path) as pdf:
            embedded_text = "\n".join(page.extract_text() or "" for page in pdf.pages).strip()
        if embedded_text:
            return embedded_text

        # Scanned PDFs have no text layer. PDFium renders pages without a
        # system Poppler installation, then Tesseract performs OCR.
        import pypdfium2 as pdfium
        import pytesseract

        pdf = pdfium.PdfDocument(str(path))
        pages: list[str] = []
        try:
            for index in range(len(pdf)):
                page = pdf[index]
                bitmap = page.render(scale=2)
                image = bitmap.to_pil()
                pages.append(pytesseract.image_to_string(image))
                image.close()
                bitmap.close()
                page.close()
        finally:
            pdf.close()
        return "\n".join(pages).strip()
