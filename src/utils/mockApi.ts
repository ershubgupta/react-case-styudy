import { Issue, Status } from "../types";

// --- seeded issues (you can replace with your issues.json load) ---
let SERVER_ISSUES: Issue[] = [
  {
    id: "ISS-101",
    title: "Company website redesign",
    description: "Update brand colors, spacing, and typography.",
    severity: 3,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString(),
    userDefinedRank: 5,
    status: "Backlog",
    assignee: "Alice",
    tags: ["web", "design"],
  },
  {
    id: "ISS-102",
    title: "Mobile app login process",
    description: "Add SSO and magic link.",
    severity: 4,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 9).toISOString(),
    userDefinedRank: 6,
    status: "Backlog",
    assignee: "Ron",
    tags: ["mobile", "auth"],
  },
  {
    id: "ISS-103",
    title: "Dashboard layout design",
    description: "Cards, metrics, and charts.",
    severity: 2,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 20).toISOString(),
    userDefinedRank: 4,
    status: "In Progress",
    assignee: "Maya",
    tags: ["ui", "design"],
  },
  {
    id: "ISS-104",
    title: "Shopping cart wireframes",
    description: "Cross-sell and discount code steps.",
    severity: 3,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
    userDefinedRank: 3,
    status: "Review" as Status, // If you prefer only 3 columns, change to Backlog/In Progress/Done
    assignee: "Jas",
    tags: ["ecom"],
  },
  {
    id: "ISS-105",
    title: "Create style guide",
    description: "Components, tokens, and motion.",
    severity: 2,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    userDefinedRank: 2,
    status: "Done",
    assignee: "Alice",
    tags: ["doc"],
  },
];

// normalize status to three columns (Backlog/In Progress/Done)
SERVER_ISSUES = SERVER_ISSUES.map((i) =>
  i.status === ("Review" as any) ? { ...i, status: "In Progress" } : i
);

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

export async function fetchIssues(): Promise<Issue[]> {
  await delay(300);
  // simulate tiny drift to show polling (randomly nudge rank)
  SERVER_ISSUES = SERVER_ISSUES.map((i) =>
    Math.random() < 0.1 ? { ...i, userDefinedRank: i.userDefinedRank + 1 } : i
  );
  return JSON.parse(JSON.stringify(SERVER_ISSUES));
}

export async function updateIssue(id: string, patch: Partial<Issue>): Promise<Issue> {
  await delay(500);
  const idx = SERVER_ISSUES.findIndex((i) => i.id === id);
  if (idx === -1) throw new Error("Issue not found");
  SERVER_ISSUES[idx] = { ...SERVER_ISSUES[idx], ...patch };
  return JSON.parse(JSON.stringify(SERVER_ISSUES[idx]));
}

export async function getIssueById(id: string): Promise<Issue | undefined> {
  await delay(200);
  const hit = SERVER_ISSUES.find((i) => i.id === id);
  return hit ? JSON.parse(JSON.stringify(hit)) : undefined;
}
