# Logistics Desk · Outbound pilot 0.1.0

A private staff web app for one customer order per outbound shipment. Staff can import or enter order lines, allocate quantities and pallets across trucks, print three documents, record border and detention updates, and attach delivery evidence per truck. The final truck delivery closes the shipment.

## Deploy from Windows or iPad using a browser

1. Extract the ZIP. Create a **private** GitHub repository named `logistics-outbound`. Upload the extracted **contents** to the repository root. Confirm that `wrangler.jsonc`, `package.json`, `schema.sql`, `public/` and `src/` are visible together.
2. In the Cloudflare dashboard open **D1 SQL Database** and create **logistics-outbound-db**. Copy its **Database ID**. Open that database’s **Console**, paste the single CREATE TABLE statement from `schema.sql` and execute it. Run `SELECT COUNT(*) FROM shipments` and confirm that it returns zero on a fresh database.
3. Open **R2 Object Storage** and create a bucket named **logistics-outbound-pod**. Keep public access disabled.
4. In GitHub edit `wrangler.jsonc`. Replace `PASTE_YOUR_D1_DATABASE_ID_HERE` with the ID copied in step 2. Keep the quotes and commit. If you chose different resource names, change them in this same file.
5. In Cloudflare **Workers & Pages**, choose **Create application** and connect the GitHub repository. Use Worker name **logistics-outbound**, branch **main** (or your actual default branch), and the repository root. Leave the build command empty. Set the deploy command to `npx wrangler@4 deploy`. Deploy. The Worker serves the frontend and API together.
6. Open the deployed Worker’s **Settings → Variables and Secrets**. Add a **Secret** named **STAFF_USERS**. Its value is a JSON object mapping each username to a separate randomly generated ASCII password of at least 20 characters. For example, use the structure `{"coordinator":"REPLACE_WITH_A_RANDOM_PASSWORD","warehouse":"REPLACE_WITH_ANOTHER_RANDOM_PASSWORD"}` and replace both example values. Save and deploy the change. Keep the real values out of GitHub. Use letters and digits for easy JSON entry. All configured users have equal access to this pilot workspace. Remove or rotate an entry by replacing the secret.
7. Open the Worker’s **HTTPS** URL. Respond to the browser sign-in prompt with one staff username and password. Use a private browser window on a shared device and close it after use. Verify access before uploading business data.
8. Follow **ACCEPTANCE.md** using the fictional CSV included in the app. Once those checks pass, map one representative ERP export to the template and compare each printout with an approved business form.

### Troubleshooting

- “Configure the STAFF_USERS secret first” means deployment succeeded and the sign-in secret still needs to be set. A repeated password prompt can mean invalid credentials or a password shorter than 20 characters.
- If deployment reports a missing database, verify the actual D1 UUID in GitHub and check that the database and private bucket exist in the deploying account.
- If sign-in works but the shipment list fails, verify that you ran the schema in the remote D1 console and check the DB binding under the Worker’s bindings. Delivery attachments require the POD binding.
- For a revision conflict, copy any unsaved note, reload the shipment, review the newest data and re-enter the change.

## Operating the pilot

Use **New shipment**. Fill the order number, customer and project. The CSV imports order lines only. Header names are case sensitive. Download the sample in the app, retain the header names and map your ERP columns. Quoted commas and UTF-8 BOM are supported. Use plain numbers without currency symbols or thousands separators. Leading zeros in references and HS codes are preserved by the importer. Drafts can also be entered manually. Add truck and pallet allocations in the same shipment. Load weights describe that load row. Record a shared pallet’s weight once if it holds several order lines.

Save the draft, then dispatch when the quantities match and the destination, dispatch date and drivers are set. Dispatch locks order and allocation fields. Loading lists can cover all trucks or one truck. Packing lists show pallet and weight fields. Commercial invoice totals use the saved quantity and unit price, rounded per line to two decimal places. Each document can be printed or saved as PDF in the browser. Review prices on free-of-charge samples as appropriate for your own workflow.

Use **Save truck update** to record a timestamped note or detention event. Choose **Delivered** and attach a PDF, JPEG or PNG up to 8 MiB for that truck. Staff can download its proof after delivery. Use **Reload shipment** to see another staff member’s updates.

## Scope and verification

This release covers outbound operations, manual and CSV entry, private attachment access and printing. Templates follow the field groups in the supplied examples. Company branding, exact approved facsimiles, tax calculations, government certificates, live ERP/carrier feeds, automated detention charges, fleet operations, import landed costs and warehouse rentals are outside this pilot. Document references are generated from the unique order number. One order is handled as one shipment, which may include several trucks. Currency amounts use two decimals. All users share one workspace. Use a separate test Worker/database/bucket for acceptance if needed.

Run `npm test` on Node 22.13+ or Node 24. The tests use the actual Worker routes with SQLite and a local object-storage adapter. Deployment to your account, real ERP data, browser print fit and operational approval require the acceptance checks.

Cloudflare documentation: [Git deployments](https://developers.cloudflare.com/workers/ci-cd/builds/) · [D1](https://developers.cloudflare.com/d1/) · [R2](https://developers.cloudflare.com/r2/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
