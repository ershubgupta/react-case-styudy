import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { currentUser } from "../currentUser";
import { Issue } from "../types";
import "./IssueDetail.css";
// import { getIssueById, updateIssue } from "../api/mockApi";
import { toast } from "react-toastify";
import { getIssueById, updateIssue } from "../utils/mockApi";

export default function IssueDetail() {
  const { id } = useParams<{ id: string }>();
  const [issue, setIssue] = useState<Issue | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      if (!id) return;
      const res = await getIssueById(id);
      if (!res) return navigate("/");
      setIssue(res);
    })();
  }, [id, navigate]);

  if (!issue) return null;

  const isAdmin = currentUser.role === "admin";

  async function markResolved(issue: Issue) {
    if (!isAdmin) return;
    const prev = issue;
    const optimistic = { ...issue, status: "Done" as const };
    console.log("optimistic: ", optimistic);
    // if (optimistic) return;
    setIssue(optimistic);
    try {
      // if (!issue) return;
      await updateIssue(issue.id, { status: "Done" });
      toast.success("Marked as resolved");
    } catch {
      setIssue(prev);
      toast.error("Failed to update");
    }
  }

  return (
    <div className="detail-page">
      <div className="detail-header">
        <Link to="/" className="back">
          ← Back
        </Link>
        <div className="spacer" />
        <div className={`role ${currentUser.role}`}>{currentUser.role}</div>
      </div>

      <h1>{issue.title}</h1>
      <div className="meta">
        <span>ID: {issue.id}</span>
        <span>Severity: {issue.severity}</span>
        <span>Status: {issue.status}</span>
        <span>Assignee: {issue.assignee || "—"}</span>
      </div>

      <p className="desc">{issue.description || "No description."}</p>

      <div className="actions">
        <button className="btn" disabled={!isAdmin} onClick={() => markResolved(issue)}>
          Mark as Resolved
        </button>
        {!isAdmin && <div className="hint">Read-only for contributors</div>}
      </div>
    </div>
  );
}
