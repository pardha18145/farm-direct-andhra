import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { LangProvider } from "./i18n";
import "./theme.css";

// Static entry point for GitHub Pages. The app talks directly to
// Supabase from the browser (see supabaseApi.ts) — no server needed.
// LangProvider powers the EN/TE toggle (Telugu default, persisted in
// localStorage); it wraps the app exactly as in the Muse artifact,
// only the QueryClient is a plain one instead of the shell's shared
// client.
const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root element");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <div className="hatch-space-root" data-hatch-space-root>
        <LangProvider>
          <App />
        </LangProvider>
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
