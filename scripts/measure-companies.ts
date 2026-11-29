// Phase 11.7: company storage and operations, as counts and codes only.
// Usage: node --env-file=.env --import=tsx scripts/measure-companies.ts
import { companyOperations } from "../src/lib/companies/operations";
import { authDb } from "../src/lib/db";

companyOperations()
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .finally(() => authDb.$disconnect());
