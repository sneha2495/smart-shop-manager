
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function TestSupabase() {
  const [status, setStatus] = useState("Checking connection...");

  useEffect(() => {
    async function checkConnection() {
      try {
        const supabase = createClient();
        const { error } = await supabase.auth.getSession();

        if (error) throw error;

        setStatus("Supabase connection successful!");
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "Connection failed"
        );
      }
    }

    checkConnection();
  }, []);

  return (
    <main className="p-10">
      <h1 className="text-2xl font-bold">Supabase Connection Test</h1>
      <p className="mt-4">{status}</p>
    </main>
  );
}


