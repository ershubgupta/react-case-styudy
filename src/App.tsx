// src/App.tsx
import { BrowserRouter, Route, Routes } from "react-router-dom";
import StudioBoard from "./pages/BoardPage";
import IssueDetail from "./pages/IssueDetailPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StudioBoard />} />
        <Route path="/issue/:id" element={<IssueDetail />} />
      </Routes>
    </BrowserRouter>
  );
}
