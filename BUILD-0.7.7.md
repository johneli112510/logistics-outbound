# Logistics Desk 0.7.7 • Editable Word tables and Excel cells
Develop by eligioardales.app

## Installation
Use this cumulative update on 0.7.6 or 0.7.4. Skip 0.7.5. Check your latest verified backup first. Extract the update and merge the contents into the existing repository root. Keep your existing wrangler.jsonc with DB, POD, ASSETS, BACKUPS and scheduled backups. No database migration or new credentials. Run npm ci and npm run dry with Node 24 or use the existing deployment pipeline. Verify Admin production checks and refresh with Ctrl+F5. Revert the commit to roll back.

## Editing
Re-export the original shipment. Files already downloaded as images stay images. Under Word and Excel keep the first option, Editable Word tables / Excel cells with artwork. Select trucks, grouping, language and document. Click Download Word or Download Excel. Confirm the manual document number. In Word place the cursor in the table. In Excel click an item cell and press F2. Each printed page becomes a worksheet. Amounts are fixed, including VAT and amount in words. No local change syncs to the application or reserves a document number.

The editable copies extract printed text and group it into table rows. Wrapped content may occupy several rows. Letterhead top and bottom bands and selected marks remain graphics. Custom letterheads containing a watermark or content in the middle of the page require the fixed print layout to preserve those elements. Font spacing, page breaks and stamp positions may differ in Office. Check all changes before submission and obtain authorization for edited signed documents. The fixed image option is explicitly print only. Loading lists continue as editable warehouse tables.

## Acceptance checks
1. Use test artwork. Download both formats and edit an item description. Save under a new name, close, reopen and confirm the edit.
2. Check the letterhead header and footer, stamp, signature, invoice date and references. Confirm leading zeros in HS codes and BOQ 2.10 survive.
3. Review Arabic packing list, shared pallets and one-page receipt. Check every sheet in Print Preview. Adjust the row height for long edits.
4. Check separate and consolidated trucks, draft and issued copies. Check ordinary Print/PDF for the official layout.
5. Confirm the dashboard build, backup status and original shipment data remain correct.
