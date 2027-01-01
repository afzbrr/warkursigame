# Security Specification — WAR KURSI GAME (Firestore)

## 1. Data Invariants
1. Room documents (`rooms/{roomCode}`) use valid alphanumeric IDs (`warkursigame01`, etc.) and store NO PII (no email, phone, address).
2. `code`, `hostId`, and `createdAt` on a room are immutable after creation.
3. Once `phase == 'FINISHED'`, NO further updates are allowed on the room or its players (terminal state lock).
4. Rooms, players (non-bot), device claims, and winner history records can ONLY be deleted by the verified Owner (`request.auth.token.email_verified == true && request.auth.token.email == 'aldyfaizafzbr18@gmail.com'`).
5. `meta/state` `nextLinkNumber` only increments by `+1` on room creation, or resets to `1` by the verified Owner.
6. Device claims (`rooms/{roomCode}/devices/{deviceId}`) enforce 1-device-1-name per room and cannot be overwritten after creation.
7. All strings, numbers, and arrays (`prizes`, `chairs`, `lastEliminatedIds`, `lastEliminatedNames`, `winners`) enforce strict type and size bounds.
8. Default-deny catch-all at top of rules blocks all unlisted collections and paths.

## 2. Adversarial ("Dirty Dozen") Payloads Tested
1. Shadow field injection on room create (`extraField: "hack"`).
2. Invalid room phase enum (`phase: "CHEAT"`).
3. Overlong roomName (`size > 40`).
4. Oversized chairs array (`size > 50`).
5. Updating a room after `phase == 'FINISHED'`.
6. Deleting a room as a non-owner guest.
7. Deleting a non-bot player as a non-owner guest.
8. Overwriting an existing device claim (`devices/{deviceId}`).
9. Decrementing or jumping `meta/state.nextLinkNumber` as non-owner.
10. Invalid document ID poisoning (`../bad$id`).
11. Unverified email attempting Owner delete (`email_verified: false`).
12. Deleting `winnerHistory` record as non-owner.
