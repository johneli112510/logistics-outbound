# Logistics Desk 0.7.6 • A4 Office exports

Install directly over 0.7.4. Skip 0.7.5. Verify the latest backup and merge these files into the existing repository root. Keep wrangler.jsonc with DB, POD, BACKUPS, ASSETS and the daily schedule. No new secrets or migrations. Use your existing GitHub deployment pipeline. Run npm ci and npm run dry with Node 24 for local checks. Confirm Admin production checks after deployment. Revert the commit for rollback.

## Export
Open Outbound, select a delivery and check the trucks. Choose separate or consolidated documents, the language and the artwork before exporting. For issued forms, the archive supplies the original artwork. Use the Print tab in Draft or the document controls in Main after issue. Choose the document and Office layout, then Download Word or Download Excel. Confirm the proposed manual number. Office downloads do not reserve numbers or change the print register.

- Match print • fixed A4 pages embeds each page at 2480 × 3508 pixels. Best for preserving layout. Text is part of the image.
- Match print • editable text boxes places each printed text run over the A4 artwork and lines. Select a text box to edit it. Text does not automatically flow between boxes. Check long values and Arabic closely. Font substitution can change spacing. In Excel use desktop Excel and Print Entire Workbook to include all sheets. In Word use Print Layout and enable printing of drawings. Use fixed mode when appearance is critical.
- Editable tables keeps the previous unsigned table export. The loading checklist always uses this layout, as its original print has no letterhead or marks.

The commercial invoice, packing list and receipt include only the marks shown in the corresponding print. Missing selections stay blank. The artwork includes an image of the signature, not a cryptographic signature. Limit distribution of editable signed files to trusted personnel. Reconfirm authorization after any edits. Local changes do not sync back or recalculate totals. Correct the source and regenerate before official submission.

## Acceptance tests
1. Preview a draft with the company letterhead, test stamp and test signature. Compare with both A4 download modes. Check the header, footer, margins and document number.
2. Choose alternate Arabic artwork. Review the packing list, shared and split pallets, totals and one-page delivery receipt in Print Preview. Confirm the manual fields remain blank.
3. Test an issued delivery and a multi-page invoice. Confirm the archived artwork, page sequence and marks only on the same pages as Print.
4. Verify selected trucks and consolidated documents. In Excel select Print Entire Workbook. Check A4 paper at actual size without extra shrinking. Measure the stamp frame (55 × 30 mm) and signature frame (46.75 × 25.5 mm). Transparent padding may make the visible ink smaller.
5. Change a short description in each editable file. Save, reopen and check for overlaps. Check that the original shipment and registered numbers remain unchanged.
6. Confirm plain tables and loading lists still work. Check the official Print/PDF option and Admin backup status.

Develop by eligioardales.app
