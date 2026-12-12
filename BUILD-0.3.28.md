# Logistics Desk · Outbound 0.3.28 and Inbound 0.2.5

## Install

Apply this cumulative update over outbound 0.3.24 through 0.3.27. Extract the ZIP and merge the files into the repository root. Preserve the public, src and tests directories and keep all other files. Deploy the Worker and assets together. No database migration is required. Keep the existing DB and POD bindings. Check that STAFF_ADMIN equals the exact username of an existing account in STAFF_USERS. Only that account can permanently delete items. If it is unset, nobody can purge.

## Restore

Open Recycle Bin in the header. Switch between Outbound and Inbound and search by reference, name or project. Select Restore and confirm. Open the relevant shipments list. Restore linked deliveries earliest first. Resolve duplicate numbers before restoring. Earlier inbound soft deletions are supported. Old outbound deletions without shipment details require a separate backup.

The bin retains saved records until explicit administrator deletion. Unsaved changes are excluded. To remove a linked chain permanently, start with the latest delivery. Permanent deletion removes the shipment and its own issued files and proofs. Shared artwork and print number reservations remain. If cleanup fails, refresh and use Retry cleanup after checking storage. A cleanup already in progress cannot be reversed.

## Acceptance checks

Use disposable test records only.

1. Collapse Order lines and open Order summary. Change an allocation and check the remaining quantity.
2. As staff, move a saved outbound delivery into the bin. Verify the reference, creator, deletion username and Dubai time. Verify that Delete permanently is absent.
3. Restore the delivery and check allocations, status and any archived prints or proofs. The creator stays internal.
4. Restore a partially received inbound shipment and verify its receipt history.
5. Confirm a duplicate reference prevents restoration without overwriting another order.
6. As administrator, permanently remove only a disposable test record and verify it no longer appears.

Local verification covered 54 automated tests plus simulated interface checks. Production deployment, live browser appearance and physical printing remain unverified.
