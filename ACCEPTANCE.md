# Outbound pilot acceptance

Use fictional data for the first run. Keep the resulting records in your test database.

- [ ] Open the site in a private window. Confirm it asks for credentials. Sign in with your staff account.
- [ ] Create order DEMO-001 with a customer, project, destination, dispatch date and AED currency. Fill in shipper and consignee under Shipping and document details.
- [ ] Download the CSV template in the app and import it unchanged. Confirm 10 counters at AED 125.50 and 4 wall displays at AED 200.00. Save, leave and reopen the draft.
- [ ] Add two trucks with different vehicle numbers and drivers. Allocate 6 counters and 4 displays to Truck A, then 5 counters to Truck B. Saving must reject the extra counter. Change B to 3. Save and attempt dispatch. Dispatch must reject the missing counter.
- [ ] Change B to 4 counters, add pallet identifiers, dimensions and weights, then save and dispatch. Confirm the order is locked.
- [ ] Print the loading list for Truck B. Confirm it shows 4 counters and contains none of Truck A’s items. Print the combined loading list and verify both vehicles.
- [ ] Print the packing list. Check HS codes, origins, pallets and weights. Print the commercial invoice. Verify 10 × 125.50 and 4 × 200.00 total **AED 2,055.00**. Use Print → Save as PDF and inspect the page breaks on your actual browser.
- [ ] Mark Truck B detained and add a border note. Reload from another browser. Verify vehicle, note, author and timestamp.
- [ ] Mark Truck A delivered without a proof. Confirm rejection. Attach a small PDF, JPEG or PNG and retry. Confirm A is delivered and the overall shipment remains in transit.
- [ ] Download A’s proof. Verify the same download URL requires sign-in from a fresh private window.
- [ ] Deliver B with its own proof. Reopen the shipment and confirm both individual proofs, delivery timestamps and the overall Delivered status.
- [ ] Compare the three printouts with your approved company forms and record any missing labels, branding, tax treatment or layout adjustments before operational use.
