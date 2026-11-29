# Document Intelligence

The document pipeline accepts PDF, JPG, JPEG, and PNG files through
`POST /api/documents/upload`.

```text
upload → safe file storage → text extraction/OCR → classification
       → field parsing → profile comparison → verification status
```

Supported extracted fields include name, date of birth, annual income, state,
district, certificate type, certificate number, issue date, and category.

Verification responses use these statuses:

- `VERIFIED`: all comparable extracted fields match the profile.
- `MISMATCH`: one or more comparable fields differ.
- `MISSING`: fields were extracted but the corresponding profile values are unavailable.
- `NEEDS_REVIEW`: the document is unreadable or no comparable fields were found.

The OCR implementation uses embedded PDF text when available. Scanned PDFs and
images use Tesseract; Docker installs the Tesseract executable automatically.
For local Windows development, install Tesseract separately and ensure the
`tesseract` executable is on `PATH`.

Uploaded files are stored under `backend/uploads/`, which is ignored by Git.
The API limits files to 10 MB and rejects unsupported extensions before OCR.
