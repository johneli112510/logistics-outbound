# Logistics Desk email workflow

## Request to company IT

Please authorize a company-domain no-reply sender for Logistics Desk and provide an authenticated HTTPS mail relay for the Cloudflare Worker. The sender will be used for operational notifications. Messages contain a shipment reference and status. Reports stay in Logistics Desk for staff to download.

- Outbound sends issue, dispatch and truck status updates to the Project Manager.
- Inbound sends partial and complete receipt updates to the Purchaser, Project Manager and Project Team Leader. It uses Ordered by as the Purchaser.

## Activation

Configure four Worker secrets together. The release is safe to deploy with these settings absent. Events that occur while email is disabled are skipped.

| Secret | Value |
|---|---|
| MAIL_FROM | Approved company no-reply address |
| MAIL_PERSONNEL | JSON mapping staff names to email addresses, such as `{"Example Manager":"manager@example.com"}` |
| MAIL_RELAY_URL | Company-approved HTTPS endpoint for sending messages |
| MAIL_RELAY_TOKEN | Bearer token for that endpoint |

The relay receives a POST with JSON keys `from`, `to` (an array), `subject` and `text`. Have it deduplicate on the `Idempotency-Key` header and return 2xx when accepted. Staff names in the shipment must match names in the directory after trimming and ignoring case. One address receives one copy per update.

The Worker saves the shipment first and submits the message in the background. Relay failures are logged. This build uses a Worker secret for the directory. A staff directory upload screen, ETA-change notifications and automatic retries are future work.

## Acceptance

1. Verify the shipment workflow with all four secrets absent.
2. Activate the relay in a test environment with internal test recipients. Issue and dispatch a shipment, record a truck update and record partial and full inbound receipts.
3. Verify recipients, shipment reference and status for each email. Check that overlapping roles receive one message and that the email has no attachment.
