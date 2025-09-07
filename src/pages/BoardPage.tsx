// import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import {
  closestCenter,
  DndContext,
  DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { currentUser } from "../currentUser";
import { Issue, Status } from "../types";
import { fetchIssues, updateIssue } from "../utils/mockApi";
import "./StudioBoard.css";

// import { fetchIssues, updateIssue } from "../api/mockApi";

// --- helpers ---
const columns: Status[] = ["Backlog", "In Progress", "Done"];

// score = severity * 10 + (daysSinceCreated * -1) + userDefinedRank
function priorityScore(i: Issue): number {
  const days = Math.floor((Date.now() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60 * 24));
  return i.severity * 10 + days * -1 + i.userDefinedRank;
}
function sortIssues(a: Issue, b: Issue) {
  const aS = priorityScore(a);
  const bS = priorityScore(b);
  if (bS !== aS) return bS - aS; // highest first
  // tie-breaker: newer first
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

// recently accessed (last 5)
const RECENT_KEY = "recentIssues";
// function pushRecent(id: string) {
//   const list: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
//   const next = [id, ...list.filter((x) => x !== id)].slice(0, 5);
//   localStorage.setItem(RECENT_KEY, JSON.stringify(next));
// }
function getRecent(): string[] {
  return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
}

export default function StudioBoard() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [query, setQuery] = useState("");
  const [assignee, setAssignee] = useState<string>("All");
  const [severity, setSeverity] = useState<number | "All">("All");
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const prevSnapshot = useRef<Issue[] | null>(null);

  const [recentVersion, setRecentVersion] = useState(0);

  function recordRecent(id: string) {
    const list: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    const next = [id, ...list.filter((x) => x !== id)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setRecentVersion((v) => v + 1); // force sidebar to refresh
  }

  async function load() {
    if (Date.now() < suppressPollUntil.current) return; // skip one poll if we're mid-undo
    setLoading(true);
    const data = await fetchIssues();
    setIssues(data);
    setLastSync(new Date());
    setLoading(false);
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 10000); // polling 10s
    return () => clearInterval(id);
  }, []);

  // derive filters
  const assignees = useMemo(() => {
    const names = Array.from(new Set(issues.map((i) => i.assignee).filter(Boolean))) as string[];
    return ["All", ...names];
  }, [issues]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byCol: Record<Status, Issue[]> = { Backlog: [], "In Progress": [], Done: [] };
    issues.forEach((i) => {
      const matchText =
        q === "" ||
        i.title.toLowerCase().includes(q) ||
        (i.tags ?? []).some((t) => t.toLowerCase().includes(q));
      const matchAssignee = assignee === "All" || i.assignee === assignee;
      const matchSeverity = severity === "All" || i.severity === severity;
      if (matchText && matchAssignee && matchSeverity) {
        byCol[i.status].push(i);
      }
    });
    columns.forEach((c) => byCol[c].sort(sortIssues));
    return byCol;
  }, [issues, query, assignee, severity]);

  // DnD: optimistic update + undo (admin only)
  function onDragEnd(e: DragEndEvent) {
    if (currentUser.role !== "admin") return;

    const id = e.active.id as string;
    const overCol = e.over?.id as Status | undefined;
    if (!overCol) return;

    const issue = issues.find((i) => i.id === id);
    if (!issue || issue.status === overCol) return;

    // Optimistic UI
    prevSnapshot.current = issues;
    const from = issue.status;
    const to = overCol;
    const next = issues.map((i) => (i.id === id ? { ...i, status: to } : i));
    setIssues(next);
    recordRecent(id);

    // clear any previous pending timer
    if (pendingRef.current?.timeoutId) {
      window.clearTimeout(pendingRef.current.timeoutId);
    }

    // Schedule save (will be cancelled if user clicks Undo)
    const timeoutId = window.setTimeout(async () => {
      try {
        await updateIssue(id, { status: to });
      } finally {
        pendingRef.current = null;
      }
    }, 500);

    pendingRef.current = { id, from, to, timeoutId };

    // Toast with Undo (5s)
    const tId = toast(
      <span>
        Moved <b>{issue.title}</b> to <b>{to}</b>
        <button
          className="toast-undo"
          onClick={async () => {
            // prevent the poll from immediately re-overwriting the rollback
            suppressPollUntil.current = Date.now() + 1200;

            // cancel scheduled save if still pending
            if (pendingRef.current?.timeoutId) {
              window.clearTimeout(pendingRef.current.timeoutId);
            }

            // Local rollback
            setIssues(prevSnapshot.current ?? issues);

            // If the save already fired, send a compensating update
            // (do it regardless — it's idempotent if nothing changed)
            try {
              await updateIssue(id, { status: from });
            } finally {
              pendingRef.current = null;
              toast.dismiss(tId);
            }
          }}
        >
          Undo
        </button>
      </span>,
      { autoClose: 5000 }
    );
  }

  // click -> visit detail + track recent
  const onOpen = (i: Issue) => {
    recordRecent(i.id);
    navigate(`/issue/${i.id}`);
  };

  const recentList = getRecent();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  // pending save + poll suppression
  const pendingRef = useRef<{
    id: string;
    from: Status;
    to: Status;
    timeoutId: number | null;
  } | null>(null);

  const suppressPollUntil = useRef<number>(0);

  return (
    <div className="board-page">
      <ToastContainer />

      {/* Topbar */}
      <header className="topbar">
        <div className="search">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title or tags…"
            aria-label="Search issues"
          />
          <span className="shortcut">⌘K</span>
        </div>

        <div className="filters-inline">
          <label>
            Assignee:
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              {assignees.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label>
            Severity:
            <select
              value={String(severity)}
              onChange={(e) => {
                const v = e.target.value;
                setSeverity(v === "All" ? "All" : (Number(v) as any));
              }}
            >
              <option>All</option>
              {[1, 2, 3, 4, 5].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="user-pill">
          <span className={`role ${currentUser.role}`}>{currentUser.role}</span>
          <span className="name">{currentUser.name}</span>
        </div>
      </header>

      {/* Title row */}
      <div className="board-title">
        <h1>Kanban Board</h1>
        <div className="sync">
          {loading ? "Syncing…" : `Last sync: ${lastSync?.toLocaleTimeString()}`}
        </div>
      </div>

      <div className="layout">
        {/* Board columns */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <div className={`board ${currentUser.role !== "admin" ? "readOnly" : ""}`}>
            {columns.map((col) => (
              <Column
                key={col}
                id={col}
                title={col}
                issues={filtered[col]}
                onOpen={onOpen}
                canDrag={currentUser.role === "admin"}
              />
            ))}
          </div>
        </DndContext>

        {/* Recently accessed */}
        <aside className="sidebar">
          <h3>Recently Accessed</h3>
          {recentList.length === 0 ? (
            <div className="empty">No recent issues</div>
          ) : (
            <ul className="recent">
              {recentList.map((id) => {
                const i = issues.find((x) => x.id === id);
                if (!i) return null;
                return (
                  <li key={id}>
                    <Link to={`/issue/${id}`} onClick={() => recordRecent(id)}>
                      <div className="id">{id}</div>
                      <div className="title">{i.title}</div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

// --- Column & Card ---

function Column(props: {
  id: Status;
  title: string;
  issues: Issue[];
  onOpen: (i: Issue) => void;
  canDrag: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: props.id });

  return (
    <section className={`column ${isOver ? "over" : ""}`}>
      <div className="column-top" />
      <div className="column-header">
        <h3>
          {props.title} <span className="muted">({props.issues.length})</span>
        </h3>
        <button className="options" title="Column options">
          ⋯
        </button>
      </div>

      {/* The droppable area */}
      <div className="tasks" ref={setNodeRef}>
        {props.issues.length === 0 ? (
          <div className="empty">No results</div>
        ) : (
          props.issues.map((i) => (
            <Card key={i.id} issue={i} onOpen={() => props.onOpen(i)} canDrag={props.canDrag} />
          ))
        )}
      </div>
    </section>
  );
}

function Card({ issue, onOpen, canDrag }: { issue: Issue; onOpen: () => void; canDrag: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: issue.id,
    disabled: !canDrag,
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`task-card ${isDragging ? "dragging" : ""}`}
      {...listeners}
      {...attributes}
      onDoubleClick={onOpen}
      title={issue.description || issue.title}
    >
      <h6>{issue.id}</h6>

      <span
        className={`pill ${issue.severity >= 4 ? "high" : issue.severity === 3 ? "med" : "low"}`}
      >
        Sev {issue.severity} · Score {priorityScore(issue)}
      </span>
      <h4>{issue.title}</h4>
      <div className="task-meta">
        <div className="meta">
          <span>👤 {issue.assignee || "Unassigned"}</span>
          <span>🏷 {issue.tags?.join(", ") || "—"}</span>
        </div>
        <button className="open" onClick={onOpen}>
          Open
        </button>
      </div>
    </div>
  );
}
