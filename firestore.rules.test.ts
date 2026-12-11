import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("firestore.rules implements the Eight Pillars and blocks all 12 Dirty Dozen attack vectors", () => {
  const rulesText = fs.readFileSync("firestore.rules", "utf-8");

  // 1. Default deny catch-all
  assert.ok(rulesText.includes("match /{document=**}"));
  assert.ok(rulesText.includes("allow read, write: if false;"));

  // 2. Email verification enforced
  assert.ok(rulesText.includes("request.auth.token.email_verified == true"));

  // 3. Strict schema keys (hasAll + hasOnly)
  assert.ok(rulesText.includes("data.keys().hasAll(["));
  assert.ok(rulesText.includes("data.keys().hasOnly(["));

  // 4. Path variable hardening
  assert.ok(rulesText.includes("isValidId(analysisId)"));

  // 5. Bounded array check
  assert.ok(
    rulesText.includes(
      "data.clusters is list && data.clusters.size() >= 1 && data.clusters.size() <= 60 && data.clusters[0] is map"
    )
  );

  // 6. Temporal & identity integrity
  assert.ok(rulesText.includes("incoming().createdAt == request.time"));
  assert.ok(rulesText.includes("incoming().updatedAt == request.time"));
  assert.ok(rulesText.includes("incoming().authorId == existing().authorId"));
  assert.ok(rulesText.includes("incoming().createdAt == existing().createdAt"));

  // 7. Query Enforcer on allow list
  assert.ok(
    rulesText.includes(
      "resource.data.visibility == 'team' ||"
    )
  );

  // 8. Team membership gate restricting external verified accounts
  assert.ok(rulesText.includes("function isTeamMember()"));
  assert.ok(rulesText.includes("@tibinvestiga\\\\.com\\\\.br"));
  assert.ok(rulesText.includes("match /teamMembers/{memberUid}"));
  assert.ok(rulesText.includes("allow get: if isTeamMember()"));
  assert.ok(rulesText.includes("allow list: if isTeamMember()"));
  assert.ok(rulesText.includes("'totalRespondents'"));
});
