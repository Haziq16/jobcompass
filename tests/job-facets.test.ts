import { test } from "node:test";
import assert from "node:assert/strict";
import {
  experienceFromTitle,
  extractFacets,
  jobFunction,
  parseSalary,
  requiredEducation,
  requiredLanguages,
  sponsorshipFacts,
  workplaceFacts,
  yearsOfExperience,
} from "../src/lib/job-facets";

test("experience level comes from the title, then stated years", () => {
  assert.equal(experienceFromTitle("Software Engineering Intern"), "intern");
  assert.equal(experienceFromTitle("Graduate Data Analyst"), "graduate");
  assert.equal(experienceFromTitle("Senior Product Designer"), "senior");
  assert.equal(experienceFromTitle("Sr. Backend Engineer"), "senior");
  assert.equal(experienceFromTitle("Junior Accountant"), "entry");
  assert.equal(experienceFromTitle("Staff Engineer"), "lead");
  assert.equal(experienceFromTitle("Staff Nurse"), "unknown");
  assert.equal(experienceFromTitle("Head of Marketing"), "lead");
  assert.equal(experienceFromTitle("Software Engineer II"), "mid");
  assert.equal(experienceFromTitle("Customer Success Manager"), "unknown");
  assert.deepEqual(yearsOfExperience("3+ years of experience with React"), {
    min: 3,
    max: null,
  });
  assert.deepEqual(yearsOfExperience("You have 3-5 years experience"), {
    min: 3,
    max: 5,
  });
  assert.deepEqual(
    yearsOfExperience("at least five years of relevant experience"),
    { min: 5, max: null },
  );
  assert.deepEqual(yearsOfExperience("We are 10 years old as a company"), {
    min: null,
    max: null,
  });
  assert.equal(
    extractFacets({
      title: "Product Designer",
      description: "You bring 6+ years of product design experience.",
    }).experienceLevel,
    "senior",
  );
  assert.equal(
    extractFacets({ title: "Product Designer" }).experienceLevel,
    "unknown",
  );
});

test("workplace and remote region are read, never assumed", () => {
  assert.deepEqual(
    workplaceFacts({
      title: "Engineer",
      location: "Remote - EU",
      remote: true,
    }),
    {
      workplace: "remote",
      remoteRegion: "Europe",
    },
  );
  assert.deepEqual(
    workplaceFacts({ title: "Engineer", location: "Remote", remote: true }),
    {
      workplace: "remote",
      remoteRegion: null,
    },
  );
  assert.equal(
    workplaceFacts({ title: "Engineer", location: "London (Hybrid)" })
      .workplace,
    "hybrid",
  );
  assert.equal(
    workplaceFacts({
      title: "Barista",
      location: "Leeds",
      description: "This is an on-site role.",
    }).workplace,
    "onsite",
  );
  assert.equal(
    workplaceFacts({ title: "Analyst", location: "Paris" }).workplace,
    "unknown",
  );
  assert.equal(
    workplaceFacts({
      title: "Engineer",
      location: "Anywhere",
      remote: true,
      description: "Remote, but US only due to payroll.",
    }).remoteRegion,
    "United States",
  );
});

test("salary currencies and periods are parsed; anything unclear stays unknown", () => {
  assert.deepEqual(parseSalary("£40,000 - £50,000 per year"), {
    min: 40000,
    max: 50000,
    currency: "GBP",
    period: "year",
  });
  assert.deepEqual(parseSalary("$120k–$150k"), {
    min: 120000,
    max: 150000,
    currency: "USD",
    period: "year",
  });
  assert.deepEqual(parseSalary("€25/hour"), {
    min: 25,
    max: null,
    currency: "EUR",
    period: "hour",
  });
  assert.deepEqual(parseSalary("CA$90,000 to CA$110,000 annually"), {
    min: 90000,
    max: 110000,
    currency: "CAD",
    period: "year",
  });
  assert.deepEqual(parseSalary("SGD 6,000 - 8,000 per month"), {
    min: 6000,
    max: 8000,
    currency: "SGD",
    period: "month",
  });
  assert.deepEqual(parseSalary("$200 per day"), {
    min: 200,
    max: null,
    currency: "USD",
    period: "day",
  });
  assert.deepEqual(parseSalary("Competitive"), {
    min: null,
    max: null,
    currency: null,
    period: null,
  });
  assert.deepEqual(parseSalary("40,000 - 50,000"), {
    min: null,
    max: null,
    currency: null,
    period: null,
  });
  assert.deepEqual(parseSalary("$45"), {
    min: null,
    max: null,
    currency: null,
    period: null,
  });
  const transparency = extractFacets({
    title: "Engineer",
    description:
      "The base pay range for this role is $150,000 - $180,000 USD per year, plus equity.",
  });
  assert.equal(transparency.salaryMin, 150000);
  assert.equal(transparency.salaryMax, 180000);
  assert.equal(transparency.salaryCurrency, "USD");
});

test("sponsorship negations win and the phrase is kept as evidence", () => {
  for (const text of [
    "We are unable to sponsor visas for this role.",
    "Unfortunately we cannot offer visa sponsorship.",
    "This role does not offer sponsorship.",
    "No visa sponsorship is available.",
    "Sponsorship is not available for this position.",
    "Applicants must be authorized to work without visa sponsorship.",
    "Candidates must be able to work in the UK without sponsorship now or in the future.",
  ]) {
    const facts = sponsorshipFacts(text);
    assert.equal(facts.sponsorship, "no", text);
    assert.ok(
      facts.evidence && text.includes(facts.evidence.replace(/\.$/, "")),
      text,
    );
  }
  for (const text of [
    "Visa sponsorship is available for this role.",
    "We can sponsor visas for exceptional candidates.",
    "We offer relocation and visa support.",
  ])
    assert.equal(sponsorshipFacts(text).sponsorship, "mentions", text);
  assert.deepEqual(sponsorshipFacts("Join our friendly team in Berlin."), {
    sponsorship: "unknown",
    evidence: null,
  });
});

test("languages, education and job function", () => {
  assert.deepEqual(
    requiredLanguages("Fluent German and English are required."),
    ["English", "German"],
  );
  assert.deepEqual(
    requiredLanguages("Our office has German and French colleagues."),
    [],
  );
  assert.deepEqual(requiredLanguages("Mandarin speaker preferred"), [
    "Mandarin",
  ]);
  assert.equal(
    requiredEducation(
      "A bachelor's degree in computer science or equivalent experience.",
    ),
    "none",
  );
  assert.equal(requiredEducation("Bachelor's degree in Finance."), "bachelor");
  assert.equal(requiredEducation("A Master's degree is required."), "master");
  assert.equal(requiredEducation("Great attitude."), null);
  assert.equal(jobFunction("Senior Software Engineer"), "engineering");
  assert.equal(jobFunction("Data Scientist"), "data");
  assert.equal(jobFunction("Staff Nurse"), "healthcare");
  assert.equal(jobFunction("Account Executive"), "sales");
  assert.equal(jobFunction("Head Chef"), "hospitality");
  assert.equal(jobFunction("Analyst", "Finance"), "finance");
  assert.equal(jobFunction("Wizard"), "other");
});
