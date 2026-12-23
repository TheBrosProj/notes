import { Head, Html, Main, NextScript } from "next/document";

const themeScript = `(() => {
  try {
    const stored = localStorage.getItem("theme") || "system";
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const dark = stored === "dark" || (stored === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch {}
})();`;

const description =
  "Focus is a calm personal productivity app: a Pomodoro focus timer, tasks, markdown notes, and an AI assistant.";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Focus",
  description,
  url: "https://prod.nandanvarma.com/",
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web",
  author: { "@type": "Person", name: "Nandan Varma", url: "https://www.nandan.fyi" },
};

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head>
        <title>Focus: Pomodoro timer, tasks &amp; notes</title>
        <meta name="description" content={description} />
        <link rel="canonical" href="https://prod.nandanvarma.com/" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Focus" />
        <meta property="og:title" content="Focus: Pomodoro timer, tasks &amp; notes" />
        <meta property="og:description" content={description} />
        <meta property="og:url" content="https://prod.nandanvarma.com/" />
        <meta property="og:image" content="https://prod.nandanvarma.com/og.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <meta name="theme-color" content="#0f172a" />
        <link rel="icon" href="/favicon.ico" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
