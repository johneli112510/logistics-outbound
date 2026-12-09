# Logistics Desk 0.2.0 — Deliveries and shipping documents

## Install
Extract the update ZIP and upload its contents at the root of the existing logistics-outbound GitHub repository. Merge files into their matching paths. Commit and wait for your Worker deployment. Open the site in a new tab and check for “Outbound operations · Build 0.2.0”. Your existing database schema, bucket, GitHub deployment settings and staff credentials are sufficient. This package includes the multipart and branded form files for installations starting from 0.1.0.

## Create and print a delivery
1. Open **New order**. Enter the order once. Use the searchable HS code, origin and UOM fields. You may type your own values. Under **Shipping and document details**, select a shipper or enter a company and multiline address. **Save draft** adds the values to the shared dropdown history. Reopen an order or start a new order to refresh the choices.
2. Under **Delivery samples**, use **Add sample** for a sample absent from the order. Enter its reference, description, HS code, origin, quantity, UOM, price, FOC setting and optional declared unit value. For a sample-only order, use a unique shipment reference as the customer order number. Enter a customer and project. A sample has to be allocated to appear on the forms.
3. Add the truck or courier vehicle and assign the lines being shipped. Enter only the quantity on this delivery. Use **Add packing part** for additional physical packages in one set. The packing UOM can differ from the invoice UOM.
4. Enter the delivery date, document issue date and references. The first save suggests CI-<order> and PL-<order>. Later deliveries add a delivery sequence. Edit either number on a draft. Numbers must be unique within their document type.
5. Select **Preview packing list** or **Generate invoice · Preview**. An invoice includes only packed lines, aggregating allocations of each order or sample line across the trucks. Each multipart load counts once. A sample marked FOC shows a zero charge and its separately entered declared unit value. Partial allocations of an approved net line total use proportional rounding. The following delivery inherits the remaining cents.
6. **Print for attestation** saves the current draft, checks the references, and opens the clean print view. Choose A4 portrait, 100%, margins none, and disable browser headers and footers. Use Save as PDF if needed. The draft remains editable. **Issue documents** freezes both forms (including the letterhead) in the private R2 bucket as they exist at issue time. To keep the exact version you submit, issue the reviewed documents and print the issued copy. Dispatching directly also freezes the documents.
7. After issuing or dispatching delivery 1, choose **Create / open next delivery**. This opens the remaining order quantities with a new date field and new document numbers. Repeating the action on the same previous delivery reopens its successor. To start delivery 3, choose the action on delivery 2. Each delivery has its own truck updates, PODs and printouts. New samples can be added even when the entire order has been shipped.

## Acceptance checklist
- [ ] Save a multiline shipper, leading-zero HS code, country and custom UOM. Open a new order from another signed-in browser. Confirm all four choices are reusable.
- [ ] Enter 10 units in order lines. Pack 6 on delivery 1. Its invoice shows 6. A separate unpacked order line is absent.
- [ ] Pack ref. 1.3 as 1 set on ME-03 and ME-04. The packing form lists both physical parts. The invoice shows one unit. Check both weight totals.
- [ ] Add a free sample which is absent from the order. Allocate it to a truck and enter a declared unit value. Verify zero charge and the separate declared unit value on the invoice; verify the physical pallet on the packing list.
- [ ] For AED 63,106.12, confirm the words read “Sixty-three thousand one hundred six UAE dirhams and twelve fils only” below the numeric total.
- [ ] Preview, then print for attestation. Confirm clean A4 output and that the delivery remains a draft.
- [ ] Issue the documents. Reopen and reprint. Verify the same references, dates, artwork, amounts and content.
- [ ] Open the next delivery, set a new date and pack the remaining 4 units. Check that an attempt to reuse the prior invoice or packing list number is rejected. Change to unique numbers and save.
- [ ] Create a sample-only delivery. Confirm it issues without adding the sample to the master order. Check an earlier issued invoice still reprints identically.
- [ ] Dispatch, update trucks and download the delivery proof. Verify a pre-update shipment still opens.

## Release notes
Existing deliveries remain accessible. Pre-update shipments have no historical issued snapshot until an eligible draft is issued or dispatched using this release. The app retains its existing two-decimal pricing model. AED invoices use dirhams and fils. A later delivery opens after the preceding delivery is issued or dispatched. Only saved choices are shared across staff sessions.
