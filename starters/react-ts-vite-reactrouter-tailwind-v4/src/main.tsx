import { createRoot } from "react-dom/client";
import App from "./pages/App";
import "./index.css";
import { BrowserRouter, Route, Routes } from "react-router";
import Layout from "./components/layout/Layout";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<App />} />
      </Route>
    </Routes>
  </BrowserRouter>,
);
