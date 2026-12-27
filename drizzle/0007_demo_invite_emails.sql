-- People who were invited inside a demo used to be saved with their plain email
-- address, which blocked that address everywhere else. Add the id of the demo
-- company to those addresses, like src/lib/demo-email.ts does for new ones.
UPDATE "users"
SET "email" = "users"."email" || '.' || "organizations"."id" || '.example'
FROM "memberships"
JOIN "organizations" ON "organizations"."id" = "memberships"."organization_id"
WHERE "memberships"."user_id" = "users"."id"
  AND "organizations"."is_demo"
  AND "users"."email" NOT LIKE '%' || "organizations"."id" || '.example';
