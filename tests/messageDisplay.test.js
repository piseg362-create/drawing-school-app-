import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractRecipientName,
  formatAutomationType,
  extractDisplayParameters,
} from "../renderer/lib/messageDisplay.js";

describe("messageDisplay helpers", () => {
  it("extracts student name from Meta onboarding components (index 1)", () => {
    const msg = {
      template: { name: "onboarding" },
      variables: {
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Gopal Driving School" },
              { type: "text", text: "Priya Sharma" },
              { type: "text", text: "10 Dec 2026" },
            ],
          },
        ],
      },
    };
    assert.equal(extractRecipientName(msg), "Priya Sharma");
  });

  it("extracts student name from reminder / license_test components (index 0) and studentName fallback", () => {
    assert.equal(
      extractRecipientName({
        template: { name: "license_test" },
        variables: {
          components: [{ type: "body", parameters: [{ type: "text", text: "Amit Patel" }] }],
        },
      }),
      "Amit Patel"
    );

    assert.equal(
      extractRecipientName({
        studentName: "Rohan Verma",
        template: { name: "reminder" },
        variables: {},
      }),
      "Rohan Verma"
    );
  });

  it("formats automation slugs into readable labels", () => {
    assert.equal(formatAutomationType("onboarding"), "Student Onboarding");
    assert.equal(formatAutomationType("reminder"), "Payment Reminder");
    assert.equal(formatAutomationType("completion"), "Course Completion");
    assert.equal(formatAutomationType("license_test"), "License Test");
    assert.equal(formatAutomationType("custom_alert"), "Custom Alert");
    assert.equal(formatAutomationType(null), "Manual Message");
  });

  it("extracts labeled parameters from Meta component payloads", () => {
    const params = extractDisplayParameters({
      template: { name: "reminder" },
      variables: {
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Priya" },
              { type: "text", text: "Apex School" },
              { type: "text", text: "5000" },
              { type: "text", text: "2000" },
              { type: "text", text: "3000" },
              { type: "text", text: "20 Dec 2026" },
            ],
          },
        ],
      },
    });

    assert.equal(params.length, 6);
    assert.deepEqual(params[0], { label: "Student Name", value: "Priya" });
    assert.deepEqual(params[4], { label: "Pending Amount (₹)", value: "3000" });
  });
});
