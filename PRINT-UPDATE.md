# Store Makers print update
Upload the extracted public, src and tests folders into the existing repository root, merging their contents. Commit and wait for the Worker deployment. No database migration or resource changes are required.
## Acceptance checklist
- Create a draft and open Shipping and document details. Enter form numbers, client code, issue and LPO dates, VAT rate and approved origin wording. Put the approved before-VAT amount on a line if it differs from quantity times price.
- Assign trucks and pallets. Enter each shared pallet weight once across the rows assigned to it. Use bare numeric kilograms. Enter drawing numbers in the truck loads.
- Save, reopen and dispatch. Print Commercial invoice and Packing list. Select A4, 100% scale, margins None and disable browser headers/footers. Compare the saved PDFs with the company forms.
- Verify document numbers, shipper and consignee, invoice net amounts, VAT, pallet count, weights, company footer, stamp and signature spaces.
- Print a longer shipment and verify page numbering and repeated column headings. Print an existing dispatched shipment and a truck loading list.
## Notes
Existing dispatched shipments retain their saved information. Document-number and issue-date fallbacks use the pilot references and dispatch date. New optional fields are entered on drafts. Origin declarations and VAT rates require explicit entry. The commercial invoice uses the approved line amount when supplied. Sample transactions are excluded from the code update.
