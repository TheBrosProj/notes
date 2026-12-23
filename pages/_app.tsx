import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@/styles/globals.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Head from "next/head";
import type { AppProps } from "next/app";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AuthProvider } from "@/components/providers/auth-provider";
import { TimerProvider } from "@/components/providers/timer-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function App({ Component, pageProps, router }: AppProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="theme"
    >
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TimerProvider>
            <TooltipProvider>
              {router.pathname !== "/" && (
                <Head>
                  <meta name="robots" content="noindex" />
                </Head>
              )}
              <AppShell>
                <Component {...pageProps} />
              </AppShell>
              <Toaster position="bottom-right" />
            </TooltipProvider>
          </TimerProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
