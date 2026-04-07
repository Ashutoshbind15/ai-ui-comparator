import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter, Routes, Route } from "react-router";
import Requests from "./pages/Requests.tsx";
import RunsLayout from "./pages/RunsLayout.tsx";
import Runs from "./pages/Runs.tsx";
import RunDetail from "./pages/RunDetail.tsx";
import Devtools from "./pages/Devtools.tsx";
import Layout from "./components/layout/index.tsx";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "./components/ui/sonner.tsx";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ThemeProvider } from "./components/theme-provider.tsx";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <ThemeProvider defaultTheme="dark" storageKey="ai-ui-theme">
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<App />} />
            <Route path="/requests" element={<Requests />} />
            <Route path="/runs" element={<RunsLayout />}>
              <Route index element={<Runs />} />
              <Route path=":batchId" element={<RunDetail />} />
            </Route>
            <Route path="/devtools" element={<Devtools />} />
          </Route>
        </Routes>
        <Toaster />
        {import.meta.env.VITE_IS_TOOLS_VISIBLE === "true" && (
          <ReactQueryDevtools position="bottom" buttonPosition="bottom-left" />
        )}
      </QueryClientProvider>
    </ThemeProvider>
  </BrowserRouter>,
);
