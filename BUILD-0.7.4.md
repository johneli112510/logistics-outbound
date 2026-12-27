# Logistics Desk 0.7.4 • Editable outbound copies

## Install over 0.7.3
Verify the latest backup. Extract the update into the repository root, keeping the folder structure. Commit together and use the existing deployment pipeline. Keep your current wrangler.jsonc with DB, POD, BACKUPS, ASSETS and the daily schedule. This patch omits that file. Check Admin production checks after deployment. No database migration or new secrets. Roll back by reverting this patch.

## Prepare an editable document
Open an outbound delivery. In Draft, go to Print. For issued records use the document controls under Main. Tick the required trucks, select separate or consolidated output and set the language. In Editable copy select the document and download Word or Excel. Confirm the proposed number where prompted. Exporting does not issue a document, reserve a number, record a print or alter the shipment. Use the official print workflow for document registration.

Open the file in Word or Excel, edit and check Print Preview before printing on A4. Word has editable tables and page breaks. Excel has a tab per source page. Excel values are literal text to preserve identifiers and formatted amounts. Adjust row heights or widths if necessary. Loading lists remain in English and separate per truck. Older archives with unsupported layouts may require the existing Print option.

These are unsigned working copies without artwork, including letterhead, stamp, signature and truck map graphics. Text and table layout may reflow. Totals, VAT, amount in words and page labels are fixed. Correct financial or quantity changes in the source and regenerate. Resolve differences before submission. For official artwork, use the existing app Print/PDF. Local changes do not update Logistics Desk. Keep files in approved company storage.

## Acceptance tests
1. Export a single checked truck as Word and Excel. Verify its date, reference, destination and absence of other trucks.
2. Check separate and combined selections, main and sample numbering and an issued archive. Cancel the number prompt and confirm no file is created.
3. Check reference 2.10 stays intact, multipart quantities, shared pallet weights and invoice totals against Print Preview.
4. Verify English and Arabic forms, payment terms, weights, VAT, reverse charge text and manual handover fields.
5. Check the draft and issued loading list, opening, stacking and package details.
6. Edit a cell, save, reopen and inspect A4 print preview in Microsoft Office. Check each page, including long addresses and descriptions.
7. Confirm the original record and print history are unchanged and the regular Print option still includes the company artwork.

Develop by eligioardales.app
