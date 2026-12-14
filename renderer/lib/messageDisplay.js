const AUTOMATION_LABELS = {
  onboarding: "Student Onboarding",
  reminder: "Payment Reminder",
  completion: "Course Completion",
  license_test: "License Test",
};

const TEMPLATE_PARAM_LABELS = {
  onboarding: [
    "School Name",
    "Student Name",
    "Course Start Date",
    "Instructor",
    "Amount Paid (₹)",
    "Remaining Amount (₹)",
    "School Name",
  ],
  reminder: [
    "Student Name",
    "School Name",
    "Total Amount (₹)",
    "Amount Paid (₹)",
    "Pending Amount (₹)",
    "Payment Due Date",
  ],
  completion: ["Student Name", "School Name", "Pending Amount (₹)"],
  license_test: [
    "Student Name",
    "School Name",
    "Test Date",
    "Reporting Time",
    "Location / Track",
    "Documents Required",
  ],
};

const VARIABLE_LABELS = {
  name: "Student Name",
  studentName: "Student Name",
  schoolName: "School Name",
  totalFees: "Total Fees (₹)",
  paidFees: "Paid Fees (₹)",
  dueFees: "Due Fees (₹)",
  fees: "Total Fees (₹)",
  dueDate: "Due Date",
  courseName: "Course / Package",
  joiningDate: "Joining Date",
  date: "Date",
};

function getBodyParameters(variables) {
  if (!variables || typeof variables !== "object") return [];
  const components = Array.isArray(variables)
    ? variables
    : Array.isArray(variables.components)
    ? variables.components
    : [];
  const bodyComp = components.find((c) => c?.type === "body");
  return Array.isArray(bodyComp?.parameters) ? bodyComp.parameters : [];
}

/**
 * Extracts a displayable recipient name from enriched message metadata or Meta
 * template parameters.
 */
export function extractRecipientName(msg) {
  if (!msg || typeof msg !== "object") return "Unknown";
  if (msg.studentName) return String(msg.studentName);

  const vars = msg.variables;
  if (vars && typeof vars === "object") {
    if (vars.name) return String(vars.name);
    if (vars.studentName) return String(vars.studentName);

    const params = getBodyParameters(vars);
    if (params.length > 0) {
      const templateName = msg.template?.name;
      // onboarding puts schoolName at index 0 and student name at index 1
      const idx = templateName === "onboarding" && params.length > 1 ? 1 : 0;
      const text = params[idx]?.text;
      if (text) return String(text);
    }
  }

  return "Unknown";
}

/**
 * Converts template slugs (e.g. "license_test") into human-readable labels.
 */
export function formatAutomationType(templateName) {
  if (!templateName) return "Manual Message";
  const key = String(templateName).trim();
  if (AUTOMATION_LABELS[key]) return AUTOMATION_LABELS[key];
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Extracts labeled parameter pairs from either flat variables or Meta
 * component parameter arrays.
 */
export function extractDisplayParameters(msg) {
  const vars = msg?.variables;
  if (!vars || typeof vars !== "object") return [];

  const flatEntries = Object.entries(vars)
    .filter(([key]) => key !== "components")
    .map(([key, val]) => ({
      label: VARIABLE_LABELS[key] || key,
      value: val == null ? "" : String(val),
    }));

  if (flatEntries.length > 0) return flatEntries;

  const params = getBodyParameters(vars);
  const templateLabels = TEMPLATE_PARAM_LABELS[msg?.template?.name] || [];

  return params.map((param, idx) => ({
    label:
      templateLabels[idx] ||
      (param?.parameter_name ? VARIABLE_LABELS[param.parameter_name] || param.parameter_name : `Parameter ${idx + 1}`),
    value: param?.text != null ? String(param.text) : "",
  }));
}
