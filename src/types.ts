export type Status = "Backlog" | "In Progress" | "Done";

export type Issue = {
  id: string;
  title: string;
  description?: string;
  severity: 1 | 2 | 3 | 4 | 5; // 1=low → 5=critical
  createdAt: string; // ISO string
  userDefinedRank: number; // higher means more important
  status: Status;
  assignee?: string;
  tags?: string[];
};

export type CurrentUser = { name: string; role: "admin" | "contributor" };
