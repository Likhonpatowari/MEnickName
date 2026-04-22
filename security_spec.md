# Security Specification - RUET ME Nickname Collector

## 1. Data Invariants
- A nickname entry must have a valid UID matching the authenticated user.
- A nickname entry must have the correct email from the auth token.
- Nicknames must be between 1 and 20 characters.
- A user can only have ONE nickname (UID is used as the document ID).
- Only the Admin (`likhonpatowari2@gmail.com`) can delete or modify other users' data.

## 2. Dirty Dozen Payloads (Rejection Targets)
1. **Identity Spoofing**: Attempt to create a nickname with `uid` 'attacker_id' while logged in as 'victim_id'.
2. **Email Hijacking**: Attempt to submit `email` 'admin@gmail.com' from a non-admin account.
3. **Ghost Fields**: Attempt to add `isAdmin: true` to the nickname document.
4. **Size Attack**: Submit a nickname with 1,001 characters.
5. **Modification Bypass**: Normal user trying to update their `nickname` after initial submission (Rules currently allow create only for users, admin for update).
6. **Deletion Theft**: Normal user trying to delete someone else's nickname.
7. **Unauthenticated Write**: Trying to submit without Google Login.
8. **ID Poisoning**: Using a long junk string as the UID.
9. **Timestamp Manipulation**: Sending a client-side timestamp instead of `serverTimestamp()`.
10. **Query Scraping**: Listing all emails without being logged in.
11. **Admin Escalation**: Attempting to write to the `/admins/` collection.
12. **Empty Submission**: Sending an empty string as a nickname.

## 3. Test Results
The `firestore.rules` have been drafted to block all the above via:
- `isOwner(uid)` check.
- `isValidNickname()` schema validation.
- `isAdmin()` restricted gates.
- `request.time` enforcement.
